import * as THREE from 'three';
import gsap from 'gsap';
import { blockTexture, toonGradient } from './pixel.js';
import { COLS, ROWS, OUTSIDE, BLOCK_TYPES, SHRINE } from './content.js';

// Voxels: the wall ring around town (per visitor, breakable) and the shared blocks people stack in the yard.
// Cells are town tile coords, y 0..MAXY for what visitors build; the dungeon's stone sits below ground, down to MINY. The player is a capsule of radius R and height H that can step up STEP.
const M = OUTSIDE.margin, MAXY = 12, MINY = -24, R = 0.3, H = 1.5, STEP = 0.55;
const key = (x, y, z) => `${x},${y},${z}`;
const rnd = (x, y, s = 0) => { const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); };
export const outsideRing = (x, z) => x < -1 || x > COLS || z < -1 || z > ROWS;
export const inYard = (x, z) => x >= -M && x < COLS + M && z >= -M && z < ROWS + M;
export const inShrine = (x, z, pad = 1) => x >= SHRINE.x0 - pad && x <= SHRINE.x1 + pad && z >= SHRINE.z0 - pad && z <= SHRINE.z1 + pad;

export function initBlocks({ world, tx, tz, reduced, onBreak, onError }) {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mats = Object.fromEntries(BLOCK_TYPES.map(t => [t, new THREE.MeshToonMaterial({ map: blockTexture(t), gradientMap: toonGradient() })]));
  const blocks = new Map();
  const toTile = (wx, wz) => [Math.round(wx + COLS / 2 - 0.5), Math.round(wz + ROWS / 2 - 0.5)];

  function add(x, y, z, type, wall = false, fixed = false) {
    const k = key(x, y, z);
    if (blocks.has(k)) return blocks.get(k);
    const mesh = new THREE.Mesh(geo, mats[type] || mats.stone);
    mesh.position.set(tx(x), y + 0.5, tz(z));
    world.add(mesh);
    const b = { mesh, type, x, y, z, wall, fixed, hits: 0 };
    blocks.set(k, b);
    return b;
  }
  const remove = b => { blocks.delete(key(b.x, b.y, b.z)); world.remove(b.mesh); };
  const seedType = (x, z, y) => { const r = rnd(x, z, y); return r > 0.94 ? 'tech' : r > 0.86 ? 'neon' : r > (y ? 0.6 : 0.8) ? 'moss' : 'stone'; };
  for (let x = -1; x <= COLS; x++) for (const z of [-1, ROWS]) for (let y = 0; y < 2; y++) add(x, y, z, seedType(x, z, y), true);
  for (let z = 0; z < ROWS; z++) for (const x of [-1, COLS]) for (let y = 0; y < 2; y++) add(x, y, z, seedType(x, z, y), true);
  const loadShared = () => fetch('/api/blocks').then(r => r.json()).then(list => { for (const b of [...blocks.values()]) if (!b.wall && !b.fixed) remove(b); list.forEach(b => { if (!inShrine(b.x, b.z)) add(b.x, b.y, b.z, b.type); }); }).catch(() => {});
  loadShared();

  const target = (p, dir) => toTile(p.x + dir[0] * 0.95, p.z + dir[1] * 0.95);
  const punch = m => { if (!reduced) gsap.fromTo(m.scale, { x: 1.15, y: 0.85, z: 1.15 }, { x: 1, y: 1, z: 1, duration: 0.18, ease: 'back.out(3)' }); };
  const cellsAround = (wx, wz) => { const [cx, cz] = toTile(wx, wz), out = []; for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const x = cx + dx, z = cz + dz; if (Math.abs(tx(x) - wx) < 0.5 + R && Math.abs(tz(z) - wz) < 0.5 + R) out.push([x, z]); } return out; };
  let typeIndex = 0;
  let ground = () => 0; // the height of the bare ground under a point; the dungeon swaps this to open its hole and its floor

  return {
    blocks,
    get typeName() { return BLOCK_TYPES[typeIndex]; },
    cycle() { typeIndex = (typeIndex + 1) % BLOCK_TYPES.length; return BLOCK_TYPES[typeIndex]; },
    isOutside: p => { const [x, z] = toTile(p.x, p.z); return outsideRing(x, z); },
    // Would a capsule at (wx, wz) with feet at py hit a block it cannot step onto?
    solid(wx, wz, py) {
      for (const [x, z] of cellsAround(wx, wz)) for (let y = Math.max(MINY, Math.floor(py)); y <= Math.min(MAXY, Math.floor(py + H)); y++) if (blocks.has(key(x, y, z)) && y + 1 > py + STEP && y < py + H) return true;
      return false;
    },
    // Highest block top at or below the feet (plus a step) around (wx, wz), or the ground there.
    setGround(fn) { ground = fn; },
    floorAt(wx, wz, py) {
      let top = ground(wx, wz, py);
      for (const [x, z] of cellsAround(wx, wz)) for (let y = Math.min(MAXY, Math.floor(py + STEP)); y >= MINY; y--) if (blocks.has(key(x, y, z))) { top = Math.max(top, y + 1); break; }
      return top;
    },
    // E: one hit removes a placed block (and tells the server); wall blocks take three. Feet level first, then above, then below.
    hit(p, dir) {
      const [x, z] = target(p, dir), fy = Math.round(p.y);
      const b = [fy, fy + 1, fy - 1].map(y => blocks.get(key(x, y, z))).find(Boolean);
      if (!b) return false;
      if (b.fixed) { punch(b.mesh); onBreak?.(b, 'fixed'); return true; } // shrine stone: it only rings
      b.hits++; punch(b.mesh);
      onBreak?.(b, b.wall ? (b.hits >= 3 ? 'broke' : 'hit') : 'removed');
      if (b.wall && b.hits < 3) return true;
      remove(b);
      if (!b.wall) fetch('/api/blocks', { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ x: b.x, y: b.y, z: b.z }) }).catch(() => {});
      return true;
    },
    // B: place in the column in front, at feet level or the first free cell above it. Stack as high as MAXY.
    async place(p, dir) {
      const [x, z] = target(p, dir);
      if (!outsideRing(x, z)) { onError?.('Build outside the wall.'); return false; }
      if (!inYard(x, z)) { onError?.('That is the edge of the yard.'); return false; }
      if (inShrine(x, z)) { onError?.('The old stone rejects it.'); return false; }
      let y = Math.max(0, Math.round(p.y)); while (y <= MAXY && blocks.has(key(x, y, z))) y++;
      if (y > MAXY) { onError?.('That tower is tall enough.'); return false; }
      const type = BLOCK_TYPES[typeIndex], b = add(x, y, z, type);
      punch(b.mesh);
      const r = await fetch('/api/blocks', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ x, y, z, type }) }).catch(() => null);
      if (!r || !r.ok) { remove(b); onError?.(r ? (await r.json().catch(() => ({}))).error || 'could not place that' : 'offline'); return false; }
      return true;
    },
    // For the shrine: stone that cannot be broken, doors that come and go, a crate that slides.
    tile: p => toTile(p.x, p.z),
    has: (x, y, z) => blocks.has(key(x, y, z)),
    addFixed: (x, y, z, type) => add(x, y, z, type, false, true),
    removeFixed(x, y, z) { const b = blocks.get(key(x, y, z)); if (b?.fixed) remove(b); },
    move(b, x, z) { blocks.delete(key(b.x, b.y, b.z)); b.x = x; b.z = z; blocks.set(key(x, b.y, z), b); if (reduced) b.mesh.position.set(tx(x), b.y + 0.5, tz(z)); else gsap.to(b.mesh.position, { x: tx(x), z: tz(z), duration: 0.18, ease: 'power2.out' }); },
    // Live updates from other visitors.
    sync(m) {
      if (m.t === 'reload-blocks') return loadShared();
      if (m.op === 'put') { if (inShrine(m.x, m.z)) return; const b = add(m.x, m.y, m.z, m.type); punch(b.mesh); }
      else { const b = blocks.get(key(m.x, m.y, m.z)); if (b && !b.wall && !b.fixed) remove(b); }
    },
  };
}

// The backend yard: props wired to the wall with pulsing cables, pipes at the corners, vines on the stone.
export function decorateYard({ world, colliders, interactables, tx, tz, prop, tree, onUse, reduced }) {
  const toon = o => new THREE.MeshToonMaterial({ gradientMap: toonGradient(), ...o });
  const occupied = new Set();
  for (let x = SHRINE.x0 - 1; x <= SHRINE.x1 + 1; x++) for (let z = SHRINE.z0 - 2; z <= SHRINE.z1 + 2; z++) occupied.add(`${x},${z}`); // no trees in or at the mouth of the shrine
  OUTSIDE.items.forEach((it, i) => {
    const g = prop({ ...it, kind: it.prop, color: '#39ff88' }, { neon: '#39ff88' }, false) || new THREE.Group();
    g.position.set(tx(it.x), 0, tz(it.z)); g.rotation.y = it.ry || 0; world.add(g);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) occupied.add(`${it.x + dx},${it.z + dz}`);
    colliders.world.push({ x0: tx(it.x) - 0.6, x1: tx(it.x) + 0.6, z0: tz(it.z) - 0.6, z1: tz(it.z) + 0.6 });
    interactables.world.push({ pos: g.position, label: it.label, use: () => onUse(it) });
    const north = it.z < 0, south = it.z >= ROWS, west = it.x < 0, east = it.x >= COLS;
    if (!(north || south || west || east)) return; // inside the town: nothing to wire it to
    const fromZ = north ? tz(-1) - 0.5 : south ? tz(ROWS) + 0.5 : tz(it.z), fromX = west ? tx(-1) - 0.5 : east ? tx(COLS) + 0.5 : tx(it.x);
    const len = Math.hypot(tx(it.x) - fromX, tz(it.z) - fromZ);
    const cable = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, len), new THREE.MeshBasicMaterial({ color: i % 2 ? '#4fd1ff' : '#ff4fa3', transparent: true, opacity: 0.9 }));
    cable.position.set((tx(it.x) + fromX) / 2, 0.05, (tz(it.z) + fromZ) / 2); cable.rotation.y = Math.atan2(tx(it.x) - fromX, tz(it.z) - fromZ);
    world.add(cable);
    if (!reduced) gsap.to(cable.material, { opacity: 0.35, duration: 0.8 + i * 0.2, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  });
  for (const [cx, cz] of [[-1, -1], [COLS, -1], [-1, ROWS], [COLS, ROWS]]) {
    const g = new THREE.Group();
    const up = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 2.8, 10), toon({ color: '#2a2f45' })); up.position.y = 1.4;
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), toon({ color: '#2a2f45' })); elbow.position.y = 2.8;
    const out = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2, 10), toon({ color: '#2a2f45' })); out.rotation.z = Math.PI / 2; out.position.set(cx < 0 ? -1 : 1, 2.8, 0);
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.MeshBasicMaterial({ color: '#39ff88' })); vent.position.set(cx < 0 ? -2 : 2, 2.8, 0);
    g.add(up, elbow, out, vent); g.position.set(tx(cx) + (cx < 0 ? -0.7 : 0.7), 0, tz(cz) + (cz < 0 ? -0.7 : 0.7)); world.add(g);
  }
  const leaf = toon({ color: '#2a8a6a' }), stem = toon({ color: '#1f6b5a' });
  for (let i = 0; i < 18; i++) {
    const side = i % 4, t = (i * 7) % (side < 2 ? COLS : ROWS);
    const x = side === 0 ? t : side === 1 ? t : side === 2 ? -1 : COLS, z = side === 0 ? -1 : side === 1 ? ROWS : t;
    const g = new THREE.Group();
    const v = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.2 + (i % 3) * 0.3, 0.12), stem); v.position.y = 0.8; g.add(v);
    for (let k = 0; k < 3; k++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.18, 0.35), leaf); l.position.set((k % 2 ? 0.2 : -0.2), 0.5 + k * 0.5, 0); g.add(l); }
    g.position.set(tx(x) + (side === 2 ? -0.6 : side === 3 ? 0.6 : 0), 0, tz(z) + (side === 0 ? -0.6 : side === 1 ? 0.6 : 0)); world.add(g);
  }
  for (let z = -M + 1; z < ROWS + M - 1; z++) for (let x = -M + 1; x < COLS + M - 1; x++) {
    if (!outsideRing(x, z) || occupied.has(`${x},${z}`) || rnd(x, z, 77) < 0.955 || Math.abs(x - COLS / 2) < 2 && (z === ROWS + 1 || z === -2)) continue;
    tree(x, z);
  }
}
