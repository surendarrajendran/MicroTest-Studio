// Audited experiment runner (new version; the original experiment/run.mjs is kept unchanged as the historical runner).
// Controls: fresh system instance for EVERY suite execution (no shared mutable state), explicit readiness and seed-state check,
// predefined alternation of suite order, retries disabled (playwright.config.ts), isolation replay of every failing test,
// invalid runs (crash, missing report, wrong test count, infrastructure failure) are recorded and are never counted as detections.
// Usage: node experiment/run_audited.mjs --exp E1 --suites framework:framework,baseline:baseline [--healthy-reps 10] [--budget 200] [--changes C1,..]
import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import crypto from 'node:crypto';
import { startSystem, runSuite, summarise, getHits, ROOT } from './lib/harness.mjs';
import { FAULTS } from './faults.mjs';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : d; };
const EXP = arg('exp', 'E1'); const REPS = Number(arg('healthy-reps', '10')); const BUDGET = Number(arg('budget', '200')) * 1000; const CHANGES = arg('changes', '');
const SUITES = arg('suites', 'framework:framework,baseline:baseline').split(',').map((s) => { const [id, dir] = s.split(':'); return { id, dir }; });
const RESULTS_ROOT = path.resolve(ROOT, arg('results-root', 'results_audited')); const ENVIRONMENT = arg('environment', 'sandbox'); const RESUME = process.argv.includes('--resume');
const OUT = path.join(RESULTS_ROOT, EXP);
// Draft 3 guard: a non-empty output directory is never reused silently (cached results must not be mistaken for a new run).
if (fs.existsSync(OUT) && fs.readdirSync(OUT).length && !RESUME) { console.error(`refusing to reuse non-empty output directory ${OUT}; choose a new --exp id or pass --resume to continue the SAME interrupted run`); process.exit(2); } fs.mkdirSync(path.join(OUT, 'healthy'), { recursive: true }); fs.mkdirSync(path.join(OUT, 'contracts'), { recursive: true }); fs.mkdirSync(path.join(OUT, 'faults'), { recursive: true }); fs.mkdirSync(path.join(OUT, 'reports'), { recursive: true });
const t0 = Date.now(); const budgetLeft = () => BUDGET - (Date.now() - t0);
const git = (a) => spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const order = (i) => (i % 2 === 0 ? SUITES : [...SUITES].reverse()); // predefined alternation, recorded in the manifest

const manifestFile = path.join(OUT, 'manifest.json');
const tv = (() => { try { return JSON.parse(spawnSync(process.execPath, [path.join(ROOT, 'scripts/verify-env.mjs'), '--label=' + ENVIRONMENT], { encoding: 'utf8' }).stdout); } catch { return null; } })();
if (!fs.existsSync(manifestFile)) fs.writeFileSync(manifestFile, JSON.stringify({ experiment_id: EXP, environment_label: ENVIRONMENT, started_utc: new Date().toISOString(), tool_versions: tv, runner_version: 'run_audited.mjs (Draft 3: results-root, refuse-to-reuse, per-run CONTRACT_DIR)', created_utc: new Date().toISOString(), suites: SUITES, healthy_repetitions: REPS, changes: CHANGES, retries: 0, order_policy: 'even index: suites in listed order; odd index: reversed', fresh_instance_per_suite_execution: true, isolation_replay_of_failing_tests: true, git_commit: git(['rev-parse', 'HEAD']), git_dirty_files: git(['status', '--porcelain']).split('\n').filter(Boolean).length, node: process.version, fault_catalogue: FAULTS.map((f) => f.id) }, null, 2));

async function execute({ suiteDef, faults, tag, grep = null, captureHits = false, attempts = 2 }) {
  let last = null;
  for (let a = 1; a <= attempts; a++) {
    const sys = await startSystem({ faults, changes: CHANGES, tag });
    let r, hits = null; const contractDir = path.join(OUT, 'contracts', tag);
    try { r = await runSuite({ suite: suiteDef.dir, env: { CONTRACT_DIR: contractDir }, outFile: path.join(OUT, 'reports', `${tag}.json`), args: grep ? ['--grep', grep] : [] }); if (captureHits) hits = await getHits(); }
    finally { await sys.stop(); }
    const invalid = !r.reportOk || r.timedOut || ![0, 1].includes(r.exitCode) || r.tests.length === 0;
    const cm = path.join(contractDir, 'contracts.manifest.json'); const contracts = fs.existsSync(cm) ? crypto.createHash('sha256').update(fs.readFileSync(cm)).digest('hex') : null;
    last = { attempt: a, readyMs: sys.readyMs, seed: sys.seed, ...r, hits, invalid, contracts_manifest_sha256: contracts };
    if (!invalid) break;
  }
  return last;
}
const slim = (r) => ({ contracts_manifest_sha256: r.contracts_manifest_sha256, attempt: r.attempt, startedAt: r.startedAt, endedAt: r.endedAt, wallMs: r.wallMs, readyMs: r.readyMs, exitCode: r.exitCode, invalid: r.invalid, timedOut: r.timedOut, reporterDurationMs: r.stats ? Math.round(r.stats.duration) : null, hits: r.hits, summary: summarise(r), tests: r.tests });

// ---------------- healthy repetitions
for (let rep = 1; rep <= REPS; rep++) {
  for (const sd of order(rep - 1)) {
    const f = path.join(OUT, 'healthy', `r${String(rep).padStart(2, '0')}-${sd.id}.json`);
    if (fs.existsSync(f)) continue;
    if (budgetLeft() < 15000) { console.log('budget reached (healthy); rerun to continue'); process.exit(0); }
    const r = await execute({ suiteDef: sd, faults: '', tag: `h${rep}-${sd.id}`, captureHits: true });
    fs.writeFileSync(f, JSON.stringify({ experiment_id: EXP, kind: 'healthy', repetition: rep, suite_id: sd.id, ...slim(r) }, null, 1));
    console.log('healthy', rep, sd.id, JSON.stringify(summarise(r)));
  }
}
// ---------------- seeded faults (+ isolation replay of failing tests)
for (let i = 0; i < FAULTS.length; i++) {
  const fault = FAULTS[i]; const f = path.join(OUT, 'faults', `${fault.id}.json`);
  if (fs.existsSync(f)) continue;
  if (budgetLeft() < 60000) { console.log('budget reached (faults); rerun to continue'); process.exit(0); }
  const rec = { experiment_id: EXP, kind: 'fault', fault_id: fault.id, category: fault.cat, order: order(i).map((s) => s.id), suites: {} };
  for (const sd of order(i)) {
    const r = await execute({ suiteDef: sd, faults: fault.id, tag: `${fault.id}-${sd.id}` });
    const replays = [];
    for (const t of r.tests.filter((x) => x.status === 'failed' || x.status === 'timedOut')) {
      const rr = await execute({ suiteDef: sd, faults: fault.id, tag: `${fault.id}-${sd.id}-replay`, grep: esc(t.title), attempts: 1 });
      const m = rr.tests.filter((x) => x.title === t.title);
      replays.push({ test_id: t.id, title: t.title, replay_tests_run: rr.tests.length, replay_status: m[0]?.status ?? 'not_run', replay_class: m[0]?.failureClass ?? null, replay_error: m[0]?.error?.split('\n').filter(Boolean).slice(0, 6).join(' | ') ?? '' });
    }
    rec.suites[sd.id] = { ...slim(r), replays };
  }
  fs.writeFileSync(f, JSON.stringify(rec, null, 1));
  console.log(fault.id, Object.entries(rec.suites).map(([k, v]) => `${k}: failed ${v.summary.failed}${v.invalid ? ' INVALID' : ''}`).join(' | '));
}
fs.writeFileSync(path.join(OUT, 'COMPLETE.txt'), new Date().toISOString() + '\n'); { const m = JSON.parse(fs.readFileSync(manifestFile, 'utf8')); m.finished_utc = new Date().toISOString(); fs.writeFileSync(manifestFile, JSON.stringify(m, null, 2)); } console.log('EXPERIMENT', EXP, 'COMPLETE');
