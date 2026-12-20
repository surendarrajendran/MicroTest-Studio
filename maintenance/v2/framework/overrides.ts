/**
 * Hand-written additions to the generated tests. The generator cannot infer business rules
 * from the specification, so the few rules that matter are supplied here (cf. paper, Section 3.2).
 */
import { test, expect } from '@playwright/test';
import { BASE, HDR } from '../harness/env';

export function registerOverrides(specFile: string) {
  if (!specFile.startsWith('order')) return;
  test('[api] order POST /orders returns 422 for an unknown customer', async ({ request }) => {
    const r = await request.post(`${BASE.order}/orders`, { data: { customerId: 999999, productId: 1, qty: 1, currency: 'EUR' }, headers: HDR });
    expect(r.status()).toBe(422);
  });
  test('[api] order POST /orders returns 422 for an unknown product', async ({ request }) => {
    const r = await request.post(`${BASE.order}/orders`, { data: { customerId: 1, productId: 999999, qty: 1, currency: 'EUR' }, headers: HDR });
    expect(r.status()).toBe(422);
  });
}
