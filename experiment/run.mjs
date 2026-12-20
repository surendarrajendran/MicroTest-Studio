// Experiment runner (resumable). Usage: node experiment/run.mjs [--budget 240] [--reps 3]
// Writes one JSON file per system version into results/runs/.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startSystem } from '../benchmark/launcher.mjs';
import { FAULTS, OPERATIONS } from './faults.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > -1 ? Number(process.argv[i + 1]) : d; };
const BUDGET = arg('budget', 240) * 1000, REPS = arg('reps', 3), t0 = Date.now();
const PW = fs.existsSync(path.join(root, 'node_modules/playwright/cli.js')) ? path.join(root, 'node_modules/playwright/cli.js') : path.join(root, 'node_modules/@playwright/test/cli.js');
fs.mkdirSync(path.join(root, 'results/runs'), { recursive: true });

function flatten(suites, out = []) { for (const s of suites) { (s.specs || []).forEach((sp) => out.push({ title: sp.title, ok: sp.ok, ms: sp.tests?.[0]?.results?.[0]?.duration ?? 0 })); flatten(s.suites || [], out); } return out; }
function runSuite(suite, tag) {
  const json = path.join(root, `results/tmp-${suite}-${tag}.json`);
  const t = Date.now();
  const r = spawnSync(process.execPath, [PW, 'test'], { cwd: root, env: { ...process.env, SUITE: suite, PW_JSON: json }, encoding: 'utf8' });
  const wall = Date.now() - t;
  const d = JSON.parse(fs.readFileSync(json, 'utf8')); fs.unlinkSync(json);
  const tests = flatten(d.suites);
  return { suite, tests, failed: tests.filter((x) => !x.ok).map((x) => x.title), total: tests.length, durationMs: Math.round(d.stats.duration), wallMs: wall, exit: r.status };
}
async function hits() {
  const all = new Set();
  for (const [svc, port] of [['catalog', 4001], ['customer', 4002], ['order', 4003]]) {
    (await (await fetch(`http://127.0.0.1:${port}/__hits`)).json()).forEach((k) => all.add(`${svc} ${k}`));
  }
  return [...all].sort();
}
async function resetHits() { for (const p of [4001, 4002, 4003]) await fetch(`http://127.0.0.1:${p}/__reset`); }
const file = (id) => path.join(root, 'results/runs', id + '.json');

// ---- fault-free repetitions (timing, flakiness, coverage)
if (!fs.existsSync(file('fault-free'))) {
  const stop = await startSystem({});
  const rec = { id: 'fault-free', suites: {} };
  for (const suite of ['framework', 'baseline']) {
    const reps = []; let covered = [];
    for (let i = 0; i < REPS; i++) { await resetHits(); reps.push(runSuite(suite, 'ff' + i)); covered = await hits(); }
    rec.suites[suite] = { reps: reps.map((r) => ({ failed: r.failed, total: r.total, durationMs: r.durationMs, wallMs: r.wallMs, outcomes: Object.fromEntries(r.tests.map((x) => [x.title, x.ok])) })), covered, operations: OPERATIONS.length };
  }
  await stop();
  fs.writeFileSync(file('fault-free'), JSON.stringify(rec, null, 2));
  console.log('fault-free done');
}
// ---- seeded faults
for (const fault of FAULTS) {
  if (fs.existsSync(file(fault.id))) continue;
  if (Date.now() - t0 > BUDGET) { console.log('budget reached; run again to continue'); process.exit(0); }
  const stop = await startSystem({ faults: fault.id });
  const rec = { id: fault.id, cat: fault.cat, desc: fault.desc, suites: {} };
  for (const suite of ['framework', 'baseline']) {
    const r = runSuite(suite, fault.id);
    const attributable = r.failed.some((t) => fault.affects.some((a) => t.includes(a)));
    rec.suites[suite] = { failed: r.failed, total: r.total, durationMs: r.durationMs, detected: r.failed.length > 0 && attributable, failedButNotAttributable: r.failed.length > 0 && !attributable };
  }
  await stop();
  fs.writeFileSync(file(fault.id), JSON.stringify(rec, null, 2));
  console.log(fault.id, 'framework:', rec.suites.framework.detected, 'baseline:', rec.suites.baseline.detected);
}
console.log('ALL DONE');
