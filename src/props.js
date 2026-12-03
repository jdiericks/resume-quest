import * as THREE from 'three';
import { toonGradient, screenTexture, neonSign } from './pixel.js';
import { useModel, loadModel } from './models.js';

// The exhibits. Each is built here from primitives in the toon-and-ink style, then swapped for its Blender model
// (/models/props/<kind>.glb, see models.js) when that loads. Children wrapped in keep() survive the swap: the
// screens, neon labels and lights the game draws itself, so the models leave room for them.
const toon = o => new THREE.MeshToonMaterial({ gradientMap: toonGradient(), ...o });
const glow = color => new THREE.MeshBasicMaterial({ color });
const outlined = (mesh, s = 1.05) => { const o = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ color: '#15121c', side: THREE.BackSide })); o.scale.setScalar(s); mesh.add(o); return mesh; };
const box = (w, h, d, color, x = 0, y = 0, z = 0) => { const m = outlined(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toon({ color }))); m.position.set(x, y, z); return m; };
const cyl = (r1, r2, h, color, x = 0, y = 0, z = 0, seg = 10) => { const m = outlined(new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), toon({ color }))); m.position.set(x, y, z); return m; };
const screen = (w, h, lines, color) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glow('#fff')); m.material.map = screenTexture(lines, color); return m; };
const sign = (text, color, w) => new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.1875), new THREE.MeshBasicMaterial({ map: neonSign(text, color), transparent: true }));
const keep = o => { o.userData.keep = true; return o; };
const group = (...kids) => { const g = new THREE.Group(); if (kids.length) g.add(...kids); return g; };
const WOOD = '#6b4a3a', DARK = '#1b2230', STEEL = '#8a8f98';

const BUILDERS = {
  // Two nods to shows he loves. gate: a ring of stone with nine chevrons, seven lit, and a standing pool. bluebox: a tall blue box
  // with a lamp on top. Neither carries a name or a sign; the visitor either knows or does not.
  gate: () => {
    const g = group(box(1.9, 0.2, 1, STEEL, 0, 0.1, 0.25)), R = 1.25, Y = 1.5;
    for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2, s = box(0.42, 0.3, 0.3, '#6f7480', Math.cos(a) * R, Y + Math.sin(a) * R, 0); s.rotation.z = a + Math.PI / 2; g.add(s); }
    for (let i = 0; i < 9; i++) { const a = Math.PI / 2 + i / 9 * Math.PI * 2, c = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.36), glow(i === 4 || i === 5 ? '#3a3f4a' : '#ff7a1a')); c.position.set(Math.cos(a) * (R + 0.08), Y + Math.sin(a) * (R + 0.08), 0); c.rotation.z = a; g.add(keep(c)); } // the two at the foot stay dark
    const pool = new THREE.Mesh(new THREE.CircleGeometry(R - 0.14, 24), new THREE.MeshBasicMaterial({ color: '#7fd8ff', transparent: true, opacity: 0.78, side: THREE.DoubleSide })); pool.position.y = Y;
    g.add(keep(pool));
    return g;
  },
  // inside the box: the six-sided console and its glass column, a hat stand, and the round things in the wall
  console: () => {
    const g = group(cyl(0.9, 1.15, 0.9, '#2f6f78', 0, 0.45, 0, 6), cyl(1.2, 0.9, 0.16, '#c9a45c', 0, 0.98, 0, 6), cyl(0.5, 0.5, 0.12, '#c9a45c', 0, 3, 0, 6));
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.9, 10), new THREE.MeshBasicMaterial({ color: '#8ff5ff', transparent: true, opacity: 0.75 })); column.position.y = 2; g.add(keep(column));
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + Math.PI / 6, l = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.12), glow(['#ff4fa3', '#39ff88', '#ffd166'][i % 3])); l.position.set(Math.cos(a) * 0.85, 1.09, Math.sin(a) * 0.85); g.add(keep(l)); }
    g.add(keep(new THREE.PointLight('#8ff5ff', 3, 9))); g.children.at(-1).position.y = 2.2;
    return g;
  },
  hatstand: () => group(cyl(0.3, 0.34, 0.08, WOOD, 0, 0.04, 0), cyl(0.05, 0.05, 1.8, WOOD, 0, 0.9, 0), box(0.7, 0.05, 0.05, WOOD, 0, 1.7, 0), box(0.16, 1.5, 0.05, '#b3261e', 0.3, 0.95, 0), box(0.16, 0.25, 0.05, '#ffd166', 0.3, 0.3, 0)),
  roundels: () => { const g = group(); for (let i = -3; i <= 3; i++) for (let j = 0; j < 2; j++) { const r = new THREE.Mesh(new THREE.CircleGeometry(0.3, 18), glow('#ffcf8a')); r.position.set(i * 1.15 + (j ? 0.57 : 0), 0.9 + j * 0.85, 0); g.add(keep(r)); } return g; },
  bluebox: () => {
    const B = '#1f3f8f', T = '#17306e', g = group(box(1.15, 0.12, 1.15, T, 0, 0.06, 0), box(1, 2, 1, B, 0, 1.12, 0), box(1.1, 0.14, 1.1, T, 0, 2.19, 0), box(0.8, 0.12, 0.8, T, 0, 2.32, 0), box(0.9, 0.16, 0.03, '#0b0914', 0, 2, 0.51), box(0.03, 1.8, 0.03, T, 0, 1.05, 0.51));
    for (const x of [-0.24, 0.24]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.03), glow('#dff6ff')); w.position.set(x, 1.68, 0.51); g.add(keep(w)); }
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.16, 8), glow('#ffffff')); lamp.position.y = 2.46; g.add(keep(lamp));
    return g;
  },
  bookshelf: it => {
    const g = group(box(1.4, 2, 0.5, WOOD, 0, 1, 0));
    const books = ['#ff4fa3', '#4fd1ff', '#39ff88', '#ffd166', '#c084fc', '#f8f9fa'];
    for (let s = 0; s < 3; s++) { g.add(box(1.3, 0.05, 0.45, '#5a3a2a', 0, 0.55 + s * 0.6, 0.02)); let x = -0.55; while (x < 0.55) { const w = 0.08 + Math.random() * 0.1, h = 0.3 + Math.random() * 0.2; g.add(box(w, h, 0.35, books[Math.floor(Math.random() * books.length)], x + w / 2, 0.58 + s * 0.6 + h / 2, 0.06)); x += w + 0.02; } }
    return g;
  },
  laptop: () => { // stack.json lives on an open laptop
    const base = box(0.9, 0.06, 0.6, DARK, 0, 0.73, 0), lid = box(0.9, 0.6, 0.05, DARK, 0, 1.05, -0.3), s = screen(0.8, 0.5, [36, 20, 44, 28, 16], '#39ff88');
    lid.rotation.x = -0.25; s.position.set(0, 1.06, -0.26); s.rotation.x = -0.25;
    return group(box(0.8, 0.7, 0.8, WOOD, 0, 0.35, 0), base, lid, keep(s));
  },
  bed: it => group(box(1.5, 0.3, 2.3, '#5a3a2a', 0, 0.15, 0), box(1.4, 0.25, 1.6, it.color, 0, 0.42, 0.3), box(1.1, 0.2, 0.5, '#e9e6f5', 0, 0.42, -0.8), box(1.5, 0.9, 0.08, '#5a3a2a', 0, 0.45, -1.15)),
  window: () => { const g = group(box(1.3, 1.1, 0.08, '#e9e6f5', 0, 1.5, 0)); const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.9), glow('#8fd3ff')); pane.position.set(0, 1.5, 0.05); g.add(pane, box(0.06, 0.9, 0.1, '#e9e6f5', 0, 1.5, 0.06), box(1.1, 0.06, 0.1, '#e9e6f5', 0, 1.5, 0.06), box(1.4, 0.08, 0.35, WOOD, 0, 0.92, 0.15), cyl(0.14, 0.18, 0.26, '#2a8a6a', -0.45, 1.09, 0.15)); const l = new THREE.PointLight('#8fd3ff', 1.2, 3); l.position.set(0, 1.5, 0.6); g.add(keep(l)); return g; },
  terminal: () => {
    const g = group(box(1.8, 0.1, 0.9, DARK, 0, 0.75, 0), box(0.1, 0.75, 0.1, STEEL, -0.8, 0.37, 0.35), box(0.1, 0.75, 0.1, STEEL, 0.8, 0.37, 0.35), box(0.1, 0.75, 0.1, STEEL, -0.8, 0.37, -0.35), box(0.1, 0.75, 0.1, STEEL, 0.8, 0.37, -0.35));
    g.add(box(0.5, 0.05, 0.3, '#2a2f45', 0, 0.9, -0.2), box(0.08, 0.3, 0.08, STEEL, 0, 1.05, -0.25), box(1.1, 0.7, 0.06, DARK, 0, 1.45, -0.25));
    const s = screen(1, 0.6, [30, 44, 18, 36, 24], '#39ff88'); s.position.set(0, 1.45, -0.21); g.add(keep(s));
    g.add(box(0.7, 0.04, 0.25, '#2a2f45', 0, 0.82, 0.15), box(0.14, 0.03, 0.2, '#2a2f45', 0.6, 0.82, 0.15));
    g.add(cyl(0.28, 0.28, 0.08, '#3b3660', 0, 0.45, 0.9), box(0.08, 0.4, 0.08, STEEL, 0, 0.25, 0.9), box(0.5, 0.5, 0.08, '#3b3660', 0, 0.75, 1.15), box(0.55, 0.08, 0.5, '#3b3660', 0, 0.5, 0.9));
    const l = new THREE.PointLight('#39ff88', 1.5, 3); l.position.set(0, 1.3, 0.6); g.add(keep(l));
    return g;
  },
  poster: (it, b) => { // a project on an easel with a lit title
    const g = group(box(0.06, 1.7, 0.06, WOOD, -0.35, 0.85, 0.15), box(0.06, 1.7, 0.06, WOOD, 0.35, 0.85, 0.15), box(0.06, 1.7, 0.06, WOOD, 0, 0.85, -0.25), box(1.1, 0.8, 0.06, '#fbf7f2', 0, 1.1, 0.1), box(0.8, 0.5, 0.02, it.color, 0, 1.15, 0.14));
    const s = sign(it.label, b?.neon || '#4fd1ff', 1); s.position.set(0, 0.8, 0.15); g.add(keep(s));
    return g;
  },
  menu: (it, b) => { // a chalkboard leaning back; the title and the lines sit on its face
    const board = box(1, 1.3, 0.06, '#15121c', 0, 0.75, 0.08), face = keep(group()), s = sign('menu', b?.neon || '#4fd1ff', 0.8), lines = screen(0.6, 0.5, [20, 30, 16, 26, 22], '#fbf7f2');
    board.rotation.x = face.rotation.x = -0.12; face.position.copy(board.position); s.position.set(0, 0.38, 0.06); lines.position.set(0, -0.12, 0.06); face.add(s, lines);
    return group(board, face, box(1.1, 0.06, 0.06, WOOD, 0, 1.42, 0));
  },
  form: (it, b) => { const g = group(box(2.2, 0.9, 0.9, WOOD, 0, 0.45, 0), box(2.3, 0.08, 1, '#3a2a2a', 0, 0.93, 0), box(0.5, 0.35, 0.4, DARK, 0.7, 1.15, 0)); const s = screen(0.4, 0.25, [24, 12, 30], '#4fd1ff'); s.position.set(0.7, 1.2, 0.21); const sg = sign('order', b?.neon || '#4fd1ff', 1.6); sg.position.set(0, 0.5, 0.48); g.add(keep(s), keep(sg), box(0.5, 0.3, 0.4, '#fbf7f2', -0.6, 1.12, 0), box(0.04, 0.2, 0.04, '#ff4fa3', -0.45, 1.37, 0.1)); return g; },
  tracker: () => { const g = group(box(0.9, 0.9, 0.8, '#3b3660', 0, 0.9, 0), box(0.7, 0.5, 0.6, '#3b3660', 0, 0.25, 0), cyl(0.05, 0.05, 0.5, STEEL, 0.3, 1.5, -0.2)); const s = screen(0.7, 0.5, [40, 20, 48, 12, 30], '#ff4fa3'); s.position.set(0, 0.98, 0.41); g.add(keep(s)); return g; },
  espresso: () => group(box(1, 0.9, 0.7, STEEL, 0, 0.45, 0), box(1.1, 0.12, 0.8, '#5a4a5e', 0, 0.96, 0), cyl(0.06, 0.06, 0.3, '#15121c', -0.2, 0.4, 0.4), cyl(0.06, 0.06, 0.3, '#15121c', 0.2, 0.4, 0.4), box(0.3, 0.1, 0.3, '#15121c', 0, 0.3, 0.38), cyl(0.1, 0.08, 0.14, '#fbf7f2', -0.2, 0.17, 0.4, 8), cyl(0.1, 0.08, 0.14, '#fbf7f2', 0.2, 0.17, 0.4, 8), box(0.6, 0.25, 0.2, '#3b3660', 0, 0.75, 0.37)),
  book: () => { const g = group(box(0.3, 0.9, 0.3, WOOD, 0, 0.45, 0), box(0.8, 0.05, 0.6, '#5a3a2a', 0, 0.92, 0)); const l = box(0.4, 0.03, 0.55, '#fbf7f2', -0.2, 0.98, 0), r = box(0.4, 0.03, 0.55, '#fbf7f2', 0.2, 0.98, 0); l.rotation.z = 0.15; r.rotation.z = -0.15; g.add(l, r); return g; },
  link: () => { const g = group(cyl(0.05, 0.05, 1.3, STEEL, 0, 0.65, 0), cyl(0.45, 0.45, 0.08, '#fbf7f2', 0, 1.5, 0, 24)); g.children[1].rotation.x = Math.PI / 2; g.add(box(0.04, 0.3, 0.03, '#15121c', 0, 1.6, 0.05), box(0.25, 0.04, 0.03, '#ff4fa3', 0.1, 1.5, 0.05)); return g; },
  rack: () => { const g = group(box(0.9, 2, 0.7, DARK, 0, 1, 0)); for (let i = 0; i < 6; i++) { g.add(box(0.8, 0.22, 0.05, '#2a2f45', 0, 0.3 + i * 0.3, 0.36)); const led = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.02), glow(i % 2 ? '#39ff88' : '#ff4fa3')); led.position.set(0.3, 0.3 + i * 0.3, 0.4); g.add(led); } return g; },
  database: () => { const g = group(); for (let i = 0; i < 3; i++) { g.add(cyl(0.7, 0.7, 0.55, '#1f3b4a', 0, 0.3 + i * 0.62, 0, 18)); const rim = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.04, 6, 24), glow(i % 2 ? '#4fd1ff' : '#39ff88')); rim.rotation.x = Math.PI / 2; rim.position.y = 0.58 + i * 0.62; g.add(rim); } return g; },
  dish: () => { const g = group(box(0.5, 0.5, 0.5, DARK, 0, 0.25, 0), cyl(0.08, 0.08, 1.2, STEEL, 0, 1.1, 0)); const d = outlined(new THREE.Mesh(new THREE.ConeGeometry(0.9, 0.4, 14, 1, true), toon({ color: '#cfd8ff', side: THREE.DoubleSide }))); d.rotation.x = -1; d.position.set(0, 1.9, 0.2); const tip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), glow('#ff4fa3')); tip.position.set(0, 2.1, 0.75); g.add(d, tip); return g; },
  sign: () => { const g = group(box(0.1, 1.2, 0.1, WOOD, 0, 0.6, 0), box(1.3, 0.7, 0.08, '#fbf7f2', 0, 1.3, 0)); const t = screen(1.1, 0.5, [40, 30, 44, 24], '#15121c'); t.position.set(0, 1.3, 0.05); g.add(t); return g; },
  interview: () => { const g = group(box(0.5, 0.5, 1.6, WOOD, -0.7, 0.25, 0), box(0.5, 0.5, 1.6, WOOD, 0.7, 0.25, 0), box(0.5, 0.9, 0.1, WOOD, -0.7, 0.45, -0.8), box(0.5, 0.9, 0.1, WOOD, 0.7, 0.45, -0.8), box(0.7, 0.08, 1.2, '#5a3a2a', 0, 0.75, 0), box(0.1, 0.7, 0.1, STEEL, 0, 0.4, 0)); g.add(cyl(0.04, 0.04, 0.35, STEEL, 0, 0.95, 0), cyl(0.08, 0.08, 0.14, '#15121c', 0, 1.15, 0, 8)); const led = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), glow('#ff4fa3')); led.position.set(0.06, 1.2, 0.06); g.add(led); return g; },
  dog: () => { // Mochi: black, one good eye, tail up
    const K = '#1a1a1e', g = group(box(0.5, 0.36, 0.95, K, 0, 0.36, 0), box(0.42, 0.4, 0.42, K, 0, 0.62, 0.52), box(0.26, 0.2, 0.3, K, 0, 0.5, 0.82));
    [-0.18, 0.18].forEach(x => { const e = box(0.1, 0.3, 0.14, K, x * 1.4, 0.6, 0.45); e.rotation.z = x < 0 ? 0.35 : -0.35; g.add(e); });
    [[-0.17, 0.18], [0.17, 0.18], [-0.17, -0.3], [0.17, -0.3]].forEach(([x, z]) => g.add(box(0.12, 0.2, 0.12, K, x, 0.1, z)));
    const tail = box(0.08, 0.4, 0.08, K, 0, 0.6, -0.5); tail.rotation.x = 0.5; g.add(tail);
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.02), glow('#39ff88')); eye.position.set(-0.11, 0.68, 0.74); // the good one
    const shut = box(0.1, 0.02, 0.02, '#3a3a40', 0.11, 0.68, 0.74); // the other one, closed for good
    const nose = box(0.1, 0.07, 0.03, '#2a2f45', 0, 0.52, 0.98), collar = box(0.46, 0.06, 0.46, '#ff4fa3', 0, 0.45, 0.42), tag = box(0.08, 0.1, 0.02, '#ffd166', 0, 0.38, 0.66);
    g.add(eye, shut, nose, collar, tag); return g;
  },
  mirror: () => { const g = group(box(0.9, 1.9, 0.08, '#3b3660', 0, 1.0, 0)); const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 1.7), glow('#9ff0ff')); glass.position.set(0, 1.0, 0.05); const shine = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 1.5), glow('#ffffff')); shine.position.set(-0.18, 1.0, 0.06); shine.rotation.z = 0.25; g.add(glass, shine); return g; },
  record: () => { const g = group(box(0.9, 0.6, 0.6, WOOD, 0, 0.3, 0), box(0.8, 0.08, 0.55, DARK, 0, 0.64, 0), cyl(0.22, 0.22, 0.03, '#15121c', -0.1, 0.7, 0, 20)); const label = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.035, 12), glow('#ff4fa3')); label.position.set(-0.1, 0.7, 0); const arm = box(0.3, 0.03, 0.03, STEEL, 0.2, 0.72, 0.1); arm.rotation.y = 0.5; g.add(label, arm); return g; },
  photo: () => { // a framed photo hung on a wall: two people and a small black dog
    const g = group(box(0.9, 0.7, 0.06, WOOD, 0, 1.7, 0));
    const pane = (w, h, c, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glow(c)); m.position.set(x, y, z); return m; };
    g.add(pane(0.76, 0.56, '#9fd8ff', 0, 1.7, 0.035), pane(0.76, 0.16, '#7bc47f', 0, 1.5, 0.037),
      pane(0.14, 0.26, '#15121c', -0.15, 1.6, 0.04), pane(0.1, 0.1, '#f1c9a5', -0.15, 1.78, 0.04), pane(0.14, 0.24, '#ff4fa3', 0.04, 1.59, 0.04), pane(0.1, 0.1, '#f1c9a5', 0.04, 1.76, 0.04),
      pane(0.16, 0.1, '#15121c', 0.25, 1.49, 0.04), pane(0.08, 0.08, '#15121c', 0.32, 1.56, 0.04));
    return g;
  },
  bass: it => { // a bass guitar leaning on a stand: long neck, four strings
    const c = it.color || '#b3261e', g = group(box(0.55, 0.06, 0.42, DARK, 0, 0.03, 0), cyl(0.03, 0.03, 0.8, STEEL, 0, 0.42, -0.14));
    const b = group(box(0.46, 0.58, 0.09, c, 0, 0.45, 0), box(0.18, 0.2, 0.09, c, -0.15, 0.8, 0), box(0.14, 0.14, 0.09, c, 0.16, 0.76, 0), box(0.2, 0.3, 0.02, '#fbf7f2', 0.07, 0.42, 0.05),
      box(0.2, 0.05, 0.03, DARK, 0, 0.5, 0.06), box(0.2, 0.05, 0.03, DARK, 0, 0.36, 0.06), box(0.09, 1.0, 0.05, '#c9a36b', 0, 1.22, 0), box(0.15, 0.22, 0.05, c, 0, 1.82, 0));
    for (let i = 0; i < 4; i++) { b.add(box(0.008, 1.5, 0.008, '#e9e6f5', -0.03 + i * 0.02, 1.0, 0.04), cyl(0.02, 0.02, 0.05, STEEL, i < 2 ? -0.1 : 0.1, 1.77 + (i % 2) * 0.09, 0)); }
    b.position.y = 0.08; b.rotation.x = -0.12; g.add(b); return g;
  },
  tv: () => { // a TV on a low stand, a console and two controllers
    const g = group(box(1.6, 0.4, 0.45, WOOD, 0, 0.2, 0), box(0.3, 0.12, 0.2, DARK, 0, 0.46, -0.08), box(1.5, 0.86, 0.08, DARK, 0, 0.96, -0.08),
      box(0.42, 0.09, 0.28, '#f8f9fa', -0.48, 0.445, 0.04), box(0.2, 0.05, 0.12, '#15121c', 0.28, 0.425, 0.1), box(0.2, 0.05, 0.12, '#ff4fa3', 0.55, 0.425, 0.06));
    const scr = keep(screen(1.36, 0.72, [30, 44, 22, 38, 26], '#39ff88')); scr.position.set(0, 0.96, -0.035);
    const led = keep(new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.02), glow('#4fd1ff'))); led.position.set(-0.48, 0.45, 0.185);
    g.add(scr, led); return g;
  },
  manga: () => { // a low shelf of manga and webtoon volumes, all one size, with a stack left out on top
    // an open case: back, two sides, top; a solid box would hide the volumes
    const g = group(box(1.2, 1.1, 0.05, WOOD, 0, 0.55, -0.175), box(0.06, 1.1, 0.4, WOOD, -0.57, 0.55, 0), box(0.06, 1.1, 0.4, WOOD, 0.57, 0.55, 0), box(1.2, 0.05, 0.4, WOOD, 0, 1.08, 0)), cols = ['#ff4fa3', '#f8f9fa', '#4fd1ff', '#15121c', '#ffd166', '#39ff88', '#c084fc'];
    for (let s = 0; s < 2; s++) { g.add(box(1.1, 0.04, 0.36, '#5a3a2a', 0, 0.12 + s * 0.5, 0.02)); for (let i = 0; i < 15; i++) g.add(box(0.06, 0.36, 0.28, cols[(i * 3 + s) % cols.length], -0.49 + i * 0.07, 0.33 + s * 0.5, 0.04)); }
    for (let i = 0; i < 3; i++) { const v = box(0.3, 0.05, 0.22, cols[i * 2], 0.3, 1.13 + i * 0.055, 0); v.rotation.y = i * 0.25; g.add(v); }
    return g;
  },
  scroll: () => { const g = group(cyl(0.06, 0.06, 0.9, WOOD, -0.4, 1.1, 0), cyl(0.06, 0.06, 0.9, WOOD, 0.4, 1.1, 0), box(0.8, 0.8, 0.02, '#fbf7f2', 0, 1.1, 0)); const t = screen(0.7, 0.6, [40, 36, 44, 30, 38], '#15121c'); t.position.set(0, 1.1, 0.02); g.add(t, box(0.3, 1, 0.3, WOOD, 0, 0.5, -0.2)); return g; },
};
const BY_LABEL = { bookshelf: 'bookshelf', 'stack.json': 'laptop', window: 'window', 'espresso machine': 'espresso', 'the build': 'rack', 'the prompt': 'scroll' };

// Returns a Group for the exhibit, or null when there is no prop for it (the caller falls back to a crate).
export function prop(it, b, isProject) {
  const kind = BUILDERS[it.prop] ? it.prop : BUILDERS[it.kind] ? it.kind : isProject ? 'poster' : BY_LABEL[it.label];
  if (!kind && /^[a-z0-9-]+$/.test(it.prop || '')) return useModel(new THREE.Group(), it.prop, { color: it.color }); // a look picked in /admin that has no code-built stand-in
  return kind ? useModel(BUILDERS[kind](it, b), kind, { color: it.color }) : null;
}
// Non-interactive room dressing (a building's `decor` in content.js): a model and nothing else, so no file means no object.
export const decor = d => useModel(new THREE.Group(), d.model, d);
export const preload = names => [...Object.keys(BUILDERS), ...names].forEach(n => loadModel(n));
