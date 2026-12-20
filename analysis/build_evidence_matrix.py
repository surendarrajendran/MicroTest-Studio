#!/usr/bin/env python3
"""Draft 3: builds (1) results_audited/evidence_matrix.csv  - one row per failing assertion of E1, E2, E3 with all attribution fields,
(2) requirements/traceability.csv - requirement -> stable Playwright test ids of the matched suites, (3) results_audited/<exp>/report.html.
Everything is generated from the raw run files; nothing is typed in."""
import csv, glob, html, json, os, re, sys
ROOT = os.path.join(os.path.dirname(__file__), '..'); RA = os.path.join(ROOT, 'results_audited')
J = lambda p: json.load(open(p, encoding='utf8'))
probes = {p['fault_id']: p for p in J(os.path.join(ROOT, 'audit/evidence/fault_probes.json'))}
req = list(csv.DictReader(open(os.path.join(ROOT, 'requirements/requirements_matrix.csv'), encoding='utf8')))
title2req = {r['framework_v2_test']: r['requirement_id'] for r in req}
EXPS = {'E1': ('framework', 'baseline'), 'E2': ('framework_v2', 'baselineB'), 'E3': ('framework_v3', 'baselineB')}
cols = ['experiment_id', 'suite_id', 'fault_id', 'category', 'operations_affected', 'requirement_id', 'test_id', 'test_title', 'assertion', 'expected_value', 'observed_value', 'healthy_status', 'isolated_replay_status', 'probe_evidence', 'eligibility', 'attribution_result', 'attribution_path', 'invalid_run', 'raw_fault_record', 'raw_playwright_report', 'raw_replay_report']
rows = []
for exp, suites in EXPS.items():
    ev = list(csv.DictReader(open(f'{RA}/{exp}/analysis/fault_evidence.csv', encoding='utf8')))
    outc = {(r['fault_id'], r['suite_id']): r for r in csv.DictReader(open(f'{RA}/{exp}/analysis/fault_outcomes.csv', encoding='utf8'))}
    for r in ev:
        f, s = r['fault_id'], r['suite_id']; p = probes[f]; rec = J(f'{RA}/{exp}/faults/{f}.json')['suites'][s]
        t = next(x for x in rec['tests'] if x['id'] == r['test_id'])
        rows.append({'experiment_id': exp, 'suite_id': s, 'fault_id': f, 'category': r['category'], 'operations_affected': p['affected_operations'], 'requirement_id': title2req.get(r['test_title'], 'n/a (E1 predates the requirement matrix)' if exp == 'E1' else 'unmapped'),
                     'test_id': r['test_id'], 'test_title': r['test_title'], 'assertion': t['error'].split('\n')[0][:200], 'expected_value': r['expected_value'], 'observed_value': r['observed_value'], 'healthy_status': r['healthy_outcome'], 'isolated_replay_status': r['isolation_replay'],
                     'probe_evidence': f"healthy: {p['observed_healthy']} | faulty: {p['observed_faulty']}", 'eligibility': r['eligible'], 'attribution_result': r['attribution_status'], 'attribution_path': r['attribution_path'], 'invalid_run': outc[(f, s)]['valid'] == 'False',
                     'raw_fault_record': f'results_audited/{exp}/faults/{f}.json', 'raw_playwright_report': f'results_audited/{exp}/reports/{f}-{s}.json', 'raw_replay_report': f'results_audited/{exp}/reports/{f}-{s}-replay.json (last replay of the fault/suite; replays overwrite each other, the per-test outcome is stored in the fault record)'})
with open(f'{RA}/evidence_matrix.csv', 'w', newline='', encoding='utf8') as fh:
    w = csv.DictWriter(fh, fieldnames=cols); w.writeheader(); w.writerows(rows)
print('evidence_matrix rows:', len(rows), {e: sum(1 for r in rows if r['experiment_id'] == e) for e in EXPS})
# ---- traceability (E3: framework v3 vs baseline B; stable Playwright ids from the first healthy repetition)
def ids(exp, suite): d = J(f'{RA}/{exp}/healthy/r01-{suite}.json'); return {t['title']: t['id'] for t in d['tests']}
fw, bl = ids('E3', 'framework_v3'), ids('E3', 'baselineB')
KIND = {'api': 'Generated test (framework) against explicit hand-written case (B): same request values, same expected status; framework validates the full response schema and error schema with Ajv, B asserts each documented field type / enum and the error string',
        'business': 'Hand-written in both suites with the same assertion', 'contract': 'Same expectations (framework: generated contract file replayed; B: own hand-copied expectation table); types checked with the same rules; consumer tests use the same DependencyClient class',
        'resilience': 'Same scenario (steady state, disruption, status 503, bound / order count, cleanup in finally); framework generated from topology.json, B hand-written loop'}
tr = []; unmapped = []
for r in req:
    title = r['framework_v2_test']; kind = title.split(']')[0][1:]
    tr.append({'requirement_id': r['requirement_id'], 'operation_or_dependency': r['operation_or_dependency'], 'scenario': r['scenario'], 'framework_v3_test_id': fw.get(title, ''), 'baselineB_test_id': bl.get(title, ''), 'test_title': title, 'tests_per_requirement_framework': int(title in fw), 'tests_per_requirement_B': int(title in bl), 'assertion_equivalence_note': KIND[kind]})
unmapped = sorted((set(fw) | set(bl)) - set(title2req)); 
with open(os.path.join(ROOT, 'requirements/traceability.csv'), 'w', newline='', encoding='utf8') as fh:
    w = csv.DictWriter(fh, fieldnames=list(tr[0])); w.writeheader(); w.writerows(tr)
print('traceability rows:', len(tr), '| requirements without framework test:', [t['requirement_id'] for t in tr if not t['framework_v3_test_id']], '| without B test:', [t['requirement_id'] for t in tr if not t['baselineB_test_id']], '| tests not in the matrix:', unmapped, '| one-to-one:', all(t['tests_per_requirement_framework'] == 1 == t['tests_per_requirement_B'] for t in tr) and len(fw) == len(bl) == len(tr))
# ---- HTML reports
def table(headers, body): return '<table><tr>' + ''.join(f'<th>{html.escape(h)}</th>' for h in headers) + '</tr>' + ''.join('<tr>' + ''.join(f'<td>{html.escape(str(c))}</td>' for c in row) + '</tr>' for row in body) + '</table>'
for exp, (a, b) in EXPS.items():
    s = J(f'{RA}/{exp}/analysis/summary.json'); m = J(f'{RA}/{exp}/manifest.json'); out = list(csv.DictReader(open(f'{RA}/{exp}/analysis/fault_outcomes.csv', encoding='utf8'))); by = {(r['fault_id'], r['suite_id']): r for r in out}
    faults = sorted({r['fault_id'] for r in out})
    body = [[f, by[(f, a)]['category'], 'detected' if by[(f, a)]['detected'] == 'True' else 'MISSED', by[(f, a)]['layers'], 'detected' if by[(f, b)]['detected'] == 'True' else 'MISSED', by[(f, b)]['layers']] for f in faults]
    page = f"""<!doctype html><meta charset="utf-8"><title>Report {exp}</title><style>body{{font:14px Arial;margin:2em}}table{{border-collapse:collapse;margin:1em 0}}td,th{{border:1px solid #999;padding:3px 8px}}th{{background:#ddd}}.note{{background:#fff4cc;padding:8px}}</style>
<h1>Experiment {exp}: {s['suites'][a]} against {s['suites'][b]}</h1><p class="note">Generated by analysis/build_evidence_matrix.py from the raw files in results_audited/{exp}/ (environment label: {m.get('environment_label', 'sandbox (not recorded in the manifest of this early run)')}). Exploratory statistics; the faults are an author-selected catalogue.</p>
<p>Eligible faults: {s['eligible_evaluated']} | detected: {s['detected'][a]} / {s['detected'][b]} | paired (both / only first / only second / neither): {s['paired']['both']}/{s['paired']['framework_only']}/{s['paired']['baseline_only']}/{s['paired']['neither']} | difference {s['difference_pp']:.2f} pp, Newcombe 95% {s['newcombe95_pp'][0]:.2f} to {s['newcombe95_pp'][1]:.2f} | McNemar mid-p {s['mcnemar_midp_two_sided']:.8g} | invalid runs: {len(s['invalid_runs'])}</p>
{table(['Fault', 'Category', s['suites'][a], 'Layers', s['suites'][b], 'Layers'], body)}<p>Raw records: results_audited/{exp}/faults/*.json, reports/*.json; evidence rows: analysis/fault_evidence.csv; all experiments: results_audited/evidence_matrix.csv.</p>"""
    open(f'{RA}/{exp}/report.html', 'w', encoding='utf8').write(page)
print('html reports written')
