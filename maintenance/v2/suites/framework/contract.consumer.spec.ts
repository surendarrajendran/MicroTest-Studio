import { test, expect } from '@playwright/test';
import { withMockProvider, writeContract } from '../../framework/contract';
import { DependencyClient } from '../../framework/consumer-client';
import { orderToCatalog, orderToCustomer } from '../../framework/contracts';

test('[contract] consumer logic works against the mock catalog provider and records the contract', async () => {
  await withMockProvider(orderToCatalog, async (url) => {
    const c = new DependencyClient(url, 'unitPrice');
    expect(await c.getProduct('/products/1')).toEqual({ id: 1, price: 49.9 });
    expect(await c.getProduct('/products/999999')).toBeNull();
  });
  writeContract(orderToCatalog);
});
test('[contract] consumer logic works against the mock customer provider and records the contract', async () => {
  await withMockProvider(orderToCustomer, async (url) => {
    const c = new DependencyClient(url);
    expect(await c.getCustomer('/clients/1')).toEqual({ id: 1 });
    expect(await c.getCustomer('/clients/999999')).toBeNull();
  });
  writeContract(orderToCustomer);
});
