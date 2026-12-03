// The console in the house: FETCH, a 30-second game. Mochi catches treats and dodges bugs. Arrow keys, A and D, or drag.
// Resolves with the score, or null when the visitor quits before time runs out.
const LEFT = ['ArrowLeft', 'a', 'A'], RIGHT = ['ArrowRight', 'd', 'D'];
// One step of the game, kept apart from the drawing so it can be checked: falls, catches, and what leaves the screen.
export function step(s, dt, W, H) {
  s.left -= dt; s.spawn -= dt;
  s.x = Math.max(12, Math.min(W - 12, s.x + s.dir * 190 * dt));
  if (s.spawn <= 0) { s.spawn = 0.45; s.drops.push({ x: 10 + s.rand() * (W - 20), y: -8, bug: s.rand() < 0.3 }); }
  for (const d of s.drops) {
    d.y += (70 + (30 - s.left) * 4) * dt; // it speeds up as the clock runs down
    if (d.y > H - 30 && d.y < H - 6 && Math.abs(d.x - s.x) < 16) { d.hit = true; s.score = Math.max(0, s.score + (d.bug ? -2 : 1)); }
  }
  s.drops = s.drops.filter(d => !d.hit && d.y < H + 8);
  return s;
}
export function arcade() {
  const el = document.getElementById('arcade'), c = el.querySelector('canvas'), g = c.getContext('2d'), W = c.width, H = c.height;
  const s = { x: W / 2, dir: 0, score: 0, left: 30, spawn: 0, drops: [], rand: Math.random };
  let last = performance.now(), raf;
  el.classList.add('open');
  return new Promise(done => {
    const end = () => { cancelAnimationFrame(raf); removeEventListener('keydown', down, true); removeEventListener('keyup', up, true); el.classList.remove('open'); done(s.left <= 0 ? s.score : null); };
    const down = e => { e.stopImmediatePropagation(); if (e.key === 'Escape') return end(); if (LEFT.includes(e.key)) s.dir = -1; if (RIGHT.includes(e.key)) s.dir = 1; if (e.key.startsWith('Arrow') || e.key === ' ') e.preventDefault(); }; // the town does not hear these keys
    const up = e => { if ([...LEFT, ...RIGHT].includes(e.key)) s.dir = 0; };
    addEventListener('keydown', down, true); addEventListener('keyup', up, true);
    c.onpointermove = c.onpointerdown = e => { const r = c.getBoundingClientRect(); s.x = (e.clientX - r.left) / r.width * W; };
    el.querySelector('button').onclick = end;
    const frame = now => {
      step(s, Math.min(0.05, (now - last) / 1000), W, H); last = now;
      g.fillStyle = '#0b0914'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#2b2a38'; g.fillRect(0, H - 8, W, 8);
      for (const d of s.drops) { g.fillStyle = d.bug ? '#ff4fa3' : '#ffd166'; g.fillRect(d.x - 5, d.y - 5, 10, 10); if (d.bug) { g.fillRect(d.x - 8, d.y - 2, 3, 2); g.fillRect(d.x + 5, d.y - 2, 3, 2); } }
      g.fillStyle = '#4fd1ff'; g.fillRect(s.x - 13, H - 27, 26, 20); // Mochi: black, outlined so he shows on the dark screen, one good eye
      g.fillStyle = '#1a1a1e'; g.fillRect(s.x - 11, H - 25, 22, 16);
      g.fillStyle = '#ffffff'; g.fillRect(s.x - 6, H - 21, 4, 4); g.fillRect(s.x + 3, H - 19, 4, 1);
      g.fillStyle = '#e9e6f5'; g.font = '10px "Press Start 2P", monospace'; g.fillText(`TREATS ${s.score}`, 8, 16); g.fillText(`${Math.max(0, Math.ceil(s.left))}s`, W - 40, 16);
      if (s.left <= 0) return end();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  });
}
