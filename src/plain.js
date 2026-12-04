// The plain resume's host: the in-game Jon-Luke (the same model, loader and clips as the game) on a transparent canvas
// over the page. On load he walks in, waves, runs to the parts worth seeing and points, then sits on the floor in the
// corner until someone talks to him; the chat is the game's /api/chat with the same visitor cookie. Markup: server.js.
import * as THREE from 'three';
import { character, pose, play, hasModel } from './characters.js';

const $ = id => document.getElementById(id), twin = $('twin'), hint = twin.querySelector('b'), box = $('chat'), log = box.querySelector('.log'), form = box.querySelector('form'), input = form.querySelector('input');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = ms => new Promise(r => setTimeout(r, ms));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// --- the stage: one CSS pixel is one unit, y down, his feet at (x, y)
const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.domElement.id = 'stage'; document.body.append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(0, 1, 0, -1, -1000, 1000);
camera.position.z = 500;
scene.add(new THREE.HemisphereLight('#fff6e8', '#5a4a6a', 1.2));
const sun = new THREE.DirectionalLight('#ffe9d6', 1.6); sun.position.set(200, 400, 500); scene.add(sun);
const fit = () => { renderer.setSize(innerWidth, innerHeight); camera.right = innerWidth; camera.bottom = -innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', fit); fit();
const HEIGHT = innerWidth < 600 ? 120 : 170; // px tall; character() makes him 1.5 units
const him = character('owner', new THREE.Object3D()); him.scale.setScalar(HEIGHT / 1.5); scene.add(him);
const BW = Math.round(HEIGHT * 0.65), BH = HEIGHT + 10; // the button that follows him, for clicks and the keyboard
twin.style.width = `${BW}px`; twin.style.height = `${BH}px`;
const YAW = { down: 0, up: Math.PI, left: -Math.PI / 2, right: Math.PI / 2 };

const seat = () => ({ x: innerWidth - 90, y: innerHeight - 4 }); // bottom-right corner, under the chat panel
const pos = { x: innerWidth + 100, y: innerHeight - 4 };
let target = null, running = false, facing = 'down', act = 'idle', arrived = null; // act: idle | wave | point | sitfloor
const clock = new THREE.Clock();
function frame() {
  const dt = still ? 0 : clock.getDelta();
  if (target) {
    const dx = target.x - pos.x, dy = target.y - pos.y, d = Math.hypot(dx, dy), step = (running ? 420 : 170) * dt;
    if (d <= step) { pos.x = target.x; pos.y = target.y; target = null; arrived?.(); }
    else { pos.x += dx / d * step; pos.y += dy / d * step; facing = dx < 0 ? 'left' : 'right'; }
  }
  him.position.set(pos.x, -pos.y, 0);
  const u = him.userData;
  if (target || act === 'idle' || !u.model) pose(him, { facing, moving: !!target, dashing: running, camera, dt });
  else { u.mixer.update(dt); him.rotation.set(0, YAW[facing], 0); u.model.position.set(0, u.floor, 0); play(him, act); }
  twin.style.left = `${pos.x - BW / 2}px`; twin.style.top = `${pos.y - BH}px`;
  const side = pos.y < BH + 80; twin.classList.toggle('side', side); // near the top, the bubble goes beside him (under his feet on a phone) instead of off the screen
  if (!hint.hidden) { const w = hint.offsetWidth; hint.style.left = `${side && innerWidth >= 600 ? -w - 6 : clamp(pos.x - w / 2, 8, innerWidth - 8 - w) - (pos.x - BW / 2)}px`; } // centred on him, kept on the screen
  renderer.render(scene, camera);
}
const loop = () => { if (document.hidden) return; frame(); if (!still) requestAnimationFrame(loop); };
document.addEventListener('visibilitychange', () => { if (!document.hidden) { clock.getDelta(); loop(); } });
loop();

// --- directing him
const go = (to, run = false) => new Promise(res => { target = to; running = run; arrived = () => { facing = 'down'; res(); }; });
const bubble = text => { hint.textContent = text || ''; hint.hidden = !text; };
const doing = (what, face = 'down') => { act = what; facing = face; };
const sit = () => { doing('sitfloor'); bubble('Questions? Click me.'); };
let tour = true; // false once the visitor talks to him: the tour stops where it is
const byText = (sel, text) => [...document.querySelectorAll(sel)].find(e => e.textContent.includes(text));
const stops = [
  [() => byText('h2', 'Projects'), 'The work. The ones up here are the ones I would show first.'],
  [() => byText('h2', 'Experience'), 'Ten years of it. What I do now is at the top.'],
  [() => byText('.play', 'game'), 'And the full version is a game. I live in it; come find me.'],
];
async function show() {
  const t0 = performance.now();
  while (!hasModel(him) && performance.now() - t0 < 8000) await wait(100); // no model: nothing to see, the chat still works
  if (!hasModel(him) || still || sessionStorage.plainTour) { Object.assign(pos, seat()); return sit(); } // once per tab; a reload does not replay it
  sessionStorage.plainTour = 1;
  await go({ x: clamp(innerWidth * 0.55, BW, innerWidth - BW), y: pos.y });
  if (!tour) return;
  doing('wave'); bubble("Hi. I'm Jon-Luke, the in-game one. Ten seconds, then I'll get out of the way.");
  await wait(3200);
  for (const [find, text] of stops) {
    const el = find(); if (!el || !tour) continue;
    bubble(''); doing('idle');
    el.scrollIntoView({ block: 'center', behavior: 'smooth' }); await wait(700);
    const r = el.getBoundingClientRect();
    await go({ x: clamp(r.right + 70, BW, innerWidth - BW), y: clamp(r.bottom + 6, BH + 10, innerHeight - 4) }, true);
    if (!tour) return;
    doing('point', 'left'); bubble(text);
    await wait(2800);
  }
  if (!tour) return;
  bubble(''); doing('idle');
  await go(seat(), true);
  if (tour) sit();
}
show();

// --- the chat
const linked = /[?&](for|from)=/.test(location.search) ? fetch('/api/invite?' + location.search.slice(1)).catch(() => {}) : Promise.resolve(); // bind the link to this visitor, as the game does on load
const line = (cls, text) => { const p = document.createElement('p'); p.className = cls; p.textContent = text; log.append(p); log.scrollTop = log.scrollHeight; return p; };
let busy = false;
async function send(message) { // null: the visitor just opened the panel
  busy = true; input.disabled = true;
  const p = line('him', '. . .');
  try {
    await linked;
    const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ room: 'plain', message, local: { page: 'the plain HTML resume at /plain, where you are a small helper in the corner; no rooms here, the game is at /', hour: new Date().getHours(), lang: navigator.language } }) });
    if (!r.ok) throw new Error(r.statusText);
    const rd = r.body.getReader(), dec = new TextDecoder(); let t = '';
    for (;;) { const { value, done } = await rd.read(); if (done) break; t += dec.decode(value, { stream: true }); p.textContent = t; log.scrollTop = log.scrollHeight; }
    if (!t) throw new Error('empty');
  } catch { p.textContent = 'My brain is offline right now. The contact line at the top of the page reaches the real one.'; }
  busy = false; input.disabled = false; input.focus();
}
const toggle = open => {
  box.hidden = !open; twin.setAttribute('aria-expanded', open);
  tour = false; bubble('');
  if (!open) { sit(); return twin.focus(); }
  doing('idle'); if (pos.x !== seat().x) go(seat(), true); // he stands up by the panel to talk
  input.focus(); if (!log.children.length) send(null);
};
twin.onclick = () => toggle(box.hidden);
box.querySelector('.x').onclick = () => toggle(false);
box.onkeydown = e => { if (e.key === 'Escape') toggle(false); };
form.onsubmit = e => { e.preventDefault(); const q = input.value.trim(); if (!q || busy) return; input.value = ''; line('you', q); send(q); };
