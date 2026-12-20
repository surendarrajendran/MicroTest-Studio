#!/usr/bin/env python3
"""Charts generated only from the raw/derived datasets in results_audited/ (no typed-in numbers)."""
import csv, glob, json, os, collections
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt, numpy as np
R = os.path.join(os.path.dirname(__file__), '..', 'results_audited'); OUT = os.path.join(R, 'charts_draft3'); os.makedirs(OUT, exist_ok=True)   # Draft 3 charts: the Draft 2 charts in results_audited/charts are left untouched
plt.rcParams.update({'font.family': 'Liberation Serif', 'font.size': 10, 'axes.spines.top': False, 'axes.spines.right': False})
E1, E2, E3 = [json.load(open(f'{R}/{e}/analysis/summary.json')) for e in ('E1', 'E2', 'E3')]
SUITES = {'E1': ('framework', 'baseline', 'Framework v1', 'Baseline A'), 'E2': ('framework_v2', 'baselineB', 'Framework v2', 'Baseline B'), 'E3': ('framework_v3', 'baselineB', 'Framework v3', 'Baseline B')}
COL = {'fw': '#2f6f4f', 'bl': '#9db7d5'}
def save(fig, name): fig.savefig(f'{OUT}/{name}.png', dpi=300, bbox_inches='tight'); fig.savefig(f'{OUT}/{name}.svg', bbox_inches='tight'); plt.close(fig)
# 1 detection counts by category
fig, axs = plt.subplots(1, 3, figsize=(11, 3.4), sharey=True)
for ax, (e, S) in zip(axs, ((E1, SUITES['E1']), (E2, SUITES['E2']), (E3, SUITES['E3']))):
    cats = sorted(S_ := e['by_category']); x = np.arange(len(cats)); w = .38
    f = [e['by_category'][c][S[0]] for c in cats]; b = [e['by_category'][c][S[1]] for c in cats]; n = [e['by_category'][c]['n'] for c in cats]
    r1 = ax.bar(x - w / 2, f, w, label=S[2], color=COL['fw'], edgecolor='k', lw=.6); r2 = ax.bar(x + w / 2, b, w, label=S[3], color=COL['bl'], edgecolor='k', lw=.6)
    for rr, v, nn in list(zip(r1, f, n)) + list(zip(r2, b, n)): ax.text(rr.get_x() + rr.get_width() / 2, v + .15, f'{v}/{nn}', ha='center', fontsize=8)
    ax.set_xticks(x); ax.set_xticklabels(cats); ax.set_title(f"{e['experiment_id']}: {S[2]} vs {S[3]} (N = {e['eligible_evaluated']})", fontsize=10); ax.legend(frameon=False, fontsize=8, loc='upper right')
axs[0].set_ylabel('Seeded faults detected (count)'); axs[0].set_ylim(0, 10); save(fig, 'fig_detection_by_category')
# 2 paired comparison
fig, ax = plt.subplots(figsize=(8, 3.2)); labs = []
for i, (e, S) in enumerate(((E1, SUITES['E1']), (E2, SUITES['E2']), (E3, SUITES['E3']))):
    p = e['paired']; left = 0
    for key, name, c in (('both', 'detected by both', '#4c8c6b'), ('framework_only', f'only {S[2]}', '#2f6f4f'), ('baseline_only', f'only {S[3]}', '#c9a227'), ('neither', 'neither', '#bbbbbb')):
        if p[key]: ax.barh(i, p[key], left=left, color=c, edgecolor='k', lw=.6, label=name if i == 0 or key in ('baseline_only',) else None); ax.text(left + p[key] / 2, i, str(p[key]), ha='center', va='center', color='w' if key != 'neither' else 'k', fontsize=9); left += p[key]
    labs.append(f"{e['experiment_id']}\n{S[2]} vs {S[3]}")
ax.set_yticks([0, 1, 2]); ax.set_yticklabels(labs); ax.set_xlabel('Faults (paired by fault ID)'); ax.invert_yaxis(); ax.legend(frameon=False, fontsize=8, ncol=2, loc='lower right', bbox_to_anchor=(1, -.62)); save(fig, 'fig_paired_comparison')
# 3 execution time (10 healthy repetitions each)
fig, axs = plt.subplots(1, 2, figsize=(11, 3.4)); names = []; reporter = []; wall = []
for e, S in ((E1, SUITES['E1']), (E2, SUITES['E2']), (E3, SUITES['E3'])):
    for s, lab in ((S[0], S[2]), (S[1], S[3])): names.append(lab + '\n(' + e['experiment_id'] + ')'); reporter.append(e['healthy'][s]['reporter_ms']['values']); wall.append(e['healthy'][s]['wall_ms']['values'])
for ax, data, ttl in ((axs[0], reporter, 'Playwright-reported run duration'), (axs[1], wall, 'Process wall time (start to exit)')):
    bp = ax.boxplot([np.array(d) / 1000 for d in data], tick_labels=names, patch_artist=True, widths=.5)
    for patch, c in zip(bp['boxes'], [COL['fw'], COL['bl']] * 3): patch.set_facecolor(c)
    for i, d in enumerate(data, 1): ax.scatter(np.full(len(d), i) + np.linspace(-.12, .12, len(d)), np.array(d) / 1000, s=8, color='k', zorder=3)
    ax.set_title(ttl, fontsize=10); ax.set_ylabel('seconds'); ax.tick_params(axis='x', labelsize=7)
save(fig, 'fig_execution_time')
# 4 layer combinations of detected faults
fig, axs = plt.subplots(1, 3, figsize=(11, 3.2), sharey=True)
for ax, (e, S, exp) in zip(axs, ((E1, SUITES['E1'], 'E1'), (E2, SUITES['E2'], 'E2'), (E3, SUITES['E3'], 'E3'))):
    rows = [r for r in csv.DictReader(open(f'{R}/{exp}/analysis/fault_outcomes.csv')) if r['suite_id'] == S[0] and r['detected'] == 'True']
    c = collections.Counter(r['layers'] or 'none' for r in rows); keys = sorted(c, key=lambda k: -c[k])
    ax.bar(range(len(keys)), [c[k] for k in keys], color=COL['fw'], edgecolor='k', lw=.6)
    for i, k in enumerate(keys): ax.text(i, c[k] + .3, c[k], ha='center', fontsize=8)
    ax.set_xticks(range(len(keys))); ax.set_xticklabels([k.replace('+', '\n+') for k in keys], fontsize=6.5); ax.set_title(f'{exp}: {S[2]} (layers confirming detection)', fontsize=8)
axs[0].set_ylabel('Faults detected (count)'); save(fig, 'fig_layer_overlap')
# 5 maintenance indicators
M = json.load(open(f'{R}/maintenance_diff.json')); B = {**json.load(open(f'{R}/maintenance_before.json')), **json.load(open(f'{R}/maintenance_before_v3.json'))}; A = {**json.load(open(f'{R}/maintenance_after_v1.json')), **json.load(open(f'{R}/maintenance_after_matched.json'))}
order = [('framework_v1', 'framework', 'Framework v1'), ('baseline_A', 'baseline', 'Baseline A'), ('framework_v2', 'framework_v2', 'Framework v2'), ('framework_v3', 'framework_v3', 'Framework v3'), ('baseline_B', 'baselineB', 'Baseline B')]
fig, axs = plt.subplots(1, 3, figsize=(11, 3.2))
axs[0].bar(range(5), [B[s]['failed'] + B[s]['skipped'] for _, s, _ in order], color=[COL['fw'], COL['bl'], COL['fw'], COL['fw'], COL['bl']], edgecolor='k', lw=.6); axs[0].set_title('Tests not passing before adaptation', fontsize=9)
axs[1].bar(range(5), [M[k]['lines_changed'] for k, _, _ in order], color=[COL['fw'], COL['bl'], COL['fw'], COL['fw'], COL['bl']], edgecolor='k', lw=.6); axs[1].set_title('Lines changed (added + removed)', fontsize=9)
axs[2].bar(range(5), [M[k]['files_changed'] for k, _, _ in order], color=[COL['fw'], COL['bl'], COL['fw'], COL['fw'], COL['bl']], edgecolor='k', lw=.6); axs[2].set_title('Files changed', fontsize=9)
for ax, vals in zip(axs, ([B[s]['failed'] + B[s]['skipped'] for _, s, _ in order], [M[k]['lines_changed'] for k, _, _ in order], [M[k]['files_changed'] for k, _, _ in order])):
    ax.set_xticks(range(5)); ax.set_xticklabels([l.replace(' ', '\n') for _, _, l in order], fontsize=6.5)
    for i, v in enumerate(vals): ax.text(i, v + max(vals) * .02, v, ha='center', fontsize=8)
save(fig, 'fig_maintenance_indicators'); print('charts written:', sorted(os.listdir(OUT)))
