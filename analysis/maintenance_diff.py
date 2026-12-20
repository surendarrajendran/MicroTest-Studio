#!/usr/bin/env python3
"""Secondary maintenance indicators for API changes C1-C5 (NOT elapsed time).
Counting rule: for every authored test asset, lines added + lines removed in a unified diff (n=0) of rstripped lines, blank-line changes included;
JSON specification files are counted as they are stored (pretty-printed, one property per few lines). Files changed = assets with >= 1 changed line.
Generated artefacts (contract files in pacts*/) and the benchmark itself are not counted."""
import difflib, json, os, sys
ROOT = os.path.join(os.path.dirname(__file__), '..')
SPEC = ['openapi/catalog.json', 'openapi/customer.json', 'openapi/order.json']
ASSETS = {
  'framework_v1': (SPEC + ['framework/contracts.ts', 'framework/overrides.ts', 'framework/topology.json', 'suites/framework/contract.consumer.spec.ts'], 'maintenance/v2'),
  'baseline_A': (['suites/baseline/api.spec.ts', 'suites/baseline/contract.spec.ts', 'suites/baseline/resilience.spec.ts'], 'maintenance/v2'),
  'framework_v2': (SPEC + ['framework_v2/contracts.ts', 'framework_v2/overrides.ts', 'framework_v2/topology.json', 'suites/framework_v2/contract.consumer.spec.ts'], 'maintenance/v2_matched'),
  'framework_v3': (SPEC + ['framework_v3/contracts.ts', 'framework_v3/overrides.ts', 'framework_v3/topology.json', 'suites/framework_v3/contract.consumer.spec.ts'], 'maintenance/v3'),
  'baseline_B': (['suites/baselineB/api.spec.ts', 'suites/baselineB/contract.spec.ts', 'suites/baselineB/resilience.spec.ts'], 'maintenance/v2_matched'),
}
lines = lambda p: [l.rstrip() for l in open(p, encoding='utf8').read().splitlines()]
res = {}
for name, (files, new) in ASSETS.items():
    per = {}
    for f in files:
        d = [l for l in difflib.unified_diff(lines(os.path.join(ROOT, f)), lines(os.path.join(ROOT, new, f)), lineterm='', n=0) if l[:1] in '+-' and not l.startswith(('+++', '---'))]
        per[f] = len(d)
    res[name] = dict(files_changed=sum(1 for v in per.values() if v), lines_changed=sum(per.values()), per_file=per, assets_counted=len(files))
json.dump(res, open(os.path.join(ROOT, 'results_audited/maintenance_diff.json'), 'w'), indent=2)
for k, v in res.items(): print(f"{k:14s} files {v['files_changed']}  lines {v['lines_changed']}  {v['per_file']}")
