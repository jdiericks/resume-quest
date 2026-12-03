import pg from 'pg';

// Visitor profiles and contact messages. Postgres when DATABASE_URL is set (Railway), memory otherwise.
export async function openStore() {
  if (!process.env.DATABASE_URL) {
    const visitors = new Map(), contacts = [], gaps = [], blocks = new Map(), invites = new Map(), answers = [], content = {};
    let seq = 0;
    console.log('store: in memory (set DATABASE_URL for Postgres)');
    return {
      kind: 'memory',
      get: async id => visitors.get(id),
      save: async p => { visitors.set(p.id, p); },
      delete: async id => { visitors.delete(id); },
      addContact: async c => { contacts.unshift({ id: contacts.length + 1, created_at: new Date(), status: 'new', ...c }); return contacts[0].id; },
      setContactStatus: async (id, status) => { const c = contacts.find(x => x.id === id); if (c) c.status = status; },
      setEnrichment: async (id, e) => { const c = contacts.find(x => x.id === id); if (c) c.enrichment = e; },
      contacts: async () => contacts,
      addGap: async (visitor_id, question) => { gaps.unshift({ id: ++seq, visitor_id, question, created_at: new Date() }); },
      delGap: async id => { const i = gaps.findIndex(g => g.id === id); if (i >= 0) gaps.splice(i, 1); },
      invites: async () => [...invites.values()],
      putInvite: async (kind, slug, data) => { invites.set(`${kind}/${slug}`, { kind, slug, data }); },
      delInvite: async (kind, slug) => { invites.delete(`${kind}/${slug}`); },
      answers: async () => answers,
      content: async () => content, putContent: async (key, value) => { content[key] = value; }, delContent: async key => { delete content[key]; },
      addAnswer: async (question, answer) => { answers.unshift({ id: ++seq, question, answer, created_at: new Date() }); },
      delAnswer: async id => { const i = answers.findIndex(a => a.id === id); if (i >= 0) answers.splice(i, 1); },
      gaps: async () => gaps,
      visitors: async () => [...visitors.values()],
      blocks: async () => [...blocks.values()],
      delBlocksBy: async visitor_id => { let n = 0; for (const [k, b] of blocks) if (b.visitor_id === visitor_id) { blocks.delete(k); n++; } return n; },
      putBlock: async b => { blocks.set(`${b.x},${b.y},${b.z}`, b); },
      delBlock: async b => blocks.delete(`${b.x},${b.y},${b.z}`),
      blockCount: async visitor_id => [...blocks.values()].filter(b => b.visitor_id === visitor_id).length,
    };
  }
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  await pool.query(`
    create table if not exists visitors (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
    create table if not exists contacts (id serial primary key, visitor_id text, name text, email text, company text, message text,
      consent boolean not null default false, enrichment jsonb, created_at timestamptz not null default now());
    create table if not exists gaps (id serial primary key, visitor_id text, question text, created_at timestamptz not null default now());
    create table if not exists blocks (x int, y int, z int, type text not null, visitor_id text, created_at timestamptz not null default now(), primary key (x, y, z));
    alter table contacts add column if not exists status text not null default 'new';
    create table if not exists invites (kind text, slug text, data jsonb not null, created_at timestamptz not null default now(), primary key (kind, slug));
    create table if not exists answers (id serial primary key, question text not null, answer text not null, created_at timestamptz not null default now());
    create table if not exists content (key text primary key, value jsonb not null, updated_at timestamptz not null default now());`);
  console.log('store: postgres');
  return {
    kind: 'postgres',
    get: async id => (await pool.query('select data from visitors where id = $1', [id])).rows[0]?.data,
    delete: async id => { await pool.query('delete from visitors where id = $1', [id]); },
    save: async p => { await pool.query('insert into visitors (id, data) values ($1, $2) on conflict (id) do update set data = excluded.data, updated_at = now()', [p.id, p]); },
    addContact: async c => (await pool.query('insert into contacts (visitor_id, name, email, company, message, consent) values ($1, $2, $3, $4, $5, $6) returning id',
      [c.visitor_id, c.name, c.email, c.company, c.message, c.consent])).rows[0].id,
    setEnrichment: async (id, e) => { await pool.query('update contacts set enrichment = $2 where id = $1', [id, e]); },
    setContactStatus: async (id, status) => { await pool.query('update contacts set status = $2 where id = $1', [id, status]); },
    delGap: async id => { await pool.query('delete from gaps where id = $1', [id]); },
    invites: async () => (await pool.query('select kind, slug, data from invites')).rows,
    putInvite: async (kind, slug, data) => { await pool.query('insert into invites (kind, slug, data) values ($1, $2, $3) on conflict (kind, slug) do update set data = excluded.data', [kind, slug, data]); },
    delInvite: async (kind, slug) => { await pool.query('delete from invites where kind = $1 and slug = $2', [kind, slug]); },
    answers: async () => (await pool.query('select * from answers order by id desc')).rows,
    content: async () => Object.fromEntries((await pool.query('select key, value from content')).rows.map(r => [r.key, r.value])),
    putContent: async (key, value) => { await pool.query('insert into content (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value, updated_at = now()', [key, JSON.stringify(value)]); },
    delContent: async key => { await pool.query('delete from content where key = $1', [key]); },
    addAnswer: async (question, answer) => { await pool.query('insert into answers (question, answer) values ($1, $2)', [question, answer]); },
    delAnswer: async id => { await pool.query('delete from answers where id = $1', [id]); },
    contacts: async () => (await pool.query('select * from contacts order by id desc limit 200')).rows,
    addGap: async (visitor_id, question) => { await pool.query('insert into gaps (visitor_id, question) values ($1, $2)', [visitor_id, question]); },
    gaps: async () => (await pool.query('select * from gaps order by id desc limit 500')).rows,
    visitors: async () => (await pool.query('select data from visitors order by updated_at desc limit 1000')).rows.map(r => r.data),
    blocks: async () => (await pool.query('select x, y, z, type, visitor_id from blocks limit 5000')).rows,
    delBlocksBy: async visitor_id => (await pool.query('delete from blocks where visitor_id = $1', [visitor_id])).rowCount,
    putBlock: async b => { await pool.query('insert into blocks (x, y, z, type, visitor_id) values ($1, $2, $3, $4, $5) on conflict (x, y, z) do update set type = excluded.type', [b.x, b.y, b.z, b.type, b.visitor_id]); },
    delBlock: async b => (await pool.query('delete from blocks where x = $1 and y = $2 and z = $3', [b.x, b.y, b.z])).rowCount > 0,
    blockCount: async visitor_id => +(await pool.query('select count(*) from blocks where visitor_id = $1', [visitor_id])).rows[0].count,
  };
}
