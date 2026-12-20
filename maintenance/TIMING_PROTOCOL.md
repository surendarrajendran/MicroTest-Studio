# Protocol: measuring active maintenance time (primary metric of H2)

H2 is defined as the reduction of **active test-update time** after the predefined API changes C1-C5. Changed lines/files are only secondary indicators.
No human timing has been measured so far; this protocol is for the student (or any other human participant) to execute. Nothing may be filled in by an AI.

## Rules
1. Use clean copies of the suites: `git stash` / a fresh unzip. One folder per suite. Do not look at `maintenance/v2*` before the timed task (they contain the solution).
2. Start the changed system: `CHANGES=C1,C2,C3,C4,C5 npm run system` (PowerShell: `$env:CHANGES='C1,C2,C3,C4,C5'; npm run system`).
3. Run the suite once to see the failures (not timed). Record the number of failing tests.
4. Start the stopwatch. Edit only the allowed test assets (see below). Run the suite as often as you need. Stop the stopwatch when ALL tests pass and the requirement coverage is preserved (matched pair: every scenario of requirements_matrix.csv is still covered, including cases for the NEW fields sku and currency).
5. Active time = time with the editor/terminal in use for this task. Pause for breaks, waiting for the system start, and unrelated interruptions; record the pauses.
6. Do one suite per session. Alternate the order between participants/sessions and write the order down. Note that you already know the solution (learning effect) - this favours whatever is done second.
7. Keep the diff (`git diff > diff_<suite>.patch`) and the final terminal output of the passing run.
8. Framework v2 only: if provider-verification tests report "Test not found in the worker process", delete `pacts_v2/` (stale contract files) and run again - this is part of the task; note it in the comments.

## Allowed assets
- Framework v2: `openapi/*.json`, `framework_v2/contracts.ts`, `framework_v2/overrides.ts`, `framework_v2/topology.json`, `suites/framework_v2/contract.consumer.spec.ts`
- Baseline B: `suites/baselineB/*.spec.ts`
- (Historical pair) Baseline A: `suites/baseline/*.spec.ts`; Framework v1: `openapi/*.json`, `framework/contracts.ts`, `framework/overrides.ts`, `framework/topology.json`, `suites/framework/contract.consumer.spec.ts`
Not allowed: the benchmark (`benchmark/`), the requirement matrix, the fault catalogue, the analysis scripts.

## Calculation
MER = 100 x (B - A) / B, with B = active minutes of the baseline and A = active minutes of the framework (same unit). If B = 0 the percentage is undefined. One bundled task is one observation: report descriptively, no significance test.
