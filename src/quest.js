// Quest log per visitor type, the visitor card it unlocks, and the sticker hunt. All client-side, from the same events we track.
import { OWNER, PROJECTS } from './content.js';

const uniq = (ev, type, key) => new Set(ev.filter(e => e.type === type).map(e => e.data[key])).size;
const seen = (ev, type, key, values) => ev.some(e => e.type === type && values.includes(e.data[key]));
const PROJECT_LABELS = PROJECTS.map(p => p.name);
export const QUESTS = {
  hiring: { title: 'for someone hiring', steps: [
    ['Open three project crates', ev => new Set(ev.filter(e => e.type === 'read' && PROJECT_LABELS.includes(e.data.item)).map(e => e.data.item)).size >= 3],
    ['Read the stack', ev => seen(ev, 'read', 'item', ['stack.json']) || ev.some(e => e.type === 'shell' && /stack/.test(e.data.q))],
    [`Ask ${OWNER} something`, ev => ev.some(e => e.type === 'chat')],
    ['Grab the plain resume', ev => ev.some(e => e.type === 'plain-click')],
  ] },
  client: { title: 'for a client', steps: [
    ['See a storefront he shipped', ev => seen(ev, 'read', 'item', ['Pastry Pods', 'LaunchKit'])],
    ['Read how an engagement goes', ev => seen(ev, 'read', 'item', ['menu']) || ev.some(e => e.type === 'chat')],
    [`Ask ${OWNER} about your project`, ev => ev.filter(e => e.type === 'chat').length >= 2],
    ['Leave an order at the counter', ev => ev.some(e => e.type === 'contact')],
  ] },
  curious: { title: 'for the curious', steps: [
    [`Talk to ${OWNER}`, ev => ev.some(e => e.type === 'chat' || e.type === 'talk')],
    ['Find the PC and type something', ev => ev.some(e => e.type === 'shell')],
    ['Take a photo (P)', ev => ev.some(e => e.type === 'photo')],
    ['Find a sticker', ev => ev.some(e => e.type === 'sticker')],
  ] },
};

export function initQuest({ el, onComplete }) {
  const ev = [];
  let type = 'curious', completed = false;
  const render = () => {
    const q = QUESTS[type];
    const done = q.steps.map(([, t]) => !!t(ev));
    const folded = localStorage.questFolded === '1'; el.classList.toggle('folded', folded); // the heading is a button: it folds the list away
    el.innerHTML = `<button type="button" class="fold" aria-expanded="${!folded}"><b>QUEST LOG</b> ${folded ? `${done.filter(Boolean).length}/${done.length} ▸` : '▾'}</button> <i>${q.title}${localStorage.egg_sword ? ' · class: Swordmaster' : ''}</i>` + q.steps.map(([label], i) => `<div class="${done[i] ? 'done' : ''}">${done[i] ? '■' : '□'} ${label}</div>`).join('');
    if (!completed && done.every(Boolean)) { completed = true; onComplete(type); }
  };
  render();
  el.addEventListener('click', e => { if (!e.target.closest('.fold')) return; localStorage.questFolded = localStorage.questFolded === '1' ? '0' : '1'; render(); });
  return {
    note(t, data = {}) { ev.push({ type: t, data }); render(); },
    setType(t) { if (!QUESTS[t] || t === type) return; type = t; completed = false; render(); },
    get type() { return type; },
  };
}

// A downloadable card for finishing the quest: paper, ink, halftone, the facts of the visit.
export function visitorCard({ name, type, rooms, stickers, clock }) {
  const c = document.createElement('canvas'); c.width = 1200; c.height = 630;
  const g = c.getContext('2d');
  g.fillStyle = '#fbf7f2'; g.fillRect(0, 0, 1200, 630);
  g.fillStyle = 'rgba(21,18,28,.22)'; for (let y = 0; y < 630; y += 10) for (let x = 0; x < 1200; x += 10) if (x + y > 1300) g.fillRect(x, y, 3, 3);
  g.lineWidth = 16; g.strokeStyle = '#15121c'; g.strokeRect(8, 8, 1184, 614);
  g.fillStyle = '#15121c'; g.fillRect(40, 40, 520, 90);
  g.fillStyle = '#ff4fa3'; g.font = '900 30px "Press Start 2P", monospace'; g.fillText('PORTFOLIO QUEST', 60, 100);
  g.fillStyle = '#15121c'; g.font = '700 22px "Press Start 2P", monospace';
  const lines = [`VISITOR: ${(name || 'STRANGER').toUpperCase()}`, `QUEST: ${QUESTS[type].title.toUpperCase()} · CLEARED`, `ROOMS: ${rooms.join(', ').toUpperCase() || 'NONE'}`, `STICKERS: ${'★'.repeat(stickers)}${'☆'.repeat(7 - stickers)}`, `MET ${OWNER.toUpperCase()} AT ${clock} HIS TIME`];
  lines.forEach((l, i) => g.fillText(l, 60, 200 + i * 56));
  g.font = '18px "Press Start 2P", monospace'; g.fillStyle = '#4a4660'; g.fillText('jonluke.dev', 60, 560);
  const a = document.createElement('a'); a.download = 'portfolio-quest-card.png'; a.href = c.toDataURL('image/png'); a.click();
}

export const stickers = {
  found: new Set(JSON.parse(localStorage.stickers || '[]')),
  collect(id) { this.found.add(id); localStorage.stickers = JSON.stringify([...this.found]); return this.found.size; },
};
