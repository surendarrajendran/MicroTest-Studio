// Runs a Python script with whichever interpreter exists: python3 (Linux/macOS), python or the py launcher (Windows).
import { spawnSync } from 'node:child_process';
const candidates = [['python3', []], ['python', []], ['py', ['-3']]];
for (const [cmd, pre] of candidates) {
  const probe = spawnSync(cmd, [...pre, '--version'], { encoding: 'utf8' });
  if (probe.status === 0) { const r = spawnSync(cmd, [...pre, ...process.argv.slice(2)], { stdio: 'inherit' }); process.exit(r.status ?? 1); }
}
console.error('No Python 3 interpreter found (tried python3, python, py -3). Install Python 3.10 or newer.'); process.exit(127);
