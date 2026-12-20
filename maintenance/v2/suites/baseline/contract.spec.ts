import { test, expect } from '@playwright/test';
import { BASE, HDR } from '../../harness/env';

test('[contract] catalog provides the fields the order service needs', async ({ request }) => {
  const r = await request.get(`${BASE.catalog}/products/1`, { headers: HDR });
  expect(r.status()).toBe(200);
  const b = await r.json();
  expect(Number.isInteger(b.id)).toBe(true);
  expect(typeof b.unitPrice).toBe('number');
});
test('[contract] customer provides the fields the order service needs', async ({ request }) => {
  const r = await request.get(`${BASE.customer}/clients/1`, { headers: HDR });
  expect(r.status()).toBe(200);
  expect(Number.isInteger((await r.json()).id)).toBe(true);
});
