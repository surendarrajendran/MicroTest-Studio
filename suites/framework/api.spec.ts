import { registerApiTests } from '../../framework/generator';
import { registerOverrides } from '../../framework/overrides';
for (const [service, file] of [['catalog', 'catalog.json'], ['customer', 'customer.json'], ['order', 'order.json']] as const) {
  registerApiTests(service, file);
  registerOverrides(file);
}
