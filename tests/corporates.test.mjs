import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';

test('corporate partners, bills and access rules', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'lm-corporates-'));
  const password = 'Test-only-password123';
  const child = spawn(process.execPath, ['server.mjs'], {
    env: { ...process.env, PORT: '0', HOST: '127.0.0.1', NODE_ENV: 'test',
      SCHOOL_ADMIN_PASSWORD: password, SCHOOL_DATA_FILE: join(directory, 'data.json') }
  });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) { const stopped = once(child, 'exit'); child.kill(); await stopped; }
    await rm(directory, { recursive: true, force: true });
  });
  const [message] = await Promise.race([once(child.stdout, 'data'),
    once(child, 'exit').then(code => { throw new Error('School server exited: ' + code); })]);
  const origin = String(message).trim().split(' ').at(-1);
  async function request(path, { method = 'GET', cookie, data } = {}) {
    const result = await fetch(origin + '/api/' + path, { method,
      headers: { ...(cookie ? { Cookie: cookie } : {}), ...(data ? { 'Content-Type': 'application/json' } : {}) },
      body: data ? JSON.stringify(data) : undefined });
    return { status: result.status, body: await result.json(), cookie: result.headers.get('set-cookie')?.split(';')[0] };
  }
  const login = (username, secret = password) => request('login', { method: 'POST', data: { username, password: secret } });
  const admin = (await login('admin')).cookie;
  // A backup from before corporates existed still restores and gets empty corporate data.
  const oldBackup = { packages: [], daycare: { cats: [], rows: [] }, students: [{ id: 'kid', name: 'Shiv', corpId: 'linde' }],
    staff: [], roles: [], invoices: [], settings: { prefix: 'LM', next: 1 } };
  assert.equal((await request('state', { cookie: admin, method: 'PUT', data: { revision: 0, restore: true, changes: oldBackup } })).status, 200);
  let state = await request('state', { cookie: admin });
  assert.deepEqual(state.body.data.corporates, []);
  assert.deepEqual(state.body.data.corpSeq, { prefix: '', next: 1 });
  const linde = { id: 'linde', name: 'Linde Engineering India Private Ltd', address: 'Gotri-Bhayli Rd' };
  const bill = { id: 'b1', no: '71', corpId: 'linde', month: '2026-11', rows: [{ name: 'Shiv', amt: 8000 }], total: 8000, received: 0, corp: { name: linde.name } };
  const put = (cookie, revision, changes) => request('state', { cookie, method: 'PUT', data: { scope: 'corporates', revision, changes } });
  let saved = await put(admin, state.body.revision, { corporates: [linde], corpBills: [bill], corpSeq: { prefix: '', next: 72 } });
  assert.equal(saved.status, 200);
  // Bill numbers must stay unique and fixed.
  assert.equal((await put(admin, saved.body.revision, { corporates: [linde], corpBills: [bill, { ...bill, id: 'b2' }], corpSeq: { prefix: '', next: 73 } })).status, 409);
  assert.equal((await put(admin, saved.body.revision, { corporates: [linde], corpBills: [{ ...bill, no: '99' }], corpSeq: { prefix: '', next: 72 } })).status, 409);
  // A corporate with linked children cannot be removed.
  assert.equal((await put(admin, saved.body.revision, { corporates: [], corpBills: [], corpSeq: { prefix: '', next: 72 } })).status, 409);
  // Corporate editing needs access to students and day care fees.
  assert.equal((await request('accounts', { cookie: admin, method: 'POST',
    data: { username: 'hr', name: 'HR', password, permissions: { corporates: 'edit' } } })).status, 400);
  assert.equal((await request('accounts', { cookie: admin, method: 'POST',
    data: { username: 'desk', name: 'Desk', password, permissions: { students: 'view' } } })).status, 200);
  const desk = (await login('desk')).cookie;
  const view = await request('state', { cookie: desk });
  assert.deepEqual(view.body.data.corporates, [{ id: 'linde', name: linde.name }]);
  assert.deepEqual(view.body.data.corpBills, []);
  assert.equal((await put(desk, view.body.revision, { corporates: [], corpBills: [], corpSeq: { prefix: '', next: 1 } })).status, 403);
});
