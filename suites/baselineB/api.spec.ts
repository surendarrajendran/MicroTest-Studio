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
const product = (b: any) => { expect(isInt(b.id)).toBe(true); expect(isStr(b.name)).toBe(true); expect(isNum(b.price)).toBe(true); expect(isInt(b.stock)).toBe(true); };
const validProduct = { name: 'Mouse Pad', price: 9.9, stock: 5 };
test('[api] catalog GET /products :: success 200 conforms to schema', async ({ request }) => {
  const r = await request.get(`${BASE.catalog}/products`, H); expect(r.status()).toBe(200);
  const b = await r.json(); expect(Array.isArray(b)).toBe(true); b.forEach(product);
});
test('[api] catalog POST /products :: success 201 conforms to schema', async ({ request }) => {
  const r = await request.post(`${BASE.catalog}/products`, { data: validProduct, ...H }); expect(r.status()).toBe(201); product(await r.json());
});
const productCases: Case[] = [
  ['omit name', { price: 9.9, stock: 5 }], ['omit price', { name: 'Mouse Pad', stock: 5 }], ['omit stock', { name: 'Mouse Pad', price: 9.9 }],
  ['wrong type name', { ...validProduct, name: 12345 }], ['wrong type price', { ...validProduct, price: 'abc' }], ['wrong type stock', { ...validProduct, stock: 'abc' }],
  ['empty name', { ...validProduct, name: '' }], ['price = 0', { ...validProduct, price: 0 }], ['price = -1000', { ...validProduct, price: -1000 }],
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
test('[api] customer GET /customers :: success 200 conforms to schema', async ({ request }) => {
  const r = await request.get(`${BASE.customer}/customers`, H); expect(r.status()).toBe(200);
  const b = await r.json(); expect(Array.isArray(b)).toBe(true); b.forEach(customer);
});
test('[api] customer POST /customers :: success 201 conforms to schema', async ({ request }) => {
  const r = await request.post(`${BASE.customer}/customers`, { data: validCustomer, ...H }); expect(r.status()).toBe(201); customer(await r.json());
});
const customerCases: Case[] = [
  ['omit name', { email: 'carol@example.com' }], ['omit email', { name: 'Carol' }],
  ['wrong type name', { ...validCustomer, name: 12345 }], ['wrong type email', { ...validCustomer, email: 12345 }],
  ['empty name', { ...validCustomer, name: '' }], ['pattern email', { ...validCustomer, email: 'not-valid' }],
];
for (const [scenario, body] of customerCases) test(`[api] customer POST /customers :: ${scenario}`, async ({ request }) => { await expectError(await request.post(`${BASE.customer}/customers`, { data: body, ...H }), 400); });
test('[api] customer GET /customers/{id} :: success 200 conforms to schema', async ({ request }) => {
  const created = await (await request.post(`${BASE.customer}/customers`, { data: validCustomer, ...H })).json();
  const r = await request.get(`${BASE.customer}/customers/${created.id}`, H); expect(r.status()).toBe(200); customer(await r.json());
});
test('[api] customer GET /customers/{id} :: unknown id', async ({ request }) => { await expectError(await request.get(`${BASE.customer}/customers/999999`, H), 404); });

// ------------------------------------------------------------------ order
const orderBody = (b: any) => { expect(isInt(b.id)).toBe(true); expect(isInt(b.customerId)).toBe(true); expect(isInt(b.productId)).toBe(true); expect(isInt(b.quantity)).toBe(true); expect(isNum(b.total)).toBe(true); expect(b.status).toBe('CREATED'); };
const validOrder = { customerId: 1, productId: 1, quantity: 2 };
test('[api] order GET /orders :: success 200 conforms to schema', async ({ request }) => {
  const r = await request.get(`${BASE.order}/orders`, H); expect(r.status()).toBe(200);
  const b = await r.json(); expect(Array.isArray(b)).toBe(true); b.forEach(orderBody);
});
test('[api] order POST /orders :: success 201 conforms to schema', async ({ request }) => {
  const r = await request.post(`${BASE.order}/orders`, { data: validOrder, ...H }); expect(r.status()).toBe(201); orderBody(await r.json());
});
const orderCases: Case[] = [
  ['omit customerId', { productId: 1, quantity: 2 }], ['omit productId', { customerId: 1, quantity: 2 }], ['omit quantity', { customerId: 1, productId: 1 }],
  ['wrong type customerId', { ...validOrder, customerId: 'abc' }], ['wrong type productId', { ...validOrder, productId: 'abc' }], ['wrong type quantity', { ...validOrder, quantity: 'abc' }],
  ['quantity = 0', { ...validOrder, quantity: 0 }], ['quantity = -999', { ...validOrder, quantity: -999 }],
];
for (const [scenario, body] of orderCases) test(`[api] order POST /orders :: ${scenario}`, async ({ request }) => { await expectError(await request.post(`${BASE.order}/orders`, { data: body, ...H }), 400); });
test('[api] order POST /orders :: unknown customer reference', async ({ request }) => { expect((await request.post(`${BASE.order}/orders`, { data: { customerId: 999999, productId: 1, quantity: 1 }, ...H })).status()).toBe(422); });
test('[api] order POST /orders :: unknown product reference', async ({ request }) => { expect((await request.post(`${BASE.order}/orders`, { data: { customerId: 1, productId: 999999, quantity: 1 }, ...H })).status()).toBe(422); });
test('[api] order GET /orders/{id} :: success 200 conforms to schema', async ({ request }) => {
  const created = await (await request.post(`${BASE.order}/orders`, { data: validOrder, ...H })).json();
  const r = await request.get(`${BASE.order}/orders/${created.id}`, H); expect(r.status()).toBe(200); orderBody(await r.json());
});
test('[api] order GET /orders/{id} :: unknown id', async ({ request }) => { await expectError(await request.get(`${BASE.order}/orders/999999`, H), 404); });
test('[business] order POST /orders :: total equals unit price times quantity', async ({ request }) => {
  const price = (await (await request.get(`${BASE.catalog}/products/1`, H)).json()).price;
  const r = await request.post(`${BASE.order}/orders`, { data: validOrder, ...H }); expect(r.status()).toBe(201);
  expect((await r.json()).total).toBe(Math.round(price * 2 * 100) / 100);
});
