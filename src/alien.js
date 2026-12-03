import * as THREE from 'three';
import { toonGradient } from './pixel.js';

// Easter egg: the other world. The stone ring in the yard leads here, and so does the blue box once its console has been pulled.
// A purple plain under a dark sky: crystals, glowing stalks, rocks that float, a ringed planet past the edge, three locals who hum
// at you, five star shards to find, and what earlier visitors left behind. Gravity is weaker here (main.js).
// Its own collider and interactable lists (`alien`), so nothing in the town blocks or prompts out here.
export const ALIEN = { radius: 20, gate: { x: -5, z: 1 }, box: { x: 5, z: -2 }, slab: { x: 0, z: -6 }, dial: { x: -5.4, z: 3.4 }, flag: { x: 3, z: 4.5 }, probe: { x: -10, z: -9 },
  locals: [{ x: 9, z: 7 }, { x: -11, z: 6 }, { x: 2, z: -13 }],
  shards: [{ x: 13, z: -4, y: 0.6 }, { x: -14, z: -5, y: 0.6 }, { x: -3, z: 13, y: 0.6 }, { x: 10, z: 14, y: 0.6 }, { x: 0, z: -17, y: 2.7 }] }; // the last one hangs in the air: jump for it
const SAYS = [
  "'You came through the ring? Most of us just walk around it.'",
  "'The tall blue thing is new. It was not there, and then it was. We have stopped asking.'",
  "'Is the dog with you? We like the dog.'",
  "'We read the slab every morning. Nobody knows who J is.'",
  "'Crystals are not food. We checked.'",
  "'You are very heavy where you come from. Here you may jump.'",
];
const toon = o => new THREE.MeshToonMaterial({ gradientMap: toonGradient(), ...o });
const glow = color => new THREE.MeshBasicMaterial({ color });
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; };
const rnd = i => Math.abs(Math.sin(i * 127.1 + 311.7) * 43758.5453) % 1; // the same field for everyone

export function buildAlien({ group, colliders, interactables, prop, say, onGate, onBox, onShard }) {
  const R = ALIEN.radius, fixed = [ALIEN.gate, ALIEN.box, ALIEN.slab, ALIEN.dial, ALIEN.flag, ALIEN.probe, ...ALIEN.locals, ...ALIEN.shards, { x: 0, z: 0 }];
  const solid = (x, z, r = 0.6) => colliders.push({ x0: x - r, x1: x + r, z0: z - r, z1: z + r });
  const clear = (x, z) => fixed.every(p => Math.hypot(p.x - x, p.z - z) > 3);
  const thing = (g, at, label, use, r) => { g.position.set(at.x, 0, at.z); group.add(g); solid(at.x, at.z, r); interactables.push({ pos: g.position, label, use }); return g; };

  const ground = mesh(new THREE.CircleGeometry(R + 1, 56), toon({ color: '#3b1f5e' })); ground.rotation.x = -Math.PI / 2;
  const inner = mesh(new THREE.RingGeometry(3.4, 3.6, 48), glow('#7b3fd1'), 0, 0.01, 0); inner.rotation.x = -Math.PI / 2;
  group.add(ground, inner, new THREE.PointLight('#b06bff', 2.5, 40));
  for (let i = 0; i < 44; i++) { // crystals and glowing stalks, kept away from the things you came for
    const a = rnd(i) * Math.PI * 2, r = 4 + rnd(i + 50) * (R - 5), x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.8 + rnd(i + 99) * 2.2, c = ['#39ff88', '#4fd1ff', '#ff4fa3'][i % 3];
    if (!clear(x, z)) continue;
    if (i % 3) { const k = mesh(new THREE.ConeGeometry(0.28 + h * 0.08, h, 5), glow(c), x, h / 2, z); k.rotation.set(rnd(i + 7) * 0.4 - 0.2, a, rnd(i + 9) * 0.4 - 0.2); group.add(k); }
    else { const cap = mesh(new THREE.SphereGeometry(0.5 + h * 0.15, 12, 8), glow(c), x, h, z); cap.scale.y = 0.4; group.add(mesh(new THREE.CylinderGeometry(0.07, 0.12, h, 6), toon({ color: '#d9c7ff' }), x, h / 2, z), cap); }
    solid(x, z, 0.35);
  }
  const rocks = [0, 1, 2, 3, 4, 5, 6].map(i => { const a = rnd(i + 200) * Math.PI * 2, r = 5 + rnd(i + 210) * (R - 7), m = mesh(new THREE.DodecahedronGeometry(0.5 + rnd(i + 220) * 0.7), toon({ color: '#5a3b86' }), Math.cos(a) * r, 3 + rnd(i + 230) * 2.5, Math.sin(a) * r); group.add(m); return m; });
  // past the edge, where the camera can see it: a ringed planet and a small moon
  const planet = mesh(new THREE.SphereGeometry(7, 24, 16), glow('#ff9a5c'), -9, -4, -R - 12);
  const band = mesh(new THREE.RingGeometry(8.5, 11, 48), new THREE.MeshBasicMaterial({ color: '#ffd9b0', side: THREE.DoubleSide, transparent: true, opacity: 0.7 })); band.position.copy(planet.position); band.rotation.x = -1.2;
  const moon = mesh(new THREE.SphereGeometry(1.6, 16, 12), glow('#cfe8ff'), 11, -1, -R - 6);
  planet.material.fog = band.material.fog = moon.material.fog = false;
  group.add(planet, band, moon);

  const ring = prop({ kind: 'gate' }, { neon: '#b06bff' }, false); ring.rotation.y = Math.PI / 2; thing(ring, ALIEN.gate, 'the ring home', onGate);
  thing(prop({ kind: 'bluebox' }, { neon: '#b06bff' }, false), ALIEN.box, 'a blue box', onBox);
  const slab = new THREE.Group(); slab.add(mesh(new THREE.BoxGeometry(1, 2.8, 0.3), toon({ color: '#0b0914' }), 0, 1.4, 0));
  for (let i = 0; i < 7; i++) slab.add(mesh(new THREE.BoxGeometry(0.12 + rnd(i + 3) * 0.3, 0.08, 0.02), glow('#ff7a1a'), 0, 2.3 - i * 0.26, 0.16));
  thing(slab, ALIEN.slab, 'a black slab', () => say('A black slab, taller than the ring, with seven symbols cut into it. Under them, smaller and in plain English: "If you can read this, the translation layer works. There is no wifi out here; the resume still loads. J."'));
  // a pedestal by the ring, a flag, and a probe nose-down in the dust
  const dial = new THREE.Group(), face = mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.1, 18), toon({ color: '#6f7480' }), 0, 0.95, 0.08), dome = mesh(new THREE.SphereGeometry(0.16, 12, 8), glow('#ff3b3b'), 0, 1.02, 0.1);
  face.rotation.x = dome.rotation.x = 0.5; dial.add(mesh(new THREE.CylinderGeometry(0.22, 0.34, 0.9, 8), toon({ color: '#4a4f5a' }), 0, 0.45, 0), face, dome);
  thing(dial, ALIEN.dial, 'a pedestal', () => say('A pedestal with two rings of symbols and a red dome in the middle. Someone has taped a note to it: "Do not press unless you know seven of these. I know four. J."'), 0.45);
  const flag = new THREE.Group(); flag.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.9, 6), toon({ color: '#d9c7ff' }), 0, 0.95, 0), mesh(new THREE.BoxGeometry(0.8, 0.5, 0.02), glow('#fbf7f2'), 0.42, 1.62, 0), mesh(new THREE.BoxGeometry(0.34, 0.2, 0.03), glow('#1a1a1e'), 0.4, 1.58, 0), mesh(new THREE.BoxGeometry(0.16, 0.16, 0.03), glow('#1a1a1e'), 0.58, 1.7, 0), mesh(new THREE.BoxGeometry(0.04, 0.04, 0.04), glow('#ffffff'), 0.61, 1.72, 0));
  thing(flag, ALIEN.flag, 'a flag', () => say('A small flag, planted with great confidence. On it: a black dog with one good eye. Mochi got here first.'), 0.3);
  const probe = new THREE.Group(), dish = mesh(new THREE.ConeGeometry(0.5, 0.3, 12, 1, true), toon({ color: '#cfd5df', side: THREE.DoubleSide }), 0, 1.25, 0);
  probe.add(mesh(new THREE.BoxGeometry(0.7, 0.9, 0.7), toon({ color: '#8a8f98' }), 0, 0.6, 0), dish, mesh(new THREE.BoxGeometry(1.1, 0.04, 0.5), glow('#2b5fd9'), -0.9, 0.7, 0), mesh(new THREE.BoxGeometry(1.1, 0.04, 0.5), glow('#2b5fd9'), 0.9, 0.7, 0), mesh(new THREE.SphereGeometry(0.06, 8, 6), glow('#ff3b3b'), 0, 1.5, 0));
  probe.rotation.set(0.35, 0.6, 0.25);
  thing(probe, ALIEN.probe, 'a probe', () => say('A probe, nose-down in the dust, one light still blinking. The plate on its side reads PORTFOLIO QUEST v0.1. It has been sending "hello world" for a very long time.'), 0.8);

  // the locals: one eye, two antennae, no feet. They drift around their patch and hum when spoken to.
  const locals = ALIEN.locals.map((home, i) => {
    const g = new THREE.Group(), body = mesh(new THREE.SphereGeometry(0.42, 14, 10), toon({ color: ['#39d9c0', '#ffb347', '#c084fc'][i] }));
    g.add(body, mesh(new THREE.SphereGeometry(0.2, 10, 8), glow('#ffffff'), 0, 0.08, 0.32), mesh(new THREE.SphereGeometry(0.09, 8, 6), glow('#15121c'), 0, 0.08, 0.5));
    for (const s of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 5), toon({ color: '#15121c' }), s * 0.16, 0.55, 0), mesh(new THREE.SphereGeometry(0.06, 6, 6), glow('#ffd166'), s * 0.16, 0.78, 0));
    g.position.set(home.x, 0.9, home.z); group.add(g);
    interactables.push({ pos: g.position, label: 'a local', use: () => say(`It turns its one eye on you and hums. Your translation layer offers: ${SAYS[Math.floor(Math.random() * SAYS.length)]}`) });
    return { g, home, i };
  });
  // five star shards; found ones stay found (per browser)
  const found = new Set(JSON.parse(localStorage.egg_shards || '[]'));
  const shards = ALIEN.shards.map((p, i) => { if (found.has(i)) return null; const m = mesh(new THREE.OctahedronGeometry(0.28), glow('#ffe066'), p.x, p.y, p.z); group.add(m); return m; });

  let t = 0;
  return { update(dt, player, facingCamera) {
    t += dt;
    rocks.forEach((m, i) => { m.position.y += Math.sin(t * 0.6 + i) * 0.004; m.rotation.y += dt * 0.1; });
    for (const { g, home, i } of locals) {
      const a = t * 0.35 + i * 2.1, x = home.x + Math.cos(a) * 1.6, z = home.z + Math.sin(a * 1.3) * 1.6, near = Math.hypot(player.x - g.position.x, player.z - g.position.z) < 2.5;
      if (!near) { g.rotation.y = Math.atan2(x - g.position.x, z - g.position.z); g.position.x = x; g.position.z = z; } else g.rotation.y = Math.atan2(player.x - g.position.x, player.z - g.position.z); // it stops and looks at you
      g.position.y = 0.9 + Math.sin(t * 2 + i) * 0.12;
    }
    shards.forEach((m, i) => {
      if (!m) return;
      m.rotation.y += dt * 2;
      if (Math.hypot(player.x - m.position.x, player.y + 0.8 - m.position.y, player.z - m.position.z) > 1) return;
      group.remove(m); shards[i] = null; found.add(i); localStorage.egg_shards = JSON.stringify([...found]); onShard(found.size, ALIEN.shards.length);
    });
  } };
}
