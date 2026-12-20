/**
 * Layer 2: consumer-driven contracts (a minimal implementation of the Pact pattern).
 * The consumer states which responses it needs; a contract file is written from these
 * expectations; the provider verification replays each recorded request against the real provider.
 * Only the fields named in `types` are checked, so unrelated provider changes do not break the contract.
 */
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as path from 'node:path';

export type Interaction = {
  description: string;
  request: { method: 'GET'; path: string };
  response: { status: number; types: Record<string, 'integer' | 'number' | 'string'>; example: unknown };
};
export type Contract = { consumer: string; provider: string; interactions: Interaction[] };

const DIR = path.join(__dirname, '..', 'pacts_v2');
export const contractFile = (c: Contract) => path.join(DIR, `${c.consumer}-${c.provider}.json`);
export function writeContract(c: Contract) { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(contractFile(c), JSON.stringify(c, null, 2)); }
export function readContracts(): Contract[] {
  if (!fs.existsSync(DIR)) return [];
  return fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')));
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
