/** Resilience scenarios generated from the declared topology. v2: no serial mode (a failing scenario no longer hides the next), cleanup in finally. */
import { test, expect } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { BASE, HDR } from '../harness/env';
import { addLatency, bringDown, resetProxies } from '../harness/proxy';

export function registerResilienceTests() {
  const t = JSON.parse(fs.readFileSync(path.join(__dirname, 'topology.json'), 'utf8'));
  const url = BASE[t.consumer.name as 'order'] + t.consumer.path;
  const call = (request: any) => request.post(url, { data: t.consumer.body, headers: HDR });
  const orderCount = async (request: any) => (await (await request.get(url, { headers: HDR })).json()).length;
  for (const dep of t.dependencies) {
    test(`[resilience] order POST /orders :: ${dep.name} latency ${t.latencyMs} ms`, async ({ request }) => {
      await resetProxies(request);
      try {
        expect((await call(request)).status(), 'healthy steady state').toBe(201);
        await addLatency(request, dep.proxy, t.latencyMs);
        const t0 = Date.now(); const res = await call(request); const took = Date.now() - t0;
        expect(res.status()).toBe(t.degradedStatus); expect(took).toBeLessThan(t.responseBoundMs);
      } finally { await resetProxies(request); }
    });
    test(`[resilience] order POST /orders :: ${dep.name} outage`, async ({ request }) => {
      await resetProxies(request);
      try {
        expect((await call(request)).status(), 'healthy steady state').toBe(201);
        const before = await orderCount(request);
        await bringDown(request, dep.proxy);
        const res = await call(request);
        expect(res.status()).toBe(t.degradedStatus);
        await resetProxies(request);
        expect(await orderCount(request)).toBe(before);
      } finally { await resetProxies(request); }
    });
  }
}
