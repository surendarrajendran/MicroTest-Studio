import type { APIRequestContext } from '@playwright/test';
import { PROXY_CONTROL } from './env';

export async function resetProxies(request: APIRequestContext) {
  await request.post(`${PROXY_CONTROL}/reset`);
}
export async function addLatency(request: APIRequestContext, proxy: string, ms: number) {
  await request.post(`${PROXY_CONTROL}/proxies/${proxy}/toxics`, { data: { type: 'latency', attributes: { latency: ms } } });
}
export async function bringDown(request: APIRequestContext, proxy: string) {
  await request.post(`${PROXY_CONTROL}/proxies/${proxy}/toxics`, { data: { type: 'down' } });
}
