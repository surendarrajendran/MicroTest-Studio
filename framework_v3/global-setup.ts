// Preparation phase of the contract lifecycle: runs once, before any test of the framework_v3 suite is executed.
import { prepareContracts } from './contract';
import { allContracts } from './contracts';
export default async function globalSetup() { const r = prepareContracts(allContracts); console.log(`[contracts] prepared ${r.manifest.files.length} files in ${r.dir}` + (r.movedStale.length ? `; moved ${r.movedStale.length} stale file(s) to ${r.dir}.stale` : '')); }
