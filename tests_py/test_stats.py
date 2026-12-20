"""Calculation fixtures. These are NOT experimental output: they test the formulas against known values."""
import math, sys, unittest, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from analysis.stats import wilson, mcnemar_midp, newcombe_paired

class StatsFixtures(unittest.TestCase):
    def test_midp_historical_counts(self):          # b = 9, c = 1 (historical paired counts reported in the draft)
        self.assertAlmostEqual(mcnemar_midp(9, 1), 0.01171875, places=10)
    def test_midp_matches_scipy(self):
        from scipy.stats import binom
        for b, c in [(9, 1), (5, 5), (0, 4), (7, 2), (12, 3)]:
            n, k = b + c, min(b, c)
            ref = min(1.0, 2 * (binom.cdf(k - 1, n, .5) + 0.5 * binom.pmf(k, n, .5))) if k > 0 else min(1.0, 2 * 0.5 * binom.pmf(0, n, .5))
            self.assertAlmostEqual(mcnemar_midp(b, c), ref, places=10)
    def test_midp_no_discordance(self): self.assertEqual(mcnemar_midp(0, 0), 1.0)
    def test_midp_symmetric(self): self.assertEqual(mcnemar_midp(2, 7), mcnemar_midp(7, 2))
    def test_midp_capped(self): self.assertEqual(mcnemar_midp(3, 3), 1.0)
    def test_wilson_historical(self):
        lo, hi = wilson(29, 30); self.assertAlmostEqual(lo * 100, 83.33, delta=0.05); self.assertAlmostEqual(hi * 100, 99.41, delta=0.05)
        lo, hi = wilson(21, 30); self.assertAlmostEqual(lo * 100, 52.12, delta=0.05); self.assertAlmostEqual(hi * 100, 83.34, delta=0.05)
    def test_wilson_zero_denominator(self): self.assertTrue(math.isnan(wilson(0, 0)[0]))
    def test_newcombe_statsmodels_published_example(self):
        # statsmodels documentation example for Newcombe's method 10: table [[10,5],[2,20]] -> (-0.0643926050711..., 0.2211160178958...)
        d, lo, hi = newcombe_paired(10, 5, 2, 20)
        self.assertAlmostEqual(lo, -0.0643926050711, places=9); self.assertAlmostEqual(hi, 0.2211160178958, places=9)
    def test_newcombe_historical_counts(self):
        d, lo, hi = newcombe_paired(20, 9, 1, 0)       # historical paired counts; reported 6.7 to 45.1 percentage points
        self.assertAlmostEqual(d * 100, 26.6667, places=3); self.assertAlmostEqual(lo * 100, 6.69, delta=0.05); self.assertAlmostEqual(hi * 100, 45.08, delta=0.05)
    def test_newcombe_no_difference(self):
        d, lo, hi = newcombe_paired(10, 0, 0, 20); self.assertEqual(d, 0.0); self.assertLess(lo, 0); self.assertGreater(hi, 0)
    def test_newcombe_zero_total(self): self.assertTrue(math.isnan(newcombe_paired(0, 0, 0, 0)[0]))

if __name__ == '__main__': unittest.main(verbosity=2)


class StatsEdgeCases(unittest.TestCase):
    """Draft 3: edge cases (calculation checks, not experimental output)."""
    def test_all_detected_by_both(self):
        d, lo, hi = newcombe_paired(30, 0, 0, 0); self.assertEqual(d, 0.0); self.assertAlmostEqual(lo, -0.1135, places=3); self.assertAlmostEqual(hi, 0.1135, places=3); self.assertEqual(mcnemar_midp(0, 0), 1.0)
    def test_neither_detected(self):
        d, lo, hi = newcombe_paired(0, 0, 0, 30); self.assertEqual(d, 0.0); self.assertLessEqual(lo, 0.0); self.assertGreaterEqual(hi, 0.0)
    def test_small_sample(self):
        d, lo, hi = newcombe_paired(0, 1, 0, 0); self.assertEqual(d, 1.0)
        # with N = 1 method 10 legitimately gives a lower bound below zero although the observed difference is +1 (wide interval)
        self.assertTrue(-1 <= lo <= d <= hi <= 1 + 1e-12)
        self.assertAlmostEqual(mcnemar_midp(1, 0), 0.5, places=12)   # 2 * (0 + 0.5 * P(X=0)) with n = 1
    def test_symmetry_of_the_interval(self):
        a = newcombe_paired(20, 9, 1, 0); b = newcombe_paired(20, 1, 9, 0)
        self.assertAlmostEqual(a[0], -b[0], places=12); self.assertAlmostEqual(a[1], -b[2], places=12); self.assertAlmostEqual(a[2], -b[1], places=12)
    def test_midp_matches_definition_for_many_counts(self):
        from scipy.stats import binom
        for b in range(0, 12):
            for c in range(0, 12):
                n, k = b + c, min(b, c)
                if n == 0: self.assertEqual(mcnemar_midp(b, c), 1.0); continue
                ref = min(1.0, 2 * (binom.cdf(k - 1, n, .5) + 0.5 * binom.pmf(k, n, .5)) if k > 0 else 2 * 0.5 * binom.pmf(0, n, .5))
                self.assertAlmostEqual(mcnemar_midp(b, c), ref, places=12)
    def test_wilson_bounds_and_degenerate_proportions(self):
        for k, n in [(0, 30), (30, 30), (1, 1), (0, 1)]:
            lo, hi = wilson(k, n); eps = 1e-12; self.assertTrue(-eps <= lo <= k / n + eps and k / n - eps <= hi <= 1 + eps)
    def test_zero_denominator_is_not_a_number(self):
        import math; self.assertTrue(all(math.isnan(x) for x in newcombe_paired(0, 0, 0, 0))); self.assertTrue(math.isnan(wilson(0, 0)[0]))
