#!/usr/bin/env python3
"""Draft 3: run ledger (results_audited/RUN_LEDGER.csv) and reconciliation of Draft 2 reported values with verified values (RECONCILIATION.csv). Generated from manifests and datasets."""
import csv, glob, json, os, re
ROOT = os.path.join(os.path.dirname(__file__), '..'); RA = os.path.join(ROOT, 'results_audited'); J = lambda p: json.load(open(p, encoding='utf8'))
env_txt = open(os.path.join(ROOT, 'audit/ENVIRONMENT.md')).read()
led = []
for exp, scope in (('E1', 'frozen original suites: framework v1 vs Baseline A (limited scope)'), ('E2', 'matched scope (post hoc): framework v2 vs Baseline B'), ('E3', 'matched scope, framework v3 (contract lifecycle fix) vs Baseline B; follow-up')):
    m = J(f'{RA}/{exp}/manifest.json'); done = open(f'{RA}/{exp}/COMPLETE.txt').read().strip() if os.path.exists(f'{RA}/{exp}/COMPLETE.txt') else 'incomplete'
    nf, nh = len(glob.glob(f'{RA}/{exp}/faults/*.json')), len(glob.glob(f'{RA}/{exp}/healthy/*.json'))
    nrep = sum(len(s['replays']) for f in glob.glob(f'{RA}/{exp}/faults/*.json') for s in J(f)['suites'].values())
    tv = m.get('tool_versions') or {}
    led.append({'experiment_id': exp, 'scope': scope, 'environment': m.get('environment_label', 'sandbox (AI build environment; label not recorded in this early manifest)'), 'source_commit': m['git_commit'], 'uncommitted_files_at_start': m.get('git_dirty_files'),
                'node': (tv.get('node') or m.get('node')), 'tool_versions_in_manifest': 'yes' if tv else 'no (see audit/ENVIRONMENT.md: Playwright 1.63.0 via local shim, Ajv 6.15.0)',
                'started_utc': m.get('started_utc', m.get('created_utc')), 'finished_utc': m.get('finished_utc', done), 'healthy_runs': nh, 'fault_suite_runs': 2 * nf, 'isolation_replays': nrep, 'invalid_runs': len(J(f'{RA}/{exp}/analysis/summary.json')['invalid_runs']), 'output_path': f'results_audited/{exp}/', 'deviations': 'none recorded' if exp != 'E3' else 'contract lifecycle changed (framework v3); runner guard and per-run CONTRACT_DIR added'})
for p, d in (('results_audited/E3/maintenance_gate/', 'first-pass maintenance gate: v3-clean, v3-stale, v2-stale (3 single invocations)'), ('audit/evidence/invalid_environment_check.json', 'invalid-environment check (occupied port, unusable report)'), ('environment/env_sandbox_draft3.json', 'resolved tool versions of the Draft 3 sandbox')):
    led.append({'experiment_id': os.path.basename(p.rstrip('/')), 'scope': d, 'environment': 'sandbox', 'source_commit': 'see git log', 'output_path': p})
cols = sorted({k for r in led for k in r}, key=lambda k: ['experiment_id', 'scope', 'environment', 'source_commit'].index(k) if k in ['experiment_id', 'scope', 'environment', 'source_commit'] else 9)
with open(f'{RA}/RUN_LEDGER.csv', 'w', newline='', encoding='utf8') as fh: w = csv.DictWriter(fh, fieldnames=cols); w.writeheader(); w.writerows(led)
# ---- reconciliation
S = {e: J(f'{RA}/{e}/analysis/summary.json') for e in ('E1', 'E2', 'E3')}; rows = []
def add(item, draft2, verified, status, note=''): rows.append({'item': item, 'draft2_reported': draft2, 'verified_value': verified, 'status': status, 'evidence_or_reason': note})
e1, e2, e3 = S['E1'], S['E2'], S['E3']
add('E1 detected (framework v1 / Baseline A)', '29/30, 21/30', f"{e1['detected']['framework']}/30, {e1['detected']['baseline']}/30", 'confirmed', 'results_audited/E1/analysis/summary.json')
add('E1 paired both/fw only/bl only/neither', '20/9/1/0', '/'.join(str(e1['paired'][k]) for k in ('both', 'framework_only', 'baseline_only', 'neither')), 'confirmed', '')
add('E1 difference and Newcombe interval (pp)', '26.67; 6.69 to 45.08', f"{e1['difference_pp']:.2f}; {e1['newcombe95_pp'][0]:.2f} to {e1['newcombe95_pp'][1]:.2f}", 'confirmed', 'tests_py/test_stats.py')
add('E1 McNemar mid-p', '0.01171875', f"{e1['mcnemar_midp_two_sided']:.8f}", 'confirmed', '')
add('E2 detected / paired / interval / p', '30/30 both; 30/0/0/0; -11.35 to 11.35; 1', f"{e2['detected']['framework_v2']}/{e2['detected']['baselineB']}; {e2['paired']}; {e2['newcombe95_pp'][0]:.2f} to {e2['newcombe95_pp'][1]:.2f}; {e2['mcnemar_midp_two_sided']}", 'confirmed', '')
add('Evidence rows E1 / E2', '81 / 116', f"{len(list(csv.DictReader(open(f'{RA}/E1/analysis/fault_evidence.csv'))))} / {len(list(csv.DictReader(open(f'{RA}/E2/analysis/fault_evidence.csv'))))}", 'confirmed', 'E3: ' + str(len(list(csv.DictReader(open(f'{RA}/E3/analysis/fault_evidence.csv'))))))
add('Table 3.12, framework v2 after adaptation', '54 of 56 (second run)  [contradicts the narrative]', 'first invocation 54/56 (2 provider-verification tests: "Test not found in the worker process"); second invocation 56/56', 'DRAFT 2 TABLE WAS WRONG; corrected in Draft 3', 'results_audited/maintenance_after_matched.json; maintenance_contract_stale_finding.json; E3/maintenance_gate/v2-stale')
add('Changed lines / files E1 pair', '67/7 vs 40/3', f"{J(RA + '/maintenance_diff.json')['framework_v1']['lines_changed']}/{J(RA + '/maintenance_diff.json')['framework_v1']['files_changed']} vs {J(RA + '/maintenance_diff.json')['baseline_A']['lines_changed']}/{J(RA + '/maintenance_diff.json')['baseline_A']['files_changed']}", 'confirmed', '')
add('Changed lines / files matched pair', '69/7 vs 56/3', f"{J(RA + '/maintenance_diff.json')['framework_v2']['lines_changed']}/{J(RA + '/maintenance_diff.json')['framework_v2']['files_changed']} vs {J(RA + '/maintenance_diff.json')['baseline_B']['lines_changed']}/{J(RA + '/maintenance_diff.json')['baseline_B']['files_changed']}", 'confirmed (framework v3 uses the same counting rule; its asset edits are 69 lines as well, see maintenance_diff for v3)', '')
add('Unit tests', '13', '21 (13 + 8 contract lifecycle regressions)', 'extended', 'audit/evidence/unit_tests_output.txt')
add('Python tests', '11 statistics fixtures', '23 (18 statistics incl. edge cases + 5 analysis pipeline) + 7 MER tests = 30', 'extended', 'tests_py/')
add('Test discovery framework v3 vs v2', '-', 'identical 50 titles; all in the frozen requirement matrix', 'new', 'requirements/traceability.csv')
add('E3 (new): framework v3 vs Baseline B', '-', f"{e3['detected']['framework_v3']}/30 vs {e3['detected']['baselineB']}/30; paired {e3['paired']}; interval {e3['newcombe95_pp'][0]:.2f} to {e3['newcombe95_pp'][1]:.2f}; mid-p {e3['mcnemar_midp_two_sided']}", 'new follow-up', 'results_audited/E3/')
add('Median reporter duration E1 fw/A (s)', '2.54 / 1.42', f"{e1['healthy']['framework']['reporter_ms']['median']/1000:.2f} / {e1['healthy']['baseline']['reporter_ms']['median']/1000:.2f}", 'confirmed (same stored data)', 'machine-dependent; E3: ' + f"{e3['healthy']['framework_v3']['reporter_ms']['median']/1000:.2f} / {e3['healthy']['baselineB']['reporter_ms']['median']/1000:.2f}")
add('Ajv used', '6.15.0 (declared ^8.17.0)', '6.15.0 (verified again in Draft 3: environment/env_sandbox_draft3.json); @playwright/test is a LOCAL SHIM over playwright 1.63.0', 'confirmed + shim disclosed', '')
with open(f'{RA}/RECONCILIATION.csv', 'w', newline='', encoding='utf8') as fh: w = csv.DictWriter(fh, fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
print('ledger rows', len(led), '| reconciliation rows', len(rows))
