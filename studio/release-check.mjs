// A real exit-code gate for a complete configured suite; not a production safety guarantee.
import {execute,OUT} from './runner.mjs';
import fs from 'node:fs'; import path from 'node:path';
const fault=process.argv.includes('--fault')?process.argv[process.argv.indexOf('--fault')+1]:'';
const r=await execute({fault});
const passed=!fault&&r.reportOk&&r.tests.length===50&&r.tests.every(t=>t.status==='passed')&&r.exitCode===0&&r.decision==='PASS — configured checks only';
const rec={runId:r.id,fault,tests:r.tests.length,passed:r.tests.filter(t=>t.status==='passed').length,decision:r.decision,releaseAccepted:passed};
fs.writeFileSync(path.join(OUT,'release-check.json'),JSON.stringify(rec,null,2));console.log(rec);process.exitCode=passed?0:1;
