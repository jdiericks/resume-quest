import * as THREE from 'three';
import { toonGradient } from './pixel.js';

// Easter egg: the other world. The stone ring in the yard leads here, and so does the blue box once its console has been pulled.
// A purple plain under a dark sky, with crystals, a ringed planet past the edge, a ring home, the box, and a slab with a message.
// Its own collider and interactable lists (`alien`), so nothing in the town blocks or prompts out here.
export const ALIEN = { radius: 15, gate: { x: -5, z: 1 }, box: { x: 5, z: -2 }, slab: { x: 0, z: -6 } };
const toon = o => new THREE.MeshToonMaterial({ gradientMap: toonGradient(), ...o });
const glow = color => new THREE.MeshBasicMaterial({ color });
const rnd = i => Math.abs(Math.sin(i * 127.1 + 311.7) * 43758.5453) % 1; // the same field of crystals for everyone

export function buildAlien({ group, colliders, interactables, prop, say, onGate, onBox }) {
  const ground = new THREE.Mesh(new THREE.CircleGeometry(ALIEN.radius + 1, 48), toon({ color: '#3b1f5e' })); ground.rotation.x = -Math.PI / 2;
  const inner = new THREE.Mesh(new THREE.RingGeometry(3.4, 3.6, 48), glow('#7b3fd1')); inner.rotation.x = -Math.PI / 2; inner.position.y = 0.01;
  group.add(ground, inner, new THREE.PointLight('#b06bff', 2.5, 30));
  const solid = (x, z, r = 0.6) => colliders.push({ x0: x - r, x1: x + r, z0: z - r, z1: z + r });
  const clear = (x, z) => [ALIEN.gate, ALIEN.box, ALIEN.slab, { x: 0, z: 0 }].every(p => Math.hypot(p.x - x, p.z - z) > 3);
  for (let i = 0; i < 26; i++) { // crystals, kept away from the things you came for
    const a = rnd(i) * Math.PI * 2, r = 4 + rnd(i + 50) * (ALIEN.radius - 5), x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.8 + rnd(i + 99) * 2.2;
    if (!clear(x, z)) continue;
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.28 + h * 0.08, h, 5), glow(['#39ff88', '#4fd1ff', '#ff4fa3'][i % 3])); c.position.set(x, h / 2, z); c.rotation.set(rnd(i + 7) * 0.4 - 0.2, a, rnd(i + 9) * 0.4 - 0.2);
    group.add(c); solid(x, z, 0.35);
  }
  // past the edge, where the camera can see it: a ringed planet and a small moon
  const planet = new THREE.Mesh(new THREE.SphereGeometry(7, 24, 16), glow('#ff9a5c')); planet.position.set(-9, -4, -ALIEN.radius - 12);
  const band = new THREE.Mesh(new THREE.RingGeometry(8.5, 11, 48), new THREE.MeshBasicMaterial({ color: '#ffd9b0', side: THREE.DoubleSide, transparent: true, opacity: 0.7 })); band.position.copy(planet.position); band.rotation.x = -1.2;
  const moon = new THREE.Mesh(new THREE.SphereGeometry(1.6, 16, 12), glow('#cfe8ff')); moon.position.set(11, -1, -ALIEN.radius - 6);
  planet.material.fog = band.material.fog = moon.material.fog = false;
  group.add(planet, band, moon);

  const place = (it, at, ry, label, use) => { const g = prop(it, { neon: '#b06bff' }, false); g.position.set(at.x, 0, at.z); g.rotation.y = ry; group.add(g); solid(at.x, at.z); interactables.push({ pos: g.position, label, use }); };
  place({ kind: 'gate' }, ALIEN.gate, Math.PI / 2, 'the ring home', onGate);
  place({ kind: 'bluebox' }, ALIEN.box, 0, 'a blue box', onBox);
  const slab = new THREE.Group(); slab.position.set(ALIEN.slab.x, 0, ALIEN.slab.z);
  const stone = new THREE.Mesh(new THREE.BoxGeometry(1, 2.8, 0.3), toon({ color: '#0b0914' })); stone.position.y = 1.4;
  for (let i = 0; i < 7; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.12 + rnd(i + 3) * 0.3, 0.08, 0.02), glow('#ff7a1a')); s.position.set(0, 2.3 - i * 0.26, 0.16); slab.add(s); }
  slab.add(stone); group.add(slab); solid(ALIEN.slab.x, ALIEN.slab.z);
  interactables.push({ pos: slab.position, label: 'a black slab', use: () => say('A black slab, taller than the ring, with seven symbols cut into it. Under them, smaller and in plain English: "If you can read this, the translation layer works. There is no wifi out here; the resume still loads. J."') });
}
