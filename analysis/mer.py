#!/usr/bin/env python3
"""MER = 100 * (B - A) / B   (B = active time of the baseline, A = active time of the framework, same unit).
Computed ONLY from a filled timing record; never from line counts, script durations or AI generation time.
Usage: python analysis/mer.py maintenance/timing_results.csv"""
import csv, json, math, sys

def mer(b, a):
    if b is None or a is None or any(isinstance(x, float) and math.isnan(x) for x in (a, b)): return None
    if b <= 0: return None                       # undefined if the baseline time is zero (or not positive)
    return 100.0 * (b - a) / b

def evaluate(rows):
    by = {r['role'].strip().lower(): r for r in rows}
    out = {'status': 'not evaluated', 'reason': None, 'observations': 1, 'note': 'One bundled change set performed once per suite is ONE observation, not five replicates; no significance test is applicable.'}
    for role in ('framework', 'baseline'):
        r = by.get(role)
        if r is None: out['reason'] = f'no row for {role}'; return out
        if (r.get('completed') or '').strip().lower() != 'yes': out['reason'] = f'{role} task not completed; no percentage is computed from a partial task'; return out
        try: float(r['active_seconds'])
        except (TypeError, ValueError): out['reason'] = f'{role}: active_seconds missing'; return out
    A, B = float(by['framework']['active_seconds']), float(by['baseline']['active_seconds'])
    v = mer(B, A)
    if v is None: out['reason'] = 'baseline active time is zero or invalid: MER is undefined'; return out
    out.update(status='evaluated (single observation)', MER_percent=v, framework_seconds=A, baseline_seconds=B, sign='negative: the framework needed MORE time' if v < 0 else 'positive: the framework needed less time',
               numerical_target_25_percent_met_in_this_trial=v >= 25.0, interpretation='Observed in one trial by one participant; not population-level evidence. Order, prior exposure and assistance must be reported with it.')
    return out

if __name__ == '__main__':
    rows = list(csv.DictReader(open(sys.argv[1], encoding='utf8'))) if len(sys.argv) > 1 else []
    print(json.dumps(evaluate(rows), indent=2))
