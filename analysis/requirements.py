#!/usr/bin/env python3
"""Derives the requirement matrix for the scope-matched comparison from: the OpenAPI descriptions, the consumer expectations
(pacts/*.json), the declared topology (framework/topology.json) and one shared business rule. It does NOT use the fault catalogue,
the mutant outcomes or any test result. Rules (documented, deterministic):
  success per operation; unknown id for operations with {id} and a documented 404; for operations with a JSON body and a documented 400:
  omit each required field, wrong type for each property, empty string for strings with minLength>=1, pattern/enum violation,
  numeric bounds (minimum m -> m-1 and m-1000; exclusiveMinimum e -> e and e-1000; maximum/exclusiveMaximum analogous);
  foreign references for the order service (documented 422); consumer expectations: mock check + provider verification;
  topology: latency and outage per dependency; business rule: order total."""
import csv, glob, json, os
ROOT = os.path.join(os.path.dirname(__file__), '..'); FAR = 1000
rows = []
def add(op, scenario, expected, source, title): rows.append(dict(operation_or_dependency=op, scenario=scenario, expected_outcome=expected, reference_source=source, test_title=title))
for svc in ['catalog', 'customer', 'order']:
    spec = json.load(open(os.path.join(ROOT, 'openapi', f'{svc}.json'))); comps = spec['components']['schemas']
    deref = lambda s: comps[s['$ref'].split('/')[-1]] if '$ref' in s else s
    for tmpl, item in spec['paths'].items():
        for m, op in item.items():
            M = m.upper(); key = f'{svc} {M} {tmpl}'; code = [c for c in op['responses'] if c.startswith('2')][0]
            src = f'openapi/{svc}.json {M} {tmpl}'
            add(key, f'success {code} conforms to schema', f'status {code}; body conforms to the documented response schema', src + f' responses.{code}', f'[api] {key} :: success {code} conforms to schema')
            body = op.get('requestBody', {}).get('content', {}).get('application/json', {}).get('schema')
            if body and '400' in op['responses']:
                sch = deref(body)
                def neg(sc, why): add(key, sc, 'status 400; error body {error: string}', src + ' requestBody: ' + why, f'[api] {key} :: {sc}')
                for f in sch.get('required', []): neg(f'omit {f}', f'required property {f}')
                for f, p in sch['properties'].items():
                    neg(f'wrong type {f}', f'property {f} type {p["type"]}')
                    if p.get('type') == 'string' and p.get('minLength', 0) >= 1: neg(f'empty {f}', f'property {f} minLength {p["minLength"]}')
                    if 'pattern' in p: neg(f'pattern {f}', f'property {f} pattern')
                    if 'enum' in p: neg(f'enum {f}', f'property {f} enum')
                    vals = []
                    if 'minimum' in p: vals += [p['minimum'] - 1, p['minimum'] - FAR]
                    if 'exclusiveMinimum' in p: vals += [p['exclusiveMinimum'], p['exclusiveMinimum'] - FAR]
                    if 'maximum' in p: vals += [p['maximum'] + 1, p['maximum'] + FAR]
                    if 'exclusiveMaximum' in p: vals += [p['exclusiveMaximum'], p['exclusiveMaximum'] + FAR]
                    for v in vals: neg(f'{f} = {v}', f'property {f} numeric bound')
            if '{id}' in tmpl and '404' in op['responses']: add(key, 'unknown id', 'status 404; error body {error: string}', src + ' responses.404', f'[api] {key} :: unknown id')
            if svc == 'order' and tmpl == '/orders' and M == 'POST':
                add(key, 'unknown customer reference', 'status 422', src + ' responses.422 (customerId must reference an existing customer)', f'[api] {key} :: unknown customer reference')
                add(key, 'unknown product reference', 'status 422', src + ' responses.422 (productId must reference an existing product)', f'[api] {key} :: unknown product reference')
add('order POST /orders', 'total equals unit price times quantity', 'status 201; total = unit price x quantity (2 decimals)', 'shared business rule (domain rule of the order service)', '[business] order POST /orders :: total equals unit price times quantity')
for f in sorted(glob.glob(os.path.join(ROOT, 'pacts', '*.json'))):
    c = json.load(open(f)); prov = c['provider']
    add(f'{c["consumer"]} -> {prov}', f'dependency client against {prov} mock', 'consumer client parses the expected response of the mock provider (and records the contract)', os.path.relpath(f, ROOT), f'[contract] consumer :: dependency client against {prov} mock')
    for i in c['interactions']: add(f'{c["consumer"]} -> {prov}', f'consumer expectation "{i["description"]}"', f'provider answers status {i["response"]["status"]} with fields {i["response"]["types"]}', os.path.relpath(f, ROOT), f'[contract] {prov} {i["request"]["method"]} {i["request"]["path"]} :: consumer expectation "{i["description"]}"')
topo = json.load(open(os.path.join(ROOT, 'framework/topology.json')))
for d in topo['dependencies']:
    add(f'order -> {d["name"]}', f'{d["name"]} latency {topo["latencyMs"]} ms', f'healthy steady state; then status {topo["degradedStatus"]} within {topo["responseBoundMs"]} ms; fault removed', 'framework/topology.json + order.json responses.503', f'[resilience] order POST /orders :: {d["name"]} latency {topo["latencyMs"]} ms')
    add(f'order -> {d["name"]}', f'{d["name"]} outage', f'healthy steady state; then status {topo["degradedStatus"]}; no order created; fault removed', 'framework/topology.json + order.json responses.503', f'[resilience] order POST /orders :: {d["name"]} outage')
os.makedirs(os.path.join(ROOT, 'requirements'), exist_ok=True)
with open(os.path.join(ROOT, 'requirements', 'requirements_base.csv'), 'w', newline='') as fh:
    w = csv.DictWriter(fh, fieldnames=['requirement_id'] + list(rows[0])); w.writeheader()
    for i, r in enumerate(rows, 1): w.writerow({'requirement_id': f'REQ-{i:03d}', **r})
print(len(rows), 'requirements'); import collections; print(collections.Counter(r['test_title'].split(']')[0][1:] for r in rows))
