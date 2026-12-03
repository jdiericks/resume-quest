import * as THREE from 'three';
import { canvasTex } from './pixel.js';

// Sky, light and weather follow the owner's real hour and the weather where he lives.
const SKIES = {
  night: ['#06040f', '#141033', '#2a1b4a'], dawn: ['#1b1440', '#8a3f6e', '#ffb08a'],
  day: ['#4fa3e3', '#8fd3ff', '#dff3ff'], dusk: ['#0d0a22', '#3a1d5c', '#c86a8e'],
};
const LIGHT = { // hemisphere sky, hemisphere ground, sun color, hemi intensity, sun intensity, fog, lamps
  night: ['#5a4fa8', '#120c20', '#8a7bff', 0.7, 0.5, '#141033', 3.5], dawn: ['#d9a3ff', '#2a1a3a', '#ffb3c8', 1.0, 1.2, '#5a2a5e', 2.5],
  day: ['#ffffff', '#4f7a4f', '#fff6d6', 1.4, 1.6, '#8fd3ff', 0], dusk: ['#b39dff', '#2a1a3a', '#ffb3c8', 1.1, 1.4, '#3a1d5c', 3],
};
export const phaseOf = hour => hour >= 21 || hour < 5 ? 'night' : hour < 8 ? 'dawn' : hour < 17 ? 'day' : 'dusk';
const skyTex = cols => canvasTex(1, 128, g => { const grad = g.createLinearGradient(0, 0, 0, 128); cols.forEach((c, i) => grad.addColorStop(i / (cols.length - 1), c)); g.fillStyle = grad; g.fillRect(0, 0, 1, 128); });

export function initAmbience({ scene, hemi, sun, lamps, camera, reduced }) {
  const skies = {};
  let phase = null, rain = null, weather = null;
  const rainGeo = new THREE.BufferGeometry();
  const N = reduced ? 0 : 600, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 30; pos[i * 3 + 1] = Math.random() * 12; pos[i * 3 + 2] = (Math.random() - 0.5) * 30; }
  rainGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const rainMat = new THREE.PointsMaterial({ color: '#cfe8ff', size: 0.06, transparent: true, opacity: 0.7, depthWrite: false });

  function apply(hour) {
    const ph = phaseOf(hour);
    if (ph === phase) return;
    phase = ph;
    scene.background = skies[ph] ??= skyTex(SKIES[ph]);
    const [hs, hg, sc, hi, si, fog, lamp] = LIGHT[ph];
    hemi.color.set(hs); hemi.groundColor.set(hg); hemi.intensity = hi;
    sun.color.set(sc); sun.intensity = si;
    scene.fog.color.set(fog);
    for (const l of lamps) l.intensity = lamp;
  }
  function setWeather(w) {
    weather = w;
    const wet = w && (w.code >= 51 && w.code <= 67 || w.code >= 80 && w.code <= 82 || w.code >= 95);
    const snow = w && w.code >= 71 && w.code <= 77;
    scene.fog.near = w && (w.code === 45 || w.code === 48) ? 6 : 16;
    if ((wet || snow) && !rain && N) { rain = new THREE.Points(rainGeo, rainMat); rainMat.color.set(snow ? '#ffffff' : '#cfe8ff'); rainMat.size = snow ? 0.12 : 0.06; scene.add(rain); }
    if (!(wet || snow) && rain) { scene.remove(rain); rain = null; }
  }
  async function refresh() {
    try { setWeather(await (await fetch('/api/weather-owner')).json()); } catch { /* sky stays dry */ }
  }
  refresh(); setInterval(refresh, 900e3);
  function update(dt) {
    if (!rain) return;
    const a = rainGeo.attributes.position, v = weather?.code >= 71 && weather.code <= 77 ? 2.5 : 9;
    for (let i = 0; i < N; i++) { let y = a.array[i * 3 + 1] - v * dt; if (y < 0) y += 12; a.array[i * 3 + 1] = y; }
    a.needsUpdate = true;
    rain.position.set(camera.position.x, 0, camera.position.z - 6);
  }
  return { apply, update, get phase() { return phase; }, get weather() { return weather; } };
}
