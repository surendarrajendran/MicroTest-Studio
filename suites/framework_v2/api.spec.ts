import { registerApiTests } from '../../framework_v2/generator';
import { registerOverrides } from '../../framework_v2/overrides';
for (const [service, file] of [['catalog', 'catalog.json'], ['customer', 'customer.json'], ['order', 'order.json']] as const) { registerApiTests(service, file); registerOverrides(file); }
