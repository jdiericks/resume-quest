// Two entries: the game (index.html) and the plain resume's corner (src/plain.js, a plain <script type=module> on the
// server-rendered /plain). The manifest tells server.js the hashed name of the second one in production.
export default { build: { manifest: true, rollupOptions: { input: { main: 'index.html', plain: 'src/plain.js' } } } };
