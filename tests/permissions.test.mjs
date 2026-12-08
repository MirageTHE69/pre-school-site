import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';

test('administrator delegates and revokes section access', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'lm-permissions-'));
  const password = 'Test-only-password123';
  const child = spawn(process.execPath, ['server.mjs'], {
    env: { ...process.env, PORT: '0', HOST: '127.0.0.1', NODE_ENV: 'test',
      SCHOOL_ADMIN_PASSWORD: password, SCHOOL_DATA_FILE: join(directory, 'data.json') }
  });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const stopped = once(child, 'exit');
      child.kill();
      await stopped;
    }
    await rm(directory, { recursive: true, force: true });
  });
  const [message] = await Promise.race([
    once(child.stdout, 'data'),
    once(child, 'exit').then(code => { throw new Error('School server exited: ' + code); })
  ]);
  const origin = String(message).trim().split(' ').at(-1);
  async function request(path, { method = 'GET', cookie, data } = {}) {
    const result = await fetch(origin + '/api/' + path, {
      method,
      headers: { ...(cookie ? { Cookie: cookie } : {}), ...(data ? { 'Content-Type': 'application/json' } : {}) },
      body: data ? JSON.stringify(data) : undefined
    });
    return { status: result.status, body: await result.json(), cookie: result.headers.get('set-cookie')?.split(';')[0] };
  }
  function login(username, secret = password) {
    return request('login', { method: 'POST', data: { username, password: secret } });
  }
  const admin = (await login('admin')).cookie;
  assert.ok(admin);
  const starterData = {
    packages: [{ id: 'preschool', name: 'Preschool', yearly: 56800 }], daycare: { cats: [], rows: [] },
    students: [{ id: 'student', name: 'Private student record' }], staff: [{ id: 'staff' }], roles: [],
    invoices: [{ id: 'bill', no: 'LM-0001' }], settings: { prefix: 'LM', next: 2 }
  };
  assert.equal((await request('state', { cookie: admin, method: 'PUT',
    data: { revision: 0, restore: true, changes: starterData } })).status, 200);
  const account = { username: 'office', name: 'Office Desk', password, permissions: { packages: 'view' } };
  const created = await request('accounts', { cookie: admin, method: 'POST', data: account });
  assert.equal(created.status, 200);
  assert.equal(Object.hasOwn(created.body, 'digest'), false);
  assert.equal((await request('accounts', { cookie: admin, method: 'POST', data: account })).status, 409);
  const office = (await login('office')).cookie;
  const view = await request('state', { cookie: office });
  assert.deepEqual(view.body.data.packages, starterData.packages);
  assert.deepEqual(view.body.data.students, []);
  assert.deepEqual(view.body.data.staff, []);
  assert.deepEqual(view.body.data.invoices, []);
  assert.deepEqual(view.body.data.settings, {});
  const changes = { packages: [{ ...starterData.packages[0], yearly: 57000 }] };
  const edit = { revision: view.body.revision, scope: 'packages', changes };
  assert.equal((await request('state', { cookie: office, method: 'PUT', data: edit })).status, 403);
  assert.equal((await request('accounts', { cookie: office })).status, 403);
  assert.equal((await request('state', { cookie: office, method: 'PUT',
    data: { revision: edit.revision, restore: true, changes: starterData } })).status, 403);
  const changed = { ...account, id: created.body.id, password: '', permissions: { packages: 'edit' } };
  assert.equal((await request('accounts', { cookie: admin, method: 'PUT', data: changed })).status, 200);
  assert.equal((await request('state', { cookie: office })).status, 401);
  const editor = (await login('office')).cookie;
  assert.equal((await request('state', { cookie: editor, method: 'PUT',
    data: { ...edit, changes: { ...changes, students: [], settings: { prefix: 'FAKE', next: 1 } } } })).status, 200);
  const saved = await request('state', { cookie: admin });
  assert.deepEqual(saved.body.data.packages, changes.packages);
  assert.deepEqual(saved.body.data.students, starterData.students);
  assert.deepEqual(saved.body.data.settings, starterData.settings);
  assert.equal((await request('state', { cookie: editor, method: 'PUT', data: edit })).status, 409);
  const newPassword = 'Different-test-password123';
  assert.equal((await request('accounts', { cookie: admin, method: 'PUT',
    data: { ...changed, password: newPassword } })).status, 200);
  assert.equal((await login('office')).status, 401);
  const newSession = await login('office', newPassword);
  assert.equal(newSession.status, 200);
  assert.equal((await request('accounts', { cookie: admin, method: 'PUT', data: { ...changed, active: false } })).status, 200);
  assert.equal((await request('state', { cookie: newSession.cookie })).status, 401);
  assert.equal((await login('office', newPassword)).status, 401);
});
