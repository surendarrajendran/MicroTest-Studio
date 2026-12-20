import {runResearch} from './research.mjs';
const [kind='campaign',scope='supplementary']=process.argv.slice(2);
try {const result=await runResearch(kind,{scope,progress:({label,done,total})=>console.log(`${done}/${total} ${label}`)});console.log(JSON.stringify({id:result.id,summary:result.summary},null,2));}catch(e){console.error(e.message);process.exitCode=1;}
