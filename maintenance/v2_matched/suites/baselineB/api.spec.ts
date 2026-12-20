// Baseline B: manually authored, scope-matched suite (requirement matrix requirements/requirements_base.csv).
// Written by hand with explicit, parameterised cases. It does NOT import or use the framework generator.
import { test, expect } from '@playwright/test';
import { BASE, HDR } from '../../harness/env';

const H = { headers: HDR };
const isInt = (v: any) => Number.isInteger(v);
const isNum = (v: any) => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: any) => typeof v === 'string';
async function expectError(res: any, status: number) { expect(res.status()).toBe(status); expect(isStr((await res.json()).error)).toBe(true); }
type Case = [string, any];

// ------------------------------------------------------------------ catalog
const product = (b: any) => { expect(isInt(b.id)).toBe(true); expect(isStr(b.name)).toBe(true); expect(isNum(b.unitPrice)).toBe(true); expect(isInt(b.stock)).toBe(true); expect(isStr(b.sku)).toBe(true); };
const validProduct = { name: 'Mouse Pad', unitPrice: 9.9, stock: 5, sku: 'MP-004' };
test('[api] catalog GET /products :: success 200 conforms to schema', async ({ request }) => {
  const r = await request.get(`${BASE.catalog}/products`, H); expect(r.status()).toBe(200);
  const b = await r.json(); expect(Array.isArray(b)).toBe(true); b.forEach(product);
});
test('[api] catalog POST /products :: success 201 conforms to schema', async ({ request }) => {
  const r = await request.post(`${BASE.catalog}/products`, { data: validProduct, ...H }); expect(r.status()).toBe(201); product(await r.json());
});
const productCases: Case[] = [
  ['omit name', { unitPrice: 9.9, stock: 5, sku: 'MP-004' }], ['omit unitPrice', { name: 'Mouse Pad', stock: 5, sku: 'MP-004' }], ['omit stock', { name: 'Mouse Pad', unitPrice: 9.9, sku: 'MP-004' }], ['omit sku', { name: 'Mouse Pad', unitPrice: 9.9, stock: 5 }],
  ['wrong type name', { ...validProduct, name: 12345 }], ['wrong type unitPrice', { ...validProduct, unitPrice: 'abc' }], ['wrong type stock', { ...validProduct, stock: 'abc' }], ['wrong type sku', { ...validProduct, sku: 12345 }],
  ['empty name', { ...validProduct, name: '' }], ['empty sku', { ...validProduct, sku: '' }], ['unitPrice = 0', { ...validProduct, unitPrice: 0 }], ['unitPrice = -1000', { ...validProduct, unitPrice: -1000 }],
  ['stock = -1', { ...validProduct, stock: -1 }], ['stock = -1000', { ...validProduct, stock: -1000 }],
];
for (const [scenario, body] of productCases) test(`[api] catalog POST /products :: ${scenario}`, async ({ request }) => { await expectError(await request.post(`${BASE.catalog}/products`, { data: body, ...H }), 400); });
test('[api] catalog GET /products/{id} :: success 200 conforms to schema', async ({ request }) => {
  const created = await (await request.post(`${BASE.catalog}/products`, { data: validProduct, ...H })).json();
  const r = await request.get(`${BASE.catalog}/products/${created.id}`, H); expect(r.status()).toBe(200); product(await r.json());
});
test('[api] catalog GET /products/{id} :: unknown id', async ({ request }) => { await expectError(await request.get(`${BASE.catalog}/products/999999`, H), 404); });

// ------------------------------------------------------------------ customer
const customer = (b: any) => { expect(isInt(b.id)).toBe(true); expect(isStr(b.name)).toBe(true); expect(isStr(b.email)).toBe(true); };
const validCustomer = { name: 'Carol', email: 'carol@example.com' };
test('[api] customer GET /clients :: success 200 conforms to schema', async ({ request }) => {
  const r = await request.get(`${BASE.customer}/clients`, H); expect(r.status()).toBe(200);
  const b = await r.json(); expect(Array.isArray(b)).toBe(true); b.forEach(customer);
});
test('[api] customer POST /clients :: success 201 conforms to schema', async ({ request }) => {
  const r = await request.post(`${BASE.customer}/clients`, { data: validCustomer, ...H }); expect(r.status()).toBe(201); customer(await r.json());
});
const customerCases: Case[] = [
  ['omit name', { email: 'carol@example.com' }], ['omit email', { name: 'Carol' }],
  ['wrong type name', { ...validCustomer, name: 12345 }], ['wrong type email', { ...validCustomer, email: 12345 }],
  ['empty name', { ...validCustomer, name: '' }], ['pattern email', { ...validCustomer, email: 'not-valid' }],
];
for (const [scenario, body] of customerCases) test(`[api] customer POST /clients :: ${scenario}`, async ({ request }) => { await expectError(await request.post(`${BASE.customer}/clients`, { data: body, ...H }), 400); });
test('[api] customer GET /clients/{id} :: success 200 conforms to schema', async ({ request }) => {
  const created = await (await request.post(`${BASE.customer}/clients`, { data: validCustomer, ...H })).json();
  const r = await request.get(`${BASE.customer}/clients/${created.id}`, H); expect(r.status()).toBe(200); customer(await r.json());
});
test('[api] customer GET /clients/{id} :: unknown id', async ({ request }) => { await expectError(await request.get(`${BASE.customer}/clients/999999`, H), 404); });

// ------------------------------------------------------------------ order
const orderBody = (b: any) => { expect(isInt(b.id)).toBe(true); expect(isInt(b.customerId)).toBe(true); expect(isInt(b.productId)).toBe(true); expect(isInt(b.qty)).toBe(true); expect(isNum(b.total)).toBe(true); expect(b.status).toBe('CREATED'); expect(isStr(b.currency)).toBe(true); };
const validOrder = { customerId: 1, productId: 1, qty: 2, currency: 'EUR' };
test('[api] order GET /orders :: success 200 conforms to schema', async ({ request }) => {
  const r = await request.get(`${BASE.order}/orders`, H); expect(r.status()).toBe(200);
  const b = await r.json(); expect(Array.isArray(b)).toBe(true); b.forEach(orderBody);
});
test('[api] order POST /orders :: success 201 conforms to schema', async ({ request }) => {
  const r = await request.post(`${BASE.order}/orders`, { data: validOrder, ...H }); expect(r.status()).toBe(201); orderBody(await r.json());
});
const orderCases: Case[] = [
  ['omit customerId', { productId: 1, qty: 2, currency: 'EUR' }], ['omit productId', { customerId: 1, qty: 2, currency: 'EUR' }], ['omit qty', { customerId: 1, productId: 1, currency: 'EUR' }], ['omit currency', { customerId: 1, productId: 1, qty: 2 }],
  ['wrong type customerId', { ...validOrder, customerId: 'abc' }], ['wrong type productId', { ...validOrder, productId: 'abc' }], ['wrong type qty', { ...validOrder, qty: 'abc' }], ['wrong type currency', { ...validOrder, currency: 12345 }],
  ['enum currency', { ...validOrder, currency: 'INVALID' }], ['qty = 0', { ...validOrder, qty: 0 }], ['qty = -999', { ...validOrder, qty: -999 }],
];
for (const [scenario, body] of orderCases) test(`[api] order POST /orders :: ${scenario}`, async ({ request }) => { await expectError(await request.post(`${BASE.order}/orders`, { data: body, ...H }), 400); });
test('[api] order POST /orders :: unknown customer reference', async ({ request }) => { expect((await request.post(`${BASE.order}/orders`, { data: { customerId: 999999, productId: 1, qty: 1, currency: 'EUR' }, ...H })).status()).toBe(422); });
test('[api] order POST /orders :: unknown product reference', async ({ request }) => { expect((await request.post(`${BASE.order}/orders`, { data: { customerId: 1, productId: 999999, qty: 1, currency: 'EUR' }, ...H })).status()).toBe(422); });
test('[api] order GET /orders/{id} :: success 200 conforms to schema', async ({ request }) => {
  const created = await (await request.post(`${BASE.order}/orders`, { data: validOrder, ...H })).json();
  const r = await request.get(`${BASE.order}/orders/${created.id}`, H); expect(r.status()).toBe(200); orderBody(await r.json());
});
test('[api] order GET /orders/{id} :: unknown id', async ({ request }) => { await expectError(await request.get(`${BASE.order}/orders/999999`, H), 404); });
test('[business] order POST /orders :: total equals unit price times quantity', async ({ request }) => {
  const price = (await (await request.get(`${BASE.catalog}/products/1`, H)).json()).unitPrice;
  const r = await request.post(`${BASE.order}/orders`, { data: validOrder, ...H }); expect(r.status()).toBe(201);
  expect((await r.json()).total).toBe(Math.round(price * 2 * 100) / 100);
});
