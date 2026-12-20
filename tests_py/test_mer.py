import os, sys, unittest
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from analysis.mer import mer, evaluate
row = lambda role, s, done='yes': dict(role=role, active_seconds=s, completed=done)
class Mer(unittest.TestCase):
    def test_formula(self): self.assertAlmostEqual(mer(100, 75), 25.0); self.assertAlmostEqual(mer(60, 90), -50.0)
    def test_zero_baseline_is_undefined(self): self.assertIsNone(mer(0, 10)); self.assertEqual(evaluate([row('framework', 10), row('baseline', 0)])['status'], 'not evaluated')
    def test_exactly_25_percent_meets_the_target_in_the_trial(self): self.assertTrue(evaluate([row('framework', 75), row('baseline', 100)])['numerical_target_25_percent_met_in_this_trial'])
    def test_negative_sign_is_retained(self): r = evaluate([row('framework', 120), row('baseline', 100)]); self.assertLess(r['MER_percent'], 0); self.assertIn('MORE', r['sign'])
    def test_incomplete_task_gives_no_percentage(self): r = evaluate([row('framework', 50, 'no'), row('baseline', 100)]); self.assertEqual(r['status'], 'not evaluated'); self.assertNotIn('MER_percent', r)
    def test_missing_rows_or_values(self): self.assertEqual(evaluate([])['status'], 'not evaluated'); self.assertEqual(evaluate([row('framework', ''), row('baseline', 5)])['status'], 'not evaluated')
    def test_single_observation_is_stated(self): self.assertEqual(evaluate([row('framework', 1), row('baseline', 2)])['observations'], 1)
if __name__ == '__main__': unittest.main()
