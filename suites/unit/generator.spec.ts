// Unit tests of the corrected generator (framework v2). No system needed.
import { test, expect } from '@playwright/test';
import { negativeCases, invalidNumericValues, validBody, assertSupported, resolveRefs, loadSpec } from '../../framework_v2/generator';

test('minimum is inclusive: the boundary itself is not an invalid value', () => {
  const v = invalidNumericValues({ type: 'integer', minimum: 1 }).map((x) => x.value);
  expect(v).toEqual([0, -999]); expect(v).not.toContain(1);
});
test('exclusiveMinimum excludes the boundary: the boundary is an invalid value', () => {
  expect(invalidNumericValues({ type: 'number', exclusiveMinimum: 0 }).map((x) => x.value)).toEqual([0, -1000]);
});
test('a negative lower bound does not yield -1 as an invalid value (no universal constant)', () => {
  const v = invalidNumericValues({ type: 'integer', minimum: -5 }).map((x) => x.value);
  expect(v).toEqual([-6, -1005]); expect(v).not.toContain(-1);
});
test('maximum / exclusiveMaximum', () => {
  expect(invalidNumericValues({ type: 'integer', maximum: 10 }).map((x) => x.value)).toEqual([11, 1010]);
  expect(invalidNumericValues({ type: 'number', exclusiveMaximum: 10 }).map((x) => x.value)).toEqual([10, 1010]);
});
test('empty string is generated only when minLength >= 1', () => {
  const s = (p: any) => negativeCases({ type: 'object', required: ['n'], properties: { n: p } }).map((c) => c.scenario);
  expect(s({ type: 'string', minLength: 1 })).toContain('empty n'); expect(s({ type: 'string' })).not.toContain('empty n'); expect(s({ type: 'string', minLength: 0 })).not.toContain('empty n');
});
test('pattern and enum violations are generated', () => {
  const s = negativeCases({ type: 'object', required: ['a', 'b'], properties: { a: { type: 'string', pattern: '^x+$', example: 'xx' }, b: { type: 'string', enum: ['P', 'Q'] } } }).map((c) => c.scenario);
  expect(s).toContain('pattern a'); expect(s).toContain('enum b');
});
test('every generated negative body is really invalid for the schema', () => {
  const spec = loadSpec('order.json'); const schema = spec.paths['/orders'].post.requestBody.content['application/json'].schema;
  expect(negativeCases(schema).length).toBeGreaterThan(5);   // negativeCases throws internally if a body were valid
});
test('a sample that violates its own schema is rejected, not silently used', () => {
  expect(() => validBody({ type: 'object', required: ['e'], properties: { e: { type: 'string', pattern: '^[0-9]+$' } } })).toThrow(/cannot construct a valid sample/);
});
test('unsupported constructs fail loudly', () => {
  const mk = (extra: any) => ({ paths: { '/x': { post: { requestBody: { content: { 'application/json': { schema: { type: 'object', ...extra } } } }, responses: { '201': {} } } } } });
  expect(() => assertSupported(mk({ oneOf: [{ type: 'object' }] }))).toThrow(/unsupported OpenAPI construct: oneOf/);
  expect(() => resolveRefs({ a: { $ref: 'other.json#/x' } })).toThrow(/external \$ref/);
  expect(() => assertSupported({ security: [{ k: [] }], paths: {} })).toThrow(/security/);
  expect(() => assertSupported({ paths: { '/x': { put: { responses: {} } } } })).toThrow(/method put/);
  expect(() => assertSupported({ paths: { '/x': { get: { parameters: [{ name: 'q', in: 'query', schema: { type: 'string' } }], responses: {} } } } })).toThrow(/parameter q/);
});
test('the three reference specifications are within the supported subset', () => { for (const f of ['catalog.json', 'customer.json', 'order.json']) expect(() => loadSpec(f)).not.toThrow(); });
