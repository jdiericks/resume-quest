import * as THREE from 'three';
import gsap from 'gsap';
import { SHRINE, OWNER } from './content.js';
import { toonGradient } from './pixel.js';

// Easter egg: an old dungeon under the map. The way in is a hole in the yard outside the south wall (SHRINE.hole); you fall
// SHRINE.depth units into the first chamber, and a ladder there climbs back out. Three chambers going north, under the town:
//   A. three braziers to light in the order of his day (house pink, office green, cafe cyan);
//   B. a crate to push onto a pressure plate (standing on it works only while you stand there);
//   C. a chest. Clearing it earns a small fairy that follows you from then on.
// Progress lives in localStorage; the walls are fixed blocks, so they cannot be broken or built on. Everything down there goes in
// the `under` collider and interactable lists, so the town above neither blocks nor prompts.
const toon = o => new THREE.MeshToonMaterial({ gradientMap: toonGradient(), ...o });
const glow = color => new THREE.MeshBasicMaterial({ color });
const D = SHRINE.depth, W = SHRINE.x0 + 1, N = SHRINE.z0; // W: the west column of the floor (four tiles wide); N: the north wall's row
const FIRES = [['pink', '#ff4fa3', W, N + 9], ['green', '#39ff88', W + 3, N + 9], ['cyan', '#4fd1ff', W, N + 12]], ORDER = ['pink', 'green', 'cyan'];
const DOORS = { a: [[W + 1, N + 8], [W + 2, N + 8]], b: [[W + 1, N + 3], [W + 2, N + 3]] };
const PLATE = [W + 3, N + 4], CRATE_START = [W + 1, N + 6], ROOM_B = { x0: W, x1: W + 3, z0: N + 4, z1: N + 7 };

export function initShrine({ scene, world, blocks, colliders, interactables, tx, tz, player, say, toast, emote, impact, flash, fade, teleport, sound, track, skill, reduced }) {
  const S = SHRINE, state = JSON.parse(localStorage.shrine || '{}');
  const persist = () => { localStorage.shrine = JSON.stringify(state); };
  const solidAt = (x, z, r = 0.45) => colliders.under.push({ x0: tx(x) - r, x1: tx(x) + r, z0: tz(z) - r, z1: tz(z) + r });
  const isGap = (x, z) => [...DOORS.a, ...DOORS.b].some(([gx, gz]) => gx === x && gz === z);
  const hx = tx(S.hole.x), hz = tz(S.hole.z);

  // stone: outer walls and the two dividers, two blocks high, with gaps for the doors
  for (let x = S.x0; x <= S.x1; x++) for (let z = S.z0; z <= S.z1; z++) {
    if (!(x === S.x0 || x === S.x1 || z === S.z0 || z === S.z1 || z === N + 8 || z === N + 3) || isGap(x, z)) continue;
    for (let y = 0; y < 2; y++) blocks.addFixed(x, y - D, z, (x * 7 + z * 13 + y * 3) % 5 === 0 ? 'moss' : 'stone');
  }
  const setDoor = (name, open) => DOORS[name].forEach(([x, z]) => { for (let y = 0; y < 2; y++) open ? blocks.removeFixed(x, y - D, z) : blocks.addFixed(x, y - D, z, 'tech'); });
  setDoor('a', !!state.fires); setDoor('b', !!state.plate);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(4, 12), toon({ color: '#2b2a38' }));
  floor.rotation.x = -Math.PI / 2; floor.position.set((tx(W) + tx(W + 3)) / 2, -D + 0.015, (tz(N + 1) + tz(N + 12)) / 2);
  const rock = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), glow('#0b0914')); rock.rotation.x = -Math.PI / 2; rock.position.set(floor.position.x, -D - 0.02, floor.position.z); // the dark all around
  // A cover just under the ground. From the yard's south edge the camera sits past the end of the map and would look in under it,
  // straight at the dungeon. It shares the fog's colour object, so it reads as the same empty distance at any hour; it faces up, so from below it is not there.
  const cover = new THREE.Mesh(new THREE.PlaneGeometry(90, 60), new THREE.MeshBasicMaterial({ fog: false })); cover.material.color = scene.fog.color;
  cover.rotation.x = -Math.PI / 2; cover.position.set(floor.position.x, -0.6, tz(S.z1) + 14);
  world.add(floor, rock, cover);

  // the way in: a hole in the ground with a ring of stones. The ground there, and anywhere once you are below it, is the dungeon floor.
  const hole = new THREE.Group(); hole.position.set(hx, 0, hz);
  const dark = new THREE.Mesh(new THREE.CircleGeometry(0.85, 20), glow('#050409')); dark.rotation.x = -Math.PI / 2; dark.position.y = 0.02; hole.add(dark);
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, st = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16 + (i % 3) * 0.05, 0.26), toon({ color: i % 4 ? '#5a5870' : '#4a6a55' })); st.position.set(Math.cos(a) * 1.02, 0.08, Math.sin(a) * 1.02); st.rotation.y = -a; hole.add(st); }
  world.add(hole);
  blocks.setGround((wx, wz, py) => py < -1 || Math.hypot(wx - hx, wz - hz) < 0.7 ? -D : 0);
  // and the way out: daylight falling down the shaft, and a ladder up it
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 4, 16, 1, true), new THREE.MeshBasicMaterial({ color: '#cfeaff', transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false })); shaft.position.set(hx, -D + 2, hz);
  // on the west wall, where it does not stand between the camera and the room
  const ladder = new THREE.Group(); ladder.position.set(tx(W) - 0.36, -D, hz); ladder.rotation.y = Math.PI / 2;
  [-0.28, 0.28].forEach(x => { const r = new THREE.Mesh(new THREE.BoxGeometry(0.08, 4.4, 0.08), toon({ color: '#7a5c3e' })); r.position.set(x, 2.2, 0); ladder.add(r); });
  for (let i = 0; i < 9; i++) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.06), toon({ color: '#8a6a48' })); r.position.y = 0.35 + i * 0.5; ladder.add(r); }
  world.add(shaft, ladder);
  interactables.under.push({ pos: ladder.position, label: 'climb out', use: async () => { track('shrine', { step: 'climb' }); await fade(() => teleport(hx, 0, hz + 1.7)); toast('Daylight. The hole is right behind you.'); } });

  // a brazier: bowl on a pedestal, flame and light when lit
  const fires = {};
  let seq = [];
  const brazier = (x, z, color, fixedLit) => {
    const g = new THREE.Group(); g.position.set(tx(x), -D, tz(z));
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.7, 8), toon({ color: '#4a4660' })); stand.position.y = 0.35;
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.18, 0.22, 10), toon({ color: '#6b6b80' })); bowl.position.y = 0.8;
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.55, 6), glow(color)); flame.position.y = 1.18; flame.visible = false;
    const light = new THREE.PointLight(color, 0, 6); light.position.y = 1.3;
    g.add(stand, bowl, flame, light); world.add(g); solidAt(x, z, 0.35);
    if (!reduced) gsap.to(flame.scale, { y: 1.25, x: 0.85, z: 0.85, duration: 0.22, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    const f = { g, lit: false, set(on) { f.lit = on; flame.visible = on; light.intensity = on ? 3 : 0; } };
    if (fixedLit) f.set(true);
    return f;
  };
  for (const [name, color, x, z] of FIRES) {
    const f = fires[name] = brazier(x, z, color, false);
    if (state.fires) f.set(true);
    interactables.under.push({ pos: f.g.position, get label() { return f.lit ? 'a steady fire' : 'light the fire'; }, use: () => {
      if (f.lit || state.fires) return;
      f.set(true); sound.ignite(); seq.push(name);
      if (seq[seq.length - 1] !== ORDER[seq.length - 1]) {
        seq = []; track('shrine', { step: 'fires-wrong' });
        setTimeout(() => { Object.values(fires).forEach(o => o.set(false)); sound.buzz(); emote(player, 'drop'); toast('The fires gutter out. That was not the order.'); }, 450);
      } else if (seq.length === ORDER.length) {
        state.fires = true; persist(); setDoor('a', true); sound.grind(); setTimeout(() => sound.secret(), 500); flash();
        toast('Stone grinds open to the north.'); track('shrine', { step: 'fires' });
      }
    } });
  }

  // stone tablets
  const tablet = (x, z, text, onRead) => {
    const g = new THREE.Group(); g.position.set(tx(x), -D, tz(z));
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.1, 0.22), toon({ color: '#5a5870' })); slab.position.y = 0.55;
    [0.8, 0.62, 0.44].forEach(y => { const l = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 0.02), glow('#9ff0ff')); l.position.set(0, y, 0.12); g.add(l); });
    g.add(slab); world.add(g); solidAt(x, z, 0.35);
    interactables.under.push({ pos: g.position, label: 'read the stone', use: async () => { track('shrine', { step: 'read' }); await say(text); onRead?.(); } });
  };
  tablet(W + 3, N + 12, 'THREE FIRES. Light them in the order he lives his day: where he wakes, where he works, where he rests after. The town has already shown you their colors.');
  tablet(W, N + 4, 'THE DOOR WANTS WEIGHT. It does not care whose. (Reading this stone puts the crate back where it began.)', () => { if (!state.plate) blocks.move(crate, ...CRATE_START); });

  // chamber B: the plate and the crate
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 0.84), toon({ color: '#b8923a' })); plate.position.set(tx(PLATE[0]), -D + 0.04, tz(PLATE[1])); world.add(plate);
  const crate = blocks.addFixed(...(state.plate ? [PLATE[0], -D, PLATE[1]] : [CRATE_START[0], -D, CRATE_START[1]]), 'wood');
  interactables.under.push({ pos: crate.mesh.position, label: 'push', use: () => {
    const dx = crate.mesh.position.x - player.position.x, dz = crate.mesh.position.z - player.position.z;
    const [sx, sz] = Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz)], nx = crate.x + sx, nz = crate.z + sz;
    if (nx < ROOM_B.x0 || nx > ROOM_B.x1 || nz < ROOM_B.z0 || nz > ROOM_B.z1 || blocks.has(nx, -D, nz)) { sound.buzz(); return; }
    blocks.move(crate, nx, nz); sound.place(); track('shrine', { step: 'push' });
  } });
  let pressed = !!state.plate;

  // chamber C: the chest
  const chest = new THREE.Group(); chest.position.set((tx(W + 1) + tx(W + 2)) / 2, -D, tz(N + 1));
  const body = new THREE.Mesh(new THREE.BoxGeometry(1, 0.5, 0.65), toon({ color: '#7a4a2a' })); body.position.y = 0.25;
  const lid = new THREE.Group(); lid.position.set(0, 0.5, -0.32);
  const lidBox = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.24, 0.69), toon({ color: '#8a5a3a' })); lidBox.position.set(0, 0.12, 0.32);
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.78, 0.7), toon({ color: '#d9a441' })); band.position.y = 0.36;
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.06), glow('#ffd166')); lock.position.set(0, 0.42, 0.36);
  lid.add(lidBox); chest.add(body, band, lid, lock); world.add(chest);
  colliders.under.push({ x0: chest.position.x - 0.6, x1: chest.position.x + 0.6, z0: chest.position.z - 0.45, z1: chest.position.z + 0.45 });
  if (state.chest) lid.rotation.x = -1.2;
  const NOTE = `"You found the part of this site nobody asks about. Write LANTERN in your message and I will know you were here. P.S. The PC in the office has files that ls does not show." It is signed ${OWNER}.`;
  interactables.under.push({ pos: chest.position, get label() { return state.chest ? 'the open chest' : 'open the chest'; }, use: async () => {
    if (state.chest) return say(`Empty now, except for the note. ${NOTE}`);
    state.chest = true; persist(); track('egg-shrine');
    reduced ? lid.rotation.x = -1.2 : gsap.to(lid.rotation, { x: -1.2, duration: 0.7, ease: 'back.out(1.6)' });
    sound.fanfare(); impact('GOT IT!'); emote(player, '!!'); spawnFairy(); skill('chest', 'Dungeon Delver', 'Three chambers cleared. Byte comes with you.');
    await say(`Inside: a small light that wakes up, looks at you, and decides to stay. Her name is Byte. Under her, a note. ${NOTE}`);
  } });

  // chamber C, the east corner: a sword in a stone. Pulling it changes the visitor's class, and the dash gets stronger speed lines
  // (main.js and quest.js read localStorage.egg_sword).
  const stone = new THREE.Group(); stone.position.set(tx(W + 3), -D, tz(N + 1));
  const boulder = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.4, 0.8), toon({ color: '#5b5a6a' })); boulder.position.y = 0.2;
  const sword = new THREE.Group(); sword.position.y = 0.4;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.7, 0.03), glow('#dff6ff')); blade.position.y = 0.3;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.08), toon({ color: '#d9a441' })); guard.position.y = 0.66;
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.22, 0.07), toon({ color: '#7a4a2a' })); grip.position.y = 0.8;
  sword.add(blade, guard, grip); sword.visible = !localStorage.egg_sword; stone.add(boulder, sword); world.add(stone);
  colliders.under.push({ x0: stone.position.x - 0.5, x1: stone.position.x + 0.5, z0: stone.position.z - 0.5, z1: stone.position.z + 0.5 });
  interactables.under.push({ pos: stone.position, get label() { return localStorage.egg_sword ? 'an empty stone' : 'pull the sword'; }, use: async () => {
    if (localStorage.egg_sword) return say('A stone with a slot in it. The sword is yours now; hold shift and run.');
    localStorage.egg_sword = '1'; track('egg-sword');
    reduced ? sword.visible = false : gsap.to(sword.position, { y: 1.6, duration: 0.6, ease: 'power2.in', onComplete: () => { sword.visible = false; } });
    sound.fanfare(); impact('PULLED!'); emote(player, '!!');
    skill('sword', 'Swordmaster', 'Class changed. Hold shift: your dash leaves speed lines now.');
    await say('It comes out as if it had been waiting for someone to bother. No prophecy, no chosen one: you just walked further than most.');
  } });

  // Byte: a small light that follows whoever opened the chest
  let fairy = null;
  function spawnFairy() {
    if (fairy) return;
    fairy = new THREE.Group();
    fairy.add(new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), glow('#bff6ff')));
    [-1, 1].forEach(s => { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.12), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7, side: THREE.DoubleSide })); w.position.set(s * 0.13, 0.05, 0); w.rotation.z = s * -0.5; fairy.add(w); });
    fairy.add(new THREE.PointLight('#9ff0ff', 1.6, 3.5));
    fairy.position.copy(player.position).add(new THREE.Vector3(0.6, 2, 0)); scene.add(fairy);
  }
  if (state.chest) spawnFairy();

  let t = 0, hinted = false, landed = false;
  return {
    update(dt, inWorld) {
      t += dt;
      if (fairy) { fairy.position.lerp(new THREE.Vector3(player.position.x + 0.65 + Math.sin(t * 1.3) * 0.25, player.position.y + 1.9 + Math.sin(t * 3) * 0.12, player.position.z + 0.2), 0.06); fairy.children[1].rotation.y = Math.sin(t * 30) * 0.6; fairy.children[2].rotation.y = -Math.sin(t * 30) * 0.6; }
      if (!inWorld) return;
      const [px, pz] = blocks.tile(player.position), below = player.position.y < -1;
      if (!below && !hinted && !state.chest && Math.hypot(player.position.x - hx, player.position.z - hz) < 2.6) { hinted = true; toast('A hole in the ground. Cold air comes up out of it.'); }
      if (below !== landed && (!below || player.position.y <= -D + 0.01)) { landed = below; if (below) { toast('You land somewhere under the yard. A passage runs north, under the town.'); track('shrine', { step: 'fall' }); } }
      const down = (crate.x === PLATE[0] && crate.z === PLATE[1]) || (below && px === PLATE[0] && pz === PLATE[1] && player.position.y < -D + 0.5);
      if (down === pressed) return;
      pressed = down; plate.position.y = -D + (down ? 0.01 : 0.04); setDoor('b', down); sound.grind();
      if (down && crate.x === PLATE[0] && !state.plate) { state.plate = true; persist(); setTimeout(() => sound.secret(), 400); toast('The door stays open.'); track('shrine', { step: 'plate' }); }
    },
  };
}
