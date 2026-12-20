// Fault catalogue: 30 seeded faults in five categories (see thesis, Table 3.x).
// `affects`: substrings of test titles that make a failing test attributable to the fault.
export const FAULTS = [
  // F1 schema
  { id: 'F1-01', cat: 'F1', desc: 'catalog: price returned as string', affects: ['catalog', 'contract'] },
  { id: 'F1-02', cat: 'F1', desc: 'catalog: field name renamed to title in GET /products/{id}', affects: ['catalog'] },
  { id: 'F1-03', cat: 'F1', desc: 'catalog: field stock removed from GET /products', affects: ['catalog'] },
  { id: 'F1-04', cat: 'F1', desc: 'customer: field email renamed to mail in GET /customers/{id}', affects: ['customer'] },
  { id: 'F1-05', cat: 'F1', desc: 'customer: id returned as string in GET /customers/{id}', affects: ['customer', 'contract'] },
  { id: 'F1-06', cat: 'F1', desc: 'order: total returned as string', affects: ['order'] },
  { id: 'F1-07', cat: 'F1', desc: 'order: field status removed', affects: ['order'] },
  { id: 'F1-08', cat: 'F1', desc: 'order: productId renamed to product_id in GET /orders/{id}', affects: ['order'] },
  // F2 status and behaviour
  { id: 'F2-01', cat: 'F2', desc: 'catalog: POST /products returns 200 instead of 201', affects: ['catalog'] },
  { id: 'F2-02', cat: 'F2', desc: 'catalog: unknown product returns 500 instead of 404', affects: ['catalog', 'contract'] },
  { id: 'F2-03', cat: 'F2', desc: 'customer: POST /customers returns 200 instead of 201', affects: ['customer'] },
  { id: 'F2-04', cat: 'F2', desc: 'customer: unknown customer returns 400 instead of 404', affects: ['customer', 'contract'] },
  { id: 'F2-05', cat: 'F2', desc: 'order: POST /orders returns 200 instead of 201', affects: ['order'] },
  { id: 'F2-06', cat: 'F2', desc: 'order: unknown order returns 200 with empty body instead of 404', affects: ['order'] },
  { id: 'F2-07', cat: 'F2', desc: 'order: total ignores the quantity (schema-valid wrong value)', affects: ['order'] },
  { id: 'F2-08', cat: 'F2', desc: 'order: unknown customer returns 500 instead of 422', affects: ['order'] },
  // F3 validation
  { id: 'F3-01', cat: 'F3', desc: 'catalog: non-positive price accepted', affects: ['catalog'] },
  { id: 'F3-02', cat: 'F3', desc: 'catalog: empty name accepted', affects: ['catalog'] },
  { id: 'F3-03', cat: 'F3', desc: 'catalog: negative stock accepted', affects: ['catalog'] },
  { id: 'F3-04', cat: 'F3', desc: 'customer: invalid email accepted', affects: ['customer'] },
  { id: 'F3-05', cat: 'F3', desc: 'customer: empty name accepted', affects: ['customer'] },
  { id: 'F3-06', cat: 'F3', desc: 'order: quantity 0 accepted', affects: ['order'] },
  { id: 'F3-07', cat: 'F3', desc: 'order: negative quantity accepted', affects: ['order'] },
  { id: 'F3-08', cat: 'F3', desc: 'order: missing customerId accepted (default customer used)', affects: ['order'] },
  // F4 timeout (slow dependency)
  { id: 'F4-01', cat: 'F4', desc: 'order: no timeout on the catalog call', affects: ['resilience', 'order'] },
  { id: 'F4-02', cat: 'F4', desc: 'order: no timeout on the customer call', affects: ['resilience', 'order'] },
  { id: 'F4-03', cat: 'F4', desc: 'order: timeout of 3000 ms instead of 500 ms on both calls', affects: ['resilience', 'order'] },
  // F5 recovery (unavailable dependency)
  { id: 'F5-01', cat: 'F5', desc: 'order: catalog outage answered with 500 instead of 503', affects: ['resilience', 'order'] },
  { id: 'F5-02', cat: 'F5', desc: 'order: customer outage ignored, order created without validation', affects: ['resilience', 'order'] },
  { id: 'F5-03', cat: 'F5', desc: 'order: catalog outage answered with 201 and total 0', affects: ['resilience', 'order'] },
];
export const OPERATIONS = [
  'catalog GET /products', 'catalog POST /products', 'catalog GET /products/{id}',
  'customer GET /customers', 'customer POST /customers', 'customer GET /customers/{id}',
  'order GET /orders', 'order POST /orders', 'order GET /orders/{id}',
];
