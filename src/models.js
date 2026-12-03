import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { toonGradient } from './pixel.js';

// Blender-made buildings, props and room dressing: /models/props/<name>.glb, built by assets/build_town.py.
// A file is fetched once and cloned per use. Materials become toon; one named Glow* is drawn unlit; one named
// Tint or GlowTint takes the colour of the item using the model. Until a file arrives (or if it never does) the caller's
// code-built object stays on screen.
const loader = new GLTFLoader(), cache = {};
const INK = new THREE.MeshBasicMaterial({ color: '#15121c', side: THREE.BackSide });

function prepare(scene, ink) {
  scene.updateMatrixWorld(true);
  const mats = new Map(), hull = [];
  scene.traverse(o => {
    if (!o.isMesh) return;
    const src = o.material, lit = !/^Glow/.test(src.name);
    if (!mats.has(src)) { const m = lit ? new THREE.MeshToonMaterial({ color: src.color, gradientMap: toonGradient() }) : new THREE.MeshBasicMaterial({ color: src.color }); m.name = src.name; mats.set(src, m); }
    o.material = mats.get(src);
    if (lit) hull.push(new THREE.BufferGeometry().setAttribute('position', o.geometry.getAttribute('position').clone()).setIndex(o.geometry.index.clone()).applyMatrix4(o.matrixWorld));
  });
  if (hull.length) { // ink outline: one inverted hull for the whole model, pushed out along smoothed normals so flat-shaded corners stay closed
    const g = mergeVertices(mergeGeometries(hull)); g.computeVertexNormals();
    const p = g.getAttribute('position'), n = g.getAttribute('normal');
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * ink, p.getY(i) + n.getY(i) * ink, p.getZ(i) + n.getZ(i) * ink);
    g.deleteAttribute('normal');
    scene.add(new THREE.Mesh(g, INK));
  }
  return scene;
}

export const progress = { total: 0, done: 0 };
export const loadModel = (name, ink = 0.02) => cache[name] ??= (progress.total++, new Promise(res => loader.load(`/models/props/${name}.glb`, g => res(prepare(g.scene, ink)), undefined, () => res(null))).then(m => { progress.done++; return m; }));
// Everything requested so far: the loading screen waits on this.
export const allModels = () => Promise.all(Object.values(cache));

// Swap what is in `g` for the model once it is there. Children flagged userData.keep stay: lights, neon text, screens.
export function useModel(g, name, { color, ink } = {}) {
  loadModel(name, ink).then(tpl => {
    if (!tpl) return; // no file: the code-built object stays
    const m = tpl.clone();
    if (color) m.traverse(o => { if (/Tint$/.test(o.material?.name)) { o.material = o.material.clone(); o.material.color.set(color); } });
    for (const k of [...g.children]) if (!k.userData.keep) { g.remove(k); k.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); }
    g.add(m);
  });
  return g;
}
