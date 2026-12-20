import { test, expect } from '@playwright/test';
import { loadContract, mismatches } from '../../framework_v3/contract';
import { allContracts } from '../../framework_v3/contracts';
import { BASE, HDR } from '../../harness/env';
// The test inventory comes from the static expectations (identical in the runner and in the worker); the contract FILE is verified inside the test.
for (const expected of allContracts) for (const i of expected.interactions) {
  test(`[contract] ${expected.provider} ${i.request.method} ${i.request.path} :: consumer expectation "${i.description}"`, async ({ request }) => {
    const contract = loadContract(expected);                                   // missing / malformed / stale files fail explicitly here
    const rec = contract.interactions.find((x) => x.description === i.description)!;
    const res = await request.get((BASE as any)[contract.provider] + rec.request.path, { headers: HDR });
    expect(res.status()).toBe(rec.response.status); expect(mismatches(await res.json(), rec.response.types)).toEqual([]);
  });
}
