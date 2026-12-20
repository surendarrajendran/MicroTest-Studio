/**
 * Layer 2 (framework v3): consumer-driven contracts, minimal custom mechanism inspired by Pact (not Pact JS).
 *
 * LIFECYCLE (the fix of the stale-contract defect of framework v2):
 *   1. The consumer expectations (contracts.ts) are the only source of truth. The TEST INVENTORY (titles) is derived from them,
 *      never from generated files, so test discovery in the runner and in the worker always agree.
 *   2. prepareContracts() generates the contract files deterministically from the expectations (never from provider responses),
 *      atomically, into one directory (CONTRACT_DIR or ./pacts_v3), writes a manifest with SHA-256 hashes and moves files that do not
 *      belong to the current expectations into "<dir>.stale/" (preserved, not deleted). It runs once BEFORE any test (Playwright globalSetup).
 *   3. loadContract() is called inside the provider test: a missing, malformed or stale file fails with an explicit error.
 * Only the fields named in `types` are checked. No matching rules, provider states or broker.
 */
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as path from 'node:path';

export type Interaction = {
  description: string;
  request: { method: 'GET'; path: string };
  response: { status: number; types: Record<string, 'integer' | 'number' | 'string'>; example: unknown };
};
export type Contract = { consumer: string; provider: string; interactions: Interaction[] };
export class StaleContractError extends Error { constructor(m: string) { super(m); this.name = 'StaleContractError'; } }
export class InvalidContractError extends Error { constructor(m: string) { super(m); this.name = 'InvalidContractError'; } }

export const contractDir = () => path.resolve(process.env.CONTRACT_DIR ?? path.join(__dirname, '..', 'pacts_v3'));
export const contractFileName = (c: Contract) => `${c.consumer}-${c.provider}.json`;
export const canonical = (c: Contract) => JSON.stringify(c, null, 2) + '\n';
export const sha256 = (s: string | Buffer) => crypto.createHash('sha256').update(s).digest('hex');

function validateExpectation(c: Contract) {
  if (!c || typeof c.consumer !== 'string' || typeof c.provider !== 'string' || !Array.isArray(c.interactions) || c.interactions.length === 0) throw new InvalidContractError(`expectation ${JSON.stringify(c?.provider)}: consumer, provider and at least one interaction are required`);
  for (const i of c.interactions) if (!i.description || i.request?.method !== 'GET' || !String(i.request?.path).startsWith('/') || typeof i.response?.status !== 'number' || !i.response?.types) throw new InvalidContractError(`expectation ${c.provider}: invalid interaction "${i.description}"`);
}

/** Phase 1: deterministic, atomic generation from the frozen expectations. */
export function prepareContracts(expectations: Contract[], dir = contractDir()) {
  expectations.forEach(validateExpectation);                       // reject invalid input BEFORE touching the directory
  fs.mkdirSync(dir, { recursive: true });
  const wanted = new Set(expectations.map(contractFileName).concat('contracts.manifest.json'));
  const stale: string[] = [];
  for (const f of fs.readdirSync(dir)) if (!wanted.has(f) && !f.endsWith('.tmp')) stale.push(f);
  if (stale.length) { const sd = dir + '.stale'; fs.mkdirSync(sd, { recursive: true }); for (const f of stale) fs.renameSync(path.join(dir, f), path.join(sd, `${Date.now()}-${f}`)); }
  const files = [];
  for (const c of expectations) {
    const target = path.join(dir, contractFileName(c)); const tmp = target + '.tmp'; const text = canonical(c);
    if (fs.existsSync(target) && fs.readFileSync(target, 'utf8') !== text) {   // preserve a differing (stale) generated file before it is replaced
      const sd = dir + '.stale'; fs.mkdirSync(sd, { recursive: true }); fs.copyFileSync(target, path.join(sd, `${Date.now()}-${contractFileName(c)}`)); stale.push(contractFileName(c));
    }
    fs.writeFileSync(tmp, text); fs.renameSync(tmp, target);       // atomic replace
    files.push({ file: contractFileName(c), provider: c.provider, sha256: sha256(text), interactions: c.interactions.map((i) => `${i.request.method} ${i.request.path} :: ${i.description}`) });
  }
  const manifest = { generated_by: 'framework_v3/contract.ts', expectations_sha256: sha256(expectations.map(canonical).join('')), files };
  const mt = path.join(dir, 'contracts.manifest.json') + '.tmp'; fs.writeFileSync(mt, JSON.stringify(manifest, null, 2) + '\n'); fs.renameSync(mt, path.join(dir, 'contracts.manifest.json'));
  return { dir, manifest, movedStale: stale };
}

/** Phase 2: used inside the provider test; the file must exist, be well formed and equal the expectation. */
export function loadContract(expected: Contract, dir = contractDir()): Contract {
  const file = path.join(dir, contractFileName(expected));
  if (!fs.existsSync(file)) throw new StaleContractError(`contract file missing: ${file} (run the preparation phase)`);
  let loaded: Contract;
  try { loaded = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw new InvalidContractError(`contract file is not valid JSON: ${file}`); }
  if (!loaded || !Array.isArray(loaded.interactions) || typeof loaded.provider !== 'string') throw new InvalidContractError(`contract file has an invalid structure: ${file}`);
  if (canonical(loaded) !== canonical(expected)) {
    const have = new Set(loaded.interactions.map((i) => `${i.request?.method} ${i.request?.path}`)); const miss = expected.interactions.find((i) => !have.has(`${i.request.method} ${i.request.path}`));
    throw new StaleContractError(`contract file is stale: ${file} differs from the current expectations` + (miss ? ` (missing interaction ${miss.request.method} ${miss.request.path})` : ' (content differs)'));
  }
  return loaded;
}

export function mismatches(body: any, types: Interaction['response']['types']): string[] {
  const errors: string[] = [];
  for (const [field, type] of Object.entries(types)) {
    const v = body?.[field];
    const ok = type === 'integer' ? Number.isInteger(v) : type === 'number' ? typeof v === 'number' && Number.isFinite(v) : typeof v === 'string';
    if (!ok) errors.push(`field "${field}" must be ${type} but is ${JSON.stringify(v)}`);
  }
  return errors;
}

export async function withMockProvider(c: Contract, fn: (baseUrl: string) => Promise<void>) {
  const server = http.createServer((req, res) => {
    const hit = c.interactions.find((i) => i.request.method === req.method && i.request.path === req.url);
    res.writeHead(hit ? hit.response.status : 500, { 'content-type': 'application/json', connection: 'close' });
    res.end(JSON.stringify(hit ? hit.response.example : { error: 'no interaction' }));
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  try { await fn(`http://127.0.0.1:${(server.address() as any).port}`); } finally { server.close(); }
}
