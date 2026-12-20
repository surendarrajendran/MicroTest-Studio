# Maintenance task ({{SUITE}}) - API changes C1 to C5

You are given a test suite that was written for **version 1** of the ShopMesh API. The API has changed to **version 2**. Your task: update the suite
so that **all tests pass against version 2 and the same requirements are covered** (the file `expected_titles.txt` lists the 56 test titles that the final suite must contain; `npm run verify:task` checks this).

## The five API changes (version 2 of the interface)
| ID | Change |
|---|---|
| C1 | Product field `price` is renamed `unitPrice` (requests and responses of the Catalog service). |
| C2 | Product field `sku` is added: required, non-empty string (POST /products request, product responses). |
| C3 | The Customer service routes `/customers` and `/customers/{id}` are renamed `/clients` and `/clients/{id}`. |
| C4 | Order field `currency` is added: required, one of `EUR`, `USD` (POST /orders request, order responses). |
| C5 | Order field `quantity` is renamed `qty` (requests and responses of the Order service). |
The changed application is started with the variable `CHANGES=C1,C2,C3,C4,C5`. Do not edit anything under `benchmark/`.

## Files you may edit
{{ALLOWED}}
Everything else (benchmark, harness, scripts, this briefing) must stay unchanged. You may read all files.

## Procedure (Windows PowerShell; run in the package folder)
Preparation - **not timed**:
```powershell
npm install
git init; git add -A; git commit -m "start of task"        # lets you count the changed lines afterwards
```
Terminal 1 (keep it open; starting the system is not timed):
```powershell
$env:CHANGES = 'C1,C2,C3,C4,C5'
npm run system
```
Terminal 2:
```powershell
npm run test:task          # first run: you will see the failing tests of the old suite
```
**Start the timer when the first failure report is on your screen:**
```powershell
npm run timer -- start
```
Work on the task. Use `npm run test:task` (system running in terminal 1) as often as you like.
Pause the timer (`npm run timer -- pause "reason"` / `npm run timer -- resume`) ONLY for: restarting the system, breaks, or interruptions unrelated to the task. Waiting for a test run counts as active time.
When you believe you are finished, stop the system in terminal 1 (Ctrl+C) and run the final check (it starts its own fresh system):
```powershell
npm run verify:task
```
**Stop the timer when `verify:task` prints PASS** (`npm run timer -- stop`). If it prints FAIL, continue working (the timer keeps running).
Afterwards:
```powershell
git diff --stat ; git diff > my_changes.patch
```

## Rules
- Work alone, without looking at any solution, and without telling anybody which approach shortens the time.
- Record whether you used any AI assistant or other help (before, during). If you did, the result counts as *AI-assisted human maintenance*, not unaided effort. Recommended: none during the timed task.
- Write down your prior exposure (have you seen the adapted tests, the framework solution, or done this task for the other suite?). Counterbalance: do the two packages on different days and note the order.
- If you cannot complete the task, record that; no percentage will be computed from a partial task.

## What to send back
`timer_log.json`, `verification_report.json`, `my_changes.patch`, the filled `timing_results.csv` and the record sheet (`maintenance/RECORD_SHEET.md`). Do not edit `timer_log.json` by hand.
