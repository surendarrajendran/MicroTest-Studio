# Human recording sheet (fill in ONLY real observations; blank = not yet done)

| Field | Framework (v3) | Baseline B |
|---|---|---|
| Suite / version and commit | | |
| Participant pseudonym / prior task exposure | | |
| Execution order (1st or 2nd) and date | | |
| Start timestamp (UTC, from timer_log.json) | | |
| End timestamp (UTC, from timer_log.json) | | |
| Paused / waiting time and the reason of each pause | | |
| Active engineering time (seconds, from the stopwatch tool) | | |
| Final test count and requirement count (56 expected) | | |
| Pass/fail report path (`verification_report.json`) | | |
| Changed authored files and lines (`git diff --stat`) | | |
| AI or other assistance, interruptions, deviations | | |

MER = 100 x (B - A) / B with B = baseline seconds and A = framework seconds. Compute with `npm run maintenance:mer -- maintenance/timing_results.csv` in the main repository.
