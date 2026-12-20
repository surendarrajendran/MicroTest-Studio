#!/usr/bin/env python3
"""Computes ALL reported metrics from the raw run files of one audited experiment (no hard-coded totals).
Usage: python3 analysis/analyze_audited.py --exp E1 --framework framework --baseline baseline [--label-framework Framework --label-baseline "Baseline A"]
Outputs (results_audited/<EXP>/analysis/): summary.json, fault_evidence.csv, fault_outcomes.csv, healthy_summary.json, charts/*.png|svg"""
import argparse, csv, glob, json, math, os, re, statistics, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from analysis.stats import wilson, mcnemar_midp, newcombe_paired
ap = argparse.ArgumentParser(); ap.add_argument('--exp', required=True); ap.add_argument('--framework', required=True); ap.add_argument('--baseline', required=True)
ap.add_argument('--label-framework', default='Framework'); ap.add_argument('--label-baseline', default='Baseline'); ap.add_argument('--specs', default='openapi'); ap.add_argument('--no-charts', action='store_true')
ap.add_argument('--results-root', default='results_audited'); ap.add_argument('--probes', default='audit/evidence/fault_probes.json')
a = ap.parse_args(); ROOT = os.path.join(os.path.dirname(__file__), '..'); D = os.path.join(ROOT, a.results_root, a.exp); OUTD = os.path.join(D, 'analysis'); os.makedirs(os.path.join(OUTD, 'charts'), exist_ok=True)
SUITES = [a.framework, a.baseline]; LABEL = {a.framework: a.label_framework, a.baseline: a.label_baseline}
probes = {p['fault_id']: p for p in json.load(open(os.path.join(ROOT, a.probes)))}
J = lambda p: json.load(open(p))
layer_of = lambda t: (re.match(r'\[(\w+)\]', t) or [None, 'other'])[1]
OPRE = re.compile(r'^\[(?:api|business)\] (catalog|customer|order) (GET|POST) (\S+)')
def ops_of(title):
    m = OPRE.match(title)
    if m: return [f'{m.group(1)} {m.group(2)} {m.group(3)}']
    m = re.match(r'^\[contract\] (catalog|customer) (satisfies|provides|GET)', title)
    if m: return [f'catalog GET /products/{{id}}'] if m.group(1) == 'catalog' else ['customer GET /customers/{id}']
    if title.startswith('[resilience]'): return ['order POST /orders']
    return []
# Dependency propagation declared by the architecture (benchmark/service.mjs, order handler: it calls catalog GET /products/{id} and customer GET /customers/{id}).
# Added after the first analysis pass flagged 4 rows (F2-02, F2-04 x 2 suites); applied uniformly to all faults; no detection outcome changed.
PROPAGATES = {'catalog GET /products/{id}': ['order POST /orders'], 'customer GET /customers/{id}': ['order POST /orders']}
def expand(ops):
    out = set(ops)
    for o in list(ops): out |= set(PROPAGATES.get(o, []))
    return out
def pair(expected_obs):
    m = re.search(r'Expected: (.*?)(?: \|)? Received: (.*)', expected_obs.replace('\n', ' | '))
    return (m.group(1).strip(), m.group(2).strip()) if m else ('', expected_obs[:200])

# ---------------------------------------------------------------- healthy repetitions
healthy = {}
for s in SUITES:
    reps = [J(f) for f in sorted(glob.glob(os.path.join(D, 'healthy', f'r*-{s}.json')))]
    ids0 = [t['id'] for t in reps[0]['tests']]
    title = {t['id']: t['title'] for t in reps[0]['tests']}
    consistent_ids = all([t['id'] for t in r['tests']] == ids0 for r in reps)
    outcomes = {i: [next(t['status'] for t in r['tests'] if t['id'] == i) for r in reps] for i in ids0}
    flaky = [i for i, o in outcomes.items() if len(set(o)) > 1]
    all_pass = all(all(t['status'] == 'passed' for t in r['tests']) and not r['invalid'] for r in reps)
    rep_dur = [r['reporterDurationMs'] for r in reps]; wall = [r['wallMs'] for r in reps]; ready = [r['readyMs'] for r in reps]
    cov = [set(r['hits'] or []) for r in reps]
    nspecs = 0
    for f in glob.glob(os.path.join(ROOT, a.specs, '*.json')):
        nspecs += sum(1 for p in J(f)['paths'].values() for m in p if m in ('get', 'post', 'put', 'delete', 'patch'))
    q = lambda xs, p: float(__import__('numpy').percentile(xs, p))
    layers = {}
    for t in reps[0]['tests']: layers[layer_of(t['title'])] = layers.get(layer_of(t['title']), 0) + 1
    healthy[s] = dict(label=LABEL[s], repetitions=len(reps), all_valid_and_passing=all_pass, consistent_test_ids=consistent_ids, tests=len(ids0), tests_by_layer=layers,
                      skipped_or_retried=sum(t['status'] == 'skipped' or t['retries'] > 0 for r in reps for t in r['tests']),
                      flaky_tests=len(flaky), flakiness_rate_pct=100 * len(flaky) / len(ids0) if ids0 else None,
                      reporter_ms=dict(values=rep_dur, median=statistics.median(rep_dur), min=min(rep_dur), max=max(rep_dur), q1=q(rep_dur, 25), q3=q(rep_dur, 75)),
                      wall_ms=dict(values=wall, median=statistics.median(wall), min=min(wall), max=max(wall)), system_ready_ms=dict(median=statistics.median(ready), min=min(ready), max=max(ready)),
                      operations_in_scope=nspecs, operations_covered=len(cov[0]), coverage_pct=100 * len(cov[0]) / nspecs, coverage_identical_in_all_reps=all(c == cov[0] for c in cov), covered=sorted(cov[0]),
                      healthy_pass_ids=set(ids0) - set(flaky), titles=title)
# ---------------------------------------------------------------- faults and evidence
faults = [J(f) for f in sorted(glob.glob(os.path.join(D, 'faults', '*.json')))]
rows = []; outcome = []
for fr in faults:
    fid = fr['fault_id']; pr = probes[fid]; eligible = bool(pr['behaviour_differs']); direct = set(x.strip() for x in pr['affected_operations'].split(';')); affected = expand(direct)
    for s in SUITES:
        sr = fr['suites'][s]; valid = not sr['invalid'] and sr['summary']['total'] == healthy[s]['tests']
        confirmed = []; replays = {r['test_id']: r for r in sr['replays']}
        for t in sr['tests']:
            if t['status'] not in ('failed', 'timedOut'): continue
            rp = replays.get(t['id'], {}); exp_v, obs_v = pair(t['error'])
            checks = {'assertion_failure': t['failureClass'] == 'assertion', 'passes_in_all_healthy_repetitions': t['id'] in healthy[s]['healthy_pass_ids'],
                      'fails_again_in_isolation': rp.get('replay_status') == 'failed' and rp.get('replay_class') == 'assertion', 'fault_behaviour_confirmed_by_probe': eligible,
                      'test_exercises_affected_operation': bool(set(ops_of(t['title'])) & affected)}
            path_kind = 'direct' if set(ops_of(t['title'])) & direct else 'propagated'
            ok = valid and all(checks.values()); why = 'all five checks satisfied' if ok else ('invalid run' if not valid else 'failed checks: ' + ', '.join(k for k, v in checks.items() if not v))
            if ok: confirmed.append(layer_of(t['title']))
            rows.append(dict(experiment_id=a.exp, fault_id=fid, category=fr['category'], eligible=eligible, suite_id=s, test_id=t['id'], test_title=t['title'], layer=layer_of(t['title']),
                             healthy_outcome=f"passed in {len(range(healthy[s]['repetitions']))}/{healthy[s]['repetitions']} repetitions" if checks['passes_in_all_healthy_repetitions'] else 'not stable in healthy runs',
                             faulty_outcome=t['status'], expected_value=exp_v, observed_value=obs_v, attribution_status='confirmed' if ok else 'needs_review', attribution_path=path_kind, reason=why,
                             isolation_replay=rp.get('replay_status', ''), report_path=f"results_audited/{a.exp}/faults/{fid}.json", run_id=f"{a.exp}/{fid}/{s}"))
        outcome.append(dict(fault_id=fid, category=fr['category'], suite_id=s, valid=valid, detected=bool(confirmed) and valid, layers='+'.join(sorted(set(confirmed))), failing_tests=len([t for t in sr['tests'] if t['status'] in ('failed', 'timedOut')]),
                            unconfirmed_failures=len([r for r in rows if r['fault_id'] == fid and r['suite_id'] == s and r['attribution_status'] != 'confirmed'])))
with open(os.path.join(OUTD, 'fault_evidence.csv'), 'w', newline='') as fh:
    w = csv.DictWriter(fh, fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
with open(os.path.join(OUTD, 'fault_outcomes.csv'), 'w', newline='') as fh:
    w = csv.DictWriter(fh, fieldnames=list(outcome[0])); w.writeheader(); w.writerows(outcome)
# ---------------------------------------------------------------- paired comparison
by = {(o['fault_id'], o['suite_id']): o for o in outcome}; fids = sorted({o['fault_id'] for o in outcome})
elig = [f for f in fids if probes[f]['behaviour_differs'] and by[(f, a.framework)]['valid'] and by[(f, a.baseline)]['valid']]
det = lambda s: sum(by[(f, s)]['detected'] for f in elig)
n11 = sum(by[(f, a.framework)]['detected'] and by[(f, a.baseline)]['detected'] for f in elig); n10 = sum(by[(f, a.framework)]['detected'] and not by[(f, a.baseline)]['detected'] for f in elig)
n01 = sum((not by[(f, a.framework)]['detected']) and by[(f, a.baseline)]['detected'] for f in elig); n00 = len(elig) - n11 - n10 - n01
assert n11 + n10 == det(a.framework) and n11 + n01 == det(a.baseline)
D_, lo, hi = newcombe_paired(n11, n10, n01, n00); N = len(elig)
cats = {}
for f in elig:
    c = by[(f, a.framework)]['category']; d = cats.setdefault(c, dict(n=0, **{s: 0 for s in SUITES})); d['n'] += 1
    for s in SUITES: d[s] += by[(f, s)]['detected']
def layers_for(s):
    only = {}; multi = 0
    for f in elig:
        if by[(f, s)]['detected']:
            L = by[(f, s)]['layers'].split('+')
            if len(L) == 1: only[L[0]] = only.get(L[0], 0) + 1
            else: multi += 1
    anyl = {}
    for f in elig:
        if by[(f, s)]['detected']:
            for l in by[(f, s)]['layers'].split('+'): anyl[l] = anyl.get(l, 0) + 1
    return dict(only_layer=only, multiple_layers=multi, any_layer=anyl)
missed = {s: [f for f in elig if not by[(f, s)]['detected']] for s in SUITES}
summary = dict(experiment_id=a.exp, suites={s: LABEL[s] for s in SUITES}, faults_total=len(fids), eligible_evaluated=N, excluded=[f for f in fids if f not in elig],
               detected={s: det(s) for s in SUITES}, detection_rate_pct={s: (100 * det(s) / N if N else None) for s in SUITES}, wilson95_pct={s: [100 * x for x in wilson(det(s), N)] for s in SUITES},
               paired=dict(both=n11, framework_only=n10, baseline_only=n01, neither=n00), difference_pp=100 * D_, newcombe95_pp=[100 * lo, 100 * hi], mcnemar_midp_two_sided=mcnemar_midp(n10, n01),
               by_category=cats, layers={s: layers_for(s) for s in SUITES}, missed=missed,
               unconfirmed_failure_rows=sum(r['attribution_status'] != 'confirmed' for r in rows), invalid_runs=[(o['fault_id'], o['suite_id']) for o in outcome if not o['valid']],
               healthy={s: {k: v for k, v in healthy[s].items() if k not in ('healthy_pass_ids', 'titles')} for s in SUITES},
               exec_time_ratio_framework_over_baseline_median_reporter=healthy[a.framework]['reporter_ms']['median'] / healthy[a.baseline]['reporter_ms']['median'])
json.dump(summary, open(os.path.join(OUTD, 'summary.json'), 'w'), indent=2)
json.dump({s: {k: v for k, v in healthy[s].items() if k not in ('healthy_pass_ids',)} for s in SUITES}, open(os.path.join(OUTD, 'healthy_summary.json'), 'w'), indent=2)
print(json.dumps({k: summary[k] for k in ['faults_total', 'eligible_evaluated', 'detected', 'detection_rate_pct', 'paired', 'difference_pp', 'newcombe95_pp', 'mcnemar_midp_two_sided', 'unconfirmed_failure_rows', 'invalid_runs']}, indent=1))
for s in SUITES: print(s, {k: healthy[s][k] for k in ['tests', 'flaky_tests', 'coverage_pct', 'all_valid_and_passing', 'consistent_test_ids', 'skipped_or_retried']}, 'median reporter ms', healthy[s]['reporter_ms']['median'], 'wall', healthy[s]['wall_ms']['median'])
