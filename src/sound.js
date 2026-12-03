// Chiptune from oscillators: no audio files. Off by default; the HUD button turns it on.
let ctx, master, amb = null;
let on = localStorage.sound === 'on';
const ensure = () => { if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = 0.22; master.connect(ctx.destination); } if (ctx.state === 'suspended') ctx.resume(); };
function tone({ type = 'square', f = 440, t = 0.08, g = 0.2, slide = 0, delay = 0 }) {
  if (!on) return; ensure();
  const o = ctx.createOscillator(), a = ctx.createGain(), now = ctx.currentTime + delay;
  o.type = type; o.frequency.setValueAtTime(f, now);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f + slide), now + t);
  a.gain.setValueAtTime(g, now); a.gain.exponentialRampToValueAtTime(0.001, now + t);
  o.connect(a); a.connect(master); o.start(now); o.stop(now + t + 0.02);
}
function noise(t = 0.15, g = 0.3, f = 800) {
  if (!on) return; ensure();
  const buf = ctx.createBuffer(1, ctx.sampleRate * t, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), a = ctx.createGain();
  s.buffer = buf; bp.type = 'bandpass'; bp.frequency.value = f; a.gain.value = g;
  s.connect(bp); bp.connect(a); a.connect(master); s.start();
}
function stopAmbient() { if (!amb) return; const t = ctx.currentTime; for (const { o, g } of amb) { g.gain.exponentialRampToValueAtTime(0.0001, t + 1); o.stop(t + 1.1); } amb = null; }
let zone = null, blipAt = 0;
export const sound = {
  get on() { return on; },
  toggle() { on = !on; localStorage.sound = on ? 'on' : 'off'; if (on) { ensure(); const z = zone; zone = null; sound.ambient(z || 'world'); } else stopAmbient(); return on; },
  blip() { const now = performance.now(); if (now - blipAt < 45) return; blipAt = now; tone({ type: 'square', f: 900 + Math.random() * 250, t: 0.035, g: 0.04 }); },
  door() { tone({ type: 'sine', f: 110, t: 0.35, g: 0.35, slide: -60 }); noise(0.2, 0.15, 300); },
  place() { tone({ type: 'triangle', f: 220, t: 0.1, g: 0.25, slide: -90 }); },
  crack() { noise(0.12, 0.35, 1200); tone({ type: 'square', f: 140, t: 0.06, g: 0.1, slide: -60 }); },
  jump() { tone({ type: 'square', f: 330, t: 0.16, g: 0.1, slide: 320 }); },
  land() { tone({ type: 'triangle', f: 160, t: 0.08, g: 0.12, slide: -80 }); },
  pickup() { tone({ f: 660, t: 0.08, g: 0.14 }); tone({ f: 990, t: 0.14, g: 0.14, delay: 0.08 }); },
  ignite() { noise(0.25, 0.25, 2200); tone({ type: 'sawtooth', f: 180, t: 0.25, g: 0.08, slide: 260 }); },
  buzz() { tone({ type: 'sawtooth', f: 110, t: 0.35, g: 0.18, slide: -50 }); },
  grind() { noise(0.6, 0.3, 160); tone({ type: 'triangle', f: 70, t: 0.6, g: 0.2, slide: -20 }); },
  secret() { [523, 659, 784, 1047, 880, 1109, 1319, 1568].forEach((f, i) => tone({ type: 'square', f, t: 0.12, g: 0.11, delay: i * 0.085 })); },
  fanfare() { [[392, 494, 587], [440, 554, 659], [494, 622, 740], [587, 740, 880, 1175]].forEach((ch, i) => ch.forEach(f => tone({ type: 'triangle', f, t: i === 3 ? 0.9 : 0.22, g: 0.1, delay: i * 0.24 }))); },
  pluck(n) { tone({ type: 'triangle', f: [82.41, 98, 110, 123.47, 146.83][n - 1], t: 0.55, g: 0.4 }); }, // the bass: E G A B D
  purr() { tone({ type: 'triangle', f: 196, t: 0.25, g: 0.08, slide: 40 }); },
  // a slow three-voice pad per zone: world, house, office, cafe, yard
  ambient(z) {
    if (z === zone) return; zone = z;
    if (!on) return; ensure(); stopAmbient();
    const root = { world: 55, house: 49, office: 41.2, cafe: 61.74, yard: 36.71, ship: 34.65, alien: 46.25 }[z] || 55;
    amb = [[0, 'sawtooth', 1], [7, 'triangle', 1], [12, 'triangle', 2], ...(localStorage.egg_bass ? [[0, 'square', 2]] : [])].map( // the bass line is earned at the bass in the house
     ([semi, type, oct], i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
      o.type = type; o.frequency.value = root * Math.pow(2, semi / 12) * oct; o.detune.value = (i - 1) * 7;
      lp.type = 'lowpass'; lp.frequency.value = z === 'yard' ? 320 : 520;
      g.gain.setValueAtTime(0.0001, ctx.currentTime); g.gain.exponentialRampToValueAtTime(z === 'yard' ? 0.06 : 0.04, ctx.currentTime + 2.5);
      o.connect(lp); lp.connect(g); g.connect(master); o.start();
      return { o, g };
    });
  },
};
