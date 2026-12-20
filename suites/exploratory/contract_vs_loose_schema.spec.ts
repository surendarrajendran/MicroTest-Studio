// EXPLORATORY demonstration (not part of the 30-fault experiment): a provider response can satisfy a broad / under-specified API schema
// while violating a specific consumer expectation. Run it healthy and with FAULTS=F1-01 (price returned as a string).
import { test, expect } from '@playwright/test';
import Ajv from 'ajv';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { BASE, HDR } from '../../harness/env';
import { mismatches } from '../../framework_v2/contract';
import { orderToCatalog } from '../../framework_v2/contracts';

const loose = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'exploratory', 'catalog_loose.json'), 'utf8')).schema;
const ajv = new Ajv({ strict: false } as any);
test('[exploratory] GET /products/1 conforms to the under-specified API schema', async ({ request }) => {
  const body = await (await request.get(`${BASE.catalog}/products/1`, { headers: HDR })).json();
  const v = ajv.compile(loose); expect(v(body), JSON.stringify(v.errors)).toBe(true);
});
test('[exploratory] GET /products/1 satisfies the consumer expectation (price must be a number)', async ({ request }) => {
  const body = await (await request.get(`${BASE.catalog}/products/1`, { headers: HDR })).json();
  const i = orderToCatalog.interactions[0]; expect(mismatches(body, i.response.types)).toEqual([]);
});
