"""Builds the two clean task packages for the human maintenance measurement (no solutions inside) in maintenance/task_packages/."""
import os, shutil, sys, zipfile, json
ROOT = os.path.join(os.path.dirname(__file__), '..'); OUT = os.path.join(ROOT, 'maintenance', 'task_packages'); shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT)
COMMON = ['benchmark', 'harness', 'experiment/lib', 'scripts/verify-env.mjs', 'scripts/verify_maintenance_result.mjs', 'scripts/stopwatch.mjs', 'openapi', 'playwright.config.ts', 'tsconfig.json', 'maintenance/expected_titles_C1-C5.txt']
PKG = {'framework': dict(name='maintenance_task_FRAMEWORK_v3', suite='framework_v3', extra=['framework_v3', 'suites/framework_v3'], allowed=['openapi/*.json', 'framework_v3/contracts.ts', 'framework_v3/overrides.ts', 'framework_v3/topology.json', 'suites/framework_v3/contract.consumer.spec.ts']),
       'baseline': dict(name='maintenance_task_BASELINE_B', suite='baselineB', extra=['suites/baselineB', 'framework_v2/consumer-client.ts'], allowed=['suites/baselineB/*.spec.ts'])}
BRIEF = open(os.path.join(ROOT, 'maintenance', 'TASK_BRIEFING_TEMPLATE.md')).read()
for key, p in PKG.items():
    d = os.path.join(OUT, p['name']); os.makedirs(d)
    for rel in COMMON + p['extra']:
        src = os.path.join(ROOT, rel); dst = os.path.join(d, 'expected_titles.txt' if rel.endswith('expected_titles_C1-C5.txt') else rel)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        if os.path.isdir(src): shutil.copytree(src, dst, ignore=shutil.ignore_patterns('node_modules', '__pycache__'))
        else: shutil.copy(src, dst)
    pj = json.load(open(os.path.join(ROOT, 'package.json'))); keep = ['verify:env', 'typecheck', 'system']
    pj['scripts'] = {k: v for k, v in pj['scripts'].items() if k in keep}; pj['scripts'].update({'verify:task': f'node scripts/verify_maintenance_result.mjs --suite {p["suite"]}', 'test:task': f'cross-env SUITE={p["suite"]} playwright test', 'timer': 'node scripts/stopwatch.mjs'}); pj['name'] = p['name']; json.dump(pj, open(os.path.join(d, 'package.json'), 'w'), indent=2)
    open(os.path.join(d, 'TASK_BRIEFING.md'), 'w').write(BRIEF.replace('{{SUITE}}', p['suite']).replace('{{ALLOWED}}', '\n'.join(f'  - `{a}`' for a in p['allowed'])).replace('{{ROLE}}', key))
    shutil.copy(os.path.join(ROOT, 'maintenance', 'timing_results_TEMPLATE.csv'), os.path.join(d, 'timing_results.csv'))
    z = os.path.join(OUT, p['name'] + '.zip')
    with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED) as zf:
        for r, _, fs in os.walk(d):
            for f in fs: zf.write(os.path.join(r, f), os.path.relpath(os.path.join(r, f), OUT))
    print('built', z, os.path.getsize(z) // 1024, 'KB')
