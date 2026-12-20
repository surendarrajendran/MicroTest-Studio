# MicroTest Studio — local prototype

An additive testing workbench for the existing ShopMesh / Framework v3 thesis project. The original framework, baseline suites, benchmark and experiment scripts are retained unchanged from source commit `2fe39c0f64c410fe63159cd088bb0791a6fb1e6b`. The new code lives in `studio/`; dependencies are recorded in `package-lock.json`. The frontend deliberately uses vanilla JavaScript/CSS and a Node HTTP server rather than React/Express to keep installation and reproduction simple. No fake run results are generated.

## Windows quick start

Extract the ZIP into a **new folder**, not `C:\thesis\repo`. Open that folder in VS Code. In PowerShell, with Node.js 24 installed:

```powershell
npm ci --ignore-scripts --no-audit --no-fund
npm run studio:test
npm run studio
```

Open http://127.0.0.1:8787 in Edge/Chrome. No browser binaries are required for API testing; only the browser used to view the dashboard is needed. Stop with Ctrl+C **after** active jobs complete. ShopMesh uses ports 4001–4003, 4101–4102 and 8474; stop other ShopMesh instances first. Do not start `npm run system` separately. The app binds to loopback by default and assumes a single trusted local operator. Do not expose it to the public internet.

### Five-minute demonstration

1. Overview: run the original complete 50-test suite. Verify the report and full healthy gate.
2. API generator: run original plan (37 cases) and revised plan (43 cases). Upload `openapi/catalog.json` to preview 15 generated cases.
3. Change impact: inspect the comparison of original vs supplied revised specifications; twelve operation records are classified (six modified, three added, three removed). The plan delta distinguishes added/removed/updated/unchanged cases. Manual business and consumer contracts require review.
4. Choose changed service Order, run impacted tests (25). Catalog yields 40, Customer 35. This selection runs the original suite; it is not replaying the revised app. The revised generated API plan uses the supplied five changes C1–C5.
5. Fault laboratory: select F2-07, execute all 50 tests; the business assertion catches the wrong total. Return to Overview and run healthy to show recovery.
6. Run history: inspect the raw assertion details, and locate `studio-results/<run-id>/playwright.json`.

### Independent REST API import

`npm run studio:external` starts JSON Server 0.17.4 with a temporary inventory fixture, loads `studio/examples/inventory.json`, runs four actual Playwright API scenarios and cleans up. This is a second REST implementation, not a second microservices architecture. For your own **authorized, disposable non-production** target, set `STUDIO_ALLOWED_TARGETS` before starting Studio, for example `$env:STUDIO_ALLOWED_TARGETS = 'http://127.0.0.1:8080'`. Upload JSON, enter that exact URL, and confirm permission. Tests can create records; do not use production or accounts containing real data. Network redirects are disabled. The target is operator-allowlisted; this is not multi-tenant isolation or comprehensive SSRF protection.

## Reproduction and evidence

```powershell
npm run studio:test
npm run studio:external
npm run studio:evaluate
npm run studio:control
```

The matched evaluation is 15 ordered scenarios, 3 healthy and 12 seeded faults, each run full/selected in alternating order on a fresh instance. `studio-results/evaluation.json` is the latest evaluation index. It is overwritten by a rerun; archive first. Other run-specific raw JSON reports are retained. The separate `out-of-scope.json` control shows an unrelated catalog defect can survive an order-only run. Do not interpret selected success as release approval. A complete healthy run is required. The report timing is Playwright child wall duration, excluding startSystem and cleanup. The historical Windows E3 evidence is a separate experiment, not pooled with this environment. The full run failure is an observation, not the original attribution/isolation replay detection criterion. The matched subset uses known release-change context and cannot establish general defect retention.

## Scope and implementation

- Supported OpenAPI 3.1 JSON subset: local acyclic `$ref`; GET/POST; explicit numeric response codes; JSON body and response schemas; one integer `{id}` path parameter; basic types, bounds, enum, pattern and examples. Ajv validates generated request samples and response schemas. A missing valid sample or unsupported schema/operation causes an explicit error. No YAML, complex compositions, authentication, asynchronous messaging, general state exploration or arbitrary mutation inference. Negative test generation uses documented 400 responses and verified invalid bodies; no generic business-rule generation.
- Change comparison uses normalized resolved operation signatures. Removal is classified as breaking; other changed contracts are potentially breaking and require review, not a complete compatibility proof. Renamed paths appear as removal/addition. Scenario deltas are stable IDs and payload/expectation comparisons, not source-line changes.
- Impact selection uses conservative reverse dependency closure (Order → Catalog and Customer) and title matching for the known frozen v3 suite; all six contract tests selected when Order is impacted. No code instrumentation, dynamic dependency discovery or generic changed-code-to-test mapping.
- Full suite count 50 and selected counts are checked; invalid/missing reporting is marked INVALID. Imported/API-only and selected runs are partial even if all pass. Fault runs use distinct labels, cannot approve releases. Local reports are JSON on disk, not a database. The same-origin JSON controls and single-job queue are intended for a trusted local user.
- GitHub Actions workflow `studio-ci.yml` and Dockerfile are provided but hosted CI and Docker execution are not claimed. Optional local container build (not verified here): `docker build -f studio/Dockerfile -t microtest-studio .` then `docker run --rm -p 127.0.0.1:8787:8787 microtest-studio`. Persist reports with a volume at `/app/studio-results` if needed. No public cloud deployment.
- Evidence was generated in the ChatGPT execution environment using Node 24.24.0, Playwright 1.66.0 and Ajv 8.20.0 with AI assistance, not by the student on their PC. The student should independently reproduce and understand it before university submission.

## Final package additions (20 December 2026)

Windows launchers `START-MICROTEST.cmd` and `VALIDATE-MICROTEST.cmd` run from their own project directory. Keep only one validation/run job active at a time; stop the validation script before starting dashboard jobs. `npm run studio:release` exits 0 only for the full valid 50-test healthy run and nonzero otherwise. `npm run studio:release-validation` exercises healthy → controlled F2-07 defect → healthy recovery, requiring exit codes 0 → 1 → 0 and matching reports. `npm run studio:external-evolution` starts fresh JSON Server fixtures for v1, stale-spec-vs-v2, and updated-spec-vs-v2; the project-authored fixture renames `available` to `inStock`. It verifies that stale response expectations fail and regenerated tests pass. It does not imply complete automated migration or external microservices validation. Every validation script writes JSON evidence to `studio-results/`; `STUDIO_RESULTS_DIR` can isolate a separate evidence directory. The updated CI workflow includes these controls but hosted execution is unverified. Historical reports are provided separately from the clean code folder so that a new dashboard starts empty. Before uploading source to GitHub, review ownership/license and keep your repository private unless permission to publish has been established. Do not upload student experiment evidence or personal documents with the source.

## Research Workbench extension

The Research experiments page executes seven studies and stores per-experiment JSON ledgers and raw Playwright reports locally. The paired campaign supports 30 original cases, 20 supplementary mutations, or all 50 with separate original/expanded healthy controls. The 20 additions are active only in the expanded service variant; mutation activation is recorded separately from assertion failures. Both baseline and Framework v3 are frozen for this comparison. The supplementary campaign is not the audited E3 replay methodology: any valid assertion failure is an observation, while non-assertion, incomplete and retried runs are excluded. Integrity follow-up is separate, post-hoc and never merged into the frozen comparison. This extension does not alter original benchmark code or baseline/Framework v3 suites.

CLI alternative, if needed (stop dashboard first; only one runner at a time):

```
npm run studio:research -- campaign all
npm run studio:research -- regression
npm run studio:research -- maintenance
npm run studio:research -- external
npm run studio:research -- release
npm run studio:research -- layers
npm run studio:research -- integrity
```

The extended release-safety argument is limited to the tested cases; the release gate still refers to the original full 50-case suite. The follow-up integrity checks are explicit business assertions, not automatically inferred from OpenAPI. API evolution is a technical test-generation study, not a second human maintenance experiment. See the included Windows evidence guide.
