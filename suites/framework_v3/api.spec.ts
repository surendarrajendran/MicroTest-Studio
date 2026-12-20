import { registerApiTests } from '../../framework_v3/generator';
import { registerOverrides } from '../../framework_v3/overrides';
for (const [service, file] of [['catalog', 'catalog.json'], ['customer', 'customer.json'], ['order', 'order.json']] as const) { registerApiTests(service, file); registerOverrides(file); }
