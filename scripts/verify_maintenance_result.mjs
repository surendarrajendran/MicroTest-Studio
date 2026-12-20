// Checks the END STATE of a maintenance task: ONE fresh run of the suite against the changed system (CHANGES=C1..C5); all tests must pass and the
// executed test titles must equal expected_titles.txt (the revised requirement inventory). Writes verification_report.json. Usage: node scripts/verify_maintenance_result.mjs --suite framework_v3|baselineB
import fs from 'node:fs'; import path from 'node:path';
import { startSystem, runSuite, summarise, ROOT } from '../experiment/lib/harness.mjs';
const suite = process.argv[process.argv.indexOf('--suite') + 1]; const expected = fs.readFileSync(path.join(ROOT, 'expected_titles.txt'), 'utf8').split('\n').filter(Boolean).sort();
const sys = await startSystem({ changes: 'C1,C2,C3,C4,C5' }); let r; try { r = await runSuite({ suite, outFile: path.join(ROOT, 'last_playwright_report.json') }); } finally { await sys.stop(); }
const titles = r.tests.map((t) => t.title).sort(); const missing = expected.filter((t) => !titles.includes(t)); const extra = titles.filter((t) => !expected.includes(t));
const rep = { suite, utc: new Date().toISOString(), summary: summarise(r), expected_requirements: expected.length, missing_requirements: missing, extra_tests: extra, all_passed: r.tests.length > 0 && r.tests.every((t) => t.status === 'passed'), result: null };
rep.result = rep.all_passed && !missing.length && !extra.length ? 'PASS' : 'FAIL'; fs.writeFileSync(path.join(ROOT, 'verification_report.json'), JSON.stringify(rep, null, 2));
console.log(`${rep.result}: ${rep.summary.passed}/${rep.summary.total} tests passed; ${expected.length - missing.length}/${expected.length} required test titles present` + (missing.length ? `\n missing: ${missing.slice(0, 8).join(' | ')}` : '') + (extra.length ? `\n unexpected: ${extra.slice(0, 5).join(' | ')}` : '') + (r.tests.some((t) => t.status !== 'passed') ? `\n failing: ${r.tests.filter((t) => t.status !== 'passed').slice(0, 4).map((t) => t.title).join(' | ')}` : ''));
process.exit(rep.result === 'PASS' ? 0 : 1);
