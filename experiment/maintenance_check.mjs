// Runs the given suites against the system with API changes C1-C5 applied (fresh instance per suite) and reports pass/fail counts.
// Usage (from the repository root that contains the suites to test): node experiment/maintenance_check.mjs --suites framework,baseline --out file.json
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { startSystem, runSuite, summarise } from './lib/harness.mjs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : d; };
const repDir = arg('reports', null); const out = {}; for (const suite of arg('suites', 'framework,baseline').split(',')) {
  const sys = await startSystem({ changes: 'C1,C2,C3,C4,C5' });
  const r = await runSuite({ suite, outFile: path.join(os.tmpdir(), `mc_${suite}.json`) }); await sys.stop();
  out[suite] = { ...summarise(r), startedAt: r.startedAt, endedAt: r.endedAt, failing: r.tests.filter((t) => t.status !== 'passed').map((t) => ({ title: t.title, status: t.status, error: t.error.split('\n').filter(Boolean).slice(0, 4).join(' | ') })), failing_titles: r.tests.filter((t) => t.status !== 'passed').map((t) => t.title) };
  if (repDir) { fs.mkdirSync(repDir, { recursive: true }); fs.copyFileSync(path.join(os.tmpdir(), `mc_${suite}.json`), `${repDir}/raw_playwright_${suite}.json`); } console.log(suite, JSON.stringify(summarise(r)));
}
fs.writeFileSync(arg('out', path.join(os.tmpdir(), 'mc_out.json')), JSON.stringify(out, null, 1));
