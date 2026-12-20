/**
 * Layer 1: specification-driven API test generation.
 * Reads an OpenAPI 3.1 JSON description and registers Playwright tests for every operation:
 *   - one positive test (documented success status + response schema conformance),
 *   - negative tests derived from the request schema (omitted required field, wrong type,
 *     empty string, pattern/enum violation, values below a numeric lower bound),
 *   - a "not found" test for operations with an {id} path parameter.
 * Dependencies between operations are inferred: an {id} is obtained by creating a resource
 * through the POST operation of the same collection (producer-consumer dependency).
 */
import { test, expect, APIRequestContext } from '@playwright/test';
import Ajv from 'ajv';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { BASE, HDR, Service } from '../harness/env';

type J = any;
const ajv = new Ajv({ strict: false, validateFormats: false });

export function loadSpec(file: string): J {
  const spec = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'openapi', file), 'utf8'));
  const resolve = (n: J): J => {
    if (Array.isArray(n)) return n.map(resolve);
    if (n && typeof n === 'object') {
      if (n.$ref) return resolve(n.$ref.replace('#/', '').split('/').reduce((a: J, k: string) => a[k], spec));
      return Object.fromEntries(Object.entries(n).map(([k, v]) => [k, resolve(v)]));
    }
    return n;
  };
  return resolve(spec);
}

function sample(p: J): J {
  if (p.example !== undefined) return p.example;
  if (p.enum) return p.enum[0];
  return { string: 'sample', integer: 1, number: 1.5, boolean: true }[p.type as string] ?? null;
}
function validBody(schema: J): J {
  return Object.fromEntries(Object.entries(schema.properties ?? {}).map(([k, p]) => [k, sample(p)]));
}
export function negativeCases(schema: J): { label: string; body: J }[] {
  const base = validBody(schema); const out: { label: string; body: J }[] = [];
  for (const k of schema.required ?? []) { const b = { ...base }; delete b[k]; out.push({ label: `omits required field ${k}`, body: b }); }
  for (const [k, p] of Object.entries<J>(schema.properties ?? {})) {
    out.push({ label: `${k} has the wrong type`, body: { ...base, [k]: p.type === 'string' ? 12345 : 'abc' } });
    if (p.minLength >= 1) out.push({ label: `${k} is empty`, body: { ...base, [k]: '' } });
    if (p.pattern) out.push({ label: `${k} violates its pattern`, body: { ...base, [k]: 'not-valid' } });
    if (p.enum) out.push({ label: `${k} is not in its enum`, body: { ...base, [k]: 'INVALID' } });
    const lows = new Set<number>();
    if (p.minimum !== undefined) lows.add(p.minimum - 1);
    if (p.exclusiveMinimum !== undefined) lows.add(p.exclusiveMinimum);
    if (lows.size) lows.add(-1);
    for (const v of lows) out.push({ label: `${k}=${v} is below the lower bound`, body: { ...base, [k]: v } });
  }
  return out;
}

const successOf = (op: J) => Number(Object.keys(op.responses).find((c) => c.startsWith('2')));
const schemaOf = (op: J, code: number) => op.responses[String(code)]?.content?.['application/json']?.schema;
const bodySchemaOf = (op: J) => op.requestBody?.content?.['application/json']?.schema;

async function conforms(res: any, op: J, code: number) {
  const documented = Object.keys(op.responses).map(Number);
  expect(documented, `status ${res.status()} is not documented`).toContain(res.status());
  const schema = schemaOf(op, res.status());
  if (schema) {
    const validate = ajv.compile(schema); const body = await res.json();
    expect(validate(body), `response violates schema: ${JSON.stringify(validate.errors)}`).toBe(true);
  }
}

async function resolveId(request: APIRequestContext, base: string, spec: J, tmpl: string): Promise<number> {
  const collection = tmpl.replace(/\/\{id\}$/, '');
  const post = spec.paths[collection]?.post;
  if (post) { // dependency inference: create a resource first and use its id
    const r = await request.post(base + collection, { data: validBody(bodySchemaOf(post)), headers: HDR });
    const b = await r.json(); if (typeof b.id === 'number') return b.id;
  }
  return spec.paths[tmpl].get.parameters[0].schema.example ?? 1;
}

export function registerApiTests(service: Service, specFile: string) {
  const spec = loadSpec(specFile); const base = BASE[service];
  for (const [tmpl, item] of Object.entries<J>(spec.paths)) {
    for (const [method, op] of Object.entries<J>(item)) {
      const M = method.toUpperCase(); const key = `${service} ${M} ${tmpl}`; const code = successOf(op);
      test(`[api] ${key} returns ${code} and conforms to its schema`, async ({ request }) => {
        const url = base + (tmpl.includes('{id}') ? tmpl.replace('{id}', String(await resolveId(request, base, spec, tmpl))) : tmpl);
        const res = M === 'GET' ? await request.get(url, { headers: HDR }) : await request.post(url, { data: validBody(bodySchemaOf(op)), headers: HDR });
        expect(res.status()).toBe(code);
        await conforms(res, op, code);
      });
      const bs = bodySchemaOf(op);
      if (bs && op.responses['400']) {
        for (const c of negativeCases(bs)) {
          test(`[api] ${key} rejects a request that ${c.label}`, async ({ request }) => {
            const res = await request.post(base + tmpl, { data: c.body, headers: HDR });
            expect(res.status()).toBe(400);
            await conforms(res, op, 400);
          });
        }
      }
      if (tmpl.includes('{id}') && op.responses['404']) {
        test(`[api] ${key} returns 404 for an unknown id`, async ({ request }) => {
          const res = await request.get(base + tmpl.replace('{id}', '999999'), { headers: HDR });
          expect(res.status()).toBe(404);
          await conforms(res, op, 404);
        });
      }
    }
  }
}
