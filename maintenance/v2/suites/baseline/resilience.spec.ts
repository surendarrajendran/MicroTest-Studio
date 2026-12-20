import { test, expect } from '@playwright/test';
import { BASE, HDR, PROXY_CONTROL } from '../../harness/env';

test.describe.configure({ mode: 'serial' });
const order = { customerId: 1, productId: 1, qty: 2, currency: 'EUR' };

test('[resilience] catalog latency of 1500 ms yields 503 within 1000 ms', async ({ request }) => {
  await request.post(`${PROXY_CONTROL}/reset`);
  expect((await request.post(`${BASE.order}/orders`, { data: order, headers: HDR })).status()).toBe(201);
  await request.post(`${PROXY_CONTROL}/proxies/catalog/toxics`, { data: { type: 'latency', attributes: { latency: 1500 } } });
  const t0 = Date.now();
  const r = await request.post(`${BASE.order}/orders`, { data: order, headers: HDR });
  const took = Date.now() - t0;
  await request.post(`${PROXY_CONTROL}/reset`);
  expect(r.status()).toBe(503);
  expect(took).toBeLessThan(1000);
});
test('[resilience] catalog outage yields 503', async ({ request }) => {
  await request.post(`${PROXY_CONTROL}/reset`);
  await request.post(`${PROXY_CONTROL}/proxies/catalog/toxics`, { data: { type: 'down' } });
  const r = await request.post(`${BASE.order}/orders`, { data: order, headers: HDR });
  await request.post(`${PROXY_CONTROL}/reset`);
  expect(r.status()).toBe(503);
});
