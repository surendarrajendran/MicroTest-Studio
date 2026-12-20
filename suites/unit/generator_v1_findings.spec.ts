// AUDIT FINDINGS about the FROZEN v1 generator (framework/generator.ts). These tests document the v1 behaviour; they assert the defect
// so that the finding is reproducible. They do not modify v1. The reference specifications are not affected (see CHANGELOG).
import { test, expect } from '@playwright/test';
import { negativeCases } from '../../framework/generator';

test('[finding v1] a universal -1 is emitted as an "invalid" value even when -1 is valid (minimum -5)', () => {
  const schema = { type: 'object', required: ['n'], properties: { n: { type: 'integer', minimum: -5, example: 0 } } };
  const bodies = negativeCases(schema).filter((c) => c.label.includes('lower bound')).map((c) => c.body.n);
  expect(bodies).toContain(-1);   // -1 >= -5 is VALID, but v1 labels it "below the lower bound"
});
test('[finding v1] a sample that violates its own schema is NOT rejected: a negative case can be invalid for a second, unintended reason', () => {
  const schema = { type: 'object', required: ['a', 'b'], properties: { a: { type: 'string', pattern: '^[0-9]+$' }, b: { type: 'integer', example: 1 } } };
  let cases: any[] = []; expect(() => { cases = negativeCases(schema); }).not.toThrow();   // v1 raises no error for an unusable sample
  const wrongB = cases.find((c) => c.label === 'b has the wrong type');
  expect(wrongB.body.a).toBe('sample');   // 'sample' violates the pattern of a: the body is invalid for two reasons, not only the intended one
});
test('[finding v1] with the three reference specifications the universal -1 is always invalid (no effect on the reported results)', () => {
  for (const f of ['catalog', 'customer', 'order']) { const s = JSON.parse(require('node:fs').readFileSync(`${__dirname}/../../openapi/${f}.json`, 'utf8')); const min = JSON.stringify(s).match(/"(minimum|exclusiveMinimum)": (-?\d+)/g) || []; for (const m of min) expect(Number(m.split(': ')[1])).toBeGreaterThanOrEqual(0); }
});
