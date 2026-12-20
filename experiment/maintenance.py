#!/usr/bin/env python3
"""Measures the edits needed to adapt each suite to the API changes C1-C5 (v1 -> v2).
Counts added + removed lines (unified diff) and the number of files changed."""
import difflib, json, os, sys
v1, v2 = sys.argv[1], sys.argv[2]
ASSETS = {
  'framework': ['openapi/catalog.json','openapi/customer.json','openapi/order.json','framework/contracts.ts','framework/overrides.ts','framework/topology.json','suites/framework/contract.consumer.spec.ts'],
  'baseline':  ['suites/baseline/api.spec.ts','suites/baseline/contract.spec.ts','suites/baseline/resilience.spec.ts'],
}
def lines(p): return [l.rstrip() for l in open(p, encoding='utf8').read().splitlines()]
out = {}
for suite, files in ASSETS.items():
    per = {}; total = 0; nfiles = 0
    for f in files:
        a, b = lines(os.path.join(v1, f)), lines(os.path.join(v2, f))
        d = [l for l in difflib.unified_diff(a, b, lineterm='', n=0) if (l.startswith('+') or l.startswith('-')) and not l.startswith(('+++', '---'))]
        per[f] = len(d); total += len(d); nfiles += 1 if d else 0
    loc = sum(len([l for l in lines(os.path.join(v1, f)) if l.strip()]) for f in files)
    out[suite] = dict(files_changed=nfiles, lines_changed=total, per_file=per, authored_lines_v1=loc)
print(json.dumps(out, indent=2))
json.dump(out, open(os.path.join(v1, 'results/maintenance_diff.json'), 'w'), indent=2)
