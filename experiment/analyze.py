#!/usr/bin/env python3
"""Computes the metrics defined in the paper from results/runs/*.json."""
import json, glob, math, statistics, csv, os, re
R = os.path.join(os.path.dirname(__file__), '..', 'results')
runs = {os.path.basename(f)[:-5]: json.load(open(f)) for f in glob.glob(R + '/runs/*.json')}
ff = runs.pop('fault-free')
faults = [runs[k] for k in sorted(runs)]
N = len(faults)

def wilson(k, n, z=1.959964):
    if n == 0: return (0, 0)
    p = k / n; d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d; h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return (max(0, c - h), min(1, c + h))

def mcnemar_midp(b, c):
    n = b + c
    if n == 0: return 1.0
    k = min(b, c); pmf = lambda i: math.comb(n, i) * 0.5 ** n
    return min(1.0, 2 * (sum(pmf(i) for i in range(k)) + 0.5 * pmf(k)))

def newcombe_paired(n11, n10, n01, n00):
    N_ = n11 + n10 + n01 + n00
    p1, p2 = (n11 + n10) / N_, (n11 + n01) / N_
    l1, u1 = wilson(n11 + n10, N_); l2, u2 = wilson(n11 + n01, N_)
    A = (n11 + n10) * (n01 + n00) * (n11 + n01) * (n10 + n00); C = n11 * n00 - n10 * n01
    phi = 0 if A == 0 else ((C - N_ / 2) / math.sqrt(A) if C > N_ / 2 else (0 if C >= 0 else C / math.sqrt(A)))
    D = p1 - p2
    lo = D - math.sqrt(max(0, (p1 - l1) ** 2 + (u2 - p2) ** 2 - 2 * phi * (p1 - l1) * (u2 - p2)))
    hi = D + math.sqrt(max(0, (u1 - p1) ** 2 + (p2 - l2) ** 2 - 2 * phi * (u1 - p1) * (p2 - l2)))
    return D, lo, hi

layer = lambda t: re.match(r'\[(\w+)\]', t).group(1)
rows = []
for f in faults:
    fw, bl = f['suites']['framework'], f['suites']['baseline']
    rows.append(dict(id=f['id'], cat=f['cat'], desc=f['desc'], framework=fw['detected'], baseline=bl['detected'],
                     fw_layers='+'.join(sorted({layer(t) for t in fw['failed']})), bl_layers='+'.join(sorted({layer(t) for t in bl['failed']})),
                     fw_failed=len(fw['failed']), bl_failed=len(bl['failed']),
                     unattributed=fw['failedButNotAttributable'] or bl['failedButNotAttributable']))
n11 = sum(r['framework'] and r['baseline'] for r in rows); n10 = sum(r['framework'] and not r['baseline'] for r in rows)
n01 = sum((not r['framework']) and r['baseline'] for r in rows); n00 = sum((not r['framework']) and (not r['baseline']) for r in rows)
dfw, dbl = n11 + n10, n11 + n01
D, lo, hi = newcombe_paired(n11, n10, n01, n00)

# fault-free validity, flakiness, timing, coverage
S = {}
for s in ['framework', 'baseline']:
    reps = ff['suites'][s]['reps']
    titles = list(reps[0]['outcomes'])
    flaky = [t for t in titles if len({r['outcomes'][t] for r in reps}) > 1]
    dur = [r['durationMs'] for r in reps]; wall = [r['wallMs'] for r in reps]
    S[s] = dict(tests=reps[0]['total'], all_pass_fault_free=all(not r['failed'] for r in reps), reps=len(reps), flaky=len(flaky),
                flakiness_rate=100 * len(flaky) / len(titles), duration_ms=dur, median_ms=statistics.median(dur), wall_median_ms=statistics.median(wall),
                covered=len(ff['suites'][s]['covered']), operations=ff['suites'][s]['operations'], coverage=100 * len(ff['suites'][s]['covered']) / ff['suites'][s]['operations'],
                detected=sum(r[s] for r in rows))
by_cat = {}
for r in rows:
    c = by_cat.setdefault(r['cat'], dict(n=0, framework=0, baseline=0)); c['n'] += 1; c['framework'] += r['framework']; c['baseline'] += r['baseline']
layers = {}
for r in rows:
    for l in (r['fw_layers'].split('+') if r['fw_layers'] else []): layers[l] = layers.get(l, 0) + 1
only = {l: sum(1 for r in rows if r['framework'] and r['fw_layers'] == l) for l in ['api', 'contract', 'resilience']}
summary = dict(N=N, framework_detected=dfw, baseline_detected=dbl, framework_fdr=100 * dfw / N, baseline_fdr=100 * dbl / N,
               framework_fdr_ci=[100 * x for x in wilson(dfw, N)], baseline_fdr_ci=[100 * x for x in wilson(dbl, N)],
               paired=dict(both=n11, framework_only=n10, baseline_only=n01, neither=n00), diff_pp=100 * D, diff_ci=[100 * lo, 100 * hi],
               mcnemar_midp=mcnemar_midp(n10, n01), by_category=by_cat, suites=S, layers_detecting=layers, detected_by_only=only,
               unattributed=[r['id'] for r in rows if r['unattributed']])
json.dump(summary, open(R + '/summary.json', 'w'), indent=2)
with open(R + '/faults.csv', 'w', newline='') as fh:
    w = csv.DictWriter(fh, fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
print(json.dumps(summary, indent=2))
