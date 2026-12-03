import express from 'express';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { clean, observe, visitedRooms, cleanContent, ITEM_KINDS } from './lib.js';
import { BUILDINGS, PROJECTS, OUTSIDE, TESTIMONIALS, BOOKING_URL, COLS, ROWS, SHRINE, applyContent } from './src/content.js';
import { clients, client, messageClient, dispatchTicket, integrationStatus } from './integrations.js';
import { MODEL_ID } from './agent.js';

// The owner's side of the site: /admin and /api/admin/*. No password lives here: like Dispatch, the Goodform CMS vouches for you.
// The CMS (apps/web/app/admin/resume/route.ts) sends a signed-in owner to /admin/auth?token=… with a token that lasts a minute;
// this app then keeps its own 12-hour signed cookie. Without RESUME_HANDOFF_SECRET (32+ characters) none of this exists (404).
const SECRET = process.env.RESUME_HANDOFF_SECRET || '', ON = SECRET.length >= 32, PROD = process.env.NODE_ENV === 'production';
const CMS = (process.env.GOODFORM_CMS_ADMIN_URL || '').replace(/\/+$/, '');
const mac = body => createHmac('sha256', SECRET).update(body).digest('base64url');
const safeEq = (a, b) => { const A = Buffer.from(String(a)), B = Buffer.from(String(b)); return A.length === B.length && timingSafeEqual(A, B); };
// The session cookie signs "adm.<exp>"; a hand-off token signs base64url JSON, which never starts that way, so one secret cannot be made to vouch for the other.
const sign = exp => mac(`adm.${exp}`);
const validToken = t => { const [exp, sig] = String(t || '').split('.'); return +exp > Date.now() && safeEq(sig || '', sign(exp)); };
const authed = req => ON && validToken(/(?:^|;\s*)adm=([\w.-]+)/.exec(req.headers.cookie || '')?.[1]);
/** The owner a CMS hand-off token vouches for, or null. Same format as @goodform/core's signToken; only an owner, only a token made for this app. */
export function ownerFromHandoff(token, now = Date.now()) {
  const [body, sig, extra] = String(token || '').split('.');
  if (!ON || !body || !sig || extra !== undefined || !safeEq(sig, mac(body))) return null;
  try { const p = JSON.parse(Buffer.from(body, 'base64url').toString()); return p && p.exp * 1000 > now && p.aud === 'resume-quest' && p.role === 'owner' && typeof p.sub === 'string' ? p : null; } catch { return null; }
}
const LOGIN = msg => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Portfolio Quest admin</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#15121c;color:#fbf7f2;font:15px system-ui}main{display:grid;gap:12px;width:min(340px,86vw)}a.b{font:inherit;padding:10px 12px;border:3px solid #ff4fa3;background:#ff4fa3;color:#15121c;font-weight:700;text-align:center;text-decoration:none}p{margin:0;color:#b9b2c8}p[role=alert]{color:#ff9ac0}</style>
<main><h1 style="margin:0;font-size:20px">Portfolio Quest admin</h1><p>This uses your CMS sign-in. It keeps no password of its own.</p>${msg ? `<p role="alert">${msg}</p>` : ''}
${CMS ? `<a class="b" href="${CMS}/admin/resume">Sign in with the CMS</a>` : '<p role="alert">Sign-in is not set up yet: GOODFORM_CMS_ADMIN_URL must be set on this service.</p>'}</main>`;

export function mountAdmin(app, { CONTENT, PERSONA_DEFAULT, resume, personaFiles, store, cache, hit, caps, INVITES, FILE_INVITES, answers, live, broadcast, notify, forget }) {
  const DAY = 86400e3, PAGE = readFileSync('admin.html', 'utf8');
  app.get('/admin', (req, res) => { if (!ON) return res.status(404).end(); res.set('Cache-Control', 'no-store').type('html').send(authed(req) ? PAGE : LOGIN(req.query.refused ? 'The CMS did not vouch for you, or the link ran out. This is for the owner. Try again.' : '')); });
  const used = new Set(); // a token signs you in once; it only lives a minute, so the list stays tiny
  app.get('/admin/auth', (req, res) => {
    if (!ON) return res.status(404).end();
    const token = String(req.query.token || ''), ok = hit(`adm:${req.ip}`, 10, 10 * 60e3) && !used.has(token) && ownerFromHandoff(token);
    if (ok) {
      used.add(token); setTimeout(() => used.delete(token), 90e3).unref();
      const exp = Date.now() + 12 * 3600e3;
      // Lax, not Strict: the browser arrives here from the CMS, and the next request must carry the cookie
      res.setHeader('Set-Cookie', `adm=${exp}.${sign(exp)}; Path=/; Max-Age=43200; HttpOnly; SameSite=Lax${PROD ? '; Secure' : ''}`);
    }
    // straight on to a clean address so the token does not stay in the address bar or the next request's referrer
    res.set({ 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' }).redirect(303, ok ? '/admin' : '/admin?refused=1');
  });
  app.post('/admin/logout', (_, res) => { res.setHeader('Set-Cookie', 'adm=; Path=/; Max-Age=0'); res.redirect(303, '/admin'); });

  const api = express.Router();
  api.use((req, res, next) => authed(req) ? next() : res.status(404).end());
  const everyone = async () => { const m = new Map((await store.visitors()).map(p => [p.id, p])); for (const p of cache.values()) if (p.events.length) m.set(p.id, p); return [...m.values()]; };
  const has = (p, t) => p.events.some(e => e.type === t);
  const row = p => ({ id: p.id, created: p.created, last: p.events.at(-1)?.t ?? p.created, name: p.name, city: p.geo?.city || null, country: p.geo?.country || null,
    type: p.intent || p.decisions?.visitorType || null, link: p.invite ? `${p.invite.kind === 'for' ? 'for' : 'from'}=${p.invite.slug}` : null, rooms: visitedRooms(p),
    events: p.events.length, turns: p.chat?.length ?? 0, wrote: !!p.contact, eggs: [has(p, 'egg-terminal') && 'vault', has(p, 'egg-shrine') && 'shrine'].filter(Boolean), bot: has(p, 'agent'), outside: has(p, 'wall-break') });

  api.get('/overview', async (_, res) => {
    const all = await everyone(), now = Date.now(), [contacts, gaps, blocks] = await Promise.all([store.contacts(), store.gaps(), store.blocks()]);
    const recent = all.flatMap(p => p.events.slice(-12).map(e => ({ t: e.t, id: p.id, who: p.name || p.geo?.city || p.id.slice(0, 6), type: e.type, data: e.data }))).sort((a, b) => b.t - a.t).slice(0, 60);
    const days = Array.from({ length: 14 }, (_, i) => { const start = new Date(now - (13 - i) * DAY).setHours(0, 0, 0, 0); return { day: new Date(start).toISOString().slice(5, 10), visitors: all.filter(p => p.created >= start && p.created < start + DAY).length }; });
    res.json({
      counts: { visitors: all.length, today: all.filter(p => now - p.created < DAY).length, week: all.filter(p => now - p.created < 7 * DAY).length, entered: all.filter(p => has(p, 'enter')).length,
        talked: all.filter(p => has(p, 'chat') || has(p, 'talk')).length, wrote: all.filter(p => p.contact).length, toured: all.filter(p => has(p, 'tour-start')).length, outside: all.filter(p => has(p, 'wall-break')).length,
        vault: all.filter(p => has(p, 'egg-terminal')).length, shrine: all.filter(p => has(p, 'egg-shrine')).length, bots: all.filter(p => has(p, 'agent')).length,
        live: live(), blocks: blocks.length, questions: gaps.length, newMessages: contacts.filter(c => (c.status || 'new') === 'new').length },
      caps: { chatToday: hit.count('all-chat', DAY), chatCap: caps.chat, conciergeToday: hit.count('all-learn', DAY), conciergeCap: caps.concierge },
      config: { model: !!(process.env.ANTHROPIC_API_KEY || process.env.AI_GATEWAY_API_KEY), modelId: MODEL_ID, via: process.env.ANTHROPIC_API_KEY ? 'Anthropic' : 'Vercel AI Gateway', firecrawl: !!process.env.FIRECRAWL_API_KEY, jev: !!process.env.TYPESAFE_AI_API_KEY, webhook: !!process.env.NOTIFY_WEBHOOK, store: store.kind, ...integrationStatus() },
      days, recent,
    });
  });
  api.get('/visitors', async (_, res) => res.json((await everyone()).map(row).sort((a, b) => b.last - a.last)));
  api.get('/visitors/:id', async (req, res) => {
    const p = cache.get(req.params.id) ?? await store.get(req.params.id);
    if (!p) return res.status(404).json({ error: 'no such visitor' });
    res.json({ ...row(p), ua: p.ua, referer: p.referer, geo: p.geo, contact: p.contact, decisions: p.decisions, experience: p.experience, dossier: p.dossier, research: p.research, observations: observe(p), timeline: p.events, chat: p.chat || [] });
  });
  api.delete('/visitors/:id', async (req, res) => { await forget(req.params.id); res.json({ ok: true }); });

  api.get('/messages', async (_, res) => res.json(await store.contacts()));
  api.post('/messages/:id', async (req, res) => {
    const status = ['new', 'replied', 'archived'].includes(req.body?.status) ? req.body.status : null;
    if (!status) return res.status(400).json({ error: 'status must be new, replied or archived' });
    await store.setContactStatus(+req.params.id, status); res.json({ ok: true });
  });

  // Content: what the game and the twin say, edited without a deploy. The files in this repository are the defaults; a saved key
  // lies over them (src/content.js applyContent), and deleting the key goes back to the file. Visitors get it on their next load.
  const yardArea = { x0: -OUTSIDE.margin, x1: COLS + OUTSIDE.margin, z0: -OUTSIDE.margin, z1: ROWS + OUTSIDE.margin };
  // every model file, plus the looks that are built in code and have no model yet (src/props.js)
  const LOOKS = [...new Set([...readdirSync('public/models/props').filter(f => f.endsWith('.glb') && !/^(building|tree|street)-/.test(f)).map(f => f.slice(0, -4)), 'bass', 'tv', 'manga', 'photo', 'gate', 'bluebox'])].sort();
  // every [TODO: ...] still in the content, with where to fix it: the owner's list of things only he can supply
  const todos = () => {
    const find = (text, where, view) => [...String(text || '').matchAll(/\[TODO:?\s*([^\]]*)\]/g)].map(m => ({ where, view, note: m[1].trim() }));
    return [...TESTIMONIALS.flatMap(t => find(t.quote, `Quotes, ${t.who}`, 'site')), ...find(resume().contact, 'Resume, contact line', 'resume'), ...find(resume().body, 'Resume', 'resume'), ...Object.entries(personaFiles()).flatMap(([f, md]) => find(md, `About you, ${f.replace('.md', '')}`, 'about')),
      ...PROJECTS.flatMap(p => [p.text, ...Object.values(p.strip || {})].flatMap(t => find(t, `Projects, ${p.name}`, 'projects'))),
      ...BUILDINGS.flatMap(b => b.items.flatMap(it => find(it.text, `Rooms and items, ${b.name}, ${it.label}`, 'places')))];
  };
  api.get('/content', (_, res) => res.json({
    todos: todos(),
    projects: PROJECTS, site: { bookingUrl: BOOKING_URL, testimonials: TESTIMONIALS },
    rooms: BUILDINGS.map(b => ({ id: b.id, name: b.name, blurb: b.blurb, items: b.items.filter(it => !it.project), fixed: b.items.filter(it => it.project).map(({ label, x, z }) => ({ label, x, z })), decor: (b.decor || []).map(({ model, x, z }) => ({ model, x, z })) })),
    yard: { items: OUTSIDE.items, area: yardArea, cols: COLS, rows: ROWS, shrine: SHRINE, buildings: BUILDINGS.map(({ name, x, z, w, d }) => ({ name, x, z, w, d })) },
    resume: resume(), persona: { ...PERSONA_DEFAULT, ...(CONTENT.persona || {}) }, saved: Object.keys(CONTENT), personaSaved: Object.keys(CONTENT.persona || {}), looks: LOOKS, kinds: ITEM_KINDS,
  }));
  api.put('/content/:key', async (req, res) => {
    try {
      let v = cleanContent(req.params.key, req.body, { rooms: BUILDINGS.map(b => b.id), yardArea, personaFiles: Object.keys(PERSONA_DEFAULT) });
      if (req.params.key === 'persona') v = { ...(CONTENT.persona || {}), ...v }; // one file at a time
      await store.putContent(req.params.key, v); CONTENT[req.params.key] = v; applyContent(CONTENT);
      res.json({ ok: true });
    } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
  });
  // Back to what the file says. persona takes ?file= to put one file back and keep the others.
  api.delete('/content/:key', async (req, res) => {
    const { key } = req.params, file = req.query.file;
    if (key === 'persona' && file && CONTENT.persona) { const { [file]: _gone, ...rest } = CONTENT.persona; if (Object.keys(rest).length) { await store.putContent(key, rest); CONTENT[key] = rest; return res.json({ ok: true }); } }
    await store.delContent(key); delete CONTENT[key]; applyContent(CONTENT);
    res.json({ ok: true });
  });

  // Links: invites.json entries are read-only here; anything saved from this page lives in the database and wins.
  const SLUG = /^[a-z0-9-]{1,40}$/, str = (v, n) => clean(v, n).trim() || undefined;
  api.get('/links', async (_, res) => {
    const all = await everyone();
    res.json(['for', 'sources'].flatMap(kind => Object.entries(INVITES[kind] || {}).map(([slug, data]) => {
      const opened = all.filter(p => p.events.some(e => e.type === 'invite' && e.data.slug === slug && e.data.kind === kind));
      return { kind, slug, data, fromFile: FILE_INVITES.has(`${kind}/${slug}`) && !data._db, opens: opened.length, last: Math.max(0, ...opened.map(p => p.events.findLast(e => e.type === 'invite').t)) || null,
        visitors: opened.map(p => ({ id: p.id, name: p.name, city: p.geo?.city, turns: p.chat?.length ?? 0, wrote: !!p.contact })) };
    })));
  });
  api.put('/links/:kind/:slug', async (req, res) => {
    const { kind, slug } = req.params, b = req.body || {};
    if (!['for', 'sources'].includes(kind) || !SLUG.test(slug)) return res.status(400).json({ error: 'slug: lowercase letters, digits and dashes' });
    const data = { _db: true, to: str(b.to, 60), company: str(b.company, 80), role: str(b.role, 100), tone: str(b.tone, 20), quest: ['hiring', 'client', 'curious'].includes(b.quest) ? b.quest : 'curious',
      spawn: ['house', 'office', 'cafe', 'street'].includes(b.spawn) ? b.spawn : 'street', emphasize: (Array.isArray(b.emphasize) ? b.emphasize : []).map(x => clean(x, 30)).slice(0, 6),
      intro: str(b.intro, 400), greeting: str(b.greeting, 600), coverLetter: str(b.coverLetter, 5000) };
    await store.putInvite(kind, slug, data); (INVITES[kind] ??= {})[slug] = data;
    res.json({ ok: true });
  });
  api.delete('/links/:kind/:slug', async (req, res) => {
    const { kind, slug } = req.params;
    if (!INVITES[kind]?.[slug]?._db) return res.status(400).json({ error: 'that link is defined in invites.json; edit the file' });
    await store.delInvite(kind, slug); delete INVITES[kind][slug];
    res.json({ ok: true });
  });

  // Questions the twin could not answer, and the answers the owner gives: those join his knowledge base at once.
  api.get('/questions', async (_, res) => res.json({ open: await store.gaps(), answered: answers }));
  api.post('/answers', async (req, res) => {
    const question = clean(req.body?.question, 300).trim(), answer = clean(req.body?.answer, 1500).trim();
    if (!question || !answer) return res.status(400).json({ error: 'question and answer are both needed' });
    await store.addAnswer(question, answer); if (req.body?.gapId) await store.delGap(+req.body.gapId);
    answers.splice(0, answers.length, ...await store.answers());
    res.json({ ok: true });
  });
  api.delete('/answers/:id', async (req, res) => { await store.delAnswer(+req.params.id); answers.splice(0, answers.length, ...await store.answers()); res.json({ ok: true }); });
  api.delete('/questions/:id', async (req, res) => { await store.delGap(+req.params.id); res.json({ ok: true }); });

  api.get('/blocks', async (_, res) => {
    const by = {}; for (const b of await store.blocks()) { const v = by[b.visitor_id] ??= { visitor: b.visitor_id, count: 0, types: {}, maxY: 0 }; v.count++; v.types[b.type] = (v.types[b.type] || 0) + 1; v.maxY = Math.max(v.maxY, b.y); }
    res.json(Object.values(by).sort((a, b) => b.count - a.count));
  });
  api.post('/blocks/delete', async (req, res) => {
    const b = req.body || {}, n = b.visitor_id ? await store.delBlocksBy(String(b.visitor_id)) : (await store.delBlock(b)) ? 1 : 0;
    broadcast({ t: 'reload-blocks' }); res.json({ removed: n });
  });
  // Clients: the Goodform CMS's sites, with a way to message one or file a Dispatch ticket for it.
  const upstream = fn => async (req, res) => { try { res.json(await fn(req)); } catch (e) { res.status(e.status || 502).json({ error: e.message }); } };
  api.get('/clients', upstream(() => clients()));
  api.get('/clients/:slug', upstream(req => client(req.params.slug)));
  api.post('/clients/:slug/message', upstream(req => {
    const subject = clean(req.body?.subject, 160).trim(), body = clean(req.body?.body, 4000).trim();
    if (!subject || !body) throw Object.assign(new Error('subject and message are both needed'), { status: 400 });
    return messageClient(req.params.slug, subject, body);
  }));
  api.post('/clients/:slug/ticket', upstream(req => {
    const title = clean(req.body?.title, 200).trim(), body = clean(req.body?.body, 5000).trim(), kind = ['auto', 'content', 'code', 'person'].includes(req.body?.kind) ? req.body.kind : 'auto';
    if (!title) throw Object.assign(new Error('a title is needed'), { status: 400 });
    return dispatchTicket({ site: req.params.slug, title, body, kind, by: 'Portfolio Quest admin', link: `${req.protocol}://${req.get('host')}/admin#clients` });
  }));
  api.post('/test-webhook', (_, res) => { notify('Portfolio Quest: test ping from the admin page.'); res.json({ ok: true, configured: !!process.env.NOTIFY_WEBHOOK }); });
  app.use('/api/admin', api);
}
