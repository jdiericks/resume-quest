import * as THREE from 'three';
import gsap from 'gsap';
import { groundTexture, wallTexture, stripeTexture, doorTexture, plankTexture, neonSign, screenTexture, emoteTexture, skyTexture, toonGradient, sheetFor } from './pixel.js';
import { say, ask, advance, cancel, dialogOpen, inputActive, overlayOpen, converse, prompt, toast, fade, lines, flash, motion, terminal, contactForm, strip, titleCard, impact, landing, skill } from './dialog.js';
import { arcade } from './arcade.js';
import { ALIEN, buildAlien } from './alien.js';
import { initAmbience } from './ambience.js';
import { initQuest, visitorCard, stickers } from './quest.js';
import { prop, decor, preload } from './props.js';
import { useModel, allModels, progress as modelProgress } from './models.js';
import { character, pose, preloadCharacters, progress as characterProgress } from './characters.js';
import { initBlocks, decorateYard } from './blocks.js';
import { initPresence } from './presence.js';
import { initShrine } from './shrine.js';
import { openDesktop } from './desktop.js';
import { sound } from './sound.js';
import { track, listeners, chat, setName, me, forget, invite, ask as shellAsk, sendContact } from './track.js';
import { touch, initTouch } from './touch.js';
import { OWNER, OWNER_FULL, COLS, ROWS, STREET, SPAWN, BUILDINGS, STICKERS, TESTIMONIALS, PROJECTS, STACK, STACK_JSON, OUTSIDE, VAULT_CODE, DIG, SHIP, ownerStatus } from './content.js';
// Easter egg, for whoever opens the console: where the source is, and where to start digging.
console.log('%cPORTFOLIO QUEST%c\nReading the console? The source is at github.com/jdiericks/resume-quest.\nThe PC in the office has a terminal of its own. Start with: ls -a', 'font: 700 16px monospace; color: #ff4fa3', 'font: 12px monospace');
const M = OUTSIDE.margin;
const TOWN = BUILDINGS;

if (new URLSearchParams(location.search).get('mode') === 'plain') location.replace('/plain');
const tx = x => x - COLS / 2 + 0.5, tz = z => z - ROWS / 2 + 0.5;
// Reduced motion: OS preference or the HUD toggle. No dash lines, dust, bobbing or camera tweens.
motion.reduced = localStorage.motion ? localStorage.motion === 'off' : matchMedia('(prefers-reduced-motion: reduce)').matches;
document.getElementById('motion').textContent = `motion: ${motion.reduced ? 'off' : 'on'}`;
document.getElementById('motion').onclick = () => { localStorage.motion = motion.reduced ? 'on' : 'off'; location.reload(); };
const ROOM = { w: 10, d: 8 };
const WALK = 4, DASH = 7.5, GRAVITY = 22, JUMP = 8;
const FRAME = { down: 0, up: 2, left: 4, right: 4 };
const facingOf = (dx, dz) => Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'right' : 'left') : dz > 0 ? 'down' : 'up';

// --- renderer, camera, lights ---
const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setPixelRatio(1); // chunky pixels on purpose
renderer.setSize(innerWidth, innerHeight);
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = skyTexture();
scene.fog = new THREE.Fog('#3a1d5c', 16, 34);
const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.1, 100);
const cam = { y: 8, z: 8 };
const hemi = new THREE.HemisphereLight('#b39dff', '#2a1a3a', 1.1); scene.add(hemi);
const lamps = [];
const sun = new THREE.DirectionalLight('#ffb3c8', 1.4);
sun.position.set(-4, 8, 6);
scene.add(sun);
const world = new THREE.Group(), room = new THREE.Group(), fx = new THREE.Group();
room.visible = false;
scene.add(world, room, fx);

const toon = o => new THREE.MeshToonMaterial({ gradientMap: toonGradient(), ...o });
const glow = color => new THREE.MeshBasicMaterial({ color });
const outlined = (mesh, s = 1.05) => { const o = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ color: '#15121c', side: THREE.BackSide })); o.scale.setScalar(s); mesh.add(o); return mesh; };
const box = (w, h, d, mat) => outlined(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat));
const keep = o => { o.userData.keep = true; return o; }; // survives the swap to a Blender model (models.js)
const signPlane = (text, color, w = 3.2) => new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.1875), new THREE.MeshBasicMaterial({ map: neonSign(text, color), transparent: true }));

const colliders = { world: [], room: [], under: [], alien: [] }; // under: the dungeon below the town, so nothing on the surface blocks or prompts down there
const interactables = { world: [], room: [], under: [], alien: [] };
const roomTweens = [];

// --- manga concentration lines (SVG overlay) ---
document.getElementById('lines').innerHTML = Array.from({ length: 56 }, (_, i) => {
  const a = i / 56 * Math.PI * 2, r0 = 28 + Math.random() * 14, w = 0.25 + Math.random() * 0.6;
  return `<line x1="${50 + Math.cos(a) * r0}" y1="${50 + Math.sin(a) * r0}" x2="${50 + Math.cos(a) * 90}" y2="${50 + Math.sin(a) * 90}" stroke="#15121c" stroke-width="${w}" stroke-linecap="round"/>`;
}).join('');

// --- overworld ---
const paths = new Set();
const doorXs = TOWN.map(b => b.x + Math.floor(b.w / 2));
TOWN.forEach((b, i) => { for (let z = b.z + b.d; z <= STREET; z++) paths.add(`${doorXs[i]},${z}`); });
for (let x = Math.min(...doorXs); x <= Math.max(...doorXs); x++) paths.add(`${x},${STREET}`);
const yardPaths = new Set([...paths].map(k => k.split(',').map(Number)).map(([x, z]) => `${x + M},${z + M}`));
const ground = new THREE.Mesh(new THREE.PlaneGeometry(COLS + 2 * M, ROWS + 2 * M), toon({ map: groundTexture(COLS + 2 * M, ROWS + 2 * M, yardPaths, { x0: M, x1: M + COLS, z0: M, z1: M + ROWS }) }));
ground.rotation.x = -Math.PI / 2;
world.add(ground);

const doors = [];
const occupied = new Set();
for (const b of TOWN) {
  for (let x = b.x - 1; x <= b.x + b.w; x++) for (let z = b.z - 2; z <= b.z + b.d + 1; z++) occupied.add(`${x},${z}`);
  const g = new THREE.Group();
  g.position.set(tx(b.x) + (b.w - 1) / 2, 0, tz(b.z) + (b.d - 1) / 2);
  const h = building(b, g);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.3), glow('#fff'));
  door.material.map = doorTexture(); door.position.set(0, 0.65, b.d / 2 + 0.02);
  const lamp = new THREE.PointLight(b.neon, 2.5, 6); lamp.position.set(0, h + 0.4, b.d / 2 + 1); lamps.push(lamp);
  g.add(keep(door), keep(lamp));
  useModel(g, `building-${b.kind}`, { ink: 0.04 }); // the primitives below stay until (or unless) the model loads
  world.add(g);
  colliders.world.push({ x0: g.position.x - b.w / 2 - 0.3, x1: g.position.x + b.w / 2 + 0.3, z0: g.position.z - b.d / 2 - 0.3, z1: g.position.z + b.d / 2 + 0.3 });
  doors.push({ b, x: g.position.x, z: g.position.z + b.d / 2 + 0.3 });
}
// Three silhouettes: gabled house with porch, flat-roofed office tower, low cafe with awning and terrace.
// These primitives are the fallback for /models/props/building-<kind>.glb; the neon names and the beacon are kept on the model.
function building(b, g) {
  const { w, d } = b;
  if (b.kind === 'house') {
    const h = 2.4;
    const walls = box(w, h, d, toon({ map: wallTexture(b.color, w, h, 'brick') })); walls.position.y = h / 2;
    const roof = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, w + 0.8, 3), toon({ color: b.roof })));
    roof.rotation.z = Math.PI / 2; roof.rotation.y = Math.PI / 2; roof.scale.set(1, 1, (d + 0.8) / 1.25); roof.position.y = h + 0.6;
    const chimney = box(0.4, 0.9, 0.4, toon({ color: '#5a4a5e' })); chimney.position.set(w / 2 - 0.6, h + 0.9, -0.4);
    const porch = box(2, 0.12, 1, toon({ color: b.roof })); porch.position.set(0, 1.6, d / 2 + 0.5);
    const posts = [-0.85, 0.85].map(x => { const p = box(0.1, 1.6, 0.1, toon({ color: '#5a4a5e' })); p.position.set(x, 0.8, d / 2 + 0.95); return p; });
    const sign = keep(signPlane(b.name, b.neon, 2.4)); sign.position.set(0, 2.02, d / 2 + 0.66);
    g.add(walls, roof, chimney, porch, ...posts, sign);
    return h;
  }
  if (b.kind === 'office') {
    const h = 4.2;
    const walls = box(w, h, d, toon({ map: wallTexture(b.color, w, h, 'office') })); walls.position.y = h / 2;
    const parapet = box(w + 0.3, 0.25, d + 0.3, toon({ color: b.roof })); parapet.position.y = h + 0.1;
    const antenna = box(0.08, 1.6, 0.08, toon({ color: '#5a4a5e' })); antenna.position.set(-w / 2 + 0.6, h + 1, -d / 2 + 0.6);
    const beacon = keep(new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), glow('#ff2d6f'))); beacon.position.set(-w / 2 + 0.6, h + 1.85, -d / 2 + 0.6);
    gsap.to(beacon.material, { opacity: 0.15, duration: 0.6, yoyo: true, repeat: -1, onStart: () => { beacon.material.transparent = true; } });
    const strip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.06, 0.06), glow(b.neon)); strip.position.set(0, h + 0.24, d / 2 + 0.18);
    const sign = keep(signPlane(b.name, b.neon, 3)); sign.rotation.z = -Math.PI / 2; sign.position.set(w / 2 - 0.5, h - 1.6, d / 2 + 0.12); // vertical, on the blade sign
    const awning = box(1.6, 0.1, 0.8, toon({ color: '#1b2230' })); awning.position.set(0, 1.55, d / 2 + 0.4);
    g.add(walls, parapet, antenna, beacon, strip, sign, awning);
    return h;
  }
  const h = 2;
  const walls = box(w, h, d, toon({ map: wallTexture(b.color, w, h, 'cafe') })); walls.position.y = h / 2;
  const roof = box(w + 0.4, 0.3, d + 0.4, toon({ color: b.roof })); roof.position.y = h + 0.15;
  const awning = outlined(new THREE.Mesh(new THREE.BoxGeometry(w - 0.4, 0.08, 1.1), toon({ map: stripeTexture('#ff4fa3', '#fbf7f2') })));
  awning.material.map.repeat.x = (w - 0.4) * 2; awning.position.set(0, 1.5, d / 2 + 0.55); awning.rotation.x = 0.18;
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.75, 24), toon({ color: '#fbf7f2' })); disc.position.set(0, h + 1.3, d / 2 + 0.2);
  const ring = outlined(disc, 1.08); const sign = keep(signPlane(b.name, b.neon, 1.5)); sign.position.set(0, h + 1.3, d / 2 + 0.21);
  const tables = [-1.4, 1.4].map(x => {
    const t = new THREE.Group();
    const top = outlined(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.08, 10), toon({ color: '#5a3a2a' }))); top.position.y = 0.7;
    const leg = box(0.08, 0.7, 0.08, toon({ color: '#2a2f45' })); leg.position.y = 0.35;
    const pole = box(0.05, 1.3, 0.05, toon({ color: '#2a2f45' })); pole.position.y = 1.35;
    const umb = outlined(new THREE.Mesh(new THREE.ConeGeometry(0.8, 0.4, 8), toon({ map: stripeTexture('#4fd1ff', '#fbf7f2') }))); umb.position.y = 2.05;
    t.add(top, leg, pole, umb); t.position.set(x, 0, d / 2 + 1.6);
    colliders.world.push({ x0: g.position.x + x - 0.75, x1: g.position.x + x + 0.75, z0: g.position.z + d / 2 + 1.1, z1: g.position.z + d / 2 + 2.1 }); // table and its two stools
    return t;
  });
  for (let i = 0; i < 7; i++) { const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), glow(i % 2 ? '#ffd166' : '#4fd1ff')); bulb.position.set(-w / 2 + 0.3 + i * (w - 0.6) / 6, h + 0.35 - Math.abs(i - 3) * 0.05, d / 2 + 0.45); g.add(bulb); }
  g.add(walls, roof, awning, ring, sign, ...tables);
  return h;
}
// trees and street lamps
const seed = (x, z) => Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
for (let z = 1; z < ROWS - 1; z++) for (let x = 1; x < COLS - 1; x++) {
  if (paths.has(`${x},${z}`) || occupied.has(`${x},${z}`) || OUTSIDE.items.some(i => Math.abs(i.x - x) < 2 && Math.abs(i.z - z) < 2) || seed(x, z) < 0.92 || Math.abs(z - STREET) < 2 || (Math.abs(z - SPAWN.z) < 3 && Math.abs(x - SPAWN.x) < 4)) continue;
  makeTree(x, z);
}
function makeTree(x, z) {
  const t = new THREE.Group();
  const trunk = box(0.3, 0.6, 0.3, toon({ color: '#3a2a3f' })); trunk.position.y = 0.3;
  const top = outlined(new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.6, 6), toon({ color: seed(z, x) > 0.5 ? '#1f6b5a' : '#2a8a6a' }))); top.position.y = 1.3;
  t.add(trunk, top); t.position.set(tx(x), 0, tz(z)); world.add(t);
  useModel(t, seed(z, x) > 0.5 ? 'tree-pine' : 'tree-bulb');
  colliders.world.push({ x0: tx(x) - 0.45, x1: tx(x) + 0.45, z0: tz(z) - 0.45, z1: tz(z) + 0.45 });
}
for (let x = Math.min(...doorXs); x <= Math.max(...doorXs); x += 4) {
  const c = x % 8 ? '#4fd1ff' : '#ff4fa3';
  const g = new THREE.Group(); g.position.set(tx(x) + 0.6, 0, tz(STREET) + 0.7);
  const post = box(0.12, 2.2, 0.12, toon({ color: '#2a2f45' })); post.position.y = 1.1;
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), glow(c)); bulb.position.y = 2.25;
  const light = keep(new THREE.PointLight(c, 3, 7)); light.position.y = 2.25; lamps.push(light);
  g.add(post, bulb, light); world.add(useModel(g, 'street-lamp', { color: c })); // the model's bulb takes the lamp colour
}

// the sign at spawn
const sign = new THREE.Group();
const post = box(0.1, 0.9, 0.1, toon({ color: '#5a4a5e' })); post.position.y = 0.45;
const board = box(1, 0.5, 0.08, toon({ color: '#7a5c3e' })); board.position.y = 0.95;
sign.add(post, board); sign.position.set(tx(SPAWN.x) + 1.6, 0, tz(SPAWN.z)); world.add(useModel(sign, 'signpost'));
let name = new URLSearchParams(location.search).get('name') || '';
interactables.world.push({
  pos: sign.position, label: 'read', use: async () => {
    const n = await ask("The sign reads: 'Who goes there?' Type your name, or just press Enter to stay a stranger.");
    if (!n) return say('Fair enough. Strangers are welcome too.');
    name = n; setName(n); track('name');
    return say(`Nice to meet you, ${n}. Yes, I wrote that down. ${OWNER} keeps real hours, so check where he is before you knock.`);
  },
});

// --- sprites ---
const spriteGeo = new THREE.PlaneGeometry(1.1, 1.65).translate(0, 0.825, 0); // pivot at the feet
const makeSprite = tex => new THREE.Mesh(spriteGeo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.5 }));
const sheet = sheetFor('player'), ownerSheet = sheetFor('owner');
const player = character('player', makeSprite(sheet));
player.position.set(tx(SPAWN.x), 0, tz(SPAWN.z));
const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.35, 12), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.35 }));
shadow.rotation.x = -Math.PI / 2;
scene.add(player, shadow);

// --- stickers ---
const stickerMeshes = new Map();
function placeSticker(st, parent, x, z) {
  if (stickers.found.has(st.id)) return;
  const m = new THREE.Mesh(emoteGeo, new THREE.MeshBasicMaterial({ map: emoteTexture('★'), transparent: true, depthTest: false }));
  m.renderOrder = 8; m.position.set(x, 0.9, z); m.scale.setScalar(0.7); m.userData.sticker = st;
  parent.add(m); stickerMeshes.set(st.id, m);
  if (parent === world) m.position.__world = true; // keeps its bob when room tweens are cleared
  if (!motion.reduced) roomTweens.push(gsap.to(m.position, { y: 1.15, duration: 0.9, yoyo: true, repeat: -1, ease: 'sine.inOut' }));
}
function checkStickers() {
  for (const [id, m] of stickerMeshes) {
    if (!m.parent?.visible || player.position.y < -1 || Math.hypot(m.position.x - player.position.x, m.position.z - player.position.z) > 0.7) continue;
    m.parent.remove(m); stickerMeshes.delete(id);
    const n = stickers.collect(id);
    document.getElementById('stars').innerHTML = `&#9733; ${n}/${STICKERS.length}`;
    emote(player, '!'); flash(); track('sticker', { id, n });
    sound.pickup();
    toast(n === STICKERS.length ? 'All seven. Photo mode is gold now.' : `Sticker ${n} of ${STICKERS.length}.`);
    if (n === STICKERS.length) { impact('GOLD!'); track('stickers-complete'); skill('stickers', 'Collector', 'All seven stickers. Photo mode is gold.'); }
  }
}

// --- manga effects: emotes, dust, speed streaks ---
const emoteGeo = new THREE.PlaneGeometry(0.6, 0.6);
const emotes = new Map(); // target -> mesh
function emote(target, glyph, { hold = 1.4, loop = false } = {}) {
  clearEmote(target);
  const m = new THREE.Mesh(emoteGeo, new THREE.MeshBasicMaterial({ map: emoteTexture(glyph), transparent: true, depthTest: false }));
  m.renderOrder = 10; m.userData.target = target; m.userData.loop = loop;
  fx.add(m); emotes.set(target, m);
  m.scale.setScalar(0.01);
  const tl = gsap.timeline({ onComplete: () => { if (!loop) clearEmote(target); } });
  tl.to(m.scale, { x: 1.25, y: 1.25, z: 1, duration: 0.14, ease: 'power3.out' }).to(m.scale, { x: 1, y: 1, duration: 0.12 });
  if (loop) tl.to(m.position, { y: '+=0.15', duration: 0.6, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  else tl.to(m.material, { opacity: 0, duration: 0.25 }, `+=${hold}`);
  m.userData.tl = tl;
}
function clearEmote(target) { const m = emotes.get(target); if (!m) return; m.userData.tl?.kill(); fx.remove(m); emotes.delete(target); }
const dustGeo = new THREE.CircleGeometry(0.14, 8), dustMat = new THREE.MeshBasicMaterial({ color: '#fbf7f2', transparent: true, opacity: 0.8 });
function dust(x, z) {
  const m = new THREE.Mesh(dustGeo, dustMat.clone()); m.rotation.x = -Math.PI / 2; m.position.set(x + (Math.random() - 0.5) * 0.3, 0.02, z + (Math.random() - 0.5) * 0.3);
  fx.add(m);
  gsap.to(m.scale, { x: 2.2, y: 2.2, duration: 0.4 }); gsap.to(m.material, { opacity: 0, duration: 0.4, onComplete: () => fx.remove(m) });
}
const streaks = new THREE.Group(); streaks.visible = false; fx.add(streaks);
// --- the wall and the yard ---
const DIR = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] };
const blocks = initBlocks({ world, tx, tz, reduced: motion.reduced, onError: toast, onBreak: (b, what) => {
  dust(b.mesh.position.x, b.mesh.position.z); dust(b.mesh.position.x, b.mesh.position.z); sound.crack();
  if (what === 'broke') { flash(); emote(player, '!!'); track('wall-break', { x: b.x, z: b.z }); }
  else if (what === 'removed') track('block-remove-local');
  else if (what === 'fixed') toast('It rings like a bell and does not move.');
  else if (what === 'hit') { track('wall-hit'); if (b.hits === 1) toast('It cracked. Two more.'); }
} });
decorateYard({ world, colliders, interactables, tx, tz, prop, tree: makeTree, reduced: motion.reduced, onUse: it => { track('look', { room: 'yard', item: it.label }); if (it.prop === 'gate') return useGate(it); if (it.prop === 'bluebox') return useBox(it); if (it.kind === 'tracker') return tracker(); if (it.kind === 'evals') return dev().then(d => say(`${it.text || ''} ${d.evals ? `Last run, ${d.evals.at.slice(0, 10)} on ${d.evals.model}: ${d.evals.passed} of ${d.evals.total} checks passed.${d.evals.passed < d.evals.total ? ` Still failing: ${d.evals.cases.filter(c => !c.pass).map(c => c.name).join('; ')}.` : ''} The office PC has each one: npm run eval.` : 'No run is recorded for this build.'}`.trim())); return say(it.text || it.label).then(() => { if (it.url) window.open(it.url, '_blank', 'noopener'); }); } });
const shrine = initShrine({ scene, world, blocks, colliders, interactables, tx, tz, player, say, toast, emote, impact, flash, fade, sound, track, skill, reduced: motion.reduced, teleport });
function teleport(x, y, z) { player.position.set(x, y, z); py = y; vy = 0; }
// Easter eggs: nods to two shows he loves. The stone ring in the yard opens on another world (src/alien.js). The blue box in town is
// bigger on the inside (SHIP in content.js); the lever on its console moves it between the town and that world, and its door opens
// wherever it stands. shortcut: the town's sky is put back as it was on arrival, so an hour change while away shows one phase late.
const alien = new THREE.Group(); alien.visible = false; scene.add(alien);
const ALIEN_SKY = new THREE.Color('#160a2a');
let shipAt = 'town', townSky = null;
function setMode(to) {
  mode = to; world.visible = to === 'world'; room.visible = to === 'room'; alien.visible = to === 'alien';
  if (to === 'alien' && !townSky) { townSky = [scene.background, scene.fog.color.getHex()]; scene.background = ALIEN_SKY; scene.fog.color.set('#2a0f3f'); }
  if (to !== 'alien' && townSky) { scene.background = townSky[0]; scene.fog.color.setHex(townSky[1]); townSky = null; }
}
const land = (x, z) => { teleport(x, 0, z); facing = 'down'; camera.position.set(x, cam.y, z + cam.z); }; // set down, with the camera already there
const townItem = kind => { const o = OUTSIDE.items.find(x => x.prop === kind); return o ? { x: tx(o.x) + Math.sin(o.ry || 0) * 1.5, z: tz(o.z) + Math.cos(o.ry || 0) * 1.5 } : { x: tx(SPAWN.x), z: tz(SPAWN.z) }; };
function offworld() { sound.ambient('alien'); track('zone', { zone: 'alien' }); if (skill('offworld', 'Offworld', 'Another sky. The ring brought you here, or the box did.')) impact('OFFWORLD'); else toast('The other world. The ring and the box both go home.'); }
async function useGate(it) {
  await say(it.text); track('egg-gate'); sound.secret();
  await fade(() => { setMode('alien'); land(ALIEN.gate.x + 1.5, ALIEN.gate.z); });
  skill('gate', 'Chevron Seven, Locked', 'You stepped through the ring.'); offworld();
}
async function useBox(it) { if (it?.text) await say(it.text); shipAt = mode === 'alien' ? 'alien' : 'town'; track('egg-box'); return enter(SHIP); }
async function pullLever(it) {
  shipAt = shipAt === 'town' ? 'alien' : 'town'; track('egg-console', { to: shipAt }); sound.grind(); flash(); emote(player, '!!');
  skill('console', 'Designated Driver', 'You flew a box. Leave by the door to see where.');
  return say(`${it.text} You pull the big lever. The column rises and falls, the floor leans, and something outside wheezes and groans. ${shipAt === 'alien' ? 'The scanner shows a purple plain under the wrong sky.' : 'The scanner shows a small town, a house and an office.'} The door is behind you.`);
}
const otherWorld = buildAlien({ group: alien, colliders: colliders.alien, interactables: interactables.alien, prop, say, onBox: () => useBox(),
  onShard: (n, of) => { sound.pickup(); emote(player, '!'); track('egg-shard', { n }); if (n < of) return toast(`Star shard ${n} of ${of}.`); impact('ALL FIVE'); skill('shards', 'Rock Collector', 'Five star shards. The locals are impressed, in their way.'); },
  onGate: async () => { await say('The ring home. Seven chevrons light, and the pool stands up.'); sound.secret(); await fade(() => { setMode('world'); const p = townItem('gate'); land(p.x, p.z); }); } });
let wentOutside = false;
for (const st of STICKERS) if (st.where === 'world') placeSticker(st, world, tx(st.x), tz(st.z));
document.getElementById('stars').innerHTML = `&#9733; ${stickers.found.size}/${STICKERS.length}`;
for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.05), new THREE.MeshBasicMaterial({ color: '#fbf7f2', transparent: true, opacity: 0.85, depthTest: false })); s.renderOrder = 9; streaks.add(s); }

// --- rooms ---
let current = null, enteredAt = 0;
let npc = null, npcMode = 'away', npcSpots = null, npcTarget = null, npcWait = 0, npcFacing = 'down', npcAnim = 0, npcNoticed = false, tapTimer = 0;
function buildRoom(b) {
  roomTweens.splice(0).forEach(t => { if (!t.targets()[0]?.__world) t.kill(); else roomTweens.push(t); });
  for (const [id, m] of stickerMeshes) if (m.parent === room) { stickerMeshes.delete(id); }
  room.clear();
  interactables.room.length = 0;
  const { w, d } = ROOM;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), toon({ map: plankTexture(w, d, ...(b.kind === 'office' ? ['#2a3140', '#232a37'] : b.kind === 'cafe' ? ['#6b4a3a', '#5e4033'] : b.kind === 'ship' ? ['#17454f', '#123a43'] : ['#5a4a5e', '#4e3f52'])) }));
  floor.rotation.x = -Math.PI / 2;
  const wallMat = toon({ color: b.color });
  const back = box(w + 0.4, 3, 0.2, wallMat); back.position.set(0, 1.5, -d / 2 - 0.1);
  const left = box(0.2, 3, d, wallMat); left.position.set(-w / 2 - 0.1, 1.5, 0);
  const right = box(0.2, 3, d, wallMat); right.position.set(w / 2 + 0.1, 1.5, 0);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.05, 0.05), glow(b.neon)); strip.position.set(0, 2.2, -d / 2 + 0.02);
  const lamp = new THREE.PointLight(b.neon, 3, 12); lamp.position.set(0, 2.5, -1);
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.8), glow('#2a2f45')); mat.rotation.x = -Math.PI / 2; mat.position.set(0, 0.02, d / 2 - 0.4);
  room.add(floor, back, left, right, strip, lamp, mat);
  colliders.room = [{ x0: -99, x1: -w / 2 + 0.3, z0: -99, z1: 99 }, { x0: w / 2 - 0.3, x1: 99, z0: -99, z1: 99 }, { x0: -99, x1: 99, z0: -99, z1: -d / 2 + 0.4 }];
  for (const it of b.items) {
    const m = exhibit(it, b);
    m.position.set(it.x, m.position.y, it.z);
    if (PROJECTS.find(p => p.id === it.project)?.featured) { // the two he leads with: a little larger, with a star over them
      const star = new THREE.Mesh(emoteGeo, new THREE.MeshBasicMaterial({ map: emoteTexture('\u2605'), transparent: true, depthTest: false }));
      star.userData.keep = true; star.renderOrder = 10; star.position.set(0, 2.35, 0); m.add(star); m.scale.setScalar(1.15);
    }
    if (it.ry) m.rotation.y = it.ry;
    room.add(m);
    if (m.userData.crate && !motion.reduced) roomTweens.push(gsap.to(m.position, { y: m.position.y + 0.2, duration: 1 + Math.random(), yoyo: true, repeat: -1, ease: 'sine.inOut' }));
    interactables.room.push({ pos: m.position, label: it.label, use: () => useExhibit(it, b) });
  }
  for (const dc of b.decor || []) { // furniture nobody talks to; solid: [w, d] is the patch of floor it blocks
    const m = decor(dc); m.position.set(dc.x, 0, dc.z); m.rotation.y = dc.ry || 0; room.add(m);
    if (dc.solid) colliders.room.push({ x0: dc.x - dc.solid[0] / 2, x1: dc.x + dc.solid[0] / 2, z0: dc.z - dc.solid[1] / 2, z1: dc.z + dc.solid[1] / 2 });
  }
  for (const st of STICKERS) if (st.where === b.id) placeSticker(st, room, st.x, st.z);
  cat = null;
  if (b.id === 'house') {
    cat = prop({ kind: 'dog' }, b, false); cat.position.set(-2, 0, 0.5); room.add(cat); // Mochi
    cat.userData = { purr: 0, pets: 0 };
    interactables.room.push({ pos: cat.position, label: 'pet Mochi', use: async () => { emote(cat, '♥'); sound.purr(); track('mochi'); if (++cat.userData.pets === 5 && skill('mochi', "Mochi's Person", 'Five pets. He follows you outside now.')) { localStorage.egg_mochi = '1'; track('egg-mochi'); } return say(['Mochi leans into it. The good eye closes too; that is the highest honor he gives.', 'Tail going. Mochi has decided you are staff.', 'Mochi: black, one good eye, zero regrets. He approves of you.'][Math.floor(Math.random() * 3)]); } });
  }
  placeNpc(b);
  player.position.set(0, 0, d / 2 - 1.3);
}
let cat = null;
// Easter egg: once petted five times, Mochi comes along outside. Near his spot in the south yard he runs ahead and digs.
let pal = null, bone = null;
function updatePal(dt) {
  if (!localStorage.egg_mochi || mode !== 'world') return;
  if (!pal) { pal = prop({ kind: 'dog' }, null, false); pal.position.copy(player.position); world.add(pal); }
  pal.visible = py > -1; // he waits at the hole
  const dig = { x: tx(DIG.x), z: tz(DIG.z) }, digging = !localStorage.egg_dig && Math.hypot(player.position.x - dig.x, player.position.z - dig.z) < 5;
  const to = digging ? dig : player.position, dx = to.x - pal.position.x, dz = to.z - pal.position.z, d = Math.hypot(dx, dz), gap = digging ? 0.15 : 1.2;
  if (d > gap + 0.2) { const st = Math.min(d - gap, (digging ? 4.5 : 3.2) * dt); pal.position.x += dx / d * st; pal.position.z += dz / d * st; pal.rotation.y = Math.atan2(dx, dz); }
  else if (digging) {
    localStorage.egg_dig = '1'; track('egg-dig'); for (let i = 0; i < 3; i++) dust(dig.x, dig.z); sound.crack(); emote(pal, '!!');
    skill('dig', 'Good Nose', 'Mochi dug something up. He keeps the bone.'); toast('Mochi digs up a bone and, under it, a floppy disk labelled "this site, v1". He keeps the bone.');
  }
  if (localStorage.egg_dig && !bone) { bone = box(0.34, 0.1, 0.1, toon({ color: '#f4efe6' })); bone.position.set(dig.x + 0.4, 0.06, dig.z + 0.2); bone.rotation.y = 0.6; world.add(bone); }
}
function updateCat(dt) {
  if (!cat || mode !== 'room') return;
  const dx = player.position.x - cat.position.x, dz = player.position.z - cat.position.z, d = Math.hypot(dx, dz);
  if (d > 1.4 && !overlayOpen()) { const st = Math.min(d - 1.2, 2.8 * dt); cat.position.x += dx / d * st; cat.position.z += dz / d * st; cat.rotation.y = Math.atan2(dx, dz); }
  cat.userData.purr -= dt; if (cat.userData.purr <= 0) { cat.userData.purr = 6 + Math.random() * 8; if (d < 2.5) emote(cat, '♪', { hold: 1 }); }
}
function exhibit(it, b) {
  const built = prop(it, b, !!PROJECTS.find(p => p.name === it.label));
  if (built) return built;
  if (it.kind === 'terminal') {
    const desk = box(1.8, 0.8, 0.9, toon({ color: '#1b2230' })); desk.position.y = 0.4;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.62), glow('#fff')); screen.material.map = screenTexture([30, 44, 18, 36, 24]); screen.position.set(0, 1.1, 0.1);
    const light = new THREE.PointLight('#39ff88', 1.5, 3); light.position.set(0, 1.2, 0.6);
    desk.add(screen, light); return desk;
  }
  if (it.kind === 'tracker') {
    const crt = box(0.9, 0.9, 0.8, toon({ color: '#3b3660' })); crt.position.y = 0.45;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.5), glow('#fff')); screen.material.map = screenTexture([40, 20, 48, 12, 30], '#ff4fa3'); screen.position.set(0, 0.05, 0.41);
    crt.add(screen); return crt;
  }
  if (it.kind === 'form') {
    const counter = box(2.2, 0.9, 0.9, toon({ color: '#5a3a2a' })); counter.position.y = 0.45;
    const s = signPlane('order', b.neon, 1.6); s.position.set(0, 0.9, 0.2); counter.add(s); return counter;
  }
  if (it.kind === 'book') {
    const b2 = box(0.9, 0.25, 0.7, toon({ color: it.color })); b2.position.y = 0.95;
    const stand = box(0.3, 0.9, 0.3, toon({ color: '#5a3a2a' })); stand.position.y = 0.45; b2.add(stand); stand.position.y = -0.5; return b2;
  }
  if (it.kind === 'bed') {
    const bed = box(1.5, 0.4, 2.3, toon({ color: it.color })); bed.position.y = 0.2;
    const pillow = box(1, 0.2, 0.5, toon({ color: '#e9e6f5' })); pillow.position.set(0, 0.3, -0.8);
    bed.add(pillow); return bed;
  }
  const m = box(0.8, 0.8, 0.8, toon({ color: it.color })); m.position.y = 0.4; m.userData.crate = true; return m;
}
async function useExhibit(it, b) {
  track('look', { room: b.id, item: it.label });
  if (it.kind === 'terminal') { track('desktop-open'); return openDesktop({ terminal: () => terminal(runShell, `Last login: now on ttys001\nType help. Esc closes this window.`), describeMe: async () => describe(await me()), mail: orderForm, photo, forget: tracker, plainHref: document.getElementById('plain').getAttribute('href') }); }
  if (it.kind === 'form') return orderForm();
  if (it.kind === 'tracker') return tracker();
  if (it.kind === 'interview') return interview();
  if (it.prop === 'tv') { // Easter egg: the console plays FETCH
    await say(`${it.text} Player two is free. Thirty seconds: catch the gold treats, dodge the pink bugs.`);
    const score = await arcade(); track('arcade', { score });
    if (score == null) return;
    if (score >= 12 && skill('arcade', 'Good Hands', `${score} treats in thirty seconds. Mochi is impressed.`)) sound.fanfare();
    return toast(score >= 12 ? `${score} treats. That is a high score in this house.` : `${score} treats. Twelve gets you something.`);
  }
  if (it.prop === 'console') return pullLever(it);
  if (it.kind === 'mirror') return say(reflection());
  if (it.kind === 'record') { const on = sound.toggle(); document.getElementById('sfx').textContent = `sound: ${on ? 'on' : 'off'}`; return say(on ? 'The needle drops. Something slow and synthetic fills the room; it changes when you change rooms.' : 'Needle up. The house goes quiet.'); }
  if (it.kind === 'book') return say(TESTIMONIALS.length ? TESTIMONIALS.map(t => `"${t.quote}" — ${t.who}${t.project ? `, ${t.project}` : ''}`).join('\n\n') : 'The guest book is blank so far. Leave an order at the counter and be the first page.');
  const proj = PROJECTS.find(p => p.name === it.label);
  const t = performance.now();
  if (proj?.strip) { const r = await strip(proj); track('read', { item: it.label, seconds: Math.round((performance.now() - t) / 100) / 10 }); if (r === 'open' && proj.url) window.open(proj.url, '_blank', 'noopener'); return; }
  await say(it.text);
  track('read', { item: it.label, seconds: Math.round((performance.now() - t) / 100) / 10 });
  if (it.url) window.open(it.url, '_blank', 'noopener');
}

function describe(p) {
  const visited = [...new Set(p.events.filter(e => e.type === 'enter').map(e => e.data.room))];
  const lines = [`My file on you: name ${p.name || 'unknown (you walked past the sign)'}, somewhere near ${p.geo?.city || 'an undisclosed location'}, ${p.events.length} logged actions, ${p.chatTurns || 0} chat turns, rooms visited: ${visited.join(', ') || 'none yet'}.`];
  if (p.observations?.length) lines.push(`What I've noticed: ${p.observations.join('; ')}.`);
  if (p.decisions) lines.push(`Jev's snap judgment: probably a ${p.decisions.visitorType}.`);
  if (p.experience) lines.push(`Concierge notes: ${p.experience.summary} Identity confidence: ${p.experience.identityConfidence}.`);
  lines.push('That is everything. It stays on this server, and this screen is the only place it gets read back.');
  return lines.join(' ');
}
async function tracker() {
  await say(describe(await me()));
  const v = await ask("Type FORGET to wipe all of it and start as a stranger, or press Enter to keep it.", 'FORGET');
  if (v?.toUpperCase() !== 'FORGET') return;
  await forget().catch(() => {});
  name = '';
  emote(player, 'drop');
  await say('Done. Who are you again? (Reload and I will have truly never met you.)');
}

// --- photo mode: a manga-framed PNG of the moment ---
function photo() {
  renderer.render(scene, camera);
  const src = renderer.domElement, w = src.width, h = src.height, u = Math.max(2, Math.round(w / 400));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  g.fillStyle = 'rgba(21,18,28,.25)';
  for (let y = 0; y < h; y += 4 * u) for (let x = 0; x < w; x += 4 * u) if (x + y < Math.min(w, h) * 0.4) g.fillRect(x, y, u, u);
  g.lineWidth = 7 * u; g.strokeStyle = '#15121c'; g.strokeRect(3.5 * u, 3.5 * u, w - 7 * u, h - 7 * u);
  g.lineWidth = 2 * u; g.strokeStyle = stickers.found.size >= STICKERS.length ? '#ffd166' : '#fbf7f2'; g.strokeRect(9 * u, 9 * u, w - 18 * u, h - 18 * u);
  const cap = `I met ${OWNER} at ${ownerStatus().clock} his time  ·  ${location.hostname}`;
  g.font = `${7 * u}px "Press Start 2P", monospace`;
  const tw = g.measureText(cap).width + 16 * u, th = 18 * u, bx = 16 * u, by = h - 16 * u - th;
  g.fillStyle = '#fbf7f2'; g.fillRect(bx, by, tw, th); g.lineWidth = 2 * u; g.strokeStyle = '#15121c'; g.strokeRect(bx, by, tw, th);
  g.fillStyle = '#15121c'; g.textBaseline = 'middle'; g.fillText(cap, bx + 8 * u, by + th / 2);
  const a = document.createElement('a'); a.download = `portfolio-quest-${Date.now()}.png`; a.href = c.toDataURL('image/png'); a.click();
  flash(); toast('Snap. Saved to your downloads.'); track('photo');
}

// The mirror: everything the browser gives away about the person looking into it.
function reflection() {
  const ua = navigator.userAgent, secs = Math.round((performance.now() - t0) / 1000);
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'a browser it cannot place';
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'an iPhone or iPad' : /Mac/.test(ua) ? 'a Mac' : /Win/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'something exotic';
  return `The mirror does not show the room. It shows ${name || 'a stranger'} in ${browser} on ${os}, in a ${innerWidth} by ${innerHeight} window, at ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} their time. ${Math.round(steps)} steps walked, ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')} spent here${dashes ? `, ${dashes} sprint${dashes > 1 ? 's' : ''}` : ''}. You blink first.`;
}

// --- the tour: the camera does the walking ---
let tourCam = null, tourCancel = null, tourNext = null;
// A visit arranged for someone hiring (a personal link with a role, or a source marked hiring): shorter tour, resume always on screen,
// and the cafe speaks to a team, not a client.
let hiring = false;
const HIRING_MENU = `FOR A HIRING TEAM. A full-stack engineer who has founded and shipped products end to end. ${STACK.frontend.join(', ')} in front; ${STACK.backend.join(', ')} and ${STACK.data.join(', ')} behind. Leave a note at the counter and the real one answers within 24 hours.`;
// The tour, in stages: each one moves the camera, says its piece and waits for "continue". It starts by itself on a first visit
// (auto) and from the HUD button after that. inv: the personal link, if any.
async function tour({ auto = false, inv = null } = {}) {
  if (tourCam || busy || overlayOpen()) return;
  localStorage.toured = '1';
  if (mode === 'room') await exit();
  if (mode === 'alien') setMode('world'); // the tour is of the town
  busy = true; track('tour-start', { auto });
  const cap = document.getElementById('caption'), capText = cap.querySelector('p'), plainLink = document.getElementById('plain'), still = motion.reduced, saved = player.position.clone();
  let cancelled = false;
  const cancelP = new Promise(r => { tourCancel = () => { cancelled = true; r(); }; });
  cap.querySelector('a').href = plainLink.href; // the personal resume when the link was personal
  const nextBtn = cap.querySelector('.next');
  cap.querySelector('.skip').onclick = () => tourCancel?.(); nextBtn.onclick = () => tourNext?.();
  tourCam = { x: 0, y: 15, z: 24, lx: 0, ly: 1, lz: 0 };
  // a move runs until it is done or the visitor moves on (stop), whichever is first
  const pan = (from, to, secs) => async stop => { Object.assign(tourCam, from); const tw = gsap.to(tourCam, { ...to, duration: still ? 0.01 : secs, ease: 'sine.inOut' }); await Promise.race([tw, stop]); tw.kill(); };
  const goIn = b => async () => { await Promise.race([roomAssets(), new Promise(r => setTimeout(r, 5000))]); return fade(() => { current = b; buildRoom(b); world.visible = false; room.visible = true; mode = 'room'; }); };
  const goOut = async () => { if (mode !== 'room') return; if (npc) clearEmote(npc); if (cat) clearEmote(cat); await fade(() => { world.visible = true; room.visible = false; mode = 'world'; current = null; npc = null; cat = null; player.position.copy(saved); }); };
  const stage = async (text, moves, last) => {
    if (cancelled) return;
    await goOut();
    capText.textContent = text; nextBtn.textContent = last ? 'start exploring' : 'continue'; cap.classList.add('open');
    let moved = false;
    const stop = Promise.race([new Promise(r => { tourNext = r; }), cancelP]).then(() => { moved = true; });
    for (const mv of moves) { if (moved) break; await mv(stop); }
    await stop;
  };
  const outside = d => pan({ x: d.x + 4, y: 7.5, z: d.z + 12, lx: d.x, ly: 1.8, lz: d.z - 2 }, { x: d.x - 1.5, y: 6, z: d.z + 9.5 }, 3);
  const inside = pan({ x: -2.5, y: 5.2, z: 7.5, lx: 0, ly: 0.8, lz: -1.5 }, { x: 2.5, y: 4.6, z: 6.8 }, 6);
  const [house, office, cafe] = doors, hi = name ? `Hi ${name}. ` : 'Hi. ';
  await stage(inv?.kind === 'for' && inv.company ? `${hi}I'm ${OWNER}. This is my portfolio, and this visit is set up for you and ${inv.company}. A few stops and you will know your way around.`
    : `${hi}I'm ${OWNER}, and this is my portfolio. It is a small town you can walk around. A few stops and you will know your way around.`, [pan({ x: 0, y: 15, z: 24, lx: 0, ly: 1, lz: 0 }, { x: 0, y: 10, z: 17 }, 6)]);
  if (!hiring) await stage('My house: a little about me when I am not working. I live here with my wife and Mochi, our dog, who will follow you around.', [outside(house), goIn(house.b), inside]);
  const lead = PROJECTS.filter(p => p.featured).map(p => p.name);
  await stage(`The office: my work. ${lead.length ? `Start with ${lead.length > 1 ? `${lead.slice(0, -1).join(', ')} and ${lead.at(-1)}` : lead[0]}, under the stars. ` : ''}${PROJECTS.length} projects in all, each with the problem, the build and the result. The PC opens a desktop with all of it.`, [outside(office), goIn(office.b), inside]);
  await stage(hiring ? 'The cafe: where you reach me. Leave a note at the counter and I answer within 24 hours.' : 'The cafe: where you reach me. Leave a message at the counter or take the five-question interview. I answer within 24 hours.', [outside(cafe), goIn(cafe.b), inside]);
  if (!hiring) await stage('Past the wall is how this site was built. Break through if you are curious.', [pan({ x: -8, y: 12, z: 10, lx: 0, ly: 1, lz: -4 }, { x: 4, y: 7, z: tz(-1) + 3, lx: 4, ly: 0.5, lz: tz(-1) - 5 }, 5)]);
  await stage('In a hurry? The name card in the corner has my resume and my email the whole visit: the same facts on one page, and a PDF. It is right here too.', [pan({ x: 0, y: 10, z: 17, lx: 0, ly: 1, lz: 0 }, { x: 0, y: 12, z: 20 }, 4)], true);
  await goOut();
  cap.classList.remove('open'); tourCam = null; tourCancel = tourNext = null; busy = false;
  track('tour-end', { completed: !cancelled });
  if (!cancelled && !auto) say(`That's the tour. ${OWNER} is ${ownerStatus().doing} right now. Press 1, 2 or 3 to jump to a building, or take the plain resume from the menu.`);
}

// --- the interview booth: five questions, filed as a brief for the real one ---
async function interview() {
  track('interview-open');
  const qs = [['What are you building, in a sentence?', 'the thing'], ['Who is it for?', 'the people'], ['When do you need it?', 'timeline'], ['Rough budget, if you have one. Enter to skip.', 'budget'], ['Best email to reach you.', 'you@...']];
  const a = [];
  for (const [q, ph] of qs) {
    let v = await ask(q, ph);
    if (v === null) return say('No worries. The booth is here when you are ready.');
    if (ph === 'you@...' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { v = await ask('That does not look like an email. One more try.', ph); if (!v || !/@/.test(v)) return say('Skipping the email means I cannot reply, so I will not file this one.'); }
    a.push(v);
  }
  const message = `Interview booth brief\n- Building: ${a[0]}\n- For: ${a[1]}\n- Timeline: ${a[2]}\n- Budget: ${a[3] || 'not said'}`;
  try { await sendContact({ name: name || 'Booth visitor', email: a[4], company: '', message, consent: false }); } catch (e) { return toast(e.message); }
  track('interview');
  if (npc) emote(npc, 'DING');
  return say(`Filed. Real me reads these before anything else and answers within 24 hours. If you want me to read up on you first, the order pad has the box for that.`);
}

// --- the office PC ---
const CMDS = {
  help: () => 'help  whoami  cat stack.json  ls projects  cat <project>  open <project>  railway status  finger me  neofetch  clear  exit\nthis site\'s own code:  ls src  cat <file>  wc -l  git log  npm test  npm run eval\nanything else is handed to the other brain.',
  whoami: () => OWNER_FULL.toLowerCase(),
  'cat stack.json': () => STACK_JSON,
  'ls projects': () => PROJECTS.map(p => p.id).join('  '),
  ls: () => 'posts/  projects/  resume.pdf  stack.json',
  'ls -a': () => '.  ..  .vault  .zsh_history  posts/  projects/  resume.pdf  stack.json',
  'ls -la': () => CMDS['ls -a'](),
  'cat .zsh_history': () => 'git push --force      # never again\nunlock ********       # the code is scratched where this site keeps its memory\nsudo make me a sandwich',
  'cat .vault': () => cheats ? VAULT_TEXT : 'cat: .vault: Permission denied\nusage: unlock <code>',
  xray: () => { if (!cheats) return 'zsh: command not found: xray'; xray = !xray; scene.traverse(o => { for (const m of [].concat(o.material || [])) if ('wireframe' in m) m.wireframe = xray; }); return xray ? 'xray on. This is what the town is made of.' : 'xray off.'; },
  'finger me': async () => describe(await me()),
  neofetch: () => `${name || 'visitor'}@${location.hostname}\n${'-'.repeat(20)}\nOS: ${navigator.platform}\nAgent: ${navigator.userAgent.slice(0, 60)}\nViewport: ${innerWidth}x${innerHeight}\nSteps: ${Math.round(steps)}\nUptime: ${Math.round((performance.now() - t0) / 1000)}s\nShell: zsh (cosplay)`,
  // this site's own repository when a snapshot was recorded for the build, otherwise his public GitHub activity
  'git log': async () => { const g = (await dev()).snapshot?.git; return g?.length ? g.map(c => `${c.hash} ${c.date} ${c.subject}`).join('\n') : (await (await fetch('/api/git')).json()).lines.join('\n') || 'no public pushes lately'; },
  'ls src': async () => (await dev()).files.map(f => f.path).join('  '),
  'wc -l': async () => { const f = (await dev()).files; return `${f.reduce((n, x) => n + x.lines, 0)} total, ${f.length} files`; },
  'npm test': async () => { const s = (await dev()).snapshot, t = s?.tests; return t ? `> node --test test/*.test.js\n${t.names.map(n => `${n.ok ? '\u2714' : '\u2716'} ${n.name}`).join('\n')}\ntests ${t.total}  pass ${t.pass}  fail ${t.fail}  ${t.ms} ms  (run ${s.at.slice(0, 10)}, before this build went out)` : 'no test run was recorded for this build'; },
  'npm run eval': async () => { const e = (await dev()).evals; return e ? `> node evals/twin.js   (${e.model}, ${e.at.slice(0, 10)})\n${e.cases.map(c => `${c.pass ? '\u2714' : '\u2716'} ${c.name}${c.pass ? '' : `  <- ${c.why}`}`).join('\n')}\n${e.cases.filter(c => c.pass).length}/${e.cases.length} checks pass on the in-game ${OWNER}` : 'no eval run was recorded for this build'; },
  'railway status': async () => { const s = await (await fetch('/api/status')).json(); return `service: resume-quest  env: ${s.env}  commit: ${s.sha || 'dirty working tree'}\nuptime: ${s.uptime}s  node: ${s.node}  store: ${s.store}\nstatus: ● deployed (the lamp is green because you are reading this)`; },
  'git blame': () => 'Every line: directed, tested and approved by Jon-Luke. The AI types fast; the blame is his.',
  'rm -rf /': () => 'rm: the town is read-only. The wall, however, is not.',
  vim: () => 'You are now in vim. Type exit; it works here, which is more than vim offers.',
  'git push --force': () => 'remote: no.',
  clear: () => '\x1bc',
  exit: () => null,
};
const dev = () => (dev.p ??= fetch('/api/source').then(r => r.json()).catch(() => ({ files: [] }))); // file list, snapshot and evals, fetched once
// Easter egg: the vault. The code is out in the world; cracking it turns on moon boots and the xray command.
let cheats = !!localStorage.egg_terminal, xray = false;
const VAULT_TEXT = `ACCESS GRANTED  root@portfolio-quest
  moon boots .... on    (space jumps much higher; walls are suggestions now)
  xray .......... type it to see the town as wireframe
  note .......... "If you got here you read signs, source, or both. That is the job.
                   Write VAULT in your message and I will know." JL`;
async function runShell(cmd) {
  const [c, ...rest] = cmd.split(/\s+/), arg = rest.join(' ').toLowerCase();
  const proj = PROJECTS.find(p => p.id === arg || p.name.toLowerCase() === arg);
  if (c === 'open' && proj) { window.open(proj.url, '_blank', 'noopener'); return `opening ${proj.url}`; }
  if (c === 'cat' && proj) return proj.text;
  if (c === 'cat' && (await dev()).files.some(f => f.path === arg)) { // the first screenful; the Source app on the desktop shows the rest
    const lines = (await fetch('/api/source?path=' + encodeURIComponent(arg)).then(r => r.text())).split('\n');
    track('shell', { q: cmd }); return lines.slice(0, 40).join('\n') + (lines.length > 40 ? `\n... ${lines.length - 40} more lines. The Source app on the desktop has the whole file.` : '');
  }
  if (c === 'unlock') {
    if (arg.replace(/\s/g, '') !== VAULT_CODE.toLowerCase()) { track('vault-miss'); return arg ? 'unlock: wrong code. The vault laughs in binary.' : 'usage: unlock <code>'; }
    localStorage.egg_terminal = '1'; cheats = true; track('egg-terminal'); flash(); emote(player, '!!'); sound.secret(); skill('vault', 'Root Access', 'Moon boots on. The xray command works now.');
    return VAULT_TEXT;
  }
  if (c === 'sudo') { emote(player, '!!'); return `${name || 'visitor'} is not in the sudoers file. This incident will be reported. (It was already being reported. See: the tracker.)`; }
  const k = CMDS[cmd] ? cmd : CMDS[c] ? c : null;
  if (k) { track('shell', { q: cmd }); return CMDS[k](); }
  return shellAsk(cmd);
}

// --- the cafe order pad ---
async function orderForm() {
  track('form-open');
  const f = await contactForm();
  if (!f) return emote(player, 'drop');
  try { await sendContact(f); } catch (e) { return toast(e.message); }
  const first = f.name.split(' ')[0];
  if (!name) name = first;
  if (npc) emote(npc, 'DING');
  await say(f.consent
    ? `Got it, ${first}. Real me answers within 24 hours. Game me is reading up on you right now, so come say hi again in a minute.`
    : `Got it, ${first}. Real me answers within 24 hours.`);
}

// --- the one and only NPC ---
function placeNpc(b) {
  if (npc) clearEmote(npc);
  npc = null; npcMode = 'away'; npcTarget = null; npcWait = 0; npcNoticed = false;
  const s = ownerStatus();
  if (s.room !== b.id) return s;
  npc = character('owner', makeSprite(ownerSheet)); room.add(npc);
  npcSpots = b.npc; npcMode = s.state;
  const spot = s.state === 'sleep' ? b.npc.sleep : s.state === 'work' ? b.npc.work : b.npc.wander[0];
  npc.position.set(spot.x, s.state === 'sleep' ? 0.45 : 0, spot.z);
  npcFacing = s.state === 'work' ? 'up' : 'down';
  if (s.state === 'sleep') emote(npc, 'zz', { loop: true });
  interactables.room.push({ pos: npc.position, label: s.state === 'sleep' ? `wake ${OWNER}` : `talk to ${OWNER}`, use: () => talk(b) });
  return s;
}
function updateNpc(dt) {
  if (!npc) return;
  const dx = player.position.x - npc.position.x, dz = player.position.z - npc.position.z, dist = Math.hypot(dx, dz);
  if (npcMode !== 'sleep') { if (dist < 2.6 && !npcNoticed) { npcNoticed = true; if (!talking) emote(npc, '!'); } else if (dist > 3.6) npcNoticed = false; }
  if (npcMode === 'sleep') { ownerSheet.offset.x = 0; pose(npc, { facing: 'down', moving: false, camera, dt, lying: true }); return; }
  let walking = false;
  if (talking || (npcNoticed && dist < 2.6 && npcMode !== 'work')) { npcFacing = facingOf(dx, dz); npcAnim = 0; }
  else if (npcMode === 'work') { npcFacing = 'up'; npcAnim += dt * 6; tapTimer -= dt; if (tapTimer <= 0) { tapTimer = 2.5 + Math.random() * 2; emote(npc, 'TAP TAP', { hold: 0.8 }); } }
  else if (npcWait > 0) { npcWait -= dt; npcAnim = 0; }
  else {
    npcTarget ??= npcSpots.wander[Math.floor(Math.random() * npcSpots.wander.length)];
    const tdx = npcTarget.x - npc.position.x, tdz = npcTarget.z - npc.position.z, d = Math.hypot(tdx, tdz);
    if (d < 0.1) { npcTarget = null; npcWait = 1 + Math.random() * 3; }
    else { const st = Math.min(d, 1.6 * dt); npc.position.x += tdx / d * st; npc.position.z += tdz / d * st; npcFacing = facingOf(tdx, tdz); npcAnim += dt * 8; walking = true; }
  }
  ownerSheet.offset.x = (FRAME[npcFacing] + Math.floor(npcAnim) % 2) / 6;
  pose(npc, { facing: npcFacing, moving: walking, camera, dt, sitting: npcMode === 'work' });
}

// --- the commute: between schedule states he walks the street, and you can catch him ---
let walker = null, statusCache = { at: 0, s: null };
const status = () => { if (!statusCache.s || performance.now() - statusCache.at > 1000) statusCache = { at: performance.now(), s: ownerStatus() }; return statusCache.s; };
function updateWalker() {
  const s = status();
  if (mode !== 'world' || s.state !== 'commute') { if (walker) { world.remove(walker); interactables.world = interactables.world.filter(i => i !== walker.userData.hit); clearEmote(walker); walker = null; } return; }
  const a = doors.find(d => d.b.id === s.commute.from), b = doors.find(d => d.b.id === s.commute.to);
  if (!a || !b) return;
  const sz = tz(STREET), pts = [[a.x, a.z + 0.8], [a.x, sz], [b.x, sz], [b.x, b.z + 0.8]];
  const segs = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])), total = segs.reduce((x, y) => x + y, 0);
  let left = s.commute.progress * total, x = pts[0][0], z = pts[0][1], fx = 'down';
  for (let i = 0; i < segs.length; i++) { const f = Math.min(1, left / (segs[i] || 1)); x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f; z = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f; fx = facingOf(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); if (left < segs[i]) break; left -= segs[i]; }
  if (!walker) { walker = character('owner', makeSprite(ownerSheet)); world.add(walker); walker.userData.hit = { pos: walker.position, label: `talk to ${OWNER} (walking)`, use: () => talk(s.commute.to) }; interactables.world.push(walker.userData.hit); }
  if (!talking) { walker.position.set(x, 0, z); ownerSheet.offset.x = (FRAME[fx] + Math.floor(performance.now() / 150) % 2) / 6; }
  pose(walker, { facing: fx, moving: !talking, camera, dt: 1 / 60 });
}

let talking = false;
let commentary = false;
const local = () => ({ name, commentary, looksAutomated: agentReasons().join(',') || undefined, steps: Math.round(steps), secondsHere: Math.round((performance.now() - t0) / 1000), hour: new Date().getHours(), lang: navigator.language, viewport: `${innerWidth}x${innerHeight}`, dashed: dashes });
async function talk(b) {
  if (talking) return;
  const id = typeof b === 'string' ? b : b.id;
  talking = true;
  if (npc) clearEmote(npc);
  await converse(async (msg, onText) => { const t = await chat(id, msg, local(), onText); followPointer(); return t; });
  me().then(p => p.visitorType && quest.setType(p.visitorType === 'recruiter' ? 'hiring' : p.visitorType === 'client' ? 'client' : p.visitorType === 'hiring' ? 'hiring' : quest.type)).catch(() => {});
  talking = false;
  if (npcMode === 'sleep' && npc) emote(npc, 'zz', { loop: true });
}

async function followPointer() {
  const ptr = await fetch('/api/pointer').then(r => r.json()).catch(() => null);
  if (!ptr) return;
  const b = TOWN.find(x => x.id === ptr.room);
  if (current?.id === ptr.room && ptr.item) {
    const hit = interactables.room.find(i => i.label.toLowerCase() === ptr.item.toLowerCase());
    if (hit) { const m = room.children.find(c => c.position === hit.pos); if (m) emote(m, '!', { hold: 3 }); toast(`He points at the ${hit.label}.`); return; }
  }
  if (ptr.room === 'yard') return toast(`He points past the wall, to the yard${ptr.item ? ` (${ptr.item})` : ''}. Break through and look.`);
  if (b && b.id !== current?.id) toast(`He points toward the ${b.name}${ptr.item ? ` (${ptr.item})` : ''}. Press ${TOWN.indexOf(b) + 1} to jump there.`);
}

// --- mode switching ---
let mode = 'world', busy = false;
async function enter(b) {
  busy = true; current = b; enteredAt = Date.now();
  track('enter', { room: b.id });
  flash(); sound.door(); sound.ambient(b.id); py = 0; vy = 0;
  preload(BUILDINGS.flatMap(x => (x.decor || []).map(d => d.model)));
  await Promise.race([roomAssets(), new Promise(r => setTimeout(r, 5000))]); // usually already there; a slow connection gets five seconds
  await fade(() => { buildRoom(b); setMode('room'); facing = 'up'; titleCard(b.name, b.neon); });
  gsap.to(cam, { y: 6.5, z: 6.5, duration: 0.8 });
  busy = false;
  const s = ownerStatus();
  if (b === SHIP) return void skill('box', 'Bigger on the Inside', 'It always is.');
  if (commentary && b.commentary) await say(`[commentary] ${b.commentary}`);
  if (s.room === b.id) { emote(player, '!'); talk(b); }
  else toast(`${OWNER} isn't here. It's ${s.clock} his time; he's ${s.doing}.`);
}
// Fast travel for returning visitors: 1, 2, 3 jump to a door.
async function fastTravel(i) {
  const d = doors[i]; if (!d || busy || overlayOpen()) return;
  if (mode === 'room') await exit();
  if (mode === 'alien') setMode('world');
  player.position.set(d.x, 0, d.z + 0.8); track('fast-travel', { room: d.b.id });
  enter(d.b);
}
async function exit() {
  busy = true;
  track('exit', { room: current.id, seconds: Math.round((Date.now() - enteredAt) / 1000) });
  const away = current === SHIP && shipAt === 'alien'; // the box's door opens wherever the box stands
  const d = current === SHIP ? (away ? { x: ALIEN.box.x, z: ALIEN.box.z + 0.7 } : (p => ({ x: p.x, z: p.z - 0.8 }))(townItem('bluebox'))) : doors.find(x => x.b === current);
  if (npc) clearEmote(npc);
  if (cat) clearEmote(cat);
  sound.door();
  await fade(() => { setMode(away ? 'alien' : 'world'); npc = null; cat = null; player.position.set(d.x, 0, d.z + 0.8); facing = 'down'; });
  gsap.to(cam, { y: 8, z: 8, duration: 0.8 });
  busy = false; current = null;
  if (away) offworld();
}

// --- input ---
const keys = new Set();
let lastInput = performance.now(), idleSaid = false;
const interact = () => { if (dialogOpen()) return advance(); if (overlayOpen() || busy) return; const n = nearest(); if (n) return n.use(); if (mode === 'world') blocks.hit(player.position, DIR[facing]); };
const build = () => { if (overlayOpen() || busy || mode !== 'world') return; if (py < -1) return toast('Nothing to build with down here.'); blocks.place(player.position, DIR[facing]).then(ok => { if (ok) { sound.place(); dust(player.position.x, player.position.z); track('block-place-local', { type: blocks.typeName }); } }); };
const KONAMI = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a'];
let konami = [];
// Easter egg: the bass. Keys 1 to 5 are its notes while you stand at it; the riff pencilled on the family photo adds a bass line to the
// town's music. shortcut: keyboard only, so a phone cannot play it; give it on-screen strings if phone visitors ask.
const RIFF = '13531';
let plucked = '';
function pluck(n) {
  if (!sound.on) toast('Sound is off. The record player in this room turns it on.');
  sound.pluck(+n); emote(player, '♪', { hold: 0.5 }); plucked = (plucked + n).slice(-RIFF.length);
  if (plucked === RIFF && skill('bass', 'Low End', "You found the riff. The town's music has a bass line now.")) { localStorage.egg_bass = '1'; track('egg-bass'); sound.secret(); }
}
addEventListener('keydown', e => {
  lastInput = performance.now(); idleSaid = false;
  if (tourCancel) { if (e.key === 'Escape') { e.preventDefault(); tourCancel(); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tourNext?.(); } return; } // Esc skips, Enter or space continues; nothing else moves it
  if (e.key === 'Escape' && dialogOpen()) { e.preventDefault(); return cancel(); }
  if (e.key === 'Escape' && !menuEl.hidden) return menu(false);
  if (!inputActive() && !overlayOpen()) {
    konami = [...konami, e.key.toLowerCase()].slice(-KONAMI.length);
    if (konami.join() === KONAMI.join()) { commentary = !commentary; konami = []; track('konami'); flash(); emote(player, '!!'); skill('konami', "Director's Cut", 'Up, up, down, down. You know the rest.'); return toast(commentary ? "Director's commentary ON. Enter a building, or ask him how it's built." : "Director's commentary off."); }
    if (e.key === 'p' || e.key === 'P') return photo();
    if (e.key === 't' || e.key === 'T') { menu(false); return tour(); }
    if (e.key === 'm' || e.key === 'M') return menu();
    if (e.key === 'b' || e.key === 'B') return build();
    if (e.key === 'q' || e.key === 'Q') return toast(`Material: ${blocks.cycle()}`);
    if (e.key === 'v' || e.key === 'V') { presence.wave(); emote(player, 'o/'); return track('wave'); }
    if (mode === 'room' && '12345'.includes(e.key) && nearest()?.label === 'bass guitar') return pluck(e.key);
    if (['1', '2', '3'].includes(e.key)) return fastTravel(+e.key - 1);
  }
  if (e.isTrusted) trustedInput = true;
  if (e.key === ' ' && !dialogOpen() && !inputActive()) { e.preventDefault(); return jump(); }
  if (['e', 'E', 'Enter', ' '].includes(e.key)) {
    if (inputActive() && e.key !== 'Enter') return;
    e.preventDefault(); return interact();
  }
  if (!inputActive()) keys.add(e.key.toLowerCase());
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
const onTouch = initTouch(() => { lastInput = performance.now(); interact(); }, () => { lastInput = performance.now(); build(); });
document.getElementById('btnJ').addEventListener('pointerdown', e => { e.preventDefault(); jump(); });
document.getElementById('sfx').textContent = `sound: ${sound.on ? 'on' : 'off'}`;
document.getElementById('sfx').onclick = e => { e.target.textContent = `sound: ${sound.toggle() ? 'on' : 'off'}`; };
// Human or script? Browser automation flags, a bot user agent, or movement without any trusted input event.
let trustedInput = false, agentSaid = false;
addEventListener('pointerdown', e => { if (e.isTrusted) trustedInput = true; }, true);
const agentReasons = () => [navigator.webdriver && 'webdriver', /bot|headless|crawl|spider|puppeteer|playwright|selenium/i.test(navigator.userAgent) && 'user-agent', steps > 4 && !trustedInput && 'no trusted input'].filter(Boolean);
const visitorKind = () => { const r = agentReasons(); if (r.length) { if (!agentSaid) { agentSaid = true; track('agent', { reasons: r.join(',') }); } return 'agent'; } return trustedInput || steps > 4 ? 'human' : 'unknown'; };

const layer = () => mode === 'world' && py < -1 ? 'under' : mode;
const blocked = (x, z) => colliders[layer()].some(c => x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1);
function nearest() {
  let best = null, bd = 1.5;
  for (const it of interactables[layer()]) { const d = Math.hypot(it.pos.x - player.position.x, it.pos.z - player.position.z); if (d < bd) { bd = d; best = it; } }
  return best;
}
const toScreen = v => { const p = v.clone().project(camera); return { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight }; };

// --- loop ---
const clock = new THREE.Clock();
const t0 = performance.now();
let heading = 0, headingFor = '';
let facing = 'down', anim = 0, steps = 0, dashes = 0, dashing = false, dustTimer = 0, py = 0, vy = 0, grounded = true;
const jump = () => { if (overlayOpen() || busy || !grounded) return; vy = cheats ? 12.5 : JUMP; grounded = false; sound.jump(); track('jump'); };
let paused = false;
function tick() {
  if (document.hidden) { paused = true; return; } // stop rendering in a background tab; visibilitychange restarts it
  const dt = Math.min(clock.getDelta(), 0.05);
  let dx = 0, dz = 0;
  if (!overlayOpen() && !busy) {
    if (keys.has('w') || keys.has('arrowup')) dz -= 1;
    if (keys.has('s') || keys.has('arrowdown')) dz += 1;
    if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
    if (keys.has('d') || keys.has('arrowright')) dx += 1;
    dx += touch.x; dz += touch.y;
    if (touch.x || touch.y) lastInput = performance.now();
  }
  const moving = !!(dx || dz);
  const wantDash = moving && (keys.has('shift') || Math.hypot(touch.x, touch.y) > 0.95);
  if (wantDash !== dashing) { dashing = wantDash; lines(dashing ? (localStorage.egg_sword ? 0.6 : 0.28) : 0, 0.2); streaks.scale.setScalar(localStorage.egg_sword ? 1.7 : 1); if (!motion.reduced) gsap.to(camera, { fov: dashing ? 44 : 38, duration: 0.25, onUpdate: () => camera.updateProjectionMatrix() }); if (dashing && !dashes++) impact('DASH!'); }
  streaks.visible = dashing && !motion.reduced;
  if (moving) {
    const len = Math.max(1, Math.hypot(dx, dz)); dx /= len; dz /= len;
    facing = facingOf(dx, dz); heading = Math.atan2(dx, dz); headingFor = facing; // the model turns to the way it walks, diagonals included
    const speed = dashing ? DASH : WALK;
    const nx = player.position.x + dx * speed * dt, nz = player.position.z + dz * speed * dt;
    const solid = (x, z) => blocked(x, z) || (mode === 'world' && blocks.solid(x, z, py));
    if (!solid(nx, player.position.z)) player.position.x = nx;
    if (!solid(player.position.x, nz)) player.position.z = nz;
    anim += dt * (dashing ? 14 : 8); steps += speed * dt;
    dustTimer -= dt; if (dustTimer <= 0 && !motion.reduced) { dustTimer = dashing ? 0.06 : 0.16; dust(player.position.x - dx * 0.3, player.position.z - dz * 0.3); }
    if (dashing) { streaks.position.copy(player.position); streaks.rotation.y = Math.atan2(dx, dz); streaks.children.forEach(s => { s.position.set((Math.random() - 0.5) * 0.9, 0.3 + Math.random() * 1.1, -0.7 - Math.random() * 0.8); s.quaternion.copy(camera.quaternion); s.rotation.z = 0; }); }
  } else anim = 0;
  // vertical: gravity, landing on the ground or on top of blocks
  const floorY = mode === 'world' ? blocks.floorAt(player.position.x, player.position.z, py) : 0;
  vy -= GRAVITY * (mode === 'alien' ? 0.45 : 1) * dt; py += vy * dt; // you weigh less on the other world
  if (vy > 0 && mode === 'world' && blocks.solid(player.position.x, player.position.z, py)) { py -= vy * dt; vy = 0; } // bumped his head
  if (py <= floorY) { if (!grounded && vy < -6) { dust(player.position.x, player.position.z); sound.land(); } py = floorY; vy = 0; grounded = true; } else grounded = false;
  player.position.y = py;
  if (mode === 'alien') { const r = Math.hypot(player.position.x, player.position.z); if (r > ALIEN.radius) { player.position.x *= ALIEN.radius / r; player.position.z *= ALIEN.radius / r; } }
  if (mode === 'world') {
    player.position.x = THREE.MathUtils.clamp(player.position.x, -COLS / 2 - M + 0.4, COLS / 2 + M - 0.4);
    player.position.z = THREE.MathUtils.clamp(player.position.z, -ROWS / 2 - M + 0.4, ROWS / 2 + M - 0.4);
  }
  sheet.offset.x = (FRAME[facing] + Math.floor(anim) % 2) / 6;
  pose(player, { facing, turn: headingFor === facing ? heading : undefined, moving, dashing, camera, dt }); // a door or the tour sets facing alone, and that wins

  if (!busy && mode === 'world') { const d = doors.find(d => py > -0.5 && py < 0.6 && Math.abs(player.position.x - d.x) < 0.45 && Math.abs(player.position.z - d.z) < 0.35); if (d) enter(d.b); }
  checkStickers(); updateWalker(); shrine.update(dt, mode === 'world');
  if (mode === 'world') sound.ambient(blocks.isOutside(player.position) ? 'yard' : 'world');
  if (mode === 'world' && !wentOutside && blocks.isOutside(player.position)) { wentOutside = true; impact('OUTSIDE'); track('zone', { zone: 'yard' }); toast('Outside the wall. This is where the site actually lives. B builds, Q picks a material.'); } ambience.apply(status().hour); ambience.update(dt);
  if (!busy && mode === 'room' && player.position.z > ROOM.d / 2 - 0.3) exit();

  if (tourCam) { camera.position.set(tourCam.x, tourCam.y, tourCam.z); camera.lookAt(tourCam.lx, tourCam.ly, tourCam.lz); lastInput = performance.now(); }
  else {
    camera.position.lerp(new THREE.Vector3(player.position.x, cam.y + py, player.position.z + cam.z), 0.08);
    camera.lookAt(camera.position.x, 0.5 + py, camera.position.z - cam.z);
  }
  updateNpc(dt);
  shadow.position.set(player.position.x, floorY + 0.01, player.position.z);
  updateCat(dt); updatePal(dt); if (mode === 'alien') otherWorld.update(dt, player.position);
  presence.update(dt, { x: +player.position.x.toFixed(2), z: +player.position.z.toFixed(2), room: mode === 'world' ? (blocks.isOutside(player.position) ? 'yard' : 'world') : mode === 'alien' ? 'alien' : current?.id, facing, moving, kind: visitorKind() });
  let bots = visitorKind() === 'agent' ? 1 : 0;
  for (const g of presence.ghosts.values()) {
    if (g.userData.target?.kind === 'agent') { bots++; if (!g.userData.tag) { const tag = new THREE.Mesh(emoteGeo, new THREE.MeshBasicMaterial({ map: emoteTexture('BOT'), transparent: true, depthTest: false })); tag.scale.setScalar(0.8); tag.position.y = 2; g.add(tag); g.userData.tag = tag; } }
    if (g.visible) { g.quaternion.copy(camera.quaternion); g.scale.x = g.userData.facing === 'left' ? -1 : 1; g.userData.anim = g.userData.moving ? g.userData.anim + dt * 8 : 0; g.userData.tex.offset.x = ((FRAME[g.userData.facing] ?? 0) + Math.floor(g.userData.anim) % 2) / 6; }
  }
  document.getElementById('here').textContent = `${hereCount} here${bots ? ` (${bots} bot${bots > 1 ? 's' : ''})` : ''}`;
  for (const m of emotes.values()) { const t = m.userData.target; m.position.x = t.position.x + 0.42; m.position.z = t.position.z; if (!m.userData.loop || m.userData.tl.progress() < 0.3) m.position.y = t.position.y + (t === npc && npcMode === 'sleep' ? 1.1 : 2.0); m.quaternion.copy(camera.quaternion); }

  const near = busy || overlayOpen() ? null : nearest();
  prompt(near ? `[${onTouch ? 'A' : 'E'}] ${near.label}` : '', near && toScreen(new THREE.Vector3(near.pos.x, 1.9, near.pos.z)));

  if (!overlayOpen() && !idleSaid && performance.now() - lastInput > 12000) { idleSaid = true; emote(player, '...'); }
  if (!overlayOpen() && performance.now() - lastInput > 25000 && idleSaid && !emotes.has(player)) { toast('...you still there? I can wait. I am literally made of waiting.'); track('idle'); lastInput = performance.now(); idleSaid = false; }
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}

// --- start ---
const params = new URLSearchParams(location.search);
track('start', { referrer: document.referrer, lang: navigator.language, screen: `${screen.width}x${screen.height}`, from: params.get('from'), touch: !!onTouch });
if (name) setName(name);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { toast("Oh, you're back. I kept walking in place while you were gone."); track('focus'); if (paused) { paused = false; clock.getDelta(); tick(); } } });
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
camera.position.set(player.position.x, cam.y, player.position.z + cam.z);
let hereCount = 1;
const presence = initPresence({
  scene,
  makeGhost: () => { const tex = sheet.clone(); tex.needsUpdate = true; const g = new THREE.Mesh(spriteGeo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.45, color: '#9ff0ff', alphaTest: 0.3, depthWrite: false })); g.userData = { tex, anim: 0 }; return g; }, // own texture: its frames follow the peer, not you
  onCount: n => { hereCount = n; },
  onBlock: m => blocks.sync(m),
  onWave: g => emote(g, 'o/'),
});
const ambience = initAmbience({ scene, hemi, sun, lamps, camera, reduced: motion.reduced });
ambience.apply(ownerStatus().hour);
const quest = initQuest({ el: document.getElementById('quest'), onComplete: async type => {
  track('quest-complete', { type });
  impact('CLEAR!'); skill('quest-' + type, 'Completionist', 'Every box in the quest log is ticked.');
  await say(`Quest cleared. ${OWNER} would hand you a card for that, so here it is.`);
  visitorCard({ name, type, rooms: [...new Set(visited)], stickers: stickers.found.size, clock: ownerStatus().clock });
} });
const visited = [];
listeners.add((t, d) => { quest.note(t, d); if (t === 'enter') visited.push(d.room); });
document.getElementById('plain').addEventListener('click', e => { e.preventDefault(); track('plain-click').finally(() => { location.href = '/plain'; }); });
me().then(p => { if (p.visitorType) quest.setType(p.visitorType === 'recruiter' ? 'hiring' : p.visitorType === 'client' ? 'client' : 'curious'); }).catch(() => {});
tick();
// Loading screen: wait for what the town itself shows (its buildings, trees and you; him too if he is out walking). Room furniture,
// exhibits and his model load behind the game, and a door waits for them under its fade, so nothing code-built is ever seen.
const roomAssets = () => Promise.all([preloadCharacters(['owner']), allModels()]);
const loadingEl = document.getElementById('loading'), barEl = loadingEl.querySelector('.bar i');
const loadTick = setInterval(() => { const t = modelProgress.total + characterProgress.total, d = modelProgress.done + characterProgress.done; barEl.style.width = `${t ? Math.round(d / t * 100) : 0}%`; }, 80);
const ready = Promise.race([Promise.all([preloadCharacters(ownerStatus().state === 'commute' ? ['player', 'owner'] : ['player']), allModels()]), new Promise(r => setTimeout(r, 15000))]) // slow connection: start anyway, models swap in
  .then(() => { clearInterval(loadTick); barEl.style.width = '100%'; preload(BUILDINGS.flatMap(b => (b.decor || []).map(d => d.model))); roomAssets(); return gsap.to(loadingEl, { opacity: 0, duration: motion.reduced ? 0.01 : 0.4, delay: 0.15, onComplete: () => loadingEl.remove() }); });
const menuEl = document.getElementById('hud'), menuBtn = document.getElementById('menuBtn');
const menu = (open = menuEl.hidden) => { menuEl.hidden = !open; menuBtn.setAttribute('aria-expanded', String(open)); };
menuBtn.onclick = e => { e.currentTarget.blur(); menu(); };
if (!onTouch) menuBtn.textContent = 'menu (M)';
document.getElementById('tourBtn').onclick = e => { e.currentTarget.blur(); menu(false); tour(); };
const s0 = ownerStatus();
const controls = (onTouch ? 'Drag the stick to walk, push it all the way to dash, tap A to poke at things.' : 'Walk with WASD or the arrows, hold shift to dash, press E to poke at things.') + (onTouch ? '' : ' Want the tour again? Press T. M opens the menu.');
const intro = () => me().then(p => { if (p.chatTurns > 0 || p.events.filter(e => e.type === 'start').length > 1) { name ||= p.name || ''; return say(`Back again${name ? `, ${name}` : ''}. ${OWNER} is ${s0.doing} right now. ${onTouch ? 'The house, the office and the cafe are where you left them.' : 'Skip the walk: press 1, 2 or 3 to jump to the house, the office or the cafe, or T for the tour.'}`); }
  return say(`Hi${name ? ` ${name}` : ''}. Yes, this is a resume. ${controls} It's ${s0.clock} for ${OWNER}, so he's ${s0.doing}. Go talk to him; he answers.`);
}).catch(() => say(`Hi. Yes, this is a resume. Walk with WASD, press E to poke at things.`));
// A link can arrange the visit: ?from=<source> sets tone, quest and start; ?for=<slug> is a personal application link.
const arranged = params.get('for') || params.get('from') ? invite(params.toString()).catch(() => null) : Promise.resolve(null);
const firstVisit = !localStorage.toured, firstTour = inv => firstVisit ? tour({ auto: true, inv }) : Promise.resolve();
ready.then(() => arranged).then(inv => {
  if (!inv) return firstTour().then(intro);
  if (inv.to && !name) { name = inv.to; setName(name); }
  quest.setType(inv.quest === 'hiring' || inv.quest === 'client' ? inv.quest : 'curious');
  const d = doors.find(x => x.b.id === inv.spawn);
  if (d && !d.locked) { player.position.set(d.x, 0, d.z + 1.2); facing = 'up'; camera.position.set(player.position.x, cam.y, player.position.z + cam.z); }
  document.getElementById('plain').href = `/plain?${inv.kind === 'for' ? 'for' : 'from'}=${inv.slug}`;
  if (inv.role || inv.quest === 'hiring') {
    hiring = true;
    const board = BUILDINGS.find(b => b.id === 'cafe').items.find(i => i.prop === 'menu'); if (board) board.text = HIRING_MENU;
  }
  if (inv.kind === 'for') return landing(inv).then(() => firstTour(inv)).then(() => say(`${controls} It's ${s0.clock} for me, so I'm ${s0.doing}. Come find me.`));
  return firstTour(inv).then(() => say(`${inv.intro} ${controls}`));
});
if (import.meta.env.DEV) window.__quest = { renderer, scene, camera, player, world, room, enter, photo, fastTravel, presence, blocks, jump, tour, get tourCam() { return tourCam; }, buildings: BUILDINGS, doors, get phys() { return { py, vy, grounded, busy, mode, overlay: overlayOpen() }; } }; // dev console hook only
// Dev only: /?inspect=owner parks the owner model in front of the camera, slowly turning, with his texture shown top-left.
if (import.meta.env.DEV && params.get('inspect')) {
  document.getElementById('ui').style.display = 'none';
  const dummy = character(params.get('inspect'), makeSprite(ownerSheet));
  dummy.position.set(player.position.x + 2.5, 0, player.position.z - 1);
  scene.add(dummy);
  const panel = document.createElement('canvas'); panel.width = panel.height = 256; panel.style.cssText = 'position:fixed;left:8px;top:8px;z-index:99;border:2px solid #000;background:#888';
  document.body.append(panel);
  panel.style.display = 'none';
  const spin = () => {
    pose(dummy, { facing: params.get('facing') || 'down', moving: params.get('walk') === '1', sitting: params.get('sit') === '1', lying: params.get('lie') === '1', camera, dt: 1 / 60 });
    const top = params.get('cam') === 'game'; // the in-game camera angle, or a straight-on portrait
    camera.position.set(dummy.position.x, top ? 4.2 : 1.15, dummy.position.z + (top ? 4.2 : 2.6)); camera.lookAt(dummy.position.x, top ? 0.7 : 0.95, dummy.position.z);
    renderer.render(scene, camera);
    requestAnimationFrame(spin);
  };
  spin();
  window.__inspect = dummy;
}
