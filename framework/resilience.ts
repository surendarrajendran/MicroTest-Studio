/**
 * Layer 3: resilience scenarios generated from a declared topology (framework/topology.json).
 * For every dependency of the consumer operation two scenarios are created:
 *   latency  - the dependency answers later than the timeout of the caller,
 *   outage   - the dependency is not reachable.
 * Each scenario: healthy steady state -> inject fault -> assert degraded but bounded behaviour -> remove fault.
 */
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

  test.describe.configure({ mode: 'serial' });
  for (const dep of t.dependencies) {
    test(`[resilience] ${dep.name} latency of ${t.latencyMs} ms yields ${t.degradedStatus} within ${t.responseBoundMs} ms`, async ({ request }) => {
      await resetProxies(request);
      expect((await call(request)).status(), 'healthy steady state').toBe(201);
      await addLatency(request, dep.proxy, t.latencyMs);
      const t0 = Date.now(); const res = await call(request); const took = Date.now() - t0;
      await resetProxies(request);
      expect(res.status()).toBe(t.degradedStatus);
      expect(took).toBeLessThan(t.responseBoundMs);
    });
    test(`[resilience] ${dep.name} outage yields ${t.degradedStatus} and creates no order`, async ({ request }) => {
      await resetProxies(request);
      expect((await call(request)).status(), 'healthy steady state').toBe(201);
      const before = await orderCount(request);
      await bringDown(request, dep.proxy);
      const res = await call(request);
      await resetProxies(request);
      expect(res.status()).toBe(t.degradedStatus);
      expect(await orderCount(request)).toBe(before);
    });
  }
}
