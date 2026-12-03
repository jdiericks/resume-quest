// Other open tabs as ghosts: positions only, no names, nothing stored. Also carries live block changes and waves.
export function initPresence({ scene, makeGhost, onCount, onBlock, onWave }) {
  const ghosts = new Map();
  let ws, last = null, lastSent = 0;
  function connect() {
    try { ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`); } catch { return; }
    ws.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'hello' || m.t === 'count') onCount(m.count);
      else if (m.t === 'peer') { let g = ghosts.get(m.id); if (!g) { g = makeGhost(); g.position.set(m.x, 0, m.z); scene.add(g); ghosts.set(m.id, g); } g.userData.target = m; g.userData.seen = performance.now(); }
      else if (m.t === 'bye') { const g = ghosts.get(m.id); if (g) { scene.remove(g); ghosts.delete(m.id); } }
      else if (m.t === 'block' || m.t === 'reload-blocks') onBlock(m);
      else if (m.t === 'wave') { const g = ghosts.get(m.id); if (g) onWave(g); }
    };
    ws.onclose = () => setTimeout(connect, 3000 + Math.random() * 4000);
  }
  connect();
  const send = o => { if (ws?.readyState === 1) ws.send(JSON.stringify(o)); };
  return {
    ghosts,
    wave: () => send({ t: 'wave' }),
    update(dt, me) {
      const now = performance.now();
      const changed = !last || Math.abs(last.x - me.x) > 0.05 || Math.abs(last.z - me.z) > 0.05 || last.room !== me.room || last.facing !== me.facing || last.moving !== me.moving;
      if (changed && now - lastSent > 120) { send({ t: 'pos', ...me }); last = { ...me }; lastSent = now; }
      for (const [id, g] of ghosts) {
        const t = g.userData.target;
        if (now - (g.userData.seen || 0) > 30000) { scene.remove(g); ghosts.delete(id); continue; }
        g.visible = !!t && t.room === me.room;
        if (!g.visible) continue;
        const k = Math.min(1, dt * 10);
        g.position.x += (t.x - g.position.x) * k; g.position.z += (t.z - g.position.z) * k;
        g.userData.facing = t.facing; g.userData.moving = t.moving;
      }
    },
  };
}
