// Run harness used by the audited experiments (additive: does not modify the frozen original code).
// - starts a FRESH system instance (3 services + fault proxy) as child processes owned by this script,
// - checks that all ports are free before and after, verifies the declared seed state,
// - runs one Playwright suite as a child process and parses the JSON report (incl. assertion messages),
// - never kills processes it did not start.
import { spawn } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SERVICE_PORTS = { catalog: 4001, customer: 4002, order: 4003 };
export const PROXY_PORTS = [4101, 4102];
export const CONTROL_PORT = 8474;
export const ALL_PORTS = [...Object.values(SERVICE_PORTS), ...PROXY_PORTS, CONTROL_PORT];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function tcpOpen(port) {
  return new Promise((resolve) => {
    const s = net.connect(port, '127.0.0.1');
    s.once('connect', () => { s.destroy(); resolve(true); });
    s.once('error', () => resolve(false));
  });
}
export async function portsInUse() { const used = []; for (const p of ALL_PORTS) if (await tcpOpen(p)) used.push(p); return used; }
async function waitUntil(fn, ms, what) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await fn()) return Date.now() - t0; await sleep(40); }
  throw new Error('readiness timeout: ' + what);
}
export function httpJson(url, { method = 'GET', body = null, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url); const payload = body === null ? null : JSON.stringify(body); const t0 = Date.now();
    const rq = http.request({ host: u.hostname, port: u.port, path: u.pathname + u.search, method, agent: false, headers: { ...(payload ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) } : {}), ...headers } }, (res) => {
      const c = []; res.on('data', (d) => c.push(d));
      res.on('end', () => { const text = Buffer.concat(c).toString(); let parsed = null; try { parsed = JSON.parse(text || 'null'); } catch { /* not json */ } resolve({ status: res.statusCode, body: parsed, text, ms: Date.now() - t0 }); });
    });
    rq.on('error', reject); if (payload) rq.write(payload); rq.end();
  });
}

export async function startSystem({ faults = '', changes = '', logDir = null, tag = 'run', expanded = false } = {}) {
  const busy = await portsInUse();
  if (busy.length) throw new Error('ports already in use (stale process?): ' + busy.join(','));
  const env = { ...process.env, FAULTS: faults, CHANGES: changes };
  const procs = [];
  const open = (name) => { if (!logDir) return 'ignore'; fs.mkdirSync(logDir, { recursive: true }); const fd = fs.openSync(path.join(logDir, `${tag}-${name}.log`), 'w'); return ['ignore', fd, fd]; };
  const launch = (name, file, args) => { const p = spawn(process.execPath, [path.join(ROOT, file==='expanded-service.mjs'?'studio':'benchmark', file), ...args], { env, stdio: open(name) }); procs.push(p); return p; };
  const t0 = Date.now();
  launch('proxy', 'faultproxy.mjs', []);
  for (const [n, port] of Object.entries(SERVICE_PORTS)) launch(n, expanded?'expanded-service.mjs':'service.mjs', [n, String(port)]);
  try {
  const readyMs = await waitUntil(async () => {
    for (const port of [...Object.values(SERVICE_PORTS), CONTROL_PORT]) { try { if ((await httpJson(`http://127.0.0.1:${port}/__health`)).status !== 200) return false; } catch { return false; } }
    for (const p of PROXY_PORTS) if (!(await tcpOpen(p))) return false;
    return true;
  }, 10000, 'system health');
  const seed = {
    products: (await httpJson('http://127.0.0.1:4001/products')).body.length,
    customers: (await httpJson('http://127.0.0.1:4002/' + (changes.includes('C3') ? 'clients' : 'customers'))).body.length,
    orders: (await httpJson('http://127.0.0.1:4003/orders')).body.length,
  };
  if (seed.products !== 3 || seed.customers !== 2 || seed.orders !== 0) throw new Error('unexpected seed state ' + JSON.stringify(seed));
  if(expanded) for(const port of Object.values(SERVICE_PORTS)) await httpJson(`http://127.0.0.1:${port}/__mutations/reset`);
  return { stop, readyMs, seed, pids: procs.map((p) => p.pid), startedAt: new Date(t0).toISOString() };
  } catch(e) { await stop().catch(()=>{}); throw e; }
  async function stop() {
    for (const p of procs) if (p.exitCode === null && p.signalCode===null) p.kill('SIGTERM');
    await Promise.all(procs.map((p) => new Promise((res) => { if (p.exitCode !== null || p.signalCode!==null) return res(); const t = setTimeout(() => p.kill('SIGKILL'), 1500); p.once('exit', () => { clearTimeout(t); res(); }); })));
    await waitUntil(async () => (await portsInUse()).length === 0, 5000, 'ports released');
  }
}

const ANSI = /\u001b\[[0-9;]*m/g;
export const stripAnsi = (s) => (s || '').replace(ANSI, '');
const INFRA = /ECONNREFUSED|ECONNRESET|EPIPE|ETIMEDOUT|ENOTFOUND|socket hang up|apiRequestContext\.\w+: (connect|read|socket|getaddrinfo)|Request timed out|Test timeout of/;
export function classifyFailure(status, message) {
  if (status === 'timedOut') return 'infrastructure_or_timeout';
  if (INFRA.test(message)) return 'infrastructure_or_timeout';
  if (/expect\(|Expected|Received|toBe|toEqual|toContain|toBeLessThan/.test(message)) return 'assertion';
  return 'other_needs_review';
}
export function parsePlaywright(json) {
  const tests = [];
  const walk = (suites) => { for (const s of suites) { for (const sp of s.specs || []) { const t = sp.tests?.[0]; const r = t?.results?.[t.results.length - 1]; const err = r?.error?.message || r?.errors?.[0]?.message || ''; const msg = stripAnsi(err).trim();
    tests.push({ id: sp.id, file: sp.file, line: sp.line, title: sp.title, status: r?.status ?? 'unknown', expectedStatus: t?.status, retries: (t?.results?.length ?? 1) - 1, durationMs: r?.duration ?? 0, error: msg.slice(0, 1500), failureClass: r?.status === 'passed' || r?.status === 'skipped' ? null : classifyFailure(r?.status, msg) }); } walk(s.suites || []); } };
  walk(json.suites || []);
  return { tests, stats: json.stats };
}
export function runSuite({ suite, env = {}, outFile, timeoutMs = 120000, args = [] }) {
  return new Promise((resolve) => {
    const pw = fs.existsSync(path.join(ROOT, 'node_modules/playwright/cli.js')) ? path.join(ROOT, 'node_modules/playwright/cli.js') : path.join(ROOT, 'node_modules/@playwright/test/cli.js');
    fs.mkdirSync(path.dirname(outFile), { recursive: true }); if (fs.existsSync(outFile)) fs.unlinkSync(outFile);
    const startedAt = new Date(); const t0 = Date.now();
    const p = spawn(process.execPath, [pw, 'test', ...args], { cwd: ROOT, env: { ...process.env, ...env, SUITE: suite, PW_JSON: outFile }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err += d; });
    let timedOut = false; const timer = setTimeout(() => { timedOut = true; p.kill('SIGKILL'); }, timeoutMs);
    p.on('exit', (code, signal) => {
      clearTimeout(timer); const wallMs = Date.now() - t0; let parsed = null; let reportOk = false;
      try { parsed = parsePlaywright(JSON.parse(fs.readFileSync(outFile, 'utf8'))); reportOk = true; } catch { /* missing or invalid report */ }
      resolve({ suite, startedAt: startedAt.toISOString(), endedAt: new Date().toISOString(), wallMs, exitCode: code, signal, timedOut, reportOk, ...(parsed || { tests: [], stats: null }), stdoutTail: out.slice(-600), stderrTail: err.slice(-600) });
    });
  });
}
export const summarise = (r) => ({ total: r.tests.length, passed: r.tests.filter((t) => t.status === 'passed').length, failed: r.tests.filter((t) => t.status === 'failed').length, skipped: r.tests.filter((t) => t.status === 'skipped').length, timedOut: r.tests.filter((t) => t.status === 'timedOut').length, retried: r.tests.filter((t) => t.retries > 0).length, reporterDurationMs: r.stats ? Math.round(r.stats.duration) : null, wallMs: r.wallMs, exitCode: r.exitCode });
export async function getHits() { const all = new Set(); for (const [svc, port] of Object.entries(SERVICE_PORTS)) (await httpJson(`http://127.0.0.1:${port}/__hits`)).body.forEach((k) => all.add(`${svc} ${k}`)); return [...all].sort(); }
