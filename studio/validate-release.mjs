// Demonstrates the same executable release gate accepting, rejecting, and accepting again.
import {spawnSync} from 'node:child_process';import fs from 'node:fs';import path from 'node:path';import {OUT} from './runner.mjs';
const results=[];
for(const [label,fault,expected] of [['healthy','',0],['fault','F2-07',1],['recovery','',0]]){
 const p=spawnSync(process.execPath,['studio/release-check.mjs',...(fault?['--fault',fault]:[])],{stdio:'inherit'});
 const summary=JSON.parse(fs.readFileSync(path.join(OUT,'release-check.json'),'utf8'));
 const valid=p.status===expected&&summary.fault===fault&&summary.tests===50&&(fault?summary.decision==='FAULT OBSERVED'&&summary.passed<50:summary.releaseAccepted&&summary.passed===50);
 results.push({label,expectedExitCode:expected,exitCode:p.status,valid,...summary});
}
const complete=results.every(r=>r.valid);fs.writeFileSync(path.join(OUT,'release-validation.json'),JSON.stringify({complete,results},null,2));console.log('Release validation:',complete?'PASS':'FAIL');process.exitCode=complete?0:1;
