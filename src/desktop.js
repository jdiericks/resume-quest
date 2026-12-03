// The office PC: a small Mac-looking desktop. Icons are files (projects, posts, resume), windows drag and stack,
// the dock launches apps, and Terminal hosts the existing shell overlay. Esc closes the front window, then the desktop.
import { OWNER, OWNER_FULL, SITE, STACK_JSON, PROJECTS, ownerStatus } from './content.js';
import { sound } from './sound.js';

const $ = id => document.getElementById(id);
let zTop = 10, closeDesktop = null, windows = [];

function win({ title, app, body, w = 540, h = 380, x, y }) {
  const d = $('desktop'), el = document.createElement('div');
  el.className = 'win'; el.style.width = w + 'px'; el.style.height = h + 'px';
  const n = windows.length;
  el.style.left = (x ?? 120 + n * 28) + 'px'; el.style.top = (y ?? 60 + n * 24) + 'px';
  el.innerHTML = `<div class="tb"><span class="dots"><i class="c"></i><i class="m"></i><i class="z"></i></span><span class="t">${title}</span></div><div class="body"></div>`;
  const bodyEl = el.querySelector('.body');
  typeof body === 'string' ? bodyEl.innerHTML = body : bodyEl.append(body);
  const focus = () => { el.style.zIndex = ++zTop; d.querySelector('.menubar .app').textContent = app; };
  el.addEventListener('pointerdown', focus);
  el.querySelector('.c').onclick = e => { e.stopPropagation(); close(); };
  el.querySelector('.z').onclick = e => { e.stopPropagation(); el.classList.toggle('max'); };
  el.querySelector('.m').onclick = e => { e.stopPropagation(); el.classList.add('hide'); setTimeout(() => el.classList.remove('hide'), 1200); };
  // drag by the title bar
  const tb = el.querySelector('.tb'); let drag = null;
  tb.addEventListener('pointerdown', e => { if (e.target.closest('.dots')) return; drag = { dx: e.clientX - el.offsetLeft, dy: e.clientY - el.offsetTop }; tb.setPointerCapture(e.pointerId); });
  tb.addEventListener('pointermove', e => { if (!drag) return; el.style.left = Math.max(0, e.clientX - drag.dx) + 'px'; el.style.top = Math.max(28, e.clientY - drag.dy) + 'px'; });
  tb.addEventListener('pointerup', () => { drag = null; });
  const close = () => { el.dispatchEvent(new Event('win-close')); el.remove(); windows = windows.filter(w => w !== el); sound.blip(); };
  el.close = close;
  d.append(el); windows.push(el); focus(); sound.blip();
  return el;
}

const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const ICON = { projects: '📁', blog: '📝', resume: '📄', stack: '🧾', you: '🕵️', terminal: '🖥️', code: '🧩', mail: '✉️', photos: '📷', about: '🍎', trash: '🗑️' };

export function openDesktop(api) {
  const d = $('desktop');
  d.classList.add('open');
  d.innerHTML = `
    <div class="menubar"><span class="logo">⌘</span><b class="app">Finder</b><span>File</span><span>Edit</span><span>View</span><span>Go</span><span class="right"><span class="wifi">⌁</span><span class="batt">▭</span><span class="clock"></span></span></div>
    <div class="icons"></div>
    <div class="dock"></div>`;
  const clock = d.querySelector('.clock');
  const tickClock = () => { clock.textContent = new Intl.DateTimeFormat('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date()); };
  tickClock(); const clk = setInterval(tickClock, 15000);

  const apps = {
    projects: () => win({ title: 'Projects', app: 'Finder', body: `<div class="files">${PROJECTS.map(p => `<button class="file" data-p="${p.id}"><span>${p.featured ? '⭐' : '📘'}</span>${esc(p.name)}.app</button>`).join('')}</div>` }),
    project: p => win({ title: `${p.name}.app`, app: 'Preview', w: 620, h: 420, body: `<div class="doc"><h1>${esc(p.name)}</h1>${p.shot ? `<img class="shot" src="${esc(p.shot)}" alt="Screenshot of ${esc(p.name)}" onerror="this.remove()">` : ''}<p>${esc(p.text)}</p>${p.strip ? `<h3>Problem</h3><p>${esc(p.strip.problem)}</p><h3>Build</h3><p>${esc(p.strip.build)}</p><h3>Result</h3><p>${esc(p.strip.result.replace(/\[TODO[^\]]*\]/g, '').trim())}</p><h3>Role</h3><p>${esc(p.strip.role)}</p>` : ''}<p><a href="${p.url}" target="_blank" rel="noopener">Open ${esc(p.url)} ↗</a></p></div>` }),
    blog: async () => {
      const posts = await fetch('/api/posts').then(r => r.json()).catch(() => []);
      const w = win({ title: 'Blog', app: 'Notes', body: `<div class="files col">${posts.map(p => `<button class="file row" data-post="${p.slug}"><span>📝</span><span><b>${esc(p.title)}</b><br><small>${p.date}</small></span></button>`).join('') || '<p class="muted">No posts yet. Drop markdown into posts/.</p>'}</div>` });
      w.querySelectorAll('[data-post]').forEach(b => b.onclick = async () => { const p = await fetch(`/api/posts/${b.dataset.post}`).then(r => r.json()); win({ title: p.title, app: 'Notes', w: 640, h: 460, body: `<div class="doc"><h1>${esc(p.title)}</h1><small class="muted">${p.date}</small>${p.html}</div>` }); });
    },
    resume: () => { const f = document.createElement('iframe'); f.src = api.plainHref || '/plain'; f.title = 'Resume'; win({ title: 'Resume.pdf', app: 'Preview', w: 700, h: 520, body: f }); },
    // the code running this page, straight from the server: a file list and a viewer
    code: async () => {
      const d = await fetch('/api/source').then(r => r.json()).catch(() => ({ files: [] })), total = d.files.reduce((n, f) => n + f.lines, 0);
      const w = win({ title: 'resume-quest: source', app: 'Code', w: 800, h: 500, body: `<div class="src"><div class="tree"><small>${d.files.length} files, ${total.toLocaleString()} lines. This is the code running this page.</small>${d.files.map(f => `<button data-src="${esc(f.path)}">${esc(f.path)}<small>${f.lines}</small></button>`).join('')}</div><pre class="code view">Pick a file on the left.\n\nIn the Terminal: ls src, cat <file>, git log, npm test, npm run eval.</pre></div>` });
      w.querySelectorAll('[data-src]').forEach(b => b.onclick = async () => {
        w.querySelectorAll('[data-src]').forEach(x => x.classList.toggle('on', x === b));
        const view = w.querySelector('.view'); view.textContent = 'loading...';
        view.textContent = await fetch('/api/source?path=' + encodeURIComponent(b.dataset.src)).then(r => r.text()).catch(() => 'could not load that file'); view.scrollTop = 0;
      });
    },
    stack: () => win({ title: 'stack.json', app: 'TextEdit', w: 420, h: 300, body: `<pre class="code">${esc(STACK_JSON)}</pre>` }),
    you: async () => win({ title: 'You.txt', app: 'TextEdit', w: 560, h: 320, body: `<pre class="code wrap">${esc(await api.describeMe())}</pre>` }),
    terminal: () => {
      const term = $('term'), w = win({ title: `${OWNER.toLowerCase()}@dev — zsh`, app: 'Terminal', w: 640, h: 400 });
      w.querySelector('.body').append(term); term.classList.add('docked');
      api.terminal().then(() => w.close());
      w.addEventListener('win-close', () => { term.classList.remove('docked', 'open'); $('ui').append(term); });
    },
    about: () => win({ title: 'About This Mac', app: 'Finder', w: 460, h: 300, body: `<div class="doc about"><div class="big">🖥️</div><h1>${esc(OWNER_FULL)}</h1><p>Software engineer, founder of Goodform.<br>San Diego and Baja California, Pacific time</p><p><a href="${SITE}" target="_blank" rel="noopener">${SITE}</a></p><p class="muted">Memory: everything you did here. Storage: Postgres on Railway. Graphics: canvases and three.js.</p></div>` }),
    mail: () => { api.mail(); },
    photos: () => { api.photo(); },
    trash: () => win({ title: 'Trash', app: 'Finder', w: 420, h: 240, body: `<div class="doc"><p>One item: the file on you. Emptying the trash is the FORGET switch in the cafe; it deletes your row and your cookie.</p><button class="btn" data-forget>Empty Trash…</button></div>` }),
  };
  const icons = [['projects', 'Projects'], ['code', 'Source'], ['blog', 'Blog'], ['resume', 'Resume.pdf'], ['stack', 'stack.json'], ['you', 'You.txt'], ['terminal', 'Terminal'], ['trash', 'Trash']];
  d.querySelector('.icons').innerHTML = icons.map(([k, l]) => `<button class="icon" data-app="${k}"><span>${ICON[k]}</span>${l}</button>`).join('');
  const dock = [['about', 'About'], ['projects', 'Finder'], ['code', 'Source'], ['terminal', 'Terminal'], ['blog', 'Notes'], ['resume', 'Preview'], ['mail', 'Mail'], ['photos', 'Photos']];
  d.querySelector('.dock').innerHTML = dock.map(([k, l]) => `<button class="dk" data-app="${k}" title="${l}">${ICON[k]}</button>`).join('') + `<span class="sep"></span><button class="dk" data-close title="Shut down">⏻</button>`;
  d.onclick = e => {
    const b = e.target.closest('[data-app],[data-p],[data-close],[data-forget]'); if (!b) return;
    if (b.dataset.close !== undefined) return closeDesktop();
    if (b.dataset.forget !== undefined) { closeDesktop(); return api.forget(); }
    if (b.dataset.p) { const p = PROJECTS.find(x => x.id === b.dataset.p); b.classList.add('bounce'); setTimeout(() => b.classList.remove('bounce'), 500); return apps.project(p); }
    b.classList.add('bounce'); setTimeout(() => b.classList.remove('bounce'), 500);
    apps[b.dataset.app]?.();
  };
  const onKey = e => { if (e.key !== 'Escape' || e.target?.closest?.('#term')) return; e.stopPropagation(); const top = windows.at(-1); top ? top.close() : closeDesktop(); };
  window.addEventListener('keydown', onKey, true);
  apps.about();
  return new Promise(res => {
    closeDesktop = () => { clearInterval(clk); window.removeEventListener('keydown', onKey, true); [...windows].forEach(w => w.close()); d.classList.remove('open'); d.innerHTML = ''; res(); };
  });
}
