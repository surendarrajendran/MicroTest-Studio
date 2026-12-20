import { test, expect } from '@playwright/test';
import { withMockProvider, loadContract } from '../../framework_v3/contract';
import { DependencyClient } from '../../framework_v3/consumer-client';
import { orderToCatalog, orderToCustomer } from '../../framework_v3/contracts';
test('[contract] consumer :: dependency client against catalog mock', async () => {
  await withMockProvider(orderToCatalog, async (url) => { const c = new DependencyClient(url, 'unitPrice'); expect(await c.getProduct('/products/1')).toEqual({ id: 1, price: 49.9 }); expect(await c.getProduct('/products/999999')).toBeNull(); });
  expect(loadContract(orderToCatalog).provider).toBe('catalog');   // the prepared contract file belongs to these expectations
});
test('[contract] consumer :: dependency client against customer mock', async () => {
  await withMockProvider(orderToCustomer, async (url) => { const c = new DependencyClient(url); expect(await c.getCustomer('/clients/1')).toEqual({ id: 1 }); expect(await c.getCustomer('/clients/999999')).toBeNull(); });
  expect(loadContract(orderToCustomer).provider).toBe('customer');
});
