// Pure helpers shared by server.js, agent.js and the tests.
const WMO = [[0, 'clear skies'], [3, 'some clouds'], [48, 'fog'], [57, 'drizzle'], [67, 'rain'], [77, 'snow'], [82, 'showers'], [86, 'snow showers'], [99, 'a thunderstorm']];
export const weatherWords = code => WMO.find(([max]) => code <= max)?.[1] ?? 'weather I have no word for';

export const clean = (s, n = 80) => String(s ?? '').slice(0, n);
export const cleanData = d => typeof d === 'object' && d ? Object.fromEntries(Object.entries(d).slice(0, 8).map(([k, v]) => [clean(k), typeof v === 'number' ? v : clean(v)])) : {};
export const isEmail = s => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s || '');

export const isPrivateIp = ip => /^(::1|::ffff:127\.|::ffff:10\.|::ffff:192\.168\.|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|f[cd])/.test(ip || '');

export const visitedRooms = p => [...new Set(p.events.filter(e => e.type === 'enter').map(e => e.data.room))];

// Used when there is no model key, or the model call fails.
export function fallbackGreeting({ visitor: v, visited, thisBuilding, owner }) {
  return [
    v.name ? `Hey ${v.name}!` : 'Hey, stranger!',
    owner?.state === 'sleep' && `It is ${owner.clock} here, so technically you woke me up.`,
    v.city && `How's the weather over in ${v.city}?`,
    v.weather && `My sensors say ${v.weather.tempF}°F and ${v.weather.desc}.`,
    visited.length > 1 && `That's ${visited.length} buildings you've snooped through now.`,
    thisBuilding && `This one is ${thisBuilding.about}`,
  ].filter(Boolean).join(' ');
}

// Human-readable signals derived from raw events. The twin may use at most one per reply.
export function observe(p) {
  const ev = p.events, now = Date.now(), o = [];
  const starts = ev.filter(e => e.type === 'start');
  if (starts.length > 1) o.push(`returning visitor: visit number ${starts.length}, first came ${Math.max(1, Math.round((now - starts[0].t) / 864e5))} day(s) ago`);
  const dwell = {};
  for (const r of ev.filter(e => e.type === 'read')) dwell[r.data.item] = (dwell[r.data.item] || 0) + (+r.data.seconds || 0);
  const top = Object.entries(dwell).sort((a, b) => b[1] - a[1])[0];
  if (top && top[1] >= 8) o.push(`lingered on "${top[0]}" longer than anything else`);
  const skimmed = ev.filter(e => e.type === 'read' && +e.data.seconds < 2).length;
  if (skimmed >= 3) o.push('skims exhibits quickly, closes most within two seconds');
  const rooms = {};
  for (const e of ev.filter(e => e.type === 'exit')) rooms[e.data.room] = (rooms[e.data.room] || 0) + (+e.data.seconds || 0);
  const fav = Object.entries(rooms).sort((a, b) => b[1] - a[1])[0];
  if (fav && fav[1] >= 30 && Object.keys(rooms).length > 1) o.push(`spent most time in the ${fav[0]}`);
  if (ev.some(e => e.type === 'form-open') && !p.contact) o.push('opened the order pad but did not send anything');
  const shell = ev.filter(e => e.type === 'shell').length;
  if (shell >= 3) o.push(`curious about the PC, ran ${shell} shell commands`);
  if (ev.filter(e => e.type === 'focus').length >= 2) o.push('keeps switching tabs away and back');
  if (ev.some(e => e.type === 'idle')) o.push('went idle at least once');
  if (ev.some(e => e.type === 'wall-break')) o.push('broke through the wall and went outside');
  if (ev.some(e => e.type === 'egg-terminal')) o.push('cracked the hidden vault code on the office PC');
  if (ev.some(e => e.type === 'egg-shrine')) o.push('solved the hidden shrine in the west yard');
  const placed = ev.filter(e => e.type === 'block-place').length;
  if (placed >= 5) o.push(`built something outside the wall (${placed} blocks)`);
  if (p.decisions?.visitorType && p.decisions.visitorType !== 'unknown') o.push(`Jev's typed guess: ${p.decisions.visitorType}`);
  return o;
}

// Just enough markdown for the persona files: headings, lists, bold, links, code, paragraphs.
export function mdToHtml(md) {
  const esc = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); // quotes too: a link's address lands inside an attribute
  const inline = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+|\/[^)\s]*)\)/g, '<a href="$2">$1</a>').replace(/(^|\s)(https:\/\/[^\s<]+)/g, '$1<a href="$2">$2</a>');
  const out = []; let list = null, para = [];
  const flush = () => { if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para = []; } };
  const endList = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const raw of md.split('\n')) {
    const line = raw.replace(/\s*\[TODO[^\]]*\]\s*/g, ' ').trimEnd();
    if (/^#{1,3} /.test(line)) { flush(); endList(); const n = line.match(/^#+/)[0].length; out.push(`<h${n + 1}>${inline(line.slice(n + 1))}</h${n + 1}>`); }
    else if (/^[-*] /.test(line)) { flush(); if (list !== 'ul') { endList(); list = 'ul'; out.push('<ul>'); } out.push(`<li>${inline(line.slice(2))}</li>`); }
    else if (/^\d+\. /.test(line)) { flush(); if (list !== 'ol') { endList(); list = 'ol'; out.push('<ol>'); } out.push(`<li>${inline(line.replace(/^\d+\. /, ''))}</li>`); }
    else if (!line.trim()) { flush(); endList(); }
    else if (/^\s+/.test(raw) && list) out[out.length - 1] = out[out.length - 1].replace(/<\/li>$/, ` ${inline(line.trim())}</li>`);
    else para.push(line.trim());
  }
  flush(); endList();
  return out.join('\n');
}

// A block request is valid when it is an integer cell outside the wall ring, inside the yard, and 0 to 12 high.
export function validBlock(b, { cols, rows, margin, types, noBuild }) {
  const n = v => Number.isInteger(v);
  if (!b || !n(b.x) || !n(b.y) || !n(b.z) || b.y < 0 || b.y > 12) return false;
  if (b.x < -margin || b.x >= cols + margin || b.z < -margin || b.z >= rows + margin) return false;
  if (noBuild && b.x >= noBuild.x0 - 1 && b.x <= noBuild.x1 + 1 && b.z >= noBuild.z0 - 1 && b.z <= noBuild.z1 + 1) return false;
  const outsideRing = b.x < -1 || b.x > cols || b.z < -1 || b.z > rows;
  return outsideRing && (b.type === undefined || types.includes(b.type));
}

// Sliding-window rate limiter. hit(key, max, windowMs) records a hit and returns true while the key is under max.
export function makeLimiter() {
  const hits = new Map();
  const hit = (key, max, windowMs, now = Date.now()) => {
    const recent = (hits.get(key) || []).filter(t => now - t < windowMs);
    const ok = recent.length < max;
    if (ok) recent.push(now);
    hits.set(key, recent);
    return ok;
  };
  hit.count = (key, windowMs, now = Date.now()) => (hits.get(key) || []).filter(t => now - t < windowMs).length;
  hit.sweep = (olderThanMs, now = Date.now()) => { for (const [k, a] of hits) if (!a.length || now - a[a.length - 1] > olderThanMs) hits.delete(k); };
  return hit;
}

// Content saved from /admin (the Content tab). Everything here is served to every visitor, so each field is typed, trimmed and
// capped, links are http(s) only and colours are #rrggbb. Returns the cleaned value, or throws an Error whose message says what is wrong.
const HEX = /^#[0-9a-f]{6}$/i, SLUGISH = /^[a-z0-9][a-z0-9-]{0,39}$/;
export const ITEM_KINDS = ['text', 'link', 'terminal', 'form', 'tracker', 'interview', 'mirror', 'record', 'book', 'bed', 'evals'];
const bad = msg => { throw Object.assign(new Error(msg), { status: 400 }); };
const txt = (v, n) => clean(v, n).trim();
const link = v => { const u = txt(v, 300); if (u && !/^https?:\/\/[^\s"'<>]+$/i.test(u)) bad(`"${u.slice(0, 40)}" is not an http(s) link`); return u || undefined; };
const num = (v, lo, hi, what) => { const n = Number(v); if (!Number.isFinite(n)) bad(`${what} must be a number`); return Math.round(Math.min(hi, Math.max(lo, n)) * 100) / 100; };
export function cleanProject(p) {
  const id = txt(p?.id, 40), name = txt(p?.name, 60);
  if (!SLUGISH.test(id)) bad('a project id is lowercase letters, digits and dashes');
  if (!name) bad('a project needs a name');
  const strip = p.strip && Object.fromEntries(['problem', 'build', 'result', 'role'].map(k => [k, txt(p.strip[k], 500)]));
  const shot = txt(p.shot, 300); if (shot && !/^\/shots\/[\w.-]+\.(jpg|jpeg|png|webp)$/i.test(shot) && !/^https:\/\/[^\s"'<>]+$/i.test(shot)) bad('a screenshot is a path like /shots/name.jpg or an https link');
  return { id, name, ...(p.featured ? { featured: true } : {}), ...(shot ? { shot } : {}), url: link(p.url), text: txt(p.text, 500), ...(strip && Object.values(strip).some(Boolean) ? { strip } : {}) };
}
/** area: the box an item may stand in, { x0, x1, z0, z1 } (a room's floor, or the town plus its yard). */
export function cleanItem(it, area) {
  const label = txt(it?.label, 40), kind = it.kind && it.kind !== 'text' ? txt(it.kind, 20) : undefined;
  if (!label) bad('an item needs a label');
  if (kind && !ITEM_KINDS.includes(kind)) bad(`"${kind}" is not something an item can do`);
  if (it.prop != null && it.prop !== '' && !SLUGISH.test(it.prop)) bad('that look is not a model name');
  if (it.color && !HEX.test(it.color)) bad('a colour is #rrggbb');
  return { label, ...(kind ? { kind } : {}), ...(it.prop ? { prop: it.prop } : {}), ...(it.booking ? { booking: true } : {}), x: num(it.x, area.x0, area.x1, 'x'), z: num(it.z, area.z0, area.z1, 'z'),
    ...(it.ry ? { ry: num(it.ry, -Math.PI, Math.PI, 'the turn') } : {}), ...(it.color ? { color: it.color.toLowerCase() } : {}), ...(txt(it.text, 1500) ? { text: txt(it.text, 1500) } : {}), ...(link(it.url) ? { url: link(it.url) } : {}) };
}
export function cleanContent(key, v, { rooms, yardArea, personaFiles }) {
  const list = (a, n, what) => { if (!Array.isArray(a) || a.length > n) bad(`${what}: a list of at most ${n}`); return a; };
  if (key === 'projects') { const ps = list(v, 24, 'projects').map(cleanProject); if (new Set(ps.map(p => p.id)).size !== ps.length) bad('two projects share an id'); return ps; }
  if (key === 'yard') return { items: list(v?.items, 40, 'items').map(it => cleanItem(it, yardArea)) };
  if (key.startsWith('room:') && rooms.includes(key.slice(5))) return { blurb: txt(v?.blurb, 300), items: list(v?.items, 24, 'items').map(it => cleanItem(it, { x0: -4.95, x1: 4.95, z0: -3.95, z1: 3.6 })) };
  if (key === 'site') return { bookingUrl: link(v?.bookingUrl) || '', testimonials: list(v?.testimonials || [], 30, 'testimonials').map(t => ({ quote: txt(t.quote, 500), who: txt(t.who, 80), project: txt(t.project, 80) })).filter(t => t.quote && t.who) };
  if (key === 'resume') return { headline: txt(v?.headline, 400), contact: txt(v?.contact, 300), body: clean(v?.body, 40000).trim() };
  if (key === 'persona') return Object.fromEntries(Object.entries(v || {}).filter(([f]) => personaFiles.includes(f)).map(([f, md]) => [f, clean(md, 20000)]));
  bad('no such piece of content');
}
