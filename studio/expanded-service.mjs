// Additive benchmark variant for supplementary mutations; original service.mjs retained.
// ShopMesh benchmark: three small REST services (catalog, customer, order).
// Usage: node benchmark/service.mjs <catalog|customer|order> <port>
// Environment:
//   FAULTS   comma-separated fault ids to seed (e.g. F1-01,F3-02); empty = fault-free
//   CHANGES  comma-separated API changes C1..C5 (API "v2"), used by the maintenance experiment
//   CATALOG_URL, CUSTOMER_URL  upstream URLs used by the order service (point them at the fault proxy)
import http from 'node:http';

const [, , NAME, PORT] = process.argv;
const FAULTS = new Set((process.env.FAULTS || '').split(',').filter(Boolean));
const CHG = new Set((process.env.CHANGES || '').split(',').filter(Boolean));
const f = (id) => FAULTS.has(id);
const mutationHits = new Set();
const mut = id => { if (!FAULTS.has(id)) return false; mutationHits.add(id); return true; };
const hits = new Set(); // operations invoked directly by test clients (header x-test-client)

const CATALOG_URL = process.env.CATALOG_URL || 'http://127.0.0.1:4101';
const CUSTOMER_URL = process.env.CUSTOMER_URL || 'http://127.0.0.1:4102';

function send(res, status, body) {
  const s = body === undefined ? '' : JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(s), connection: 'close' });
  res.end(s);
}
async function readJson(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const text = Buffer.concat(chunks).toString();
  if (!text) return { ok: true, value: undefined };
  try { return { ok: true, value: JSON.parse(text) }; } catch { return { ok: false }; }
}
const isInt = (v) => typeof v === 'number' && Number.isInteger(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isStr = (v) => typeof v === 'string';
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// ---------------------------------------------------------------- catalog service
const PRICE = CHG.has('C1') ? 'unitPrice' : 'price'; // C1: price -> unitPrice
const products = [
  { id: 1, name: 'Keyboard', price: 49.9, stock: 10, sku: 'KB-001' },
  { id: 2, name: 'Mouse', price: 19.5, stock: 25, sku: 'MS-002' },
  { id: 3, name: 'Monitor', price: 199, stock: 5, sku: 'MN-003' },
];
let nextProductId = 4;
function productView(p, mode) {
  const o = { id: p.id, name: p.name, [PRICE]: p.price, stock: p.stock };
  if (CHG.has('C2')) o.sku = p.sku; // C2: sku added
  if (f('F1-01')) o[PRICE] = String(p.price);          // type change
  if (f('F1-02') && mode === 'item') { o.title = o.name; delete o.name; } // field renamed
  if (f('F1-03') && mode === 'list') delete o.stock;
  if (mut('X1-01')) o.id=String(o.id);
  if (mode==='item' && mut('X1-02')) o.stock=String(o.stock);   // field removed
  return o;
}
async function catalog(req, res, path) {
  let m;
  if (req.method === 'GET' && path === '/products') { return ['GET /products', () => send(res, 200, products.map((p) => productView(p, 'list')))]; }
  if (req.method === 'POST' && path === '/products') {
    return ['POST /products', async () => {
      const r = await readJson(req); const b = r.value;
      const bad = !r.ok || typeof b !== 'object' || b === null || Array.isArray(b);
      if (!bad) {
        if (b.name===undefined && mut('X2-01')) b.name='Default';
        if (b[PRICE]===undefined && mut('X2-02')) b[PRICE]=1;
        if (b.stock===undefined && mut('X2-03')) b.stock=0;
        if (typeof b.name==='number' && mut('X2-04')) b.name=String(b.name);
      }
      const priceBody = b?.[PRICE];
      const valid = !bad && (isStr(b.name) && (b.name.length >= 1 || f('F3-02')))
        && (isNum(priceBody) && (priceBody > 0 || f('F3-01')))
        && (isInt(b.stock) && (b.stock >= 0 || f('F3-03')))
        && (!CHG.has('C2') || (isStr(b.sku) && b.sku.length >= 1));
      if (!valid) return send(res, 400, { error: 'invalid product' });
      const p = { id: nextProductId++, name: b.name, price: priceBody, stock: b.stock, sku: b.sku };
      if (mut('X3-01')) p.price+=1;
      if (p.stock>0 && mut('X3-02')) p.stock-=1;
      products.push(p);
      return send(res, f('F2-01') ? 200 : 201, productView(p, 'item'));
    }];
  }
  if (req.method === 'GET' && (m = path.match(/^\/products\/(\d+)$/))) {
    return ['GET /products/{id}', () => {
      const p = products.find((x) => x.id === Number(m[1]));
      if (!p) return send(res, f('F2-02') ? 500 : 404, { error: 'not found' });
      return send(res, 200, productView(p, 'item'));
    }];
  }
  return null;
}

// ---------------------------------------------------------------- customer service
const CBASE = CHG.has('C3') ? '/clients' : '/customers'; // C3: path renamed
const customers = [
  { id: 1, name: 'Alice', email: 'alice@example.com' },
  { id: 2, name: 'Bob', email: 'bob@example.com' },
];
let nextCustomerId = 3;
function customerView(c, mode) {
  const o = { id: c.id, name: c.name, email: c.email };
  if (f('F1-04') && mode === 'item') { o.mail = o.email; delete o.email; }
  if (f('F1-05') && mode === 'item') o.id = String(c.id);
  if (mode==='list' && mut('X1-03')) o.name=null;
  return o;
}
async function customer(req, res, path) {
  let m;
  if (req.method === 'GET' && path === CBASE) return [`GET ${CBASE}`, () => send(res, 200, customers.map((c) => customerView(c, 'list')))];
  if (req.method === 'POST' && path === CBASE) {
    return [`POST ${CBASE}`, async () => {
      const r = await readJson(req); const b = r.value;
      const bad = !r.ok || typeof b !== 'object' || b === null || Array.isArray(b);
      if (!bad) {
        if (b.email===undefined && mut('X2-05')) b.email='default@example.com';
        if (b.name===undefined && mut('X2-06')) b.name='Default';
      }
      const valid = !bad && (isStr(b.name) && (b.name.length >= 1 || f('F3-05'))) && (isStr(b.email) && (EMAIL.test(b.email) || f('F3-04')));
      if (!valid) return send(res, 400, { error: 'invalid customer' });
      const c = { id: nextCustomerId++, name: b.name, email: b.email };
      if (mut('X3-03')) c.email='overwritten@example.com';
      customers.push(c);
      return send(res, f('F2-03') ? 200 : 201, customerView(c, 'item'));
    }];
  }
  if (req.method === 'GET' && (m = path.match(new RegExp('^' + CBASE + '/(\\d+)$')))) {
    return [`GET ${CBASE}/{id}`, () => {
      const c = customers.find((x) => x.id === Number(m[1]));
      if (!c) return send(res, f('F2-04') ? 400 : 404, { error: 'not found' });
      return send(res, 200, customerView(c, 'item'));
    }];
  }
  return null;
}

// ---------------------------------------------------------------- order service
const QTY = CHG.has('C5') ? 'qty' : 'quantity'; // C5: quantity -> qty
const orders = [];
let nextOrderId = 1;
function orderView(o, mode) {
  const v = { id: o.id, customerId: o.customerId, productId: o.productId, [QTY]: o.quantity, total: o.total, status: 'CREATED' };
  if (CHG.has('C4')) v.currency = o.currency; // C4: currency added
  if (f('F1-06')) v.total = String(o.total);
  if (f('F1-07')) delete v.status;
  if (mut('X1-04')) v[QTY]=String(v[QTY]);
  if (f('F1-08') && mode === 'item') { v.product_id = v.productId; delete v.productId; }
  return v;
}
function dep(url, timeoutMs) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const rq = http.request({ host: u.hostname, port: u.port, path: u.pathname, method: 'GET', agent: false, headers: { connection: 'close' } }, (r) => {
      const chunks = []; r.on('data', (c) => chunks.push(c));
      r.on('end', () => { let body; try { body = JSON.parse(Buffer.concat(chunks).toString() || 'null'); } catch { body = null; } resolve({ status: r.statusCode, body }); });
      r.on('error', () => reject({ kind: 'down' }));
    });
    const timer = setTimeout(() => { rq.destroy(); reject({ kind: 'timeout' }); }, timeoutMs);
    rq.on('error', () => { clearTimeout(timer); reject({ kind: 'down' }); });
    rq.on('close', () => clearTimeout(timer));
    rq.end();
  });
}
async function order(req, res, path) {
  let m;
  if (req.method === 'GET' && path === '/orders') return ['GET /orders', () => send(res, 200, orders.map((o) => orderView(o, 'list')))];
  if (req.method === 'GET' && (m = path.match(/^\/orders\/(\d+)$/))) {
    return ['GET /orders/{id}', () => {
      const o = orders.find((x) => x.id === Number(m[1]));
      if (!o) return f('F2-06') ? send(res, 200, {}) : send(res, 404, { error: 'not found' });
      return send(res, 200, orderView(o, 'item'));
    }];
  }
  if (req.method === 'POST' && path === '/orders') {
    return ['POST /orders', async () => {
      const r = await readJson(req); const b = r.value;
      const bad = !r.ok || typeof b !== 'object' || b === null || Array.isArray(b);
      if (!bad) {
        if (b.productId===undefined && mut('X2-07')) b.productId=1;
        if (b[QTY]===undefined && mut('X2-08')) b[QTY]=1;
      }
      const qty = b?.[QTY];
      const valid = !bad && (isInt(b.customerId) || f('F3-08')) && isInt(b.productId)
        && isInt(qty) && (qty >= 1 || f('F3-06') || (f('F3-07') && qty < 0))
        && (!CHG.has('C4') || ['EUR', 'USD'].includes(b.currency));
      if (!valid) return send(res, 400, { error: 'invalid order' });
      const customerId = isInt(b.customerId) ? b.customerId : 1;
      const catalogTimeout = f('F4-01') ? 30000 : (f('F4-03') ? 3000 : 500);
      const customerTimeout = f('F4-02') ? 30000 : (f('F4-03') ? 3000 : 500);
      let cust = null; let prod;
      try {
        try { cust = await dep(CUSTOMER_URL + CBASE + '/' + customerId, customerTimeout); }
        catch (e) { if (!f('F5-02')) throw { ...e, who: 'customer' }; }
        if (cust && cust.status === 404) return send(res, f('F2-08') ? 500 : 422, { error: 'unknown customer' });
        try { prod = await dep(CATALOG_URL + '/products/' + b.productId, catalogTimeout); }
        catch (e) { throw { ...e, who: 'catalog' }; }
        if (prod.status === 404 && mut('X3-05')) { prod=await dep(CATALOG_URL+'/products/1',catalogTimeout); }
        if (prod.status === 404) return send(res, 422, { error: 'unknown product' });
        if (prod.status !== 200) return send(res, 503, { error: 'dependency unavailable' });
      } catch (e) {
        if(e.who==='customer' && e.kind!=='timeout' && mut('X4-01')) return send(res,502,{error:'dependency unavailable'});
        if(e.who==='catalog' && e.kind==='timeout' && mut('X4-02')) return send(res,504,{error:'dependency unavailable'});
        if(e.who==='customer' && e.kind==='timeout' && mut('X4-03')) return send(res,504,{error:'dependency unavailable'});
        if (e.who === 'catalog' && f('F5-01')) return send(res, 500, { error: 'internal error' });
        if (e.who === 'catalog' && f('F5-03')) {
          const o = { id: nextOrderId++, customerId, productId: b.productId, quantity: qty, total: 0, currency: b.currency };
          orders.push(o); return send(res, 201, orderView(o, 'item'));
        }
        return send(res, 503, { error: 'dependency unavailable' });
      }
      const price = Number(prod.body?.[PRICE]);
      const total = Math.round(price * (f('F2-07') ? 1 : qty) * 100) / 100 + (mut('X3-04')?2:0);
      const o = { id: nextOrderId++, customerId, productId: b.productId, quantity: qty, total, currency: b.currency };
      orders.push(o);
      return send(res, f('F2-05') ? 200 : 201, orderView(o, 'item'));
    }];
  }
  return null;
}

// ---------------------------------------------------------------- server
const handlers = { catalog, customer, order };
const server = http.createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  if (path === '/__health') return send(res, 200, { ok: true, service: NAME });
  if (path === '/__mutations') return send(res,200,[...mutationHits]);
  if (path === '/__mutations/reset') { mutationHits.clear(); return send(res,200,{ok:true}); }
  if (path === '/__hits') return send(res, 200, [...hits].sort());
  if (path === '/__reset') { hits.clear(); return send(res, 200, { ok: true }); }
  const found = await handlers[NAME](req, res, path);
  if (!found) return send(res, 404, { error: 'no such route' });
  const [key, run] = found;
  if (req.headers['x-test-client']) hits.add(key);
  return run();
});
server.listen(Number(PORT), '127.0.0.1', () => console.log(`${NAME} ready on ${PORT} faults=[${[...FAULTS]}] changes=[${[...CHG]}]`));
