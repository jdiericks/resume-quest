import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weatherWords, cleanData, isPrivateIp, isEmail, fallbackGreeting } from '../lib.js';
import { ownerStatus, BUILDINGS } from '../src/content.js';

test('weather codes map to words', () => {
  assert.equal(weatherWords(0), 'clear skies');
  assert.equal(weatherWords(61), 'rain');
  assert.equal(weatherWords(95), 'a thunderstorm');
});
test('tracked data is capped and stringified', () => {
  const d = cleanData({ a: 'x'.repeat(200), n: 3, nested: { deep: 1 } });
  assert.equal(d.a.length, 80);
  assert.equal(d.n, 3);
  assert.equal(typeof d.nested, 'string');
  assert.deepEqual(cleanData('nope'), {});
});
test('private ips and emails are detected', () => {
  assert.ok(isPrivateIp('::1') && isPrivateIp('192.168.1.4') && isPrivateIp('::ffff:127.0.0.1'));
  assert.ok(!isPrivateIp('8.8.8.8'));
  assert.ok(isEmail('a@b.co') && !isEmail('nope') && !isEmail('a@b'));
});
test('fallback greeting uses what it has', () => {
  const t = fallbackGreeting({ visitor: { name: 'Sam', city: 'Boise', weather: { tempF: 40, desc: 'fog' } }, visited: ['a', 'b'], thisBuilding: { about: 'things.' }, owner: { state: 'sleep', clock: '2:00 AM' } });
  assert.match(t, /Hey Sam!.*woke me up.*Boise.*40°F and fog.*2 buildings.*things\./);
});
test('owner schedule follows his timezone', () => {
  // America/Tijuana is UTC-8 in December
  assert.equal(ownerStatus(new Date('2026-12-02T18:30:00Z')).state, 'work');  // Wed 10:30
  assert.equal(ownerStatus(new Date('2026-12-02T20:30:00Z')).state, 'cafe');  // Wed 12:30 lunch
  assert.equal(ownerStatus(new Date('2026-12-03T08:00:00Z')).state, 'sleep'); // Thu 00:00
  assert.equal(ownerStatus(new Date('2026-12-05T18:30:00Z')).state, 'home');  // Sat 10:30
  assert.equal(ownerStatus(new Date('2026-12-02T18:30:00Z')).room, 'office');
});
test('every room has the npc spots its states need', () => {
  for (const b of BUILDINGS) assert.ok(b.npc.wander.length >= 2, b.id);
  assert.ok(BUILDINGS.find(b => b.id === 'house').npc.sleep && BUILDINGS.find(b => b.id === 'office').npc.work);
});

import { observe } from '../lib.js';
test('observations are derived, not raw', () => {
  const t = Date.now();
  const p = { contact: null, decisions: { visitorType: 'client' }, events: [
    { t: t - 3 * 864e5, type: 'start', data: {} }, { t, type: 'start', data: {} },
    { t, type: 'read', data: { item: 'Noematic', seconds: 12 } }, { t, type: 'read', data: { item: 'menu', seconds: 1 } },
    { t, type: 'form-open', data: {} },
  ] };
  const o = observe(p);
  assert.ok(o.some(s => s.startsWith('returning visitor: visit number 2')));
  assert.ok(o.some(s => s.includes('"Noematic"')));
  assert.ok(o.some(s => s.includes('order pad')));
  assert.ok(o.some(s => s.includes('client')));
  assert.deepEqual(observe({ events: [], contact: null }), []);
});

import { mdToHtml } from '../lib.js';
test('markdown helper renders headings, lists, links and strips TODOs', () => {
  const h = mdToHtml('# Title\n\nSome **bold** text [TODO: fill].\n- one\n- two with https://x.io/a\n\n1. first\n');
  assert.match(h, /<h2>Title<\/h2>/);
  assert.match(h, /<strong>bold<\/strong>/);
  assert.ok(!h.includes('TODO'));
  assert.match(h, /<ul>\n<li>one<\/li>\n<li>two with <a href="https:\/\/x.io\/a">/);
  assert.match(h, /<ol>\n<li>first<\/li>\n<\/ol>/);
  assert.ok(!mdToHtml('<script>').includes('<script>'));
  assert.ok(!mdToHtml('[x](https://a.test/" onmouseover="alert(1))').includes('" onmouseover'), 'a link cannot break out of its attribute');
});

test('owner commutes for a few minutes after a schedule change', () => {
  const s = ownerStatus(new Date('2026-12-02T17:01:00Z')); // Wed 09:01, home -> office
  assert.equal(s.state, 'commute'); assert.equal(s.room, null);
  assert.deepEqual([s.commute.from, s.commute.to], ['house', 'office']);
  assert.ok(s.commute.progress > 0.3 && s.commute.progress < 0.4);
  assert.equal(ownerStatus(new Date('2026-12-02T17:10:00Z')).state, 'work');
});

import { validBlock } from '../lib.js';
test('blocks only go outside the wall ring and inside the yard', () => {
  const R = { cols: 26, rows: 18, margin: 8, types: ['stone', 'moss'] };
  assert.ok(validBlock({ x: -3, y: 0, z: 5, type: 'stone' }, R));
  assert.ok(validBlock({ x: 10, y: 2, z: 20, type: 'moss' }, R));
  assert.ok(!validBlock({ x: 10, y: 0, z: 5, type: 'stone' }, R), 'inside town');
  assert.ok(!validBlock({ x: -1, y: 0, z: 5, type: 'stone' }, R), 'the wall ring itself');
  assert.ok(!validBlock({ x: -9, y: 0, z: 5, type: 'stone' }, R), 'past the yard');
  assert.ok(validBlock({ x: -3, y: 12, z: 5, type: 'stone' }, R), 'towers to 12');
  assert.ok(!validBlock({ x: -3, y: 13, z: 5, type: 'stone' }, R), 'too high');
  assert.ok(!validBlock({ x: -3, y: 0, z: 5, type: 'lava' }, R), 'unknown type');
  assert.ok(!validBlock({ x: 1.5, y: 0, z: -4, type: 'stone' }, R), 'not a cell');
  const Z = { ...R, noBuild: { x0: -8, x1: -3, z0: 1, z1: 14 } };
  assert.ok(!validBlock({ x: -5, y: 0, z: 7, type: 'stone' }, Z), 'inside the shrine');
  assert.ok(!validBlock({ x: -2, y: 0, z: 15, type: 'stone' }, Z), 'one tile around the shrine');
  assert.ok(validBlock({ x: -5, y: 0, z: 17, type: 'stone' }, Z), 'south of the shrine is fine');
});

import { makeLimiter } from '../lib.js';
test('rate limiter allows max hits per window, then recovers', () => {
  const hit = makeLimiter();
  assert.deepEqual([0, 1, 2, 3].map(i => hit('a', 3, 1000, 100 + i)), [true, true, true, false]);
  assert.equal(hit('b', 3, 1000, 104), true, 'keys are independent');
  assert.equal(hit('a', 3, 1000, 1200), true, 'window slid past the first hits');
  hit.sweep(500, 5000);
  assert.equal(hit('a', 1, 1000, 5001), true, 'swept keys start fresh');
});
test('decor has a model file and blocks nothing a visitor or the NPC needs', async () => {
  const { existsSync } = await import('node:fs');
  for (const b of BUILDINGS) {
    assert.ok(existsSync(`public/models/props/building-${b.kind}.glb`), `building-${b.kind}.glb`);
    const need = [...b.items, ...b.npc.wander, b.npc.sleep, b.npc.work, { x: 0, z: 2.7 }, { x: 0, z: 3.6 }].filter(Boolean); // exhibits, his spots, the way in
    for (const d of b.decor) {
      assert.ok(existsSync(`public/models/props/${d.model}.glb`), `${d.model}.glb`);
      if (!d.solid) continue;
      const hit = need.find(p => Math.abs(p.x - d.x) < d.solid[0] / 2 + 0.3 && Math.abs(p.z - d.z) < d.solid[1] / 2 + 0.3);
      assert.equal(hit, undefined, `${b.id}: ${d.model} at ${d.x},${d.z} blocks ${hit?.label || 'a spot'}`);
    }
  }
});

test('content from the admin is cleaned before it is served', async () => {
  const { cleanContent } = await import('../lib.js');
  const ctx = { rooms: ['house'], yardArea: { x0: -8, x1: 34, z0: -8, z1: 26 }, personaFiles: ['faq.md'] };
  const room = cleanContent('room:house', { blurb: 'b', items: [{ label: ' shelf ', x: 99, z: '-1.234', color: '#ABCDEF', url: 'https://a.test/x', extra: 1 }] }, ctx);
  assert.deepEqual(room.items[0], { label: 'shelf', x: 4.95, z: -1.23, color: '#abcdef', url: 'https://a.test/x' });
  assert.throws(() => cleanContent('room:house', { items: [{ label: 'x', x: 0, z: 0, url: 'javascript:alert(1)' }] }, ctx), /http/);
  assert.throws(() => cleanContent('room:house', { items: [{ label: 'x', x: 0, z: 0, color: 'red' }] }, ctx), /rrggbb/);
  assert.throws(() => cleanContent('room:house', { items: [{ label: 'x', x: 0, z: 0, kind: 'eval' }] }, ctx), /not something/);
  assert.throws(() => cleanContent('room:attic', { items: [] }, ctx), /no such/);
  assert.throws(() => cleanContent('projects', [{ id: 'a', name: 'A' }, { id: 'a', name: 'B' }], ctx), /share an id/);
  assert.deepEqual(cleanContent('persona', { 'faq.md': '# hi', '../x': 'no' }, ctx), { 'faq.md': '# hi' });
  assert.equal(cleanContent('site', { bookingUrl: '', testimonials: [{ quote: 'q', who: '' }] }, ctx).testimonials.length, 0);
  assert.deepEqual(cleanContent('resume', { headline: ' Dev ', body: '# Hi\n', extra: 1 }, ctx), { headline: 'Dev', contact: '', body: '# Hi' });
});

test('the resume PDF is well formed and breaks across pages', async () => {
  const { textPdf, mdBlocks } = await import('../pdf.js');
  const blocks = mdBlocks('# Work\n\n- **Goodform**, founder [TODO: dates]\n- [site](https://a.test)\n\nA paragraph\nover two lines.');
  assert.deepEqual(blocks.map(b => b.text), ['Work', 'Goodform, founder', 'site (https://a.test)', 'A paragraph over two lines.']);
  const pdf = textPdf([...blocks, ...Array.from({ length: 90 }, (_, i) => ({ text: `Line ${i} with a curly ’ quote, an em dash — and (parentheses) that must be escaped.` }))], { title: 'T' }).toString('latin1');
  assert.ok(pdf.startsWith('%PDF-1.4') && pdf.trimEnd().endsWith('%%EOF'));
  assert.equal(pdf.slice(+/startxref\n(\d+)/.exec(pdf)[1]).slice(0, 4), 'xref', 'startxref points at the table');
  const offsets = [.../(\d{10}) 00000 n /g[Symbol.matchAll](pdf)].map(m => +m[1]);
  offsets.forEach((o, i) => assert.ok(pdf.slice(o).startsWith(`${i + 1} 0 obj`), `object ${i + 1} is where the table says`));
  assert.ok(+/\/Count (\d+)/.exec(pdf)[1] >= 2, 'long text makes a second page');
  assert.ok(pdf.includes("curly ' quote, an em dash - and \\(parentheses\\)"));
});

// the console's game: a treat caught is a point, a bug costs two, nothing goes below zero, and misses leave the screen
test('arcade: catches score, bugs cost, the floor clears', async () => {
  const { step } = await import('../src/arcade.js');
  const s = { x: 100, dir: 0, score: 0, left: 30, spawn: 9, drops: [{ x: 100, y: 215, bug: false }, { x: 300, y: 239, bug: false }], rand: () => 0.5 };
  step(s, 0.01, 320, 240); assert.equal(s.score, 1); assert.equal(s.drops.length, 1);
  s.drops.push({ x: 100, y: 215, bug: true }); step(s, 0.01, 320, 240); assert.equal(s.score, 0);
  step(s, 0.2, 320, 240); assert.equal(s.drops.length, 0);
  s.dir = 1; for (let i = 0; i < 200; i++) step(s, 0.05, 320, 240); assert.ok(s.x <= 308 && s.left < 30);
});
