import * as THREE from 'three';

const T = 16; // pixels per world unit
const INK = '#15121c';

export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const darken = (hex, k = 0.72) => '#' + hex.slice(1).match(/../g).map(h => Math.round(parseInt(h, 16) * k).toString(16).padStart(2, '0')).join('');

// Three-band cel shading, shared by every toon material.
export const toonGradient = (() => {
  let t; return () => {
    if (t) return t;
    t = new THREE.DataTexture(new Uint8Array([70, 150, 255]), 3, 1, THREE.RedFormat);
    t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
    return t;
  };
})();

export const skyTexture = () => canvasTex(1, 128, g => {
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#0d0a22'); grad.addColorStop(0.55, '#3a1d5c'); grad.addColorStop(1, '#c86a8e');
  g.fillStyle = grad; g.fillRect(0, 0, 1, 128);
});

// deterministic pseudo-random so the map looks the same every visit
const rnd = (x, y, s = 0) => { const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); };

// Block faces for the wall and the yard, 16px with a dark rim. type: stone, moss, wood, neon, tech
export const blockTexture = type => canvasTex(16, 16, g => {
  const base = { stone: '#7d7f8c', moss: '#7d7f8c', wood: '#8a5a3a', neon: '#161a2e', tech: '#1b2230' }[type] || '#7d7f8c';
  g.fillStyle = base; g.fillRect(0, 0, 16, 16);
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(0,0,0,${0.08 + rnd(i, 3) * 0.18})`; g.fillRect(Math.floor(rnd(i, 1) * 16), Math.floor(rnd(i, 2) * 16), 1 + Math.floor(rnd(i, 4) * 3), 1 + Math.floor(rnd(i, 5) * 2)); }
  if (type === 'moss') { g.fillStyle = '#3f8f5a'; g.fillRect(0, 0, 16, 5); g.fillStyle = '#5bb377'; for (let i = 0; i < 8; i++) g.fillRect(Math.floor(rnd(i, 9) * 16), 4 + Math.floor(rnd(i, 8) * 4), 2, 2); }
  if (type === 'wood') { g.fillStyle = 'rgba(0,0,0,.3)'; for (let y = 3; y < 16; y += 4) g.fillRect(0, y, 16, 1); }
  if (type === 'neon') { g.fillStyle = '#4fd1ff'; g.fillRect(2, 7, 12, 1); g.fillRect(7, 2, 1, 12); g.fillRect(7, 7, 2, 2); g.fillStyle = '#1f3b4a'; g.fillRect(3, 3, 3, 3); g.fillRect(10, 10, 3, 3); }
  if (type === 'tech') { g.fillStyle = '#2a2f45'; g.fillRect(2, 2, 12, 12); g.fillStyle = '#ff4fa3'; g.fillRect(4, 4, 2, 2); g.fillStyle = '#39ff88'; g.fillRect(10, 4, 2, 2); g.fillStyle = '#0b0914'; for (let y = 8; y < 13; y += 2) g.fillRect(4, y, 8, 1); }
  g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, 0, 16, 1); g.fillRect(0, 15, 16, 1); g.fillRect(0, 0, 1, 16); g.fillRect(15, 0, 1, 16);
});

// inner: the town rectangle in tile coords; outside it the ground is a circuit board with grass breaking through.
export function groundTexture(cols, rows, paths, inner) {
  return canvasTex(cols * T, rows * T, g => {
    for (let z = 0; z < rows; z++) for (let x = 0; x < cols; x++) {
      const path = paths.has(`${x},${z}`);
      if (inner && (x < inner.x0 || x >= inner.x1 || z < inner.z0 || z >= inner.z1)) {
        const grassy = rnd(x, z, 21) > 0.72;
        g.fillStyle = grassy ? '#2f6b45' : '#0f1220'; g.fillRect(x * T, z * T, T, T);
        if (grassy) { for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? '#357a4c' : '#5bb377'; g.fillRect(x * T + Math.floor(rnd(x, z, i) * T), z * T + Math.floor(rnd(x, z, i + 10) * T), 2, 1); } continue; }
        g.fillStyle = '#1b2a2e'; g.fillRect(x * T, z * T, T, 1); g.fillRect(x * T, z * T, 1, T);
        g.fillStyle = '#1f6b5a';
        if (rnd(x, z, 31) > 0.5) g.fillRect(x * T + 4, z * T + 8, 12, 1); else g.fillRect(x * T + 8, z * T, 1, 10);
        if (rnd(x, z, 41) > 0.85) { g.fillStyle = '#4fd1ff'; g.fillRect(x * T + 7, z * T + 7, 2, 2); }
        continue;
      }
      g.fillStyle = path ? '#4a4660' : '#3f8f5a';
      g.fillRect(x * T, z * T, T, T);
      for (let i = 0; i < 7; i++) {
        const px = Math.floor(rnd(x, z, i) * T), py = Math.floor(rnd(x, z, i + 10) * T);
        g.fillStyle = path ? '#56526e' : i % 2 ? '#357a4c' : '#5bb377';
        g.fillRect(x * T + px, z * T + py, 2, 1);
      }
      if (path) {
        const edge = (dx, dz) => !paths.has(`${x + dx},${z + dz}`);
        g.fillStyle = '#4fd1ff';
        if (edge(0, -1)) g.fillRect(x * T, z * T, T, 1);
        if (edge(0, 1)) g.fillRect(x * T, z * T + T - 1, T, 1);
        if (edge(-1, 0)) g.fillRect(x * T, z * T, 1, T);
        if (edge(1, 0)) g.fillRect(x * T + T - 1, z * T, 1, T);
      } else if (rnd(x, z, 99) > 0.93) { g.fillStyle = ['#ff4fa3', '#ffd166', '#f8f9fa'][Math.floor(rnd(x, z, 7) * 3)]; g.fillRect(x * T + 6, z * T + 6, 2, 2); }
    }
  });
}

// Brick (house), window grid (office) or plaster with a wainscot (cafe).
export function wallTexture(color, w, h, style = 'brick') {
  return canvasTex(w * T, h * T, g => {
    g.fillStyle = color; g.fillRect(0, 0, w * T, h * T);
    if (style === 'brick') {
      g.fillStyle = 'rgba(0,0,0,.28)';
      for (let y = 0; y < h * T; y += 8) { g.fillRect(0, y, w * T, 1); for (let x = (y / 8) % 2 ? 0 : 8; x < w * T; x += 16) g.fillRect(x, y, 1, 8); }
      for (let x = 6; x < w * T - 8; x += 16) { g.fillStyle = '#ffe9a8'; g.fillRect(x, 10, 6, 7); g.fillStyle = INK; g.fillRect(x + 3, 10, 1, 7); g.fillRect(x - 1, 9, 8, 1); }
    } else if (style === 'office') {
      for (let y = 6; y < h * T - 6; y += 12) for (let x = 4; x < w * T - 6; x += 10) {
        g.fillStyle = rnd(x, y) > 0.35 ? '#9ff0ff' : rnd(x, y, 3) > 0.5 ? '#ffe9a8' : '#1a2230';
        g.fillRect(x, y, 6, 8); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x, y, 2, 2);
      }
      g.fillStyle = 'rgba(0,0,0,.25)'; for (let x = 0; x < w * T; x += 10) g.fillRect(x, 0, 1, h * T);
    } else {
      g.fillStyle = darken(color, 0.6); g.fillRect(0, h * T - 10, w * T, 10);
      g.fillStyle = 'rgba(255,255,255,.08)'; for (let y = 0; y < h * T; y += 4) g.fillRect(0, y, w * T, 1);
      for (let x = 5; x < w * T - 10; x += 14) { g.fillStyle = '#ffd9a0'; g.fillRect(x, 8, 9, 10); g.fillStyle = INK; g.fillRect(x - 1, 7, 11, 1); g.fillRect(x + 4, 8, 1, 10); }
    }
  });
}
export const stripeTexture = (a, b) => { const t = canvasTex(32, 8, g => { for (let x = 0; x < 32; x += 8) { g.fillStyle = x % 16 ? b : a; g.fillRect(x, 0, 8, 8); } }); t.wrapS = THREE.RepeatWrapping; return t; };

export const doorTexture = () => canvasTex(16, 24, g => {
  g.fillStyle = INK; g.fillRect(0, 0, 16, 24);
  g.fillStyle = '#2a2f45'; g.fillRect(2, 2, 12, 22);
  g.fillStyle = '#4fd1ff'; g.fillRect(4, 4, 8, 1); g.fillRect(11, 13, 2, 2);
});

export function plankTexture(w, d, a = '#5a4a5e', b = '#4e3f52') {
  return canvasTex(w * T, d * T, g => {
    for (let y = 0; y < d * T; y += 4) { g.fillStyle = y % 8 ? a : b; g.fillRect(0, y, w * T, 4); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, y, w * T, 1); }
  });
}

export function neonSign(text, color) {
  return canvasTex(256, 48, g => {
    g.font = 'bold 26px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = color; g.shadowBlur = 14; g.fillStyle = color;
    for (let i = 0; i < 3; i++) g.fillText(text.toUpperCase(), 128, 24);
    g.shadowBlur = 0; g.fillStyle = '#fff'; g.fillText(text.toUpperCase(), 128, 24);
  });
}

export const screenTexture = (lines, color = '#39ff88') => canvasTex(64, 40, g => {
  g.fillStyle = '#06100c'; g.fillRect(0, 0, 64, 40);
  g.fillStyle = color; lines.forEach((w, i) => g.fillRect(4, 5 + i * 6, w, 2));
  g.fillStyle = 'rgba(255,255,255,.08)'; for (let y = 0; y < 40; y += 2) g.fillRect(0, y, 64, 1);
});

// Manga emote: a paper bubble with ink border and a glyph or short word. 'drop' draws a sweat drop.
export function emoteTexture(glyph) {
  return canvasTex(64, 64, g => {
    if (glyph === 'drop') {
      g.fillStyle = INK; g.beginPath(); g.moveTo(32, 6); g.quadraticCurveTo(54, 40, 32, 58); g.quadraticCurveTo(10, 40, 32, 6); g.fill();
      g.fillStyle = '#9ff0ff'; g.beginPath(); g.moveTo(32, 12); g.quadraticCurveTo(48, 40, 32, 52); g.quadraticCurveTo(16, 40, 32, 12); g.fill();
      g.fillStyle = '#fff'; g.fillRect(24, 30, 4, 10); return;
    }
    const word = glyph.length > 2;
    g.fillStyle = INK; g.fillRect(2, 2, 60, 52); g.fillStyle = '#fbf7f2'; g.fillRect(6, 6, 52, 44);
    g.fillStyle = INK; g.beginPath(); g.moveTo(26, 52); g.lineTo(38, 52); g.lineTo(30, 62); g.fill();
    g.fillStyle = '#fbf7f2'; g.beginPath(); g.moveTo(28, 50); g.lineTo(36, 50); g.lineTo(30, 57); g.fill();
    g.fillStyle = glyph === '!' || glyph === '!!' ? '#ff2d6f' : INK;
    g.font = `900 ${word ? 15 : 40}px "Press Start 2P", monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(glyph, 32, word ? 29 : 31);
  });
}

// Manga chibi sprite sheet, 48x72 per frame, 6 frames: down x2, up x2, side x2 (flip the mesh for the other side).
// Drop a hand-drawn /sprites/<name>.png with the same frame layout to replace it (see sheetFor).
export function charSheet(p) {
  const W = 48, H = 72, sk2 = darken(p.skin, 0.82), top2 = darken(p.top), bot2 = darken(p.bottom), hair2 = darken(p.hair, 0.6);
  const tex = canvasTex(W * 6, H, g => {
    for (let f = 0; f < 6; f++) {
      const ox = f * W, dir = Math.floor(f / 2), step = f % 2;
      const px = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(ox + x, y, w, h); };
      const box = (x, y, w, h, c, shade) => { px(x - 1, y - 1, w + 2, h + 2, INK); px(x, y, w, h, c); if (shade) px(x + w - 3, y, 3, h, shade); };
      // legs, boots (alternating lift)
      const l1 = step ? 3 : 0, l2 = step ? 0 : 3;
      box(16, 52, 7, 15 - l1, p.bottom, bot2); box(25, 52, 7, 15 - l2, p.bottom, bot2);
      px(15, 63 - l1, 9, 5, INK); px(24, 63 - l2, 9, 5, INK); px(17, 64 - l1, 5, 1, '#444'); px(26, 64 - l2, 5, 1, '#444');
      // torso and arms
      box(13, 35, 22, 19, p.top, top2);
      if (dir !== 2) { box(8, 37, 5, 13, p.top, top2); box(35, 37, 5, 13, p.top); px(8, 50, 5, 3, p.skin); px(35, 50, 5, 3, p.skin); }
      else { box(20, 37, 6, 14, p.top, top2); px(20, 51, 6, 3, p.skin); }
      px(15, 41, 18, 1, p.accent); px(23, 35, 2, 8, p.accent); px(15, 52, 18, 1, INK);
      // head (big, chibi) with cel shade on one side
      box(11, 9, 26, 25, p.skin, sk2);
      // hair: cap, spiky bangs, side locks, highlight band
      box(8, 4, 32, 11, p.hair);
      [10, 16, 22, 28, 34].forEach((x, i) => { px(x, 14, 5, 3 + (i % 2) * 2, p.hair); px(x + 1, 17 + (i % 2) * 2, 3, 2, p.hair); px(x + 2, 19 + (i % 2) * 2, 1, 1, p.hair); });
      px(7, 13, 5, 12, p.hair); px(36, 13, 5, 12, p.hair); px(7, 25, 5, 1, hair2); px(36, 25, 5, 1, hair2);
      px(12, 7, 14, 1, p.hairLight); px(14, 9, 8, 1, p.hairLight);
      if (dir === 1) { px(11, 9, 26, 22, p.hair); px(14, 12, 10, 1, p.hairLight); px(30, 16, 5, 1, hair2); }
      if (dir === 2) { px(8, 13, 16, 10, p.hair); px(10, 15, 10, 2, p.hairLight); }
      if (p.headphones) { px(6, 15, 5, 9, INK); px(37, 15, 5, 9, INK); px(7, 17, 3, 5, p.accent); px(38, 17, 3, 5, p.accent); px(6, 3, 36, 3, INK); }
      // face: manga eyes (lash line, iris, two highlights), nose, mouth, blush
      const eye = (x, y) => { px(x - 1, y - 2, 7, 2, INK); px(x, y, 5, 8, INK); px(x + 1, y + 2, 3, 5, p.eye); px(x + 1, y + 5, 3, 2, darken(p.eye, 0.55)); px(x + 1, y + 1, 2, 2, '#fff'); px(x + 3, y + 5, 1, 1, '#fff'); };
      if (dir === 0) { eye(15, 20); eye(28, 20); px(23, 27, 1, 1, sk2); px(21, 30, 6, 1, INK); px(13, 28, 3, 1, p.blush); px(32, 28, 3, 1, p.blush); }
      if (dir === 2) { eye(27, 20); px(34, 26, 1, 1, sk2); px(31, 30, 4, 1, INK); px(33, 28, 3, 1, p.blush); }
    }
  });
  tex.repeat.x = 1 / 6;
  return tex;
}

export const PALETTES = {
  player: { skin: '#f6d2b8', hair: '#2c2a4a', hairLight: '#8a86ff', top: '#ff4fa3', bottom: '#1d1b2e', accent: '#4fd1ff', eye: '#4fd1ff', blush: '#ff9ac0' },
  owner: { skin: '#e8c3a2', hair: '#1a1a1a', hairLight: '#39ff88', top: '#121a16', bottom: '#2a2f45', accent: '#39ff88', eye: '#39ff88', blush: '#e39c9c', headphones: true },
};

// Procedural sheet now; a real PNG at /sprites/<name>.png (6 frames wide) replaces it when present.
export function sheetFor(name) {
  const tex = charSheet(PALETTES[name]);
  new THREE.TextureLoader().load(`/sprites/${name}.png`, img => {
    tex.image = img.image; tex.needsUpdate = true;
  }, undefined, () => {});
  return tex;
}
