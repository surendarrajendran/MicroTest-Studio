// Endpoints of the system under test (defaults match benchmark/launcher.mjs).
export const BASE = {
  catalog: process.env.CATALOG_DIRECT_URL ?? 'http://127.0.0.1:4001',
  customer: process.env.CUSTOMER_DIRECT_URL ?? 'http://127.0.0.1:4002',
  order: process.env.ORDER_URL ?? 'http://127.0.0.1:4003',
} as const;
export type Service = keyof typeof BASE;
export const PROXY_CONTROL = process.env.PROXY_CONTROL_URL ?? 'http://127.0.0.1:8474';
// Marks requests that come directly from the test suites (used for operation coverage).
export const HDR = { 'x-test-client': '1' };
