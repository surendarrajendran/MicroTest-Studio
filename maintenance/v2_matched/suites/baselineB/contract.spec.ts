// Baseline B: hand-written consumer expectations, mock-provider check and provider verification (own small helper; not the framework library).
import { test, expect } from '@playwright/test';
import * as http from 'node:http';
import { DependencyClient } from '../../framework_v2/consumer-client';   // the shared representative consumer client (same module for both suites)
import { BASE, HDR } from '../../harness/env';

type Spec = { description: string; path: string; status: number; types: Record<string, string>; example: any };
const expectations: Record<string, Spec[]> = {
  catalog: [
    { description: 'an existing product is requested', path: '/products/1', status: 200, types: { id: 'integer', unitPrice: 'number' }, example: { id: 1, unitPrice: 49.9 } },
    { description: 'an unknown product is requested', path: '/products/999999', status: 404, types: { error: 'string' }, example: { error: 'not found' } },
  ],
  customer: [
    { description: 'an existing customer is requested', path: '/clients/1', status: 200, types: { id: 'integer' }, example: { id: 1 } },
    { description: 'an unknown customer is requested', path: '/clients/999999', status: 404, types: { error: 'string' }, example: { error: 'not found' } },
  ],
};
const typeOk = (v: any, t: string) => (t === 'integer' ? Number.isInteger(v) : t === 'number' ? typeof v === 'number' && Number.isFinite(v) : typeof v === 'string');
async function withMock(provider: string, fn: (url: string) => Promise<void>) {
  const server = http.createServer((req, res) => { const hit = expectations[provider].find((s) => s.path === req.url); res.writeHead(hit ? hit.status : 500, { 'content-type': 'application/json', connection: 'close' }); res.end(JSON.stringify(hit ? hit.example : {})); });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  try { await fn(`http://127.0.0.1:${(server.address() as any).port}`); } finally { server.close(); }
}
test('[contract] consumer :: dependency client against catalog mock', async () => {
  await withMock('catalog', async (url) => { const c = new DependencyClient(url, 'unitPrice'); expect(await c.getProduct('/products/1')).toEqual({ id: 1, price: 49.9 }); expect(await c.getProduct('/products/999999')).toBeNull(); });
});
test('[contract] consumer :: dependency client against customer mock', async () => {
  await withMock('customer', async (url) => { const c = new DependencyClient(url); expect(await c.getCustomer('/clients/1')).toEqual({ id: 1 }); expect(await c.getCustomer('/clients/999999')).toBeNull(); });
});
for (const provider of ['catalog', 'customer'] as const) for (const s of expectations[provider]) {
  test(`[contract] ${provider} GET ${s.path} :: consumer expectation "${s.description}"`, async ({ request }) => {
    const res = await request.get(BASE[provider] + s.path, { headers: HDR }); expect(res.status()).toBe(s.status);
    const body = await res.json(); for (const [field, type] of Object.entries(s.types)) expect(typeOk(body?.[field], type), `field ${field} must be ${type}`).toBe(true);
  });
}
