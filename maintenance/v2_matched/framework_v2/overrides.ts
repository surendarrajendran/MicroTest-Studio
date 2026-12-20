/** Hand-written rules that cannot be derived from the specification (shared requirement matrix: foreign references and the order-total business rule). */
import { test, expect } from '@playwright/test';
import { BASE, HDR } from '../harness/env';

export function registerOverrides(specFile: string) {
  if (!specFile.startsWith('order')) return;
  test('[api] order POST /orders :: unknown customer reference', async ({ request }) => {
    const r = await request.post(`${BASE.order}/orders`, { data: { customerId: 999999, productId: 1, qty: 1, currency: 'EUR' }, headers: HDR });
    expect(r.status()).toBe(422);
  });
  test('[api] order POST /orders :: unknown product reference', async ({ request }) => {
    const r = await request.post(`${BASE.order}/orders`, { data: { customerId: 1, productId: 999999, qty: 1, currency: 'EUR' }, headers: HDR });
    expect(r.status()).toBe(422);
  });
  test('[business] order POST /orders :: total equals unit price times quantity', async ({ request }) => {
    const price = (await (await request.get(`${BASE.catalog}/products/1`, { headers: HDR })).json()).unitPrice;
    const r = await request.post(`${BASE.order}/orders`, { data: { customerId: 1, productId: 1, qty: 2, currency: 'EUR' }, headers: HDR });
    expect(r.status()).toBe(201);
    expect((await r.json()).total).toBe(Math.round(price * 2 * 100) / 100);
  });
}
