import gsap from 'gsap';
import { sound } from './sound.js';

const $ = id => document.getElementById(id);
const box = $('dialog'), txt = box.querySelector('.text'), input = box.querySelector('input'), bye = box.querySelector('.bye');
const term = $('term'), termOut = term.querySelector('pre'), termIn = term.querySelector('input');
const form = $('form');
let resolver = null;
export const motion = { reduced: false }; // set once by main.js from the OS preference or the HUD toggle

export const dialogOpen = () => box.classList.contains('open');
export const inputActive = () => dialogOpen() && !input.hidden;
export const overlayOpen = () => dialogOpen() || ['term', 'form', 'strip', 'invite', 'letter', 'desktop', 'arcade'].some(id => $(id).classList.contains('open'));

function open() {
  if (dialogOpen()) return;
  box.classList.add('open');
  if (!motion.reduced) gsap.fromTo(box, { scale: 0.92, rotation: -1.5, opacity: 0 }, { scale: 1, rotation: 0, opacity: 1, duration: 0.22, ease: 'back.out(2.5)' });
}
const close = () => { box.classList.remove('open', 'chat'); resolver = null; };

// Typewriter text; resolves when the visitor presses E / Enter or taps the box.
export function say(text) {
  return new Promise(res => {
    open(); input.hidden = true; bye.hidden = true; txt.textContent = '';
    const o = { i: 0 };
    const tw = gsap.to(o, { i: text.length, duration: Math.min(3, text.length * 0.02), ease: 'none', onUpdate: () => { const n = Math.round(o.i); if (n !== txt.textContent.length) sound.blip(); txt.textContent = text.slice(0, n); } });
    resolver = () => { if (tw.progress() < 1) return tw.progress(1); close(); res(); };
  });
}
export function ask(question, placeholder = 'type here') {
  return new Promise(res => {
    open(); txt.textContent = question; input.hidden = false; input.placeholder = placeholder; input.value = ''; input.focus();
    resolver = v => { const out = v === null ? null : input.value.trim(); input.hidden = true; close(); res(out); };
  });
}
export const advance = () => resolver?.();
export const cancel = () => resolver?.(null);
box.addEventListener('click', e => { if (!inputActive() && e.target !== bye) advance(); });
bye.addEventListener('click', cancel);

// A streamed conversation. send(message|null, onText) streams a reply; null is the walk-up greeting.
// Keeps going until the visitor sends nothing, presses Esc, or taps "walk away".
export async function converse(send) {
  open(); box.classList.add('chat'); input.hidden = true; bye.hidden = false; txt.textContent = '. . .';
  const stream = msg => send(msg, t => { if (t.length !== txt.textContent.length) sound.blip(); txt.textContent = t; }).catch(() => { txt.textContent = 'My brain is offline right now, but welcome anyway. Poke at things.'; });
  await stream(null);
  for (;;) {
    const q = await new Promise(res => {
      input.hidden = false; input.placeholder = 'say something, or Esc to walk away'; input.value = ''; input.focus();
      resolver = v => { const out = v === null ? null : input.value.trim(); input.hidden = true; resolver = null; res(out); };
    });
    if (!q) break;
    txt.textContent = '. . .';
    await stream(q);
  }
  close();
}

export function prompt(text, pos) {
  $('prompt').textContent = text;
  if (pos) { $('prompt').style.left = pos.x + 'px'; $('prompt').style.top = pos.y + 'px'; }
}
// A status window in the manner of the webtoons on his shelf: "skill acquired". Each skill shows once per browser; false if it was already had.
export function skill(id, name, line) {
  const got = new Set(JSON.parse(localStorage.skills || '[]')); if (got.has(id)) return false;
  got.add(id); localStorage.skills = JSON.stringify([...got]);
  const el = $('status'), part = (tag, textContent) => Object.assign(document.createElement(tag), { textContent });
  el.replaceChildren(part('small', '[ SYSTEM ]'), part('b', `Skill acquired: ${name}`), part('span', line));
  gsap.killTweensOf(el);
  gsap.fromTo(el, { opacity: 0, x: motion.reduced ? 0 : 30 }, { opacity: 1, x: 0, duration: 0.3 });
  gsap.to(el, { opacity: 0, delay: 6, duration: 0.5 });
  return true;
}
export function toast(text) {
  const el = $('toast'); el.textContent = text;
  gsap.killTweensOf(el);
  gsap.fromTo(el, { opacity: 0, y: -10 }, { opacity: 1, y: 0, duration: 0.25 });
  gsap.to(el, { opacity: 0, delay: 4.5, duration: 0.4 });
}
export function fade(swap) {
  const d = motion.reduced ? 0.01 : 0.25;
  return gsap.to('#fade', { opacity: 1, duration: d }).then(() => { swap(); return gsap.to('#fade', { opacity: 0, duration: d }); });
}
// Manga concentration lines over the whole screen: a flash on impact, or held while dashing. Off under reduced motion.
export const lines = (opacity, duration = 0.15) => motion.reduced ? null : gsap.to('#lines', { opacity, duration, overwrite: true });
export const flash = () => motion.reduced ? null : gsap.fromTo('#lines', { opacity: 0.7 }, { opacity: 0, duration: 0.35, overwrite: true });

// The office PC. run(cmd) returns output text, or null to exit. Resolves when closed.
export function terminal(run, motd) {
  return new Promise(res => {
    term.classList.add('open'); termOut.textContent = motd + '\n'; termIn.value = ''; termIn.focus();
    const print = s => { termOut.textContent += s + '\n'; termOut.scrollTop = termOut.scrollHeight; };
    const onKey = async e => {
      e.stopPropagation();
      if (e.key === 'Escape') return done();
      if (e.key !== 'Enter') return;
      const cmd = termIn.value.trim(); termIn.value = '';
      print('➜ ~ ' + cmd);
      if (!cmd) return;
      termIn.disabled = true;
      const out = await run(cmd).catch(err => `zsh: ${err.message}`);
      termIn.disabled = false; termIn.focus();
      if (out === null) return done();
      if (out === '\x1bc') { termOut.textContent = ''; return; }
      print(out);
    };
    const done = () => { termIn.removeEventListener('keydown', onKey); term.classList.remove('open'); res(); };
    termIn.addEventListener('keydown', onKey);
    term.querySelector('.close').onclick = done;
  });
}

// The cafe order pad. Resolves with the fields, or null if closed.
export function contactForm() {
  return new Promise(res => {
    form.classList.add('open'); form.reset(); form.querySelector('.err').textContent = '';
    form.name.focus();
    const done = v => { form.classList.remove('open'); form.onsubmit = null; res(v); };
    form.querySelector('.close').onclick = () => done(null);
    form.onsubmit = e => { e.preventDefault(); done({ name: form.name.value.trim(), email: form.email.value.trim(), company: form.company.value.trim(), message: form.message.value.trim(), consent: form.consent.checked }); };
    form.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') done(null); };
  });
}

// A three-panel case-study strip for a project. Resolves when closed; "open" resolves 'open'.
export function strip(project) {
  const el = $('strip'), st = project.strip;
  el.querySelector('h2').textContent = project.name;
  el.querySelector('.panels').innerHTML = [['PROBLEM', st.problem], ['BUILD', st.build], ['RESULT', st.result]].map(([k, v]) => `<div class="pn"><b>${k}</b><p>${String(v || '').replace(/\[TODO[^\]]*\]/g, '').trim().replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</p></div>`).join('');
  el.querySelector('.go').hidden = !project.url; // Dispatch has no public page to open
  const shot = el.querySelector('.shot'); shot.hidden = !project.shot; shot.onerror = () => { shot.hidden = true; }; if (project.shot) { shot.src = project.shot; shot.alt = `Screenshot of ${project.name}`; }
  el.querySelector('.role').textContent = st.role;
  el.classList.add('open');
  return new Promise(res => {
    const done = v => { el.classList.remove('open'); el.onkeydown = null; window.removeEventListener('keydown', onKey, true); res(v); };
    const onKey = e => { if (['Escape', 'e', 'E', 'Enter', ' '].includes(e.key)) { e.stopPropagation(); e.preventDefault(); done(null); } };
    window.addEventListener('keydown', onKey, true);
    el.querySelector('.close').onclick = () => done(null);
    el.querySelector('.go').onclick = () => done('open');
  });
}
// Persona-style title card on entering a building: oblique ink slab, one accent color, big type.
export function titleCard(name, color) {
  if (motion.reduced) return;
  const el = $('title'); el.textContent = name.toUpperCase(); el.style.setProperty('--accent', color);
  el.classList.remove('show'); void el.offsetWidth; // restart the CSS animation; it always ends off-screen
  el.classList.add('show');
  el.onanimationend = () => el.classList.remove('show');
}
// A manga impact frame: one word, huge, with the concentration lines behind it.
export function impact(text) {
  if (motion.reduced) return;
  const el = $('impact'); el.textContent = text;
  flash();
  gsap.timeline().fromTo(el, { scale: 2.4, opacity: 0, rotation: -6 }, { scale: 1, opacity: 1, duration: 0.12, ease: 'power4.out' }).to(el, { opacity: 0, duration: 0.2, delay: 0.35 });
}

// The landing panel for a personal link: greeting, cover letter, tailored resume, walk in.
export function landing(inv) {
  const el = $('invite'), letter = $('letter');
  el.querySelector('h2').textContent = inv.company ? `For ${inv.to}: ${inv.role} at ${inv.company}` : `For ${inv.to}`;
  el.querySelector('p').textContent = inv.greeting || inv.intro || '';
  el.querySelector('.letter').hidden = !inv.coverHtml;
  el.querySelector('.resume').href = `/plain?for=${inv.slug}`;
  el.classList.add('open');
  el.querySelector('.letter').onclick = () => { letter.querySelector('.body').innerHTML = inv.coverHtml; letter.classList.add('open'); };
  letter.querySelector('.close').onclick = () => letter.classList.remove('open');
  return new Promise(res => { el.querySelector('.go').onclick = () => { el.classList.remove('open'); letter.classList.remove('open'); res(); }; });
}
