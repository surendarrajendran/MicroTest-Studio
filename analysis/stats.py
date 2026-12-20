"""Statistics used in the thesis. Pure functions; no I/O. Verified in tests_py/test_stats.py.
Methods
  * wilson(k, n)            Wilson score interval for one proportion (z = 1.959964).
  * mcnemar_midp(b, c)      two-sided McNemar mid-p test on discordant counts (binomial null p = 0.5):
                            p = min(1, 2 * (P[X < min(b,c)] + 0.5 * P[X = min(b,c)])), X ~ Bin(b + c, 0.5); n = 0 -> p = 1.0 (convention).
  * newcombe_paired(...)    Newcombe's method 10 for the difference of two paired proportions (Newcombe 1998, Stat Med 17:2635-2650),
                            Wilson intervals for the marginals combined with the (continuity-corrected) correlation estimate phi.
"""
import math
Z = 1.959963984540054

def wilson(k, n, z=Z):
    if n <= 0: return (float('nan'), float('nan'))
    p = k / n; d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return (max(0.0, c - h), min(1.0, c + h))

def mcnemar_midp(b, c):
    n = b + c
    if n == 0: return 1.0
    k = min(b, c)
    pmf = lambda i: math.comb(n, i) * 0.5 ** n
    return min(1.0, 2 * (sum(pmf(i) for i in range(k)) + 0.5 * pmf(k)))

def newcombe_paired(n11, n10, n01, n00, z=Z):
    """Difference p1 - p2 with p1 = (n11 + n10)/N, p2 = (n11 + n01)/N. Returns (difference, lower, upper)."""
    N = n11 + n10 + n01 + n00
    if N <= 0: return (float('nan'),) * 3
    p1, p2 = (n11 + n10) / N, (n11 + n01) / N
    l1, u1 = wilson(n11 + n10, N, z); l2, u2 = wilson(n11 + n01, N, z)
    A = (n11 + n10) * (n01 + n00) * (n11 + n01) * (n10 + n00)
    C = n11 * n00 - n10 * n01
    if A == 0: phi = 0.0
    elif C > N / 2: phi = (C - N / 2) / math.sqrt(A)
    elif C >= 0: phi = 0.0
    else: phi = C / math.sqrt(A)
    D = p1 - p2
    lo = D - math.sqrt(max(0.0, (p1 - l1) ** 2 + (u2 - p2) ** 2 - 2 * phi * (p1 - l1) * (u2 - p2)))
    hi = D + math.sqrt(max(0.0, (u1 - p1) ** 2 + (p2 - l2) ** 2 - 2 * phi * (u1 - p1) * (p2 - l2)))
    return (D, lo, hi)
