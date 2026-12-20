// Baseline B: hand-written resilience scenarios for both dependencies (own code; does not use the framework topology generator).
import { test, expect } from '@playwright/test';
import { BASE, HDR, PROXY_CONTROL } from '../../harness/env';

const order = { customerId: 1, productId: 1, qty: 2, currency: 'EUR' };
async function reset(request: any) { await request.post(`${PROXY_CONTROL}/reset`); }
for (const dep of ['catalog', 'customer']) {
  test(`[resilience] order POST /orders :: ${dep} latency 1500 ms`, async ({ request }) => {
    await reset(request);
    try {
      expect((await request.post(`${BASE.order}/orders`, { data: order, headers: HDR })).status(), 'healthy steady state').toBe(201);
      await request.post(`${PROXY_CONTROL}/proxies/${dep}/toxics`, { data: { type: 'latency', attributes: { latency: 1500 } } });
      const t0 = Date.now(); const r = await request.post(`${BASE.order}/orders`, { data: order, headers: HDR }); const took = Date.now() - t0;
      expect(r.status()).toBe(503); expect(took).toBeLessThan(1000);
    } finally { await reset(request); }
  });
  test(`[resilience] order POST /orders :: ${dep} outage`, async ({ request }) => {
    await reset(request);
    try {
      expect((await request.post(`${BASE.order}/orders`, { data: order, headers: HDR })).status(), 'healthy steady state').toBe(201);
      const before = (await (await request.get(`${BASE.order}/orders`, { headers: HDR })).json()).length;
      await request.post(`${PROXY_CONTROL}/proxies/${dep}/toxics`, { data: { type: 'down' } });
      const r = await request.post(`${BASE.order}/orders`, { data: order, headers: HDR }); expect(r.status()).toBe(503);
      await reset(request);
      expect((await (await request.get(`${BASE.order}/orders`, { headers: HDR })).json()).length).toBe(before);
    } finally { await reset(request); }
  });
}
