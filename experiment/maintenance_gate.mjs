// First-pass maintenance gate (Draft 3). For each scenario a COPY of the repository is created, the adapted assets for the API changes C1-C5 are
// overlaid, and the suite is executed ONCE against the changed system (CHANGES=C1..C5). Nothing in the working tree is modified.
//   v3-clean   : framework v3, no generated contract files present
//   v3-stale   : framework v3, generated contract files of the OLD interface present (the situation that broke framework v2)
//   v2-stale   : framework v2 (historical design), the same stale condition  -> expected to reproduce the historical failure
// Usage: node experiment/maintenance_gate.mjs --out results_audited/E3/maintenance_gate
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : d; };
const OUT = path.resolve(ROOT, arg('out', 'results_audited/E3/maintenance_gate')); fs.mkdirSync(OUT, { recursive: true });
const SKIP = new Set(['node_modules', '.git', 'results_audited', 'pacts_v2', 'pacts_v3', 'pacts_v3.stale', 'test-results']);
const scenarios = [
  { id: 'v3-clean', suite: 'framework_v3', overlay: 'maintenance/v3', stale: null },
  { id: 'v3-stale', suite: 'framework_v3', overlay: 'maintenance/v3', stale: 'pacts_v3' },
  { id: 'v2-stale', suite: 'framework_v2', overlay: 'maintenance/v2_matched', stale: 'pacts_v2' },
];
const summary = [];
for (const s of scenarios) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `gate-${s.id}-`));
  fs.cpSync(ROOT, tmp, { recursive: true, filter: (src) => !SKIP.has(path.basename(src)) || path.dirname(src) !== ROOT });
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(tmp, 'node_modules'), 'junction');
  if (s.stale) { fs.mkdirSync(path.join(tmp, s.stale), { recursive: true }); for (const f of ['order-service-catalog.json', 'order-service-customer.json']) fs.copyFileSync(path.join(ROOT, 'pacts', f), path.join(tmp, s.stale, f)); }   // contract files of the OLD interface
  fs.cpSync(path.join(ROOT, s.overlay), tmp, { recursive: true, force: true });                                                                                         // the maintainer's edits
  const rep = path.join(OUT, s.id); fs.mkdirSync(rep, { recursive: true });
  const r = spawnSync(process.execPath, ['experiment/maintenance_check.mjs', '--suites', s.suite, '--out', path.join(rep, 'result.json'), '--reports', rep], { cwd: tmp, encoding: 'utf8' });
  const res = JSON.parse(fs.readFileSync(path.join(rep, 'result.json'), 'utf8'))[s.suite];
  summary.push({ scenario: s.id, suite: s.suite, stale_files_present_before_run: !!s.stale, invocations: 1, total: res.total, passed: res.passed, failed: res.failed, first_failure: res.failing[0]?.error ?? null, started: res.startedAt, ended: res.endedAt });
  console.log(s.id.padEnd(9), `${res.passed}/${res.total} passed`, res.failed ? `| ${res.failing[0].error.slice(0, 110)}` : '');
  fs.rmSync(tmp, { recursive: true, force: true });
}
fs.writeFileSync(path.join(OUT, 'gate_summary.json'), JSON.stringify({ environment: 'see environment manifest', changes: 'C1,C2,C3,C4,C5', scenarios: summary }, null, 2));
