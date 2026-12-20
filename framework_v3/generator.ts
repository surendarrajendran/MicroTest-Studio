/**
 * Framework v3 - identical to framework v2 except for the contract lifecycle (see contract.ts); generator, overrides and resilience code are copies of v2.
 * Differences to v1 (see CHANGELOG): (1) invalid numeric values are derived from the declared bound instead of a universal -1;
 * (2) the valid sample body is validated against the request schema before use; (3) unsupported OpenAPI constructs fail loudly;
 * (4) scenario identifiers are part of the test title ("... :: <scenario>") so tests map onto the requirement matrix.
 * Supported subset: local $ref into components; JSON bodies; one integer {id} path parameter; keywords type, required, properties, items,
 * enum, pattern, minLength, minimum, exclusiveMinimum, maximum, exclusiveMaximum (numeric, JSON Schema 2019-09/2020-12 style); response schema
 * validation with Ajv (default draft-07 dialect; the used keywords have identical semantics in 2020-12).
 */
import { test, expect, APIRequestContext } from '@playwright/test';
import Ajv from 'ajv';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { BASE, HDR, Service } from '../harness/env';

type J = any;
// Ajv 6 typings do not know the options `strict` and `validateFormats` (Ajv 6 ignores them at run time); Ajv 8 does. The cast is only needed with Ajv 6.
const ajv = new Ajv({ strict: false, validateFormats: false } as any);
export const FAR = 1000; // "far outside the bound" offset

const UNSUPPORTED_KEYWORDS = ['oneOf', 'anyOf', 'allOf', 'not', 'if', 'then', 'else', 'patternProperties', 'dependentSchemas'];

export function resolveRefs(spec: J): J {
  const resolve = (n: J): J => {
    if (Array.isArray(n)) return n.map(resolve);
    if (n && typeof n === 'object') {
      if (n.$ref) {
        if (!String(n.$ref).startsWith('#/')) throw new Error(`unsupported OpenAPI construct: external $ref ${n.$ref}`);
        return resolve(String(n.$ref).replace('#/', '').split('/').reduce((a: J, k: string) => a[k], spec));
      }
      return Object.fromEntries(Object.entries(n).map(([k, v]) => [k, resolve(v)]));
    }
    return n;
  };
  return resolve(spec);
}
export function assertSupported(spec: J, where = 'spec') {
  const scan = (n: J, p: string) => {
    if (Array.isArray(n)) return n.forEach((x, i) => scan(x, `${p}[${i}]`));
    if (n && typeof n === 'object') for (const [k, v] of Object.entries(n)) { if (UNSUPPORTED_KEYWORDS.includes(k)) throw new Error(`unsupported OpenAPI construct: ${k} at ${p}`); scan(v, `${p}.${k}`); }
  };
  if (spec.security) throw new Error('unsupported OpenAPI construct: security');
  for (const [tmpl, item] of Object.entries<J>(spec.paths)) for (const [m, op] of Object.entries<J>(item)) {
    if (!['get', 'post'].includes(m)) throw new Error(`unsupported OpenAPI construct: method ${m} at ${tmpl}`);
    for (const prm of op.parameters ?? []) if (!(prm.in === 'path' && prm.name === 'id' && prm.schema?.type === 'integer')) throw new Error(`unsupported OpenAPI construct: parameter ${prm.name} (${prm.in}) at ${tmpl}`);
    const media = Object.keys(op.requestBody?.content ?? {}); if (media.some((x) => x !== 'application/json')) throw new Error(`unsupported OpenAPI construct: media type ${media} at ${tmpl}`);
    scan(op, `${where}.paths[${tmpl}].${m}`);
  }
}
export function loadSpec(file: string): J {
  const raw = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'openapi', file), 'utf8'));
  const spec = resolveRefs(raw); assertSupported(spec, file); return spec;
}

function sample(p: J): J {
  if (p.example !== undefined) return p.example;
  if (p.enum) return p.enum[0];
  return ({ string: 'sample', integer: 1, number: 1.5, boolean: true } as any)[p.type] ?? null;
}
export function validBody(schema: J): J {
  const body = Object.fromEntries(Object.entries(schema.properties ?? {}).map(([k, p]) => [k, sample(p)]));
  const check = ajv.compile(schema);
  if (!check(body)) throw new Error(`cannot construct a valid sample request: ${JSON.stringify(check.errors)}`);
  return body;
}
/** Invalid numeric values derived from the declared bounds (never a universal constant). */
export function invalidNumericValues(p: J): { value: number; label: string }[] {
  const out: { value: number; label: string }[] = [];
  if (p.minimum !== undefined) { out.push({ value: p.minimum - 1, label: 'below minimum' }); out.push({ value: p.minimum - FAR, label: 'far below minimum' }); }
  if (p.exclusiveMinimum !== undefined) { out.push({ value: p.exclusiveMinimum, label: 'at excluded minimum' }); out.push({ value: p.exclusiveMinimum - FAR, label: 'far below minimum' }); }
  if (p.maximum !== undefined) { out.push({ value: p.maximum + 1, label: 'above maximum' }); out.push({ value: p.maximum + FAR, label: 'far above maximum' }); }
  if (p.exclusiveMaximum !== undefined) { out.push({ value: p.exclusiveMaximum, label: 'at excluded maximum' }); out.push({ value: p.exclusiveMaximum + FAR, label: 'far above maximum' }); }
  return out;
}
export function negativeCases(schema: J): { scenario: string; body: J }[] {
  const base = validBody(schema); const out: { scenario: string; body: J }[] = [];
  const check = ajv.compile(schema);
  const add = (scenario: string, body: J) => { if (check(body)) throw new Error(`generated negative case is actually valid: ${scenario}`); out.push({ scenario, body }); };
  for (const k of schema.required ?? []) { const b = { ...base }; delete b[k]; add(`omit ${k}`, b); }
  for (const [k, p] of Object.entries<J>(schema.properties ?? {})) {
    add(`wrong type ${k}`, { ...base, [k]: p.type === 'string' ? 12345 : 'abc' });
    if (p.type === 'string' && p.minLength >= 1) add(`empty ${k}`, { ...base, [k]: '' });
    if (p.pattern) add(`pattern ${k}`, { ...base, [k]: 'not-valid' });
    if (p.enum) add(`enum ${k}`, { ...base, [k]: 'INVALID' });
    for (const v of invalidNumericValues(p)) add(`${k} = ${v.value}`, { ...base, [k]: v.value });
  }
  return out;
}

const successOf = (op: J) => Number(Object.keys(op.responses).find((c) => c.startsWith('2')));
const schemaOf = (op: J, code: number) => op.responses[String(code)]?.content?.['application/json']?.schema;
const bodySchemaOf = (op: J) => op.requestBody?.content?.['application/json']?.schema;
async function conforms(res: any, op: J) {
  expect(Object.keys(op.responses).map(Number), `status ${res.status()} is not documented`).toContain(res.status());
  const schema = schemaOf(op, res.status());
  if (schema) { const validate = ajv.compile(schema); const body = await res.json(); expect(validate(body), `response violates schema: ${JSON.stringify(validate.errors)}`).toBe(true); }
}
async function resolveId(request: APIRequestContext, base: string, spec: J, tmpl: string): Promise<number> {
  const collection = tmpl.replace(/\/\{id\}$/, ''); const post = spec.paths[collection]?.post;
  if (post) { const r = await request.post(base + collection, { data: validBody(bodySchemaOf(post)), headers: HDR }); const b = await r.json(); if (typeof b.id === 'number') return b.id; }
  return spec.paths[tmpl].get.parameters[0].schema.example ?? 1;
}

export function registerApiTests(service: Service, specFile: string) {
  const spec = loadSpec(specFile); const base = BASE[service];
  for (const [tmpl, item] of Object.entries<J>(spec.paths)) for (const [method, op] of Object.entries<J>(item)) {
    const M = method.toUpperCase(); const key = `${service} ${M} ${tmpl}`; const code = successOf(op); const bs = bodySchemaOf(op);
    test(`[api] ${key} :: success ${code} conforms to schema`, async ({ request }) => {
      const url = base + (tmpl.includes('{id}') ? tmpl.replace('{id}', String(await resolveId(request, base, spec, tmpl))) : tmpl);
      const res = M === 'GET' ? await request.get(url, { headers: HDR }) : await request.post(url, { data: validBody(bs), headers: HDR });
      expect(res.status()).toBe(code); await conforms(res, op);
    });
    if (bs && op.responses['400']) for (const c of negativeCases(bs)) {
      test(`[api] ${key} :: ${c.scenario}`, async ({ request }) => {
        const res = await request.post(base + tmpl, { data: c.body, headers: HDR });
        expect(res.status()).toBe(400); await conforms(res, op);
      });
    }
    if (tmpl.includes('{id}') && op.responses['404']) {
      test(`[api] ${key} :: unknown id`, async ({ request }) => {
        const res = await request.get(base + tmpl.replace('{id}', '999999'), { headers: HDR });
        expect(res.status()).toBe(404); await conforms(res, op);
      });
    }
  }
}
