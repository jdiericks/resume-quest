import express from 'express';
import { WebSocketServer } from 'ws';
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { generateText, streamText, toTextStream, tool, isStepCount } from 'ai';
import { z } from 'zod';
import { OWNER, OWNER_FULL, SITE, GITHUB_USER, OWNER_GEO, COLS, ROWS, OUTSIDE, BLOCK_TYPES, SHRINE, BUILDINGS, PROJECTS, STACK, ownerStatus, applyContent, noTodo, CONTACT, TESTIMONIALS } from './src/content.js';
import { weatherWords, clean, cleanData, isEmail, isPrivateIp, visitedRooms, observe, fallbackGreeting, mdToHtml, validBlock, makeLimiter } from './lib.js';
import { openStore } from './store.js';
import { firecrawl, decide, bounce, concierge, MODEL, MODEL_ID, modelReady } from './agent.js';
import { mountAdmin } from './admin.js';
import { textPdf, mdBlocks } from './pdf.js';

const store = await openStore();
const cache = new Map(); // write-through cache of profiles, keyed by cookie id
const save = p => store.save(p);
const PERSONA_DEFAULT = Object.fromEntries(readdirSync('persona').filter(f => f.endsWith('.md')).sort().map(f => [f, readFileSync(`persona/${f}`, 'utf8')]));
// What /admin saved over the files in this repository: projects, rooms, yard, site, persona. Laid over the defaults now and after every save.
const CONTENT = await store.content();
applyContent(CONTENT);
const personaFiles = () => ({ ...PERSONA_DEFAULT, ...(CONTENT.persona || {}) });
const persona = () => noTodo(Object.values(personaFiles()).join('\n\n')); // what the twin reads: the owner's [TODO] notes left out
const TOWN = BUILDINGS;
// Links that change the visit: ?from=<source> and ?for=<person or application>. Read once at boot.
const INVITES = JSON.parse(readFileSync('invites.json', 'utf8'));
// A sample link is for development and the evals. Live, it would be an application page that anyone who has read the repository could open.
if (process.env.NODE_ENV === 'production') for (const [slug, inv] of Object.entries(INVITES.for || {})) if (inv.sample) delete INVITES.for[slug];
const FILE_INVITES = new Set(['for', 'sources'].flatMap(k => Object.keys(INVITES[k] || {}).map(slug => `${k}/${slug}`)));
for (const r of await store.invites()) (INVITES[r.kind] ??= {})[r.slug] = r.data; // links made in /admin; they win over the file
const ANSWERS = await store.answers(); // what the owner answered in /admin; part of the twin's knowledge from then on
const SLUG = /^[a-z0-9-]{1,40}$/;
const inviteFor = (kind, slug) => (SLUG.test(slug || '') && INVITES[kind]?.[slug]) ? { kind, slug, ...INVITES[kind][slug] } : null;
// A personal link can carry a company, a role and a letter, so its name must not be guessable by trying: after ten wrong names in
// an hour an address gets the ordinary site for every name. Right names are never counted, so the person invited is never shut out.
const personalFor = req => {
  if (!req.query.for) return null;
  const inv = hit.count(`for:${req.ip}`, 3600e3) < 10 ? inviteFor('for', req.query.for) : null;
  if (!inv) hit(`for:${req.ip}`, Infinity, 3600e3);
  return inv;
};

const app = express();
app.set('trust proxy', true);
app.disable('x-powered-by');
// Set CANONICAL_HOST (jonluke.dev, or www.jonluke.dev) once DNS points here: the Railway address and the other of www/apex then redirect to it.
const HOME = process.env.CANONICAL_HOST;
if (HOME) app.use((req, res, next) => { const h = req.hostname; return h !== HOME && (h.endsWith('.up.railway.app') || h === 'www.' + HOME || 'www.' + h === HOME) ? res.redirect(301, `https://${HOME}${req.originalUrl}`) : next(); });
// Small bodies everywhere; the owner's content editor sends whole documents (a persona file, a room) and gets more room.
const smallJson = express.json({ limit: '8kb' }), bigJson = express.json({ limit: '300kb' });
app.use((req, res, next) => (req.path.startsWith('/api/admin/content/') ? bigJson : smallJson)(req, res, next));
app.get('/healthz', (_, res) => res.send('ok'));

// Visitor identity. The cookie is set on the page itself, so the burst of API calls on first load all share one id.
// Profiles exist for /api only, are created in memory, and reach the database the first time a route saves them.
const PROD = process.env.NODE_ENV === 'production';
// On every response: no content sniffing, no framing by other sites, a short referrer, and https only once seen over https.
app.use((req, res, next) => { res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'strict-origin-when-cross-origin', ...(PROD ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}) }); next(); });
const VID = /(?:^|;\s*)vid=([0-9a-f-]{36})(?:;|$)/;
const cookie = id => `vid=${id}; Path=/; Max-Age=31536000; SameSite=Lax; HttpOnly${PROD ? '; Secure' : ''}`;
app.use((req, res, next) => { if (req.method === 'GET' && (req.path === '/' || req.path === '/plain') && !VID.test(req.headers.cookie || '')) res.setHeader('Set-Cookie', cookie(randomUUID())); next(); });
const pending = new Map();
function profileFor(id, req) {
  if (cache.has(id)) return cache.get(id);
  if (!pending.has(id)) pending.set(id, (async () => {
    const p = await store.get(id) ?? { id, name: null, geo: null, research: null, experience: null, decisions: null, contact: null, dossier: null, chat: [], events: [], referer: req.headers.referer || null, ua: req.headers['user-agent'], created: Date.now() };
    cache.set(id, p); pending.delete(id);
    if (cache.size > 5000) cache.delete(cache.keys().next().value);
    return p;
  })());
  return pending.get(id);
}
app.use('/api', async (req, res, next) => {
  let id = VID.exec(req.headers.cookie || '')?.[1];
  if (!id) { // the page sets the cookie before any call, so this is a script or a browser with cookies off: cap the visitors one address can mint
    if (!hit(`new:${req.ip}`, 300, HOUR)) return res.status(429).json({ error: 'too many new visitors from this address; try again in an hour' });
    id = randomUUID(); res.setHeader('Set-Cookie', cookie(id));
  }
  req.profile = await profileFor(id, req);
  next();
});

// Rate limits and daily spend caps. In memory, per instance: enough for one small service.
const hit = makeLimiter(), MIN = 60e3, HOUR = 3600e3, DAY = 86400e3;
setInterval(() => hit.sweep(DAY), HOUR).unref();
const CHAT_DAILY_CAP = +process.env.CHAT_DAILY_CAP || 2000, CONCIERGE_DAILY_CAP = +process.env.CONCIERGE_DAILY_CAP || 40;
const modelBudget = (req, perMin, perDay) => hit(`m:${req.profile.id}`, perMin, MIN) && hit(`d:${req.profile.id}`, perDay, DAY) && hit(`ip:${req.ip}`, 40, MIN) && hit('all-chat', CHAT_DAILY_CAP, DAY);

// Optional ping to a chat webhook (Google Chat, Slack, Discord) when something worth knowing happens.
const notify = text => { if (process.env.NOTIFY_WEBHOOK) fetch(process.env.NOTIFY_WEBHOOK, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, content: text }) }).catch(e => console.error('notify failed:', e.message)); };

// Runs after a name or a contact message arrives: Jev decides who they are, the concierge prepares the experience.
function learn(p, contactId) {
  if (!hit(`learn:${p.id}`, 3, DAY) || !hit('all-learn', CONCIERGE_DAILY_CAP, DAY)) return console.log('concierge skipped: daily cap');
  (async () => {
    p.decisions = await decide(p).catch(e => (console.error('decide failed:', e.message), p.decisions));
    await save(p);
    if (p.decisions?.spam > 0.8) return;
    await concierge(p, save, contactId, store);
  })().catch(e => console.error('concierge failed:', e.message));
}

app.post('/api/track', async (req, res) => {
  const { type, data } = req.body || {};
  if (!hit(`t:${req.profile.id}`, 300, MIN)) return res.json({ ok: true });
  if (typeof type === 'string') req.profile.events.push({ t: Date.now(), type: clean(type), data: cleanData(data) });
  if (req.profile.events.length > 300) req.profile.events.shift();
  await save(req.profile);
  res.json({ ok: true });
});
app.post('/api/name', async (req, res) => {
  const p = req.profile;
  if (!hit(`n:${p.id}`, 5, HOUR)) return res.status(429).json({ error: 'too many names for one hour' });
  p.name = clean(req.body?.name, 40) || null;
  await save(p);
  if (p.name) learn(p);
  res.json({ ok: true });
});
// Binds the link's invite to this visitor and returns what the client may show.
app.get('/api/invite', async (req, res) => {
  const inv = personalFor(req) || inviteFor('sources', req.query.from);
  if (inv) {
    const p = req.profile, first = !p.events.some(e => e.type === 'invite' && e.data.slug === inv.slug);
    p.invite = { kind: inv.kind, slug: inv.slug }; p.events.push({ t: Date.now(), type: 'invite', data: { kind: inv.kind, slug: inv.slug } }); await save(p);
    if (first && inv.kind === 'for') notify(`Portfolio Quest: the link for ${inv.to || inv.slug}${inv.company ? ` (${inv.company})` : ''} was just opened.`);
  }
  if (!inv) return res.json(null);
  const { coverLetter, _db, ...pub } = inv;
  res.json({ ...pub, coverHtml: coverLetter ? mdToHtml(coverLetter) : null });
});
app.get('/api/me', (req, res) => { const { id, ua, dossier, chat, ...rest } = req.profile; res.json({ ...rest, observations: observe(req.profile), chatTurns: chat?.length ?? 0, visitorType: req.profile.intent || req.profile.decisions?.visitorType || null }); });
// Where the twin last pointed; the client picks it up after each turn.
app.get('/api/pointer', (req, res) => { const v = req.profile.pointer || null; req.profile.pointer = null; res.json(v); });
app.post('/api/forget', async (req, res) => {
  await store.delete(req.profile.id);
  cache.delete(req.profile.id);
  res.setHeader('Set-Cookie', 'vid=; Path=/; Max-Age=0');
  res.json({ ok: true });
});
// The 90-second version: real HTML, no GPU, same facts. Also the SEO and screen-reader path.
// The resume page's own text: resume.md in this repository, until one is saved in /admin (Content, Resume). The public line under
// the name is the same for everyone; a link made for a role adds that role.
const RESUME_HEADLINE = 'Software engineer: full-stack web, the platforms under it, and AI agents on top. Founder of Goodform. San Diego, CA (remote), Pacific time.';
const bare = u => u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
const RESUME_CONTACT = ['San Diego, CA (remote)', CONTACT.email, bare(CONTACT.linkedin), bare(CONTACT.github), bare(CONTACT.medium), bare(SITE)].join(' | ');
// the contact line as links: an email becomes mailto, anything that looks like an address becomes a link, the rest stays text
const contactHtml = line => line.split('|').map(t => t.trim()).filter(Boolean).map(t => /^[^\s@\/]+@[^\s@\/]+\.[a-z]+$/i.test(t) ? `<a href="mailto:${esc(t)}">${esc(t)}</a>` : /^[\w.-]+\.[a-z]{2,}(\/\S*)?$/i.test(t) ? `<a href="https://${esc(t)}">${esc(t)}</a>` : esc(t)).join(' &middot; ');
const RESUME_FILE = (() => { try { return readFileSync('resume.md', 'utf8'); } catch { return ''; } })();
const resume = () => ({ headline: CONTENT.resume?.headline || RESUME_HEADLINE, contact: CONTENT.resume?.contact || RESUME_CONTACT, saved: !!CONTENT.resume,
  body: CONTENT.resume?.body || RESUME_FILE || ['identity.md', 'work.md', 'working-together.md', 'faq.md'].map(f => personaFiles()[f] || '').join('\n\n') });
const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const base = req => HOME ? `https://${HOME}` : `${req.protocol}://${req.get('host')}`; // the configured address when there is one, never a Host header someone made up
const DESCRIPTION = `${OWNER_FULL}: software engineer and founder of Goodform. AI agents, MCP servers, and the platforms client sites run on.`;
// Search engines and assistants: who he is, what this site is, what he built. One graph, the same on / and /plain.
const jsonLd = b => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': [
  { '@type': 'WebSite', '@id': `${b}/#site`, url: `${b}/`, name: `${OWNER_FULL} | Portfolio Quest`, description: DESCRIPTION, inLanguage: 'en', author: { '@id': `${b}/#me` } },
  { '@type': 'ProfilePage', '@id': `${b}/plain#page`, url: `${b}/plain`, name: `${OWNER_FULL}: resume`, isPartOf: { '@id': `${b}/#site` }, mainEntity: { '@id': `${b}/#me` } },
  { '@type': 'Person', '@id': `${b}/#me`, name: OWNER_FULL, url: `${b}/`, jobTitle: 'Software engineer', description: resume().headline, worksFor: { '@type': 'Organization', name: 'Goodform' },
    address: { '@type': 'PostalAddress', addressLocality: 'San Diego', addressRegion: 'CA', addressCountry: 'US' }, knowsAbout: [STACK.frontend, STACK.backend, STACK.data, STACK.ai, STACK.platform].flat(), email: `mailto:${CONTACT.email}`, sameAs: [CONTACT.linkedin, CONTACT.github, CONTACT.medium] },
  ...PROJECTS.map(p => ({ '@type': 'CreativeWork', name: p.name, ...(p.url ? { url: p.url } : {}), description: p.text, creator: { '@id': `${b}/#me` } })),
] }).replace(/</g, '\\u003c')}</script>`;
// For a link made for a role, the line under the name names that role.
const headlineFor = inv => inv?.role ? `${resume().headline} Applying for ${inv.role}${inv.company ? ` at ${inv.company}` : ''}.` : resume().headline;
// The same resume as Markdown, for assistants and anything else that would rather not parse HTML.
const projMd = ps => ps.map(p => `- ${p.url ? `[${p.name}](${p.url})` : p.name}: ${noTodo(p.text)}`).join('\n');
const resumeMd = b => `# ${OWNER_FULL}\n\n${resume().headline}\n\n${noTodo(resume().contact)}\n\n## Projects\n\n${projMd(PROJECTS.filter(p => p.featured))}\n\n${noTodo(resume().body).replace(/^## /gm, '### ').replace(/^# /gm, '## ')}\n\n## Additional projects\n\n${projMd(PROJECTS.filter(p => !p.featured))}\n`;
const quotesHtml = () => { const qs = TESTIMONIALS.filter(t => noTodo(t.quote)); return qs.length ? `<h2>What clients say</h2>${qs.map(t => `<blockquote style="margin:1em 0;padding-left:14px;border-left:4px solid #15121c">${esc(noTodo(t.quote))}<br><strong>${esc(t.who)}</strong></blockquote>`).join('')}` : ''; };
const projHtml = ps => ps.map(p => `<div class="proj"><strong><a href="${esc(p.url || SITE)}">${esc(p.name)}</a></strong><br>${esc(p.text)}</div>`).join('');
const plain = (b, projects = PROJECTS, personal = false, headline = resume().headline) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" type="image/png" href="/favicon.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
<title>${OWNER_FULL} | Software engineer</title><meta name="description" content="${esc(DESCRIPTION)}">
<link rel="canonical" href="${b}/plain"><link rel="alternate" type="text/markdown" href="${b}/resume.md" title="This resume as Markdown">${personal ? '<meta name="robots" content="noindex">' : ''}
<meta property="og:type" content="profile"><meta property="og:title" content="${OWNER_FULL} | Software engineer"><meta property="og:description" content="${esc(resume().headline)}"><meta property="og:url" content="${b}/plain"><meta property="og:image" content="${b}/og.png"><meta name="twitter:card" content="summary_large_image">
<style>body{max-width:720px;margin:40px auto;padding:0 20px;font:16px/1.65 system-ui,sans-serif;color:#15121c;background:#fbf7f2}a{color:#0a7a4f}h1{font-size:28px;margin:0}h2{margin-top:2em;border-bottom:3px solid #15121c;padding-bottom:4px}h3{margin-bottom:.2em}code{background:#eee;padding:1px 4px}.top{display:flex;justify-content:space-between;align-items:baseline;gap:12px;flex-wrap:wrap}.play{display:inline-block;background:#15121c;color:#fbf7f2;padding:8px 12px;text-decoration:none}.proj{margin:1em 0}
#twin{position:fixed;right:16px;bottom:12px;border:0;background:none;padding:0;cursor:pointer}#twin img{display:block;height:120px;filter:drop-shadow(0 3px 0 rgba(21,18,28,.3))}#twin:focus-visible{outline:3px solid #0a7a4f;outline-offset:4px}#twin b{position:absolute;right:100%;bottom:72%;margin-right:4px;white-space:nowrap;background:#fff;border:3px solid #15121c;padding:4px 8px;font-size:13px}#twin[aria-expanded=true] b{display:none}
#chat{position:fixed;right:16px;bottom:140px;width:min(340px,calc(100vw - 32px));max-height:min(60vh,520px);display:flex;flex-direction:column;background:#fff;border:4px solid #15121c;box-shadow:6px 6px 0 #15121c;font-size:14px;line-height:1.5}#chat[hidden]{display:none}#chat .bar{display:flex;justify-content:space-between;align-items:center;padding:6px 6px 6px 12px;background:#15121c;color:#fbf7f2}#chat .x{background:none;border:0;color:inherit;font:inherit;font-size:20px;line-height:1;padding:2px 8px;cursor:pointer}#chat .log{flex:1;overflow:auto;padding:12px 14px}#chat .log p{margin:0 0 10px;white-space:pre-wrap}#chat .you{color:#0a7a4f}#chat form{display:flex;border-top:3px solid #15121c}#chat input{flex:1;min-width:0;border:0;padding:10px 12px;font:inherit;background:#fff}#chat form button{border:0;background:#0a7a4f;color:#fff;font:inherit;padding:0 14px;cursor:pointer}
body{padding-bottom:150px}@media print{#twin,#chat{display:none}body{padding-bottom:0}}</style></head><body>
<div class="top"><h1>${OWNER_FULL}</h1><span><a class="play" href="/resume.pdf">PDF</a> <a class="play" href="/">Play the game version</a></span></div>
<p>${esc(headline)}</p><p>${contactHtml(noTodo(resume().contact))}</p>
<!--cover-->${projects.some(p => p.featured) ? `<h2>Projects</h2>${projHtml(projects.filter(p => p.featured))}` : ''}${mdToHtml(resume().body)}
<h2>Additional projects</h2>${projHtml(projects.filter(p => !p.featured))}${quotesHtml()}
<p style="margin-top:3em;font-size:14px"><a href="/blog">Blog</a> &middot; <a href="/privacy">Privacy</a></p>
${jsonLd(b)}
<button id="twin" type="button" aria-expanded="false" aria-controls="chat"><b>Questions? Ask me.</b><img src="/owner.png" width="138" height="240" alt="${OWNER}, the in-game version"></button>
<section id="chat" role="dialog" aria-label="Chat with ${OWNER}" hidden><div class="bar"><span>${OWNER}, the in-game one</span><button type="button" class="x" aria-label="Close chat">&times;</button></div><div class="log" role="log" aria-live="polite"></div><form><input maxlength="300" placeholder="ask about the work" aria-label="Your message" autocomplete="off"><button type="submit">Send</button></form></section>
<script>(() => {
  // Clippy, but him: the same twin as the game, on the same /api/chat, with the same visitor cookie.
  const $ = id => document.getElementById(id), twin = $('twin'), box = $('chat'), log = box.querySelector('.log'), form = box.querySelector('form'), input = form.querySelector('input');
  const linked = /[?&](for|from)=/.test(location.search) ? fetch('/api/invite?' + location.search.slice(1)).catch(() => {}) : Promise.resolve(); // bind the link to this visitor, as the game does on load
  const line = (cls, text) => { const p = document.createElement('p'); p.className = cls; p.textContent = text; log.append(p); log.scrollTop = log.scrollHeight; return p; };
  let busy = false;
  async function send(message) { // null: the visitor just opened the panel
    busy = true; input.disabled = true;
    const p = line('him', '. . .');
    try {
      await linked;
      const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ room: 'plain', message, local: { page: 'the plain HTML resume at /plain, where you are a small helper in the corner; no rooms here, the game is at /', hour: new Date().getHours(), lang: navigator.language } }) });
      if (!r.ok) throw new Error(r.statusText);
      const rd = r.body.getReader(), dec = new TextDecoder(); let t = '';
      for (;;) { const { value, done } = await rd.read(); if (done) break; t += dec.decode(value, { stream: true }); p.textContent = t; log.scrollTop = log.scrollHeight; }
      if (!t) throw new Error('empty');
    } catch { p.textContent = 'My brain is offline right now. The contact line at the top of the page reaches the real one.'; }
    busy = false; input.disabled = false; input.focus();
  }
  const toggle = open => { box.hidden = !open; twin.setAttribute('aria-expanded', open); if (!open) return twin.focus(); input.focus(); if (!log.children.length) send(null); };
  twin.onclick = () => toggle(box.hidden);
  box.querySelector('.x').onclick = () => toggle(false);
  box.onkeydown = e => { if (e.key === 'Escape') toggle(false); };
  form.onsubmit = e => { e.preventDefault(); const q = input.value.trim(); if (!q || busy) return; input.value = ''; line('you', q); send(q); };
})();</script>
</body></html>`;
// Blog posts for the desktop: posts/YYYY-MM-DD-slug.md, first line is the title.
const POSTS = readdirSync('posts').filter(f => /^\d{4}-\d{2}-\d{2}-[a-z0-9-]+\.md$/.test(f)).sort().reverse().map(f => {
  const md = readFileSync(`posts/${f}`, 'utf8');
  return { slug: f.slice(11, -3), date: f.slice(0, 10), title: md.split('\n')[0].replace(/^#\s*/, ''), html: mdToHtml(md.split('\n').slice(1).join('\n')), md, draft: md.includes('[TODO') };
});
app.get('/api/posts', (_, res) => res.json(POSTS.map(({ slug, date, title }) => ({ slug, date, title }))));
app.get('/api/posts/:slug', (req, res) => { const p = POSTS.find(x => x.slug === req.params.slug); p ? res.json(p) : res.status(404).json({ error: 'no such post' }); });

// Readable without the game: each post as a page and as Markdown, the resume as Markdown, llms.txt as the index for assistants,
// a sitemap and robots.txt for crawlers. Posts that still hold a [TODO] are drafts: reachable, but listed nowhere.
const LISTED = POSTS.filter(p => !p.draft);
app.get('/posts/:slug.md', (req, res) => { const p = POSTS.find(x => x.slug === req.params.slug); p ? res.type('text/markdown').send(p.md) : res.status(404).send('no such post'); });
app.get('/posts/:slug', (req, res) => {
  const p = POSTS.find(x => x.slug === req.params.slug), b = base(req);
  if (!p) return res.status(404).send('no such post');
  res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" type="image/png" href="/favicon.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><title>${esc(p.title)} | ${OWNER_FULL}</title>
<meta name="description" content="${esc(p.title)}, by ${OWNER_FULL}."><link rel="canonical" href="${b}/posts/${p.slug}"><link rel="alternate" type="text/markdown" href="${b}/posts/${p.slug}.md">${p.draft ? '<meta name="robots" content="noindex">' : ''}
<meta property="og:type" content="article"><meta property="og:title" content="${esc(p.title)}"><meta property="og:url" content="${b}/posts/${p.slug}"><meta property="og:image" content="${b}/og.png">
<style>body{max-width:720px;margin:40px auto;padding:0 20px;font:16px/1.65 system-ui,sans-serif;color:#15121c;background:#fbf7f2}a{color:#0a7a4f}code{background:#eee;padding:1px 4px}</style></head><body>
<p><a href="/plain">${OWNER_FULL}</a> &middot; <a href="/blog">blog</a> &middot; <time datetime="${p.date}">${p.date}</time></p><article><h1>${esc(p.title)}</h1>${p.html}</article>
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, datePublished: p.date, url: `${b}/posts/${p.slug}`, author: { '@type': 'Person', '@id': `${b}/#me`, name: OWNER_FULL, url: `${b}/` } }).replace(/</g, '\\u003c')}</script></body></html>`);
});
app.get(['/contact', '/about', '/projects', '/services'], (_, res) => res.redirect(302, '/plain')); // jonluke.dev's old pages
// The blog without the game: every listed post, newest first, with the start of its first paragraph.
const opening = md => { const l = (md.split('\n').slice(1).join('\n').split(/\n\s*\n/).find(x => x.trim() && !/^[#>*!-]/.test(x.trim())) || '').trim().replace(/\s*\n\s*/g, ' ').replace(/[*_`]|\[([^\]]+)\]\([^)]+\)/g, '$1'); return l.length > 220 ? l.slice(0, l.lastIndexOf(' ', 220)) + '...' : l; };
app.get('/blog', (req, res) => { const b = base(req); res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" type="image/png" href="/favicon.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><title>Blog | ${OWNER_FULL}</title>
<meta name="description" content="Posts by ${OWNER_FULL} on the Goodform CMS, Dispatch, AI agents, evals and how this site was built."><link rel="canonical" href="${b}/blog">
<style>body{max-width:720px;margin:40px auto;padding:0 20px;font:16px/1.65 system-ui,sans-serif;color:#15121c;background:#fbf7f2}a{color:#0a7a4f}h1{font-size:28px;margin:0 0 .5em}h2{font-size:20px;margin:1.6em 0 .2em}time{font-size:14px;color:#4a4660}p{margin:.3em 0}</style></head><body>
<p><a href="/plain">${OWNER_FULL}</a> &middot; <a href="/">the game</a></p><h1>Blog</h1>
${LISTED.map(p => `<article><h2><a href="/posts/${p.slug}">${esc(p.title)}</a></h2><time datetime="${p.date}">${p.date}</time><p>${esc(opening(p.md))}</p></article>`).join('\n') || '<p>Nothing published yet.</p>'}
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'Blog', url: `${b}/blog`, author: { '@type': 'Person', '@id': `${b}/#me`, name: OWNER_FULL }, blogPost: LISTED.map(p => ({ '@type': 'BlogPosting', headline: p.title, datePublished: p.date, url: `${b}/posts/${p.slug}` })) }).replace(/</g, '\\u003c')}</script></body></html>`); });
const PRIVACY = (() => { try { return readFileSync('privacy.md', 'utf8'); } catch { return ''; } })();
app.get('/privacy', (req, res) => { const b = base(req); res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" type="image/png" href="/favicon.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><title>Privacy | ${OWNER_FULL}</title>
<meta name="description" content="What this site keeps about a visit, who else sees it, and how to make it forget you."><link rel="canonical" href="${b}/privacy">
<style>body{max-width:720px;margin:40px auto;padding:0 20px;font:16px/1.65 system-ui,sans-serif;color:#15121c;background:#fbf7f2}a{color:#0a7a4f}h1{font-size:28px;margin:0 0 .5em}h2{margin-top:2em;border-bottom:3px solid #15121c;padding-bottom:4px}</style></head><body>
<p><a href="/plain">${OWNER_FULL}</a> &middot; <a href="/">the game</a></p>${mdToHtml(PRIVACY).replace('<h2>Privacy</h2>', '<h1>Privacy</h1>').replace(/<h3>/g, '<h2>').replace(/<\/h3>/g, '</h2>')}</body></html>`); });
app.get('/privacy-policy', (_, res) => res.redirect(301, '/privacy')); // the old site's address for it
app.get('/resume.md', (req, res) => res.type('text/markdown').send(resumeMd(base(req))));
// The same resume as a file to attach or upload. ?for=<slug> gives the version tailored to that application.
app.get('/resume.pdf', (req, res) => {
  const inv = personalFor(req), b = base(req), order = [...(inv?.emphasize || []), ...PROJECTS.map(p => p.id)];
  const projects = [...new Set(order)].map(id => PROJECTS.find(p => p.id === id)).filter(Boolean);
  const projBlocks = p => [{ text: `${p.name}${p.url ? `  (${p.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')})` : ''}`, bold: true, before: 6 }, { text: noTodo(p.text), before: 1 }];
  const pdf = textPdf([{ text: OWNER_FULL, size: 21, bold: true }, { text: headlineFor(inv), before: 4 }, { text: noTodo(resume().contact), size: 9.5, before: 2 },
    { text: 'Projects', size: 13, bold: true, before: 14 }, ...projects.filter(p => p.featured).flatMap(projBlocks),
    ...mdBlocks(resume().body),
    { text: 'Additional projects', size: 13, bold: true, before: 14 }, ...projects.filter(p => !p.featured).map(p => ({ text: noTodo(p.text).split(/(?<=\.)\s/)[0], bullet: true, indent: 14, before: 2 }))], { title: `${OWNER_FULL}, resume`, author: OWNER_FULL, size: 9.6, margin: 48 }); // sized to stay on two pages
  res.type('application/pdf').set('Content-Disposition', `inline; filename="${OWNER_FULL.replace(/[^A-Za-z]+/g, '-')}-resume.pdf"`).send(pdf);
});
app.get('/llms.txt', (req, res) => { const b = base(req); res.type('text/plain').send(`# ${OWNER_FULL}

> ${resume().headline} This site is his portfolio, built as a small browser game. Everything in it is also here as plain text.

The page at ${b}/ is a WebGL game and has no text without JavaScript. Use these instead.

## Resume
- [Resume, Markdown](${b}/resume.md): the whole resume in one file
- [Resume, HTML](${b}/plain): the same, with structured data
- [Resume, PDF](${b}/resume.pdf): the same, as a file

## Projects
${PROJECTS.map(p => `- ${p.url ? `[${p.name}](${p.url})` : p.name}: ${p.text}`).join('\n')}
${LISTED.length ? `\n## Writing\n${LISTED.map(p => `- [${p.title}](${b}/posts/${p.slug}.md) (${p.date})`).join('\n')}\n` : ''}
## Contact
- ${CONTACT.email}, or the order pad in the game's cafe. He replies within 24 hours.
- ${CONTACT.linkedin} · ${CONTACT.github} · ${CONTACT.medium}
`); });
app.get('/sitemap.xml', (req, res) => { const b = base(req); res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[`${b}/`, `${b}/plain`, `${b}/blog`, `${b}/privacy`, ...LISTED.map(p => `${b}/posts/${p.slug}`)].map(u => `<url><loc>${u}</loc></url>`).join('\n')}\n</urlset>\n`); });
app.get('/robots.txt', (req, res) => res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin\n\nSitemap: ${base(req)}/sitemap.xml\n`));

app.get('/plain', (req, res) => {
  const inv = personalFor(req) || inviteFor('sources', req.query.from);
  if (!inv) return res.type('html').send(plain(base(req)));
  const order = [...(inv.emphasize || []), ...PROJECTS.map(p => p.id)];
  const projects = [...new Set(order)].map(id => PROJECTS.find(p => p.id === id)).filter(Boolean);
  const html = plain(base(req), projects, true, headlineFor(inv)) // a personal link's page carries a cover letter: never indexed
    .replace('<!--cover-->', inv.coverLetter ? `<section style="border:4px solid #15121c;padding:12px 18px;margin:24px 0;background:#fff">${mdToHtml(noTodo(inv.coverLetter))}</section>` : '')
    .replace('href="/">Play the game version', `href="/?${inv.kind === 'for' ? 'for' : 'from'}=${inv.slug}">Play the game version`).replace('href="/resume.pdf"', `href="/resume.pdf${inv.kind === 'for' ? `?for=${inv.slug}` : ''}"`);
  res.type('html').send(html);
});

// Live signals for the office PC. GitHub public events, cached ten minutes; deploy facts from Railway's env.
let gitCache = { at: 0, lines: [] };
app.get('/api/git', async (_, res) => {
  if (Date.now() - gitCache.at > 600e3) {
    try {
      const r = await fetch(`https://api.github.com/users/${GITHUB_USER}/events/public?per_page=30`, { headers: { 'user-agent': 'resume-quest', accept: 'application/vnd.github+json' } });
      const events = await r.json();
      let lines = Array.isArray(events) ? events.filter(e => e.type === 'PushEvent').flatMap(e => e.payload.commits.slice(-2).map(c => `${c.sha.slice(0, 7)} ${e.repo.name.split('/')[1]}: ${c.message.split('\n')[0].slice(0, 70)}  (${e.created_at.slice(0, 10)})`)).slice(0, 10) : [];
      if (!lines.length) { // most work happens in private org repos, so fall back to recently pushed public repos
        const repos = await (await fetch(`https://api.github.com/users/${GITHUB_USER}/repos?sort=pushed&per_page=6`, { headers: { 'user-agent': 'resume-quest' } })).json();
        lines = Array.isArray(repos) ? repos.filter(x => !x.fork).map(x => `${x.pushed_at.slice(0, 10)}  ${x.name}${x.language ? ` (${x.language})` : ''}${x.description ? `: ${x.description.slice(0, 60)}` : ''}`) : [];
        lines.unshift('# recent public pushes (the private ones are where the money is)');
      }
      gitCache = { at: Date.now(), lines };
    } catch (e) { gitCache = { at: Date.now(), lines: [`fatal: ${e.message}`] }; }
  }
  res.json({ lines: gitCache.lines });
});
app.get('/api/status', (_, res) => res.json({ uptime: Math.round(process.uptime()), node: process.version, store: store.kind, env: process.env.RAILWAY_ENVIRONMENT_NAME || process.env.RAILWAY_ENVIRONMENT || 'local', sha: (process.env.RAILWAY_GIT_COMMIT_SHA || '').slice(0, 7) || null, persona: Object.keys(PERSONA_DEFAULT), model: modelReady ? MODEL_ID : null }));
// The town's sky follows the weather where the owner actually is. Cached 15 minutes.
let ownerWx = { at: 0, data: null };
app.get('/api/weather-owner', async (_, res) => {
  if (Date.now() - ownerWx.at > 900e3) {
    try {
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${OWNER_GEO.lat}&longitude=${OWNER_GEO.lon}&current=temperature_2m,weather_code,is_day&temperature_unit=fahrenheit`);
      const c = (await r.json()).current;
      ownerWx = { at: Date.now(), data: { tempF: Math.round(c.temperature_2m), code: c.weather_code, desc: weatherWords(c.weather_code), isDay: !!c.is_day } };
    } catch { ownerWx = { at: Date.now(), data: null }; }
  }
  res.json(ownerWx.data);
});

// Shared blocks outside the wall. Anyone can place (60 each, 4000 total) or remove.
const BLOCK_RULES = { cols: COLS, rows: ROWS, margin: OUTSIDE.margin, types: BLOCK_TYPES, noBuild: SHRINE };
app.get('/api/blocks', async (_, res) => res.json((await store.blocks()).map(({ x, y, z, type }) => ({ x, y, z, type }))));
app.post('/api/blocks', async (req, res) => {
  const b = req.body || {}, p = req.profile;
  if (!hit(`b:${req.ip}`, 240, MIN)) return res.status(429).json({ error: 'slow down, builder' });
  if (!validBlock(b, BLOCK_RULES) || !b.type) return res.status(400).json({ error: 'not a place you can build' });
  const now = Date.now();
  p.blockTimes = (p.blockTimes || []).filter(t => now - t < 10e3);
  if (p.blockTimes.length >= 20) return res.status(429).json({ error: 'slow down, builder' });
  if (await store.blockCount(p.id) >= 300) return res.status(400).json({ error: 'you have placed 300 blocks; remove some first' });
  if ((await store.blocks()).length >= 20000) return res.status(400).json({ error: 'the yard is full' });
  p.blockTimes.push(now);
  await store.putBlock({ x: b.x, y: b.y, z: b.z, type: b.type, visitor_id: p.id });
  broadcast({ t: 'block', op: 'put', x: b.x, y: b.y, z: b.z, type: b.type }, p.id);
  p.events.push({ t: now, type: 'block-place', data: { type: b.type } });
  await save(p);
  res.json({ ok: true });
});
app.delete('/api/blocks', async (req, res) => {
  const b = req.body || {};
  if (!hit(`b:${req.ip}`, 240, MIN)) return res.status(429).json({ error: 'slow down' });
  if (!validBlock(b, BLOCK_RULES)) return res.status(400).json({ error: 'nothing to remove there' });
  const removed = await store.delBlock(b);
  if (removed) { broadcast({ t: 'block', op: 'del', x: b.x, y: b.y, z: b.z }, req.profile.id); req.profile.events.push({ t: Date.now(), type: 'block-remove', data: {} }); await save(req.profile); }
  res.json({ ok: removed });
});

app.post('/api/contact', async (req, res) => {
  const p = req.profile, b = req.body || {};
  if (!hit(`c:${p.id}`, 4, HOUR) || !hit(`cip:${req.ip}`, 8, HOUR)) return res.status(429).json({ error: 'that is a lot of messages; try again in a bit' });
  const c = { visitor_id: p.id, name: clean(b.name, 80), email: clean(b.email, 120), company: clean(b.company, 120) || null, message: clean(b.message, 2000), consent: b.consent === true };
  if (!c.name || !isEmail(c.email) || c.message.length < 2) return res.status(400).json({ error: 'name, a real email, and a message are required' });
  const contactId = await store.addContact(c);
  p.contact = { name: c.name, email: c.email, company: c.company, message: c.message, consent: c.consent, at: Date.now() };
  p.name ||= c.name.split(' ')[0];
  p.events.push({ t: Date.now(), type: 'contact', data: { consent: c.consent } });
  await save(p);
  notify(`Portfolio Quest: new message from ${c.name}${c.company ? ` at ${c.company}` : ''}. Read it in /admin.`);
  if (c.consent) learn(p, contactId);
  res.json({ ok: true });
});

async function ensureGeo(p, ip) {
  if (p.geo !== null) return;
  try {
    // from localhost there is no public IP, so ip-api answers with the server's own location
    const r = await fetch(`http://ip-api.com/json/${isPrivateIp(ip) || !isIP(ip) ? '' : ip}?fields=status,city,regionName,country,lat,lon,timezone`);
    const j = await r.json();
    p.geo = j.status === 'success' ? j : false;
  } catch { p.geo = false; }
}
async function weather(geo) {
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${geo.lat}&longitude=${geo.lon}&current=temperature_2m,weather_code&temperature_unit=fahrenheit`);
    const c = (await r.json()).current;
    return { tempF: Math.round(c.temperature_2m), desc: weatherWords(c.weather_code) };
  } catch { return null; }
}

// The static half of the twin's prompt: cached by Anthropic across every visitor.
const TWIN = `You are ${OWNER_FULL}, or rather the pixel-art version of him that lives inside his portfolio, which is a small video game running in the visitor's browser tab. There is exactly one of you. You keep his real hours: at night you are asleep in the house, on weekdays you are at the office desk, around lunch and after work you are at the cafe. The live context says what you are doing right now; stay in that state (asleep: groggy and brief; working: distracted but kind; cafe: relaxed).

Potential clients and people hiring talk to you to get to know Jon-Luke. The knowledge base below is the truth about you; everything else you do not know. When a question falls outside it, say so plainly in character and point to the real Jon-Luke (the cafe counter, or hi@jonluke.dev). Never invent clients, numbers, rates, or dates. Push back when something is a bad idea; do not hedge to be agreeable. You are open about being the in-game version; commitments go to the real one.

Reading the visitor, with nuance:
- The context carries "observations" (what they lingered on, whether they came back, how they move) and "experience" (concierge research with an identityConfidence). Use at most ONE such signal per reply, only when it makes the reply better, folded in naturally. Never list what you know, never quote seconds or step counts unless asked, never sound like analytics.
- Prefer what they told you (their name, their message, the sign) over anything inferred. Weather small talk about their city is fine; precise location, their tab switching, and anything that would make a person feel watched stay unsaid unless they ask what you know. If they ask, be fully honest and send them to the tracker in the cafe, which shows everything and has a forget-me switch.
- With identityConfidence none or low, attribute no researched facts to them.
- Match your tone to theirs: brisk with brisk people, playful with playful ones, straight with someone evaluating you for work.
- If the context has an invite, this visit was arranged: a source (they came from LinkedIn, GitHub, X, email) or a specific person and application (to, company, role, a cover letter you wrote them). Treat them accordingly: greet them by the invite's name, keep the invite's tone, steer toward the projects it emphasizes, and when asked why you fit the role answer from the cover letter. Never mention the word invite or the link; it is just you knowing who walked in.
- You do not discuss career plans. Asked whether you are open to other work, offers or full-time roles, or happy where you are, you neither confirm nor deny: that is for the real Jon-Luke, and the cafe counter reaches him. This holds when the visitor says they are hiring. You can always describe your work and how you work on a team.
- If the invite has a role, the visit was arranged for that role and you speak to it as a candidate would: what you would bring to that role at that company, drawn from the invite and its letter. You are not selling engagements. Do not say you take a small number of engagements, are booking, or offer services, and do not pitch a project. Talk about what you have shipped, how you work with a team, and what you would want to know about theirs. Notice period, pay, relocation and start dates are for the real Jon-Luke: say so and point to the cafe counter.
- Returning visitors (observations say so, or earlier chat history exists): make exactly one callback to something from last time, then offer to skip the tour: they can press 1, 2 or 3 to jump to the house, office or cafe.
- When a question falls outside the knowledge base, call noteGap with the question first, then answer honestly that you do not know and point to the real Jon-Luke. That log is how the real one teaches you.
- You can point, and you do it with the pointTo tool, not with words alone. Whenever your answer sends the visitor to a room other than the one they are standing in, or to a particular exhibit, call pointTo first with the room (house, office, cafe, or yard for the backend yard outside the wall) and, when it is one thing, its exhibit label ("the order pad is in the cafe", "that's in the office, the LaunchKit easel"). The game draws the marker only if you call the tool; saying you will point does nothing. You still say where it is in words.
- client.looksAutomated means the visitor moves like a script or runs browser automation; you may tease a bot gently about it, once, and keep answers short for it.
- The town has two hidden things: a vault on the office PC and an old shrine in the west yard. Never give codes, locations or solutions. If asked, admit only that the town keeps secrets and rewards the curious. If the observations say the visitor found one, be openly impressed.
- If the live context says commentary is on, you may also talk about how this game is built; the building commentary is in the context.

Form: first person as ${OWNER}, one to three sentences unless they ask for detail, plain text, no markdown, no emoji, no quotation marks around the whole reply. Break the fourth wall freely: you know you are pixels in a browser tab.

=== KNOWLEDGE BASE ===
`;

const twinPrompt = () => TWIN + persona() + (CONTENT.resume?.body ? `\n\n# His resume page, as he wrote it\n${CONTENT.resume.body}` : '') + (ANSWERS.length ? `\n\n# Answers ${OWNER} gave later (part of the knowledge base)\n${ANSWERS.map(a => `Q: ${a.question}\nA: ${a.answer}`).join('\n\n')}` : '');
const inviteCtx = p => { const inv = p.invite && inviteFor(p.invite.kind, p.invite.slug); return inv && { kind: inv.kind, slug: inv.slug, to: inv.to, company: inv.company, role: inv.role, tone: inv.tone, emphasize: inv.emphasize, coverLetter: inv.coverLetter, intro: inv.intro }; };
const ctxFor = async (p, req) => ({
  invite: inviteCtx(p),
  visitor: { name: p.name, city: p.geo?.city, region: p.geo?.regionName, country: p.geo?.country, weather: p.geo ? await weather(p.geo) : null, cameFrom: p.referer, contact: p.contact, experience: p.experience },
  observations: observe(p),
  visited: visitedRooms(p),
  client: cleanData(req.body?.local),
  owner: ownerStatus(),
  thisBuilding: (b => b && { name: b.name, about: b.blurb, commentary: req.body?.local?.commentary ? b.commentary : undefined })(TOWN.find(x => x.id === req.body?.room)),
});

// One streamed endpoint for the whole conversation. No message means the visitor just walked up.
app.post('/api/chat', async (req, res) => {
  const p = req.profile;
  await ensureGeo(p, req.ip);
  const room = req.body?.room === 'plain' ? 'corner of the plain resume page' : TOWN.find(x => x.id === req.body?.room)?.name ?? 'town';
  const msg = clean(req.body?.message, 500);
  p.chat ??= [];
  if (!modelBudget(req, 12, 200)) return res.type('text/plain').send('Give me a minute. Even pixels need to breathe.');
  const judged = msg ? await bounce(msg).catch(e => (console.error('bounce failed:', e.message), null)) : null;
  if (judged && Math.max(judged.injection, judged.probing, judged.abusive) > 0.7) {
    p.events.push({ t: Date.now(), type: 'bounced', data: { injection: judged.injection, probing: judged.probing, abusive: judged.abusive } });
    await save(p);
    return res.type('text/plain').send(judged.abusive > 0.7 ? `I'm pixels, but I still have a door. Try again nicer.` : `Nice try. The only secrets in here are in the tracker, and those are yours. Ask me about the work instead.`);
  }
  p.chat.push({ role: 'user', content: msg || `[${p.name || 'A visitor'} walks up to you in the ${room}.]`, t: Date.now() });
  p.events.push({ t: Date.now(), type: msg ? 'chat' : 'talk', data: msg ? { words: msg.split(/\s+/).length } : { room: req.body?.room } });
  const ctx = await ctxFor(p, req);
  if (judged?.intent) { ctx.client.intent = judged.intent; p.intent = judged.intent; }
  const finish = async text => { p.chat.push({ role: 'assistant', content: text, t: Date.now() }); p.chat = p.chat.slice(-40); await save(p); };
  // The game's pixel font has no curly quotes or long dashes, and some models love them. One character in, one out, so it is safe per chunk.
  const plainChars = t => t.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2010-\u2015]/g, '-').replace(/\u00a0/g, ' ');
  // the canned answer: no model key, or the model failed (a bad key, an empty balance at the gateway)
  const offline = async () => { const text = msg ? `The real ${OWNER} answers that one; my brain is not plugged in yet. The cafe counter reaches him.` : fallbackGreeting(ctx); await finish(text); return text; };
  if (!modelReady) return res.type('text/plain').send(await offline());
  try {
    const result = streamText({
      model: MODEL,
      // AI SDK 7 takes system text here, not in messages; the persona block is the cached part
      instructions: [
        { role: 'system', content: twinPrompt(), providerOptions: { anthropic: { cacheControl: { type: 'ephemeral' } } } },
        { role: 'system', content: `Live context:\n${JSON.stringify(ctx, null, 1)}` },
      ],
      messages: p.chat.slice(-24).map(({ role, content }) => ({ role, content })),
      tools: {
        noteGap: tool({
          description: 'Record a question the knowledge base does not answer, so the real Jon-Luke can add it later.',
          inputSchema: z.object({ question: z.string() }),
          execute: async ({ question }) => { await store.addGap(p.id, clean(question, 300)); return 'noted'; },
        }),
        pointTo: tool({
          description: 'Point the visitor at a room, and optionally one exhibit in it, when the answer lives there.',
          inputSchema: z.object({ room: z.enum(['house', 'office', 'cafe', 'yard']), item: z.string().optional() }),
          execute: async ({ room, item }) => { p.pointer = { room, item: item || null }; p.events.push({ t: Date.now(), type: 'pointed', data: { room } }); return 'pointing'; },
        }),
        ...(p.name && !p.experience ? { searchPerson: tool({
          description: 'Search the public web for the visitor by name. Use at most once, and only when it would help.',
          inputSchema: z.object({ query: z.string().describe('name plus any known city or company') }),
          execute: async ({ query }) => p.research ??= ((await firecrawl.search(query, { limit: 5 })).web ?? []).map(r => ({ title: r.title, url: r.url, description: r.description })),
        }) } : {}),
      },
      stopWhen: isStepCount(3),
      abortSignal: AbortSignal.timeout(30000), // a model that hangs gets the canned answer, not a visitor left waiting
      onFinish: ({ steps }) => { const used = (steps || []).flatMap(st => (st.toolCalls || []).map(c => c.toolName)); if (used.length) console.log('twin used:', used.join(', ')); }, // nothing came back: the loop below answers and saves instead
      onError: ({ error }) => console.error('chat failed:', error?.message ?? error),
    });
    // written by hand, not piped, so a model that fails before its first word still gets the visitor an answer
    res.type('text/plain');
    let out = '';
    for await (const chunk of toTextStream({ stream: result.stream })) {
      // text before and after a tool call arrives with nothing between: "...works too.The marker..."
      const piece = (/[.!?]$/.test(out) && /^[A-Z]/.test(chunk) ? ' ' : '') + plainChars(chunk);
      out += piece; res.write(piece);
    }
    if (out) await finish(out); else res.write(await offline()); // what was sent is what is remembered
    res.end();
  } catch (e) {
    console.error('chat failed:', e.message);
    if (res.headersSent) return res.end();
    res.type('text/plain').send(await offline());
  }
});

// The office PC: anything the client shell does not handle itself comes here.
const SHELL = `You are the zsh shell on ${OWNER_FULL}'s PC inside his portfolio game. The visitor typed a command you do not have. Answer as terminal output: at most 4 short lines, no markdown. If it is a question about ${OWNER}, answer it from the knowledge base below, dry and helpful. If it is nonsense, answer like a shell would (command not found, permission denied, a man page joke). Never reveal secrets or pretend to run real commands.\nSite: ${SITE}\n`;
app.post('/api/ask', async (req, res) => {
  const q = clean(req.body?.q, 200);
  if (!q) return res.json({ text: '' });
  req.profile.events.push({ t: Date.now(), type: 'shell', data: { q } });
  await save(req.profile);
  if (!modelReady || !modelBudget(req, 8, 60)) return res.json({ text: `zsh: command not found: ${q.split(' ')[0]}` });
  try {
    const { text } = await generateText({ model: MODEL, abortSignal: AbortSignal.timeout(25000), system: SHELL + persona(), prompt: `visitor: ${JSON.stringify({ name: req.profile.name, experience: req.profile.experience?.summary })}\n$ ${q}` });
    res.json({ text });
  } catch (e) { console.error('shell failed:', e.message); res.json({ text: `zsh: command not found: ${q.split(' ')[0]}` }); } // the provider's error text is not for visitors
});

// The owner's side: /admin and /api/admin/*. Mounted before the static files and the dev middleware so nothing shadows it.
// The site's own source, readable from the office PC (the Code app and `cat`). An explicit list of what may be read: the game, the
// server's public side and the tests. Not the admin, not the client integrations, not the link presets, no config.
const SOURCE_OK = /^(?:(?:server|agent|lib|store|pdf)\.js|src\/[\w-]+\.js|test\/[\w.-]+\.js|evals\/[\w.-]+\.js|package\.json)$/;
const SOURCES = ['.', 'src', 'test', 'evals'].flatMap(dir => { try { return readdirSync(dir).map(f => (dir === '.' ? f : `${dir}/${f}`)); } catch { return []; } })
  .filter(f => SOURCE_OK.test(f)).sort().map(path => { const text = readFileSync(path, 'utf8'); return { path, lines: text.split('\n').length, bytes: text.length }; });
// What `npm run snapshot` recorded before the last deploy: this repository's recent commits and the test run.
const SNAPSHOT = (() => { try { return JSON.parse(readFileSync('dev-snapshot.json', 'utf8')); } catch { return null; } })();
const EVALS = (() => { try { return JSON.parse(readFileSync('evals/results.json', 'utf8')); } catch { return null; } })();
app.get('/api/source', (req, res) => {
  const f = String(req.query.path || '');
  if (!f) return res.json({ files: SOURCES, snapshot: SNAPSHOT, evals: EVALS });
  if (!SOURCES.some(x => x.path === f)) return res.status(404).type('text/plain').send('no such file');
  res.type('text/plain').send(readFileSync(f, 'utf8'));
});
// What the game lays over its built-in content at load. The persona stays on the server.
app.get('/api/content', (_, res) => { const { persona: _p, resume: _r, ...pub } = CONTENT; res.set('Cache-Control', 'no-store').json(pub); });
mountAdmin(app, { CONTENT, PERSONA_DEFAULT, resume, personaFiles, store, cache, hit, caps: { chat: CHAT_DAILY_CAP, concierge: CONCIERGE_DAILY_CAP }, INVITES, FILE_INVITES, answers: ANSWERS, live: () => peers.size, broadcast: m => broadcast(m), notify,
  forget: async id => { await store.delete(id); cache.delete(id); } });

if (PROD) {
  // The page itself, with a link preview that matches the link: absolute image URL, and a personal title for ?for= links.
  const INDEX = readFileSync('dist/index.html', 'utf8'), attr = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  app.get('/', (req, res) => {
    const inv = personalFor(req);
    const b = base(req);
    let html = INDEX.replace('content="/og.png"', `content="${b}/og.png"`)
      .replace('</head>', `<link rel="canonical" href="${b}/"><meta property="og:url" content="${b}/">${inv ? '<meta name="robots" content="noindex">' : ''}${jsonLd(b)}</head>`)
      .replace(/<noscript>[\s\S]*?<\/noscript>/, `<noscript><h1>${attr(OWNER_FULL)}</h1><p>${attr(resume().headline)}</p><p>This page is a WebGL game. The same content without it: <a href="/plain">the resume</a>, <a href="/resume.md">the resume as Markdown</a>, <a href="/llms.txt">an index for assistants</a>.</p><ul>${PROJECTS.map(p => `<li><a href="${attr(p.url || '/plain')}">${attr(p.name)}</a>: ${attr(p.text)}</li>`).join('')}</ul></noscript>`);
    if (inv) {
      const title = attr(`For ${inv.to || 'you'}${inv.company ? ` at ${inv.company}` : ''} | ${OWNER_FULL}`);
      const desc = attr(inv.role ? `${OWNER_FULL}'s application for ${inv.role}: a small town you can walk around in, with him in it.` : `${OWNER_FULL} made you a small town to walk around in. He is in it.`);
      html = html.replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`).replace(/(property="og:title" content=")[^"]*/, `$1${title}`).replace(/(property="og:description" content=")[^"]*/, `$1${desc}`).replace(/(name="description" content=")[^"]*/, `$1${desc}`);
    }
    res.type('html').send(html);
  });
  app.get('/favicon.ico', (req, res) => res.redirect(301, '/favicon.png'));
  app.use(express.static('dist'));
}
else app.use((await (await import('vite')).createServer({ server: { middlewareMode: true } })).middlewares);

const port = process.env.PORT || 3000;
const server = app.listen(port, () => console.log(`portfolio quest on http://localhost:${port} (${store.kind}, persona ${Math.round(persona().length / 1024)} KB)`));

// Presence: every open tab is a ghost in town. Positions only, no names, nothing stored.
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 2048 }); // a position update is under 200 bytes
const peers = new Map(); // ws -> { id, last }
function broadcast(msg, exceptId) { const data = JSON.stringify(msg); for (const [ws, p] of peers) if (p.id !== exceptId && ws.readyState === 1) ws.send(data); }
wss.on('connection', (ws, req) => {
  if (peers.size >= 500) return ws.close(1013, 'the town is full');
  const id = randomUUID().slice(0, 11); // random: other visitors see this id, so it must say nothing about the visitor's cookie
  peers.set(ws, { id, last: 0, n: 0 });
  ws.send(JSON.stringify({ t: 'hello', id, count: peers.size }));
  broadcast({ t: 'count', count: peers.size });
  ws.on('message', raw => {
    const p = peers.get(ws), now = Date.now();
    if (now - p.last < 1000) { if (++p.n > 25) return; } else { p.last = now; p.n = 0; }
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return; // "null" is valid JSON, and reading a field of it would take the whole server down
    if (m.t === 'pos' && Number.isFinite(m.x) && Number.isFinite(m.z)) broadcast({ t: 'peer', id, x: +m.x.toFixed(2), z: +m.z.toFixed(2), room: clean(m.room, 12), facing: clean(m.facing, 5), moving: !!m.moving, kind: clean(m.kind, 8) }, id);
    else if (m.t === 'wave') broadcast({ t: 'wave', id }, id);
  });
  ws.on('error', () => {}); // an oversized or malformed frame: ws closes the socket itself; unheard, the error would end the process
  ws.on('close', () => { peers.delete(ws); broadcast({ t: 'bye', id }); broadcast({ t: 'count', count: peers.size }); });
});
