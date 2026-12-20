"""End-to-end checks of analysis/analyze_audited.py on a SYNTHETIC result tree (a calculation fixture, not experimental output):
an invalid run, a crashed suite or a missing report can never be counted as a detection, and invalid pairs leave the denominator."""
import json, os, subprocess, sys, tempfile, unittest, csv
ROOT = os.path.join(os.path.dirname(__file__), '..')
def t(i, title, status='passed', cls=None, err=''): return dict(id=i, file='x.spec.ts', line=1, title=title, status=status, expectedStatus='expected', retries=0, durationMs=5, error=err, failureClass=cls)
def run_rec(tests, invalid=False, hits=None, replays=None): return dict(attempt=1, startedAt='', endedAt='', wallMs=1000, readyMs=200, exitCode=0 if not invalid else 3, invalid=invalid, timedOut=False, reporterDurationMs=900, hits=hits or ['catalog GET /products'], summary=dict(total=len(tests)), tests=tests, replays=replays or [], contracts_manifest_sha256=None)
HEALTHY = [t('a', '[api] catalog GET /products :: success 200 conforms to schema'), t('b', '[api] catalog POST /products :: price = -1')]
FAIL_B = t('b', '[api] catalog POST /products :: price = -1', 'failed', 'assertion', 'Error: expect(received).toBe(expected)\nExpected: 400\nReceived: 201')
class Pipeline(unittest.TestCase):
    def build(self, fault_suites):
        d = tempfile.mkdtemp(); exp = os.path.join(d, 'EX'); os.makedirs(exp + '/healthy'); os.makedirs(exp + '/faults')
        for s in ('fw', 'bl'):
            for r in (1, 2, 3): json.dump(dict(kind='healthy', repetition=r, suite_id=s, **run_rec(list(HEALTHY))), open(f'{exp}/healthy/r{r:02d}-{s}.json', 'w'))
        json.dump(dict(fault_id='F3-01', category='F3', suites=fault_suites), open(exp + '/faults/F3-01.json', 'w')); return d
    def analyse(self, d):
        r = subprocess.run([sys.executable, os.path.join(ROOT, 'analysis/analyze_audited.py'), '--exp', 'EX', '--framework', 'fw', '--baseline', 'bl', '--results-root', d, '--no-charts', '--specs', 'openapi'], capture_output=True, text=True, cwd=ROOT)
        self.assertEqual(r.returncode, 0, r.stderr); return json.load(open(os.path.join(d, 'EX/analysis/summary.json')))
    def test_detection_requires_assertion_replay_and_probe(self):
        s = self.analyse(self.build({'fw': run_rec([HEALTHY[0], FAIL_B], replays=[dict(test_id='b', title=FAIL_B['title'], replay_tests_run=1, replay_status='failed', replay_class='assertion', replay_error='')]), 'bl': run_rec(list(HEALTHY))}))
        self.assertEqual((s['detected']['fw'], s['detected']['bl'], s['paired']['framework_only']), (1, 0, 1))
    def test_invalid_run_is_never_a_detection_and_leaves_the_denominator(self):
        s = self.analyse(self.build({'fw': run_rec([HEALTHY[0], FAIL_B], invalid=True), 'bl': run_rec(list(HEALTHY))}))
        self.assertEqual(s['eligible_evaluated'], 0); self.assertEqual(s['detected']['fw'], 0); self.assertIn(['F3-01', 'fw'], [list(x) for x in s['invalid_runs']])
    def test_failure_without_isolation_replay_is_not_confirmed(self):
        s = self.analyse(self.build({'fw': run_rec([HEALTHY[0], FAIL_B]), 'bl': run_rec(list(HEALTHY))}))
        self.assertEqual(s['detected']['fw'], 0); self.assertEqual(s['unconfirmed_failure_rows'], 1)
    def test_infrastructure_failure_is_not_a_detection(self):
        infra = t('b', HEALTHY[1]['title'], 'failed', 'infrastructure_or_timeout', 'apiRequestContext.post: connect ECONNREFUSED 127.0.0.1:4001')
        s = self.analyse(self.build({'fw': run_rec([HEALTHY[0], infra], replays=[dict(test_id='b', title=infra['title'], replay_tests_run=1, replay_status='failed', replay_class='infrastructure_or_timeout', replay_error='')]), 'bl': run_rec(list(HEALTHY))}))
        self.assertEqual(s['detected']['fw'], 0)
    def test_wrong_test_count_makes_the_run_invalid(self):
        s = self.analyse(self.build({'fw': run_rec([FAIL_B]), 'bl': run_rec(list(HEALTHY))}))   # one test instead of two
        self.assertEqual(s['eligible_evaluated'], 0)
if __name__ == '__main__': unittest.main()
