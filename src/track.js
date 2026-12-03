const post = (url, body) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const json = r => r.json().then(j => (r.ok ? j : Promise.reject(new Error(j.error || r.statusText))));

export const listeners = new Set(); // the quest log listens here
export const track = (type, data = {}) => { listeners.forEach(f => f(type, data)); return post('/api/track', { type, data }).catch(() => {}); };
export const setName = name => post('/api/name', { name }).catch(() => {});
export const ask = q => post('/api/ask', { q }).then(json).then(j => j.text);
export const sendContact = fields => post('/api/contact', fields).then(json);
export const me = () => fetch('/api/me').then(json);
export const forget = () => post('/api/forget', {}).then(json);

// Streams the twin's reply; onText gets the whole text so far on every chunk.
export async function chat(room, message, local, onText) {
  const r = await post('/api/chat', { room, message, local });
  if (!r.ok) throw new Error(await r.text());
  const reader = r.body.getReader(), dec = new TextDecoder();
  let text = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    text += dec.decode(value, { stream: true });
    onText(text);
  }
  return text;
}

export const invite = params => fetch(`/api/invite?${params}`).then(json);
