// Regression tests of the contract lifecycle of framework v3 (stale-contract defect of framework v2). No system needed.
import { test, expect } from '@playwright/test';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { spawnSync } from 'node:child_process';
import { prepareContracts, loadContract, canonical, sha256, StaleContractError, InvalidContractError, type Contract } from '../../framework_v3/contract';
import { allContracts, orderToCustomer, orderToCatalog } from '../../framework_v3/contracts';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'contracts-'));
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
// "version 2 of the interface": C1 price -> unitPrice, C3 /customers -> /clients
const changed = (): Contract[] => { const c = clone(allContracts); c[0].interactions[0].response.types = { id: 'integer', unitPrice: 'number' }; (c[0].interactions[0].response.example as any) = { id: 1, unitPrice: 49.9 }; c[1].interactions.forEach((i) => { i.request.path = i.request.path.replace('/customers/', '/clients/'); }); return c; };

test('clean directory: contract files and manifest are generated and the hashes match', () => {
  const dir = path.join(tmp(), 'fresh'); const r = prepareContracts(allContracts, dir);
  expect(fs.readdirSync(dir).sort()).toEqual(['contracts.manifest.json', 'order-service-catalog.json', 'order-service-customer.json']);
  for (const f of r.manifest.files) expect(sha256(fs.readFileSync(path.join(dir, f.file)))).toBe(f.sha256);
  expect(fs.readdirSync(dir).filter((f) => f.endsWith('.tmp'))).toEqual([]);
});
test('generation is deterministic: two runs produce byte-identical files and manifests', () => {
  const a = tmp(), b = tmp(); prepareContracts(allContracts, a); prepareContracts(allContracts, b);
  for (const f of fs.readdirSync(a)) expect(fs.readFileSync(path.join(a, f))).toEqual(fs.readFileSync(path.join(b, f)));
});
test('stale contracts of the old interface are replaced in one preparation; the stale copies are preserved, not deleted', () => {
  const dir = path.join(tmp(), 'pacts'); prepareContracts(allContracts, dir);                       // old interface present
  fs.writeFileSync(path.join(dir, 'leftover-old-contract.json'), '{}');                           // a file that no longer belongs to the expectations
  const r = prepareContracts(changed(), dir);
  expect(r.movedStale.sort()).toEqual(['leftover-old-contract.json', 'order-service-catalog.json', 'order-service-customer.json']); expect(fs.existsSync(dir + '.stale')).toBe(true);
  const kept = fs.readdirSync(dir + '.stale').filter((f) => f.endsWith('order-service-customer.json'))[0];
  expect(fs.readFileSync(path.join(dir + '.stale', kept), 'utf8')).toContain('/customers/1');   // the stale evidence is preserved
  expect(JSON.parse(fs.readFileSync(path.join(dir, 'order-service-customer.json'), 'utf8')).interactions[0].request.path).toBe('/clients/1');
  expect(() => loadContract(changed()[1], dir)).not.toThrow();
});
test('API path / field change: a stale file without preparation fails explicitly and names the missing interaction', () => {
  const dir = path.join(tmp(), 'pacts'); prepareContracts(allContracts, dir);
  expect(() => loadContract(changed()[1], dir)).toThrow(StaleContractError);
  expect(() => loadContract(changed()[1], dir)).toThrow(/missing interaction GET \/clients\/1/);
  expect(() => loadContract(changed()[0], dir)).toThrow(/stale/);                                  // field rename price -> unitPrice
});
test('a missing, malformed or structurally invalid contract file fails with an explicit error', () => {
  const dir = path.join(tmp(), 'pacts'); fs.mkdirSync(dir, { recursive: true });
  expect(() => loadContract(orderToCatalog, dir)).toThrow(/missing/);
  fs.writeFileSync(path.join(dir, 'order-service-catalog.json'), '{ not json'); expect(() => loadContract(orderToCatalog, dir)).toThrow(InvalidContractError);
  fs.writeFileSync(path.join(dir, 'order-service-catalog.json'), JSON.stringify({ provider: 'catalog' })); expect(() => loadContract(orderToCatalog, dir)).toThrow(/invalid structure/);
});
test('an invalid expectation is rejected before anything is written', () => {
  const dir = path.join(tmp(), 'untouched'); const bad = clone(allContracts); bad[1].interactions[0].request.path = 'customers/1';
  expect(() => prepareContracts(bad, dir)).toThrow(InvalidContractError); expect(fs.existsSync(dir)).toBe(false);
  expect(() => prepareContracts([{ consumer: 'x', provider: 'y', interactions: [] }], dir)).toThrow(/at least one interaction/);
});
test('the generated contract equals the canonical form of the expectation (generated from expectations, not from responses)', () => {
  const dir = tmp(); prepareContracts([orderToCustomer], dir); expect(fs.readFileSync(path.join(dir, 'order-service-customer.json'), 'utf8')).toBe(canonical(orderToCustomer));
});
test('test identifiers are stable: the registered test list does not depend on the state of the contract directory', () => {
  const cli = path.join(__dirname, '..', '..', 'node_modules', 'playwright', 'cli.js'); const list = (dir: string) => spawnSync(process.execPath, [cli, 'test', '--list'], { cwd: path.join(__dirname, '..', '..'), env: { ...process.env, SUITE: 'framework_v3', CONTRACT_DIR: dir }, encoding: 'utf8' }).stdout;
  const clean = path.join(tmp(), 'nonexistent'); const stale = path.join(tmp(), 'pacts'); prepareContracts(changed(), stale);   // stale = a different interface version
  const a = list(clean), b = list(stale), c = list(clean);
  expect(a).toContain('Total: 50 tests'); expect(b).toBe(a); expect(c).toBe(a);
});
