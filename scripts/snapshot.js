// Records what the office PC shows about this build: this repository's last commits and the test run.
// Run before a deploy (npm run snapshot); the server reads dev-snapshot.json at boot. Without it the PC falls back to public GitHub activity.
import { execSync, spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const git = (() => {
  try { return execSync('git log -15 --date=short --format=%h%x09%ad%x09%s', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n').filter(Boolean).map(l => { const [hash, date, subject] = l.split('\t'); return { hash, date, subject }; }); }
  catch { return []; } // not a repository yet
})();
const out = spawnSync('npm', ['test'], { encoding: 'utf8' }).stdout || '';
const num = k => +(new RegExp(`^. ${k} (\\d+(?:\\.\\d+)?)`, 'm').exec(out)?.[1] ?? 0);
const tests = { total: num('tests'), pass: num('pass'), fail: num('fail'), ms: Math.round(num('duration_ms')),
  names: out.split('\n').filter(l => /^[✔✖] /.test(l)).map(l => ({ ok: l[0] === '✔', name: l.slice(2).replace(/ \([\d.]+ms\)$/, '') })) };
writeFileSync('dev-snapshot.json', JSON.stringify({ at: new Date().toISOString(), git, tests }, null, 1) + '\n');
console.log(`snapshot: ${git.length} commits, ${tests.pass}/${tests.total} tests pass`);
if (tests.fail || !tests.total) process.exit(1);
