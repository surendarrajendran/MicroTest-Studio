import { test, expect } from '@playwright/test';
import { readContracts, writeContract, mismatches } from '../../framework/contract';
import { orderToCatalog, orderToCustomer } from '../../framework/contracts';
import { BASE, HDR } from '../../harness/env';

// Contracts are normally written by contract.consumer.spec.ts; on a clean checkout they are created here.
let contracts = readContracts();
if (contracts.length === 0) { contracts = [orderToCatalog, orderToCustomer]; contracts.forEach(writeContract); }

for (const c of contracts) {
  for (const i of c.interactions) {
    test(`[contract] ${c.provider} satisfies ${c.consumer}: ${i.description}`, async ({ request }) => {
      const res = await request.get((BASE as any)[c.provider] + i.request.path, { headers: HDR });
      expect(res.status()).toBe(i.response.status);
      expect(mismatches(await res.json(), i.response.types)).toEqual([]);
    });
  }
}
