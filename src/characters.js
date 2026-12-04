import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { toonGradient } from './pixel.js';

// A character is a Group: a billboard sprite child now, swapped for a glTF model from /models/<name>.glb when one exists.
// Models: any rigged humanoid with clips whose names contain idle / walk (Kenney, Quaternius, KayKit all do).
const loader = new GLTFLoader();
const HEIGHT = 1.5, BED = 0.545; // BED: the mattress top a sleeper rests on
const WEAPON = /knife|dagger|sword|shield|axe|staff|crossbow|bow|arrow|throwable|hammer|spellbook|potion|wand|offhand|^1h|^2h/i;
const COMBAT = /melee|ranged|1h|2h|block|spell|attack|hit/i;
const cache = {}, loaded = {}; // name -> Promise<gltf|null>, and the settled value, so a character made after preload gets its model at once
export const progress = { total: 0, done: 0 };
const load = name => cache[name] ??= (progress.total++, new Promise(res => loader.load(`/models/${name}.glb`, res, undefined, () => res(null))).then(g => { loaded[name] = g; progress.done++; return g; }));
// Fetch the character models before the game is shown, so nobody sees the placeholder sprites.
export const preloadCharacters = names => Promise.all(names.map(load));

export function character(name, spriteMesh) {
  const g = new THREE.Group();
  g.add(spriteMesh);
  g.userData = { name, sprite: spriteMesh, model: null, mixer: null, clips: {}, current: null };

  const attach = gltf => {
    if (!gltf) return; // no file: the sprite stays
    const model = cloneSkinned(gltf.scene);
    const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
    const s = HEIGHT / (size.y || 1); model.scale.setScalar(s);
    const bottom = new THREE.Box3().setFromObject(model).min.y; model.position.y -= bottom;
    model.traverse(o => {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      if (WEAPON.test(o.name)) o.visible = false; // a developer, not an adventurer
      else if (/^Glow/.test(o.material.name)) o.material = new THREE.MeshBasicMaterial({ color: o.material.color }); // unlit, like the props' Glow* materials
      else o.material = new THREE.MeshToonMaterial({ map: o.material.map, color: o.material.color, gradientMap: toonGradient() }); // cel shade like the rest of town
    });
    const mixer = new THREE.AnimationMixer(model);
    // the plainest clip for each role wins: "Idle" over "2H_Melee_Idle", "Sit_Chair_Idle" over "Sit_Chair_Down"
    const best = {};
    for (const c of gltf.animations) {
      const n = c.name.toLowerCase();
      g.userData.clips[n] = mixer.clipAction(c); // every clip by name too, for the plain page's tour (wave, point, sitfloor)
      const key = /sit/.test(n) ? 'sit' : /sleep|lie|death/.test(n) ? 'sleep' : /run/.test(n) ? 'run' : /walk/.test(n) ? 'walk' : /idle/.test(n) ? 'idle' : null;
      if (!key) continue;
      const score = n.length + (COMBAT.test(n) ? 100 : 0) + (key === 'sit' && !/idle/.test(n) ? 50 : 0) + (key === 'sleep' && /death/.test(n) ? 30 : 0);
      if (!best[key] || score < best[key].score) best[key] = { score, clip: c };
    }
    for (const k in best) g.userData.clips[k] = mixer.clipAction(best[k].clip);
    g.remove(spriteMesh); g.add(model);
    Object.assign(g.userData, { model, mixer, floor: model.position.y });
    play(g, 'idle');
  };
  if (name in loaded) attach(loaded[name]); else load(name).then(attach);
  return g;
}

export function play(g, key) {
  const { clips, current } = g.userData;
  const next = clips[key] || (key === 'run' ? clips.walk : key === 'sit' || key === 'sleep' ? clips.idle : null);
  if (!next || next === current) return;
  next.reset().fadeIn(0.15).play();
  current?.fadeOut(0.15);
  g.userData.current = next;
}

// Per frame: face a direction, flip or billboard the sprite, advance the mixer.
export function pose(g, { facing, turn, moving, dashing, camera, dt, lying = false, sitting = false }) { // turn: an exact angle, for walking diagonally; facing alone gives the four directions
  const u = g.userData;
  if (u.model) {
    u.mixer.update(dt);
    const yaw = turn ?? { down: 0, up: Math.PI, left: -Math.PI / 2, right: Math.PI / 2 }[facing] ?? 0;
    const laid = lying && u.clips.sleep; // a Lie clip already puts him on his back, head away from the camera
    g.rotation.set(lying && !laid ? Math.PI / 2 : 0, yaw, 0);
    if (lying) g.position.y = laid ? BED : 0.45;
    // KayKit's chair clip sits low and 0.25 behind the model's origin; the desk chair (props.js) is 0.1 in front of his spot, seat 0.54 up. Keep his hips on it as he turns.
    const seated = sitting && u.clips.sit;
    u.model.position.set(seated ? 0.1 * Math.sin(yaw) : 0, u.floor + (seated ? 0.33 : 0), seated ? 0.25 - 0.1 * Math.cos(yaw) : 0);
    play(g, lying ? 'sleep' : sitting ? 'sit' : moving ? (dashing ? 'run' : 'walk') : 'idle');
  } else {
    u.sprite.quaternion.copy(camera.quaternion);
    if (lying) u.sprite.rotateZ(Math.PI / 2);
    u.sprite.scale.x = facing === 'left' ? -1 : 1;
  }
}
export const hasModel = g => !!g.userData.model;
