// Fault manifest data + behavioural probes. The manifest (affected operations, trigger, expected behaviour) is derived from
// reading benchmark/service.mjs and the OpenAPI descriptions, NOT from observed test failures.
// A probe issues the trigger on a healthy and on a faulty instance and records the observed difference (eligibility evidence).
import { httpJson } from '../lib/harness.mjs';
const C = 'http://127.0.0.1:4001', U = 'http://127.0.0.1:4002', O = 'http://127.0.0.1:4003', P = 'http://127.0.0.1:8474';
const ord = (b) => httpJson(`${O}/orders`, { method: 'POST', body: b });
const okOrder = { customerId: 1, productId: 1, quantity: 2 };
const reset = () => httpJson(`${P}/reset`, { method: 'POST' });
const toxic = (proxy, body) => httpJson(`${P}/proxies/${proxy}/toxics`, { method: 'POST', body });
async function disrupted(proxy, body) { await reset(); await toxic(proxy, body); const r = await ord(okOrder); await reset(); return r; }
const pick = (r, f) => ({ status: r.status, ms: r.ms, observed: f(r) });
export const MANIFEST = [
  // id, affected operations (from code), trigger description, expected healthy, expected faulty, probe()
  ['F1-01', ['catalog GET /products', 'catalog GET /products/{id}', 'catalog POST /products'], 'GET /products/1', 'price is a JSON number', 'price is a JSON string', async () => pick(await httpJson(`${C}/products/1`), (r) => `typeof price = ${typeof r.body?.price}`)],
  ['F1-02', ['catalog GET /products/{id}', 'catalog POST /products'], 'GET /products/1', 'field name present', 'field name absent (title instead)', async () => pick(await httpJson(`${C}/products/1`), (r) => `has name = ${'name' in (r.body || {})}; has title = ${'title' in (r.body || {})}`)],
  ['F1-03', ['catalog GET /products'], 'GET /products', 'items contain stock', 'items lack stock', async () => pick(await httpJson(`${C}/products`), (r) => `first item has stock = ${'stock' in (r.body?.[0] || {})}`)],
  ['F1-04', ['customer GET /customers/{id}', 'customer POST /customers'], 'GET /customers/1', 'field email present', 'field email absent (mail instead)', async () => pick(await httpJson(`${U}/customers/1`), (r) => `has email = ${'email' in (r.body || {})}; has mail = ${'mail' in (r.body || {})}`)],
  ['F1-05', ['customer GET /customers/{id}', 'customer POST /customers'], 'GET /customers/1', 'id is a JSON integer', 'id is a JSON string', async () => pick(await httpJson(`${U}/customers/1`), (r) => `typeof id = ${typeof r.body?.id}`)],
  ['F1-06', ['order POST /orders', 'order GET /orders', 'order GET /orders/{id}'], 'POST /orders (1,1,2)', 'total is a JSON number', 'total is a JSON string', async () => pick(await ord(okOrder), (r) => `typeof total = ${typeof r.body?.total}`)],
  ['F1-07', ['order POST /orders', 'order GET /orders', 'order GET /orders/{id}'], 'POST /orders (1,1,2)', 'status = CREATED', 'field status absent', async () => pick(await ord(okOrder), (r) => `status = ${r.body?.status}`)],
  ['F1-08', ['order POST /orders', 'order GET /orders/{id}'], 'POST /orders then GET /orders/{id}', 'productId present', 'productId absent (product_id instead)', async () => { const c = await ord(okOrder); const g = await httpJson(`${O}/orders/${c.body.id}`); return pick(g, (r) => `has productId = ${'productId' in (r.body || {})}; has product_id = ${'product_id' in (r.body || {})}`); }],
  ['F2-01', ['catalog POST /products'], 'POST /products valid', 'status 201', 'status 200', async () => pick(await httpJson(`${C}/products`, { method: 'POST', body: { name: 'Probe', price: 5, stock: 1 } }), (r) => `status ${r.status}`)],
  ['F2-02', ['catalog GET /products/{id}'], 'GET /products/999999', 'status 404', 'status 500', async () => pick(await httpJson(`${C}/products/999999`), (r) => `status ${r.status}`)],
  ['F2-03', ['customer POST /customers'], 'POST /customers valid', 'status 201', 'status 200', async () => pick(await httpJson(`${U}/customers`, { method: 'POST', body: { name: 'Probe', email: 'p@example.com' } }), (r) => `status ${r.status}`)],
  ['F2-04', ['customer GET /customers/{id}'], 'GET /customers/999999', 'status 404', 'status 400', async () => pick(await httpJson(`${U}/customers/999999`), (r) => `status ${r.status}`)],
  ['F2-05', ['order POST /orders'], 'POST /orders (1,1,2)', 'status 201', 'status 200', async () => pick(await ord(okOrder), (r) => `status ${r.status}`)],
  ['F2-06', ['order GET /orders/{id}'], 'GET /orders/999999', 'status 404', 'status 200 with empty object', async () => pick(await httpJson(`${O}/orders/999999`), (r) => `status ${r.status}; body ${r.text}`)],
  ['F2-07', ['order POST /orders'], 'POST /orders (1,1,2) with unit price 49.9', 'total = 99.8', 'total = 49.9 (quantity ignored)', async () => pick(await ord(okOrder), (r) => `total = ${r.body?.total}`)],
  ['F2-08', ['order POST /orders'], 'POST /orders customerId=999999', 'status 422', 'status 500', async () => pick(await ord({ customerId: 999999, productId: 1, quantity: 1 }), (r) => `status ${r.status}`)],
  ['F3-01', ['catalog POST /products'], 'POST /products price=-1', 'status 400', 'status 201 (accepted)', async () => pick(await httpJson(`${C}/products`, { method: 'POST', body: { name: 'Probe', price: -1, stock: 1 } }), (r) => `status ${r.status}`)],
  ['F3-02', ['catalog POST /products'], 'POST /products name=""', 'status 400', 'status 201 (accepted)', async () => pick(await httpJson(`${C}/products`, { method: 'POST', body: { name: '', price: 5, stock: 1 } }), (r) => `status ${r.status}`)],
  ['F3-03', ['catalog POST /products'], 'POST /products stock=-1', 'status 400', 'status 201 (accepted)', async () => pick(await httpJson(`${C}/products`, { method: 'POST', body: { name: 'Probe', price: 5, stock: -1 } }), (r) => `status ${r.status}`)],
  ['F3-04', ['customer POST /customers'], 'POST /customers email="not-an-email"', 'status 400', 'status 201 (accepted)', async () => pick(await httpJson(`${U}/customers`, { method: 'POST', body: { name: 'Probe', email: 'not-an-email' } }), (r) => `status ${r.status}`)],
  ['F3-05', ['customer POST /customers'], 'POST /customers name=""', 'status 400', 'status 201 (accepted)', async () => pick(await httpJson(`${U}/customers`, { method: 'POST', body: { name: '', email: 'p@example.com' } }), (r) => `status ${r.status}`)],
  ['F3-06', ['order POST /orders'], 'POST /orders quantity=0', 'status 400', 'status 201 (accepted)', async () => pick(await ord({ customerId: 1, productId: 1, quantity: 0 }), (r) => `status ${r.status}`)],
  ['F3-07', ['order POST /orders'], 'POST /orders quantity=-1', 'status 400', 'status 201 (accepted)', async () => pick(await ord({ customerId: 1, productId: 1, quantity: -1 }), (r) => `status ${r.status}`)],
  ['F3-08', ['order POST /orders'], 'POST /orders without customerId', 'status 400', 'status 201 (default customer used)', async () => pick(await ord({ productId: 1, quantity: 1 }), (r) => `status ${r.status}`)],
  ['F4-01', ['order POST /orders'], 'catalog latency 1500 ms, POST /orders', 'status 503 within 1000 ms (timeout 500 ms)', 'status 201 after ~1500 ms (no timeout)', async () => pick(await disrupted('catalog', { type: 'latency', attributes: { latency: 1500 } }), (r) => `status ${r.status} after ${r.ms} ms`)],
  ['F4-02', ['order POST /orders'], 'customer latency 1500 ms, POST /orders', 'status 503 within 1000 ms (timeout 500 ms)', 'status 201 after ~1500 ms (no timeout)', async () => pick(await disrupted('customer', { type: 'latency', attributes: { latency: 1500 } }), (r) => `status ${r.status} after ${r.ms} ms`)],
  ['F4-03', ['order POST /orders'], 'catalog latency 1500 ms, POST /orders', 'status 503 within 1000 ms (timeout 500 ms)', 'status 201 after ~1500 ms (timeout 3000 ms)', async () => pick(await disrupted('catalog', { type: 'latency', attributes: { latency: 1500 } }), (r) => `status ${r.status} after ${r.ms} ms`)],
  ['F5-01', ['order POST /orders'], 'catalog outage, POST /orders', 'status 503', 'status 500', async () => pick(await disrupted('catalog', { type: 'down' }), (r) => `status ${r.status}`)],
  ['F5-02', ['order POST /orders'], 'customer outage, POST /orders', 'status 503, no order created', 'status 201, order created without customer validation', async () => pick(await disrupted('customer', { type: 'down' }), (r) => `status ${r.status}`)],
  ['F5-03', ['order POST /orders'], 'catalog outage, POST /orders', 'status 503', 'status 201 with total 0', async () => pick(await disrupted('catalog', { type: 'down' }), (r) => `status ${r.status}; total ${r.body?.total}`)],
];
