import { defineConfig } from '@playwright/test';
// SUITE=framework | baseline selects the test directory; PW_JSON sets the result file.
const suite = process.env.SUITE ?? 'framework';
export default defineConfig({
  testDir: `./suites/${suite}`,
  // Draft 3: the contract preparation phase of framework v3 runs once before any test (additive; other suites are unaffected).
  globalSetup: suite === 'framework_v3' ? './framework_v3/global-setup.ts' : undefined,
  workers: 1, retries: 0, timeout: 15000, fullyParallel: false,
  reporter: [['json', { outputFile: process.env.PW_JSON ?? `results/last-${suite}.json` }]],
});
