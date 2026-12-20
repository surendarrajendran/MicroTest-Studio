// Hand-written baseline suite (rules BR1-BR3, see README / thesis Section 3.x).
import { test, expect } from '@playwright/test';
import { BASE, HDR } from '../../harness/env';

const H = { headers: HDR };
const isInt = (v: any) => Number.isInteger(v);
const isNum = (v: any) => typeof v === 'number';
const isStr = (v: any) => typeof v === 'string';

// ------------------------------------------------------------------ catalog
test('[api] catalog GET /products returns the product list', async ({ request }) => {
  const r = await request.get(`${BASE.catalog}/products`, H);
  expect(r.status()).toBe(200);
  const b = await r.json();
  expect(Array.isArray(b)).toBe(true);
  expect(isInt(b[0].id) && isStr(b[0].name) && isNum(b[0].unitPrice) && isInt(b[0].stock)).toBe(true);
});
test('[api] catalog POST /products creates a product', async ({ request }) => {
  const r = await request.post(`${BASE.catalog}/products`, { data: { name: 'Webcam', unitPrice: 59, stock: 7, sku: 'WC-010' }, ...H });
  expect(r.status()).toBe(201);
  const b = await r.json();
  expect(isInt(b.id) && b.name === 'Webcam' && isNum(b.unitPrice) && isInt(b.stock)).toBe(true);
});
test('[api] catalog POST /products rejects a product without name', async ({ request }) => {
  const r = await request.post(`${BASE.catalog}/products`, { data: { unitPrice: 59, stock: 7, sku: 'WC-010' }, ...H });
  expect(r.status()).toBe(400);
});
test('[api] catalog GET /products/{id} returns one product', async ({ request }) => {
  const r = await request.get(`${BASE.catalog}/products/1`, H);
  expect(r.status()).toBe(200);
  const b = await r.json();
  expect(b.id).toBe(1); expect(b.name).toBe('Keyboard'); expect(isNum(b.unitPrice)).toBe(true); expect(isInt(b.stock)).toBe(true);
});
test('[api] catalog GET /products/{id} returns 404 for an unknown id', async ({ request }) => {
  expect((await request.get(`${BASE.catalog}/products/999999`, H)).status()).toBe(404);
});

// ------------------------------------------------------------------ customer
test('[api] customer GET /customers returns the customer list', async ({ request }) => {
  const r = await request.get(`${BASE.customer}/clients`, H);
  expect(r.status()).toBe(200);
  const b = await r.json();
  expect(Array.isArray(b)).toBe(true);
  expect(isInt(b[0].id) && isStr(b[0].name) && isStr(b[0].email)).toBe(true);
});
test('[api] customer POST /customers creates a customer', async ({ request }) => {
  const r = await request.post(`${BASE.customer}/clients`, { data: { name: 'Dave', email: 'dave@example.com' }, ...H });
  expect(r.status()).toBe(201);
  const b = await r.json();
  expect(isInt(b.id) && b.name === 'Dave' && isStr(b.email)).toBe(true);
});
test('[api] customer POST /customers rejects a customer without name', async ({ request }) => {
  const r = await request.post(`${BASE.customer}/clients`, { data: { email: 'x@example.com' }, ...H });
  expect(r.status()).toBe(400);
});
test('[api] customer GET /customers/{id} returns one customer', async ({ request }) => {
  const r = await request.get(`${BASE.customer}/clients/1`, H);
  expect(r.status()).toBe(200);
  const b = await r.json();
  expect(b.id).toBe(1); expect(b.name).toBe('Alice'); expect(isStr(b.email)).toBe(true);
});
test('[api] customer GET /customers/{id} returns 404 for an unknown id', async ({ request }) => {
  expect((await request.get(`${BASE.customer}/clients/999999`, H)).status()).toBe(404);
});

// ------------------------------------------------------------------ order
test('[api] order GET /orders returns the order list', async ({ request }) => {
  const r = await request.get(`${BASE.order}/orders`, H);
  expect(r.status()).toBe(200);
  expect(Array.isArray(await r.json())).toBe(true);
});
test('[api] order POST /orders creates an order with the correct total', async ({ request }) => {
  const r = await request.post(`${BASE.order}/orders`, { data: { customerId: 1, productId: 1, qty: 2, currency: 'EUR' }, ...H });
  expect(r.status()).toBe(201);
  const b = await r.json();
  expect(isInt(b.id) && b.customerId === 1 && b.productId === 1 && b.qty === 2).toBe(true);
  expect(b.total).toBe(99.8);
  expect(b.status).toBe('CREATED');
});
test('[api] order POST /orders rejects an order without customerId', async ({ request }) => {
  const r = await request.post(`${BASE.order}/orders`, { data: { productId: 1, qty: 2, currency: 'EUR' }, ...H });
  expect(r.status()).toBe(400);
});
test('[api] order POST /orders returns 422 for an unknown customer', async ({ request }) => {
  expect((await request.post(`${BASE.order}/orders`, { data: { customerId: 999999, productId: 1, qty: 1, currency: 'EUR' }, ...H })).status()).toBe(422);
});
test('[api] order POST /orders returns 422 for an unknown product', async ({ request }) => {
  expect((await request.post(`${BASE.order}/orders`, { data: { customerId: 1, productId: 999999, qty: 1, currency: 'EUR' }, ...H })).status()).toBe(422);
});
test('[api] order GET /orders/{id} returns one order', async ({ request }) => {
  const created = await (await request.post(`${BASE.order}/orders`, { data: { customerId: 2, productId: 2, qty: 1, currency: 'EUR' }, ...H })).json();
  const r = await request.get(`${BASE.order}/orders/${created.id}`, H);
  expect(r.status()).toBe(200);
  const b = await r.json();
  expect(b.id).toBe(created.id); expect(b.customerId).toBe(2); expect(b.productId).toBe(2); expect(b.qty).toBe(1);
  expect(isNum(b.total)).toBe(true); expect(b.status).toBe('CREATED');
});
test('[api] order GET /orders/{id} returns 404 for an unknown id', async ({ request }) => {
  expect((await request.get(`${BASE.order}/orders/999999`, H)).status()).toBe(404);
});
