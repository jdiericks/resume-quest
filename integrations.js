import { createHmac, randomUUID } from 'node:crypto';

// The owner's other apps, for the Clients tab in /admin. Server to server only; nothing here reaches a visitor.
//   Goodform CMS: its REST API with a bearer key (GOODFORM_CMS_URL, GOODFORM_CMS_API_KEY). Sites are the clients.
//   Goodform Dispatch: no outside read API; a ticket can be filed through its intake with a token signed by the
//   shared hand-off secret (DISPATCH_URL, DISPATCH_HANDOFF_SECRET), the same way the CMS's "Send to Dispatch" does.
const trim = v => (v || '').replace(/\/+$/, '');
const cfg = () => ({ cms: trim(process.env.GOODFORM_CMS_URL), key: process.env.GOODFORM_CMS_API_KEY, admin: trim(process.env.GOODFORM_CMS_ADMIN_URL), dispatch: trim(process.env.DISPATCH_URL), secret: process.env.DISPATCH_HANDOFF_SECRET || '' });
export const integrationStatus = () => { const c = cfg(); return { cms: !!(c.cms && c.key), dispatch: !!(c.dispatch && c.secret.length >= 32) }; };
const SITE = /^[a-z0-9][a-z0-9-]{0,62}$/;
const need = slug => { if (!SITE.test(slug || '')) throw Object.assign(new Error('not a site slug'), { status: 400 }); return slug; };

async function cms(path, body) {
  const c = cfg();
  if (!c.cms || !c.key) throw Object.assign(new Error('the CMS is not connected: set GOODFORM_CMS_URL and GOODFORM_CMS_API_KEY'), { status: 503 });
  const r = await fetch(c.cms + path, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${c.key}`, 'content-type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(10000) });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(`CMS ${r.status}: ${j?.error || j?.message || r.statusText}`), { status: 502 });
  return j;
}
const op = (name, input) => cms(`/v1/ops/${name}`, input);

let listCache = { at: 0, data: null };
export async function clients() {
  const s = integrationStatus(), c = cfg();
  if (!s.cms) return { ...s, adminUrl: c.admin || null, sites: [] };
  if (Date.now() - listCache.at > 60e3) listCache = { at: Date.now(), data: await cms('/v1/sites') };
  return { ...s, adminUrl: c.admin || null, sites: listCache.data.map(x => ({ slug: x.slug, name: x.name, brand: x.brand, blueprint: x.blueprintKey, domains: x.domains || [], repo: x.githubRepo || null, live: !!x.liveBatchId, timezone: x.timezone, createdAt: x.createdAt })) };
}
// One client. Each part fails on its own, because keys differ: Dispatch's agent key may read pages and the accessibility scan
// but not the account, threads or publishes; an owner key reads all of it. `refused` names what this key may not see.
export async function client(slug) {
  need(slug);
  const names = ['site', 'account', 'threads', 'publishes', 'pages', 'accessibility'];
  const parts = await Promise.allSettled([op('get_site', { site: slug }), op('account_status', { site: slug }), op('list_threads', { site: slug }), cms(`/v1/sites/${slug}/publish`),
    op('list_pages', { site: slug }).then(ps => ps.map(({ path, title, status }) => ({ path, title, status }))), op('accessibility_report', { site: slug }).then(r => r.scan && { at: r.scan.finishedAt, pages: r.scan.pagesScanned, findings: Array.isArray(r.scan.findings) ? r.scan.findings.length : null })]);
  const out = { slug, errors: {}, refused: [] };
  parts.forEach((p, i) => { if (p.status === 'fulfilled') out[names[i]] = Array.isArray(p.value) ? p.value.slice(0, names[i] === 'pages' ? 60 : 12) : p.value; else if (/^CMS 403/.test(p.reason.message)) out.refused.push(names[i]); else out.errors[names[i]] = p.reason.message; });
  if (!out.site) { out.site = (await clients()).sites.find(x => x.slug === slug); out.refused = out.refused.filter(n => n !== 'site'); } // the list already has the basics
  return out;
}
export const messageClient = (slug, subject, body) => op('create_thread', { site: need(slug), subject, body });

// Same token format as the CMS's packages/core/src/handoff.ts: base64url(JSON with exp) + "." + HMAC-SHA256 of that.
export async function dispatchTicket({ site, title, body, kind = 'auto', by, link }) {
  const c = cfg();
  if (!integrationStatus().dispatch) throw Object.assign(new Error('Dispatch is not connected: set DISPATCH_URL and DISPATCH_HANDOFF_SECRET'), { status: 503 });
  const payload = Buffer.from(JSON.stringify({ purpose: 'dispatch-ticket', site: need(site), threadId: randomUUID(), kind, title, body, link, by, exp: Math.floor(Date.now() / 1000) + 60 })).toString('base64url');
  const token = `${payload}.${createHmac('sha256', c.secret).update(payload).digest('base64url')}`;
  const r = await fetch(`${c.dispatch}/api/tickets`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }), signal: AbortSignal.timeout(10000) });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(`Dispatch ${r.status}: ${j?.error || r.statusText}`), { status: 502 });
  return j;
}
