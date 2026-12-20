// Starts / stops the complete system: 3 services + fault proxy.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import http from 'node:http';
const here = path.dirname(fileURLToPath(import.meta.url));
const PORTS = { catalog: 4001, customer: 4002, order: 4003 };

function health(port) {
  return new Promise((resolve) => {
    const r = http.get({ host: '127.0.0.1', port, path: '/__health', agent: false }, (res) => { res.resume(); resolve(res.statusCode === 200); });
    r.on('error', () => resolve(false));
  });
}
async function waitFor(port, ms = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await health(port)) return; await new Promise((r) => setTimeout(r, 50)); }
  throw new Error('service on port ' + port + ' did not start');
}
export async function startSystem({ faults = '', changes = '' } = {}) {
  const env = { ...process.env, FAULTS: faults, CHANGES: changes };
  const procs = [
    spawn(process.execPath, [path.join(here, 'faultproxy.mjs')], { env, stdio: 'ignore' }),
    ...Object.entries(PORTS).map(([n, p]) => spawn(process.execPath, [path.join(here, 'service.mjs'), n, String(p)], { env, stdio: 'ignore' })),
  ];
  await Promise.all([...Object.values(PORTS), 8474].map((p) => waitFor(p)));
  return async function stop() {
    procs.forEach((p) => p.kill('SIGKILL'));
    await new Promise((r) => setTimeout(r, 150));
  };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const stop = await startSystem({ faults: process.env.FAULTS || '', changes: process.env.CHANGES || '' });
  console.log('system up: catalog 4001, customer 4002, order 4003, fault proxy 8474 (Ctrl+C to stop)');
  process.on('SIGINT', async () => { await stop(); process.exit(0); });
  await new Promise(() => {});
}
