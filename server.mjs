import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';

const root = fileURLToPath(new URL('./website/', import.meta.url));
const dataFile = path.resolve(process.env.SCHOOL_DATA_FILE || 'school-data.json');
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '127.0.0.1';
const production = process.env.NODE_ENV === 'production';
const scopes = {
  students: ['students'], staff: ['staff', 'roles'], packages: ['packages'],
  daycare: ['daycare'], invoices: ['invoices'], corporates: ['corporates', 'corpBills', 'corpSeq'], settings: ['settings']
};
const empty = { students: [], staff: [], roles: [], packages: [], daycare: { cats: [], rows: [] }, invoices: [],
  corporates: [], corpBills: [], corpSeq: { prefix: '', next: 1 }, settings: {} };
// Sections added after launch: older data files and backups get these defaults.
const added = { corporates: [], corpBills: [], corpSeq: { prefix: '', next: 1 } };
const withDefaults = data => ({ ...structuredClone(added), ...data });
let store = fs.existsSync(dataFile)
  ? JSON.parse(fs.readFileSync(dataFile, 'utf8'))
  : { accounts: [], data: null, revision: 0 };
if (!store.accounts.length && !validPassword(process.env.SCHOOL_ADMIN_PASSWORD)) {
  throw new Error('Set SCHOOL_ADMIN_PASSWORD to a password of at least 12 characters for first startup.');
}

function commit(next) {
  const temp = dataFile + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(next), { mode: 0o600 });
  fs.renameSync(temp, dataFile);
  store = next;
}
function updateData(data) {
  commit({ ...store, data, revision: store.revision + 1 });
}
function validPassword(value) {
  return typeof value === 'string' && value.length >= 12 && value.length <= 128;
}
function passwordRecord(password) {
  const salt = randomBytes(16).toString('hex');
  return { salt, digest: scryptSync(password, salt, 64).toString('hex') };
}
const dummy = passwordRecord(randomBytes(32).toString('hex'));
function verify(password, account) {
  const { salt, digest } = account || dummy;
  return timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(digest, 'hex'));
}
const hash = value => createHash('sha256').update(value).digest('hex');
const sessions = new Map();
const attempts = new Map();
const maxAge = 8 * 60 * 60;
function cookie(value, age) {
  return 'lm_session=' + value + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + age + (production ? '; Secure' : '');
}
function invalidate(id) {
  for (const [token, session] of sessions) if (session.id === id) sessions.delete(token);
}
const publicAccount = ({ id, name, username, admin, active, permissions }) =>
  ({ id, name, username, admin, active, permissions });
function can(account, section, edit = false) {
  return account.admin || account.permissions[section] === 'edit' || (!edit && account.permissions[section] === 'view');
}
function availableData(account) {
  if (!store.data) return null;
  const data = structuredClone(empty);
  for (const [scope, keys] of Object.entries(scopes)) {
    if (can(account, scope)) for (const key of keys) data[key] = withDefaults(store.data)[key];
  }
  // Enrollment displays catalog labels. Invoice printing needs issuer details.
  if (can(account, 'students') && !can(account, 'packages')) {
    data.packages = store.data.packages.map(({ id, name }) => ({ id, name, yearly: 0 }));
  }
  if (can(account, 'students') && !can(account, 'corporates')) {
    data.corporates = (store.data.corporates || []).map(({ id, name }) => ({ id, name }));
  }
  if (can(account, 'students') && !can(account, 'daycare')) {
    data.daycare.cats = store.data.daycare.cats.map(({ id, name }) => ({ id, name }));
  }
  if (can(account, 'invoices') && !account.admin) {
    const { prefix, next, school, branch, address, phone, email, gstin, footer } = store.data.settings;
    data.settings = { prefix, next, school, branch, address, phone, email, gstin, footer };
  }
  return data;
}
function send(res, status, data, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(data));
}
function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
async function json(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') fail(415, 'Expected JSON.');
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 10 * 1024 * 1024) fail(413, 'The request exceeds 10 MB.');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString()); }
  catch { fail(400, 'Invalid JSON.'); }
}
function checkData(data) {
  if (data && typeof data === 'object' && !Array.isArray(data)) data = withDefaults(data);
  if (!data || Object.keys(empty).some(key => {
    if (Array.isArray(empty[key])) return !Array.isArray(data[key]);
    return !data[key] || typeof data[key] !== 'object' || Array.isArray(data[key]);
  }) || !Array.isArray(data.daycare.rows) || !Array.isArray(data.daycare.cats) ||
    !Number.isSafeInteger(data.settings.next) || data.settings.next < 1 || typeof data.settings.prefix !== 'string' ||
    !Number.isSafeInteger(data.corpSeq.next) || data.corpSeq.next < 1 || typeof data.corpSeq.prefix !== 'string') {
    fail(400, 'Invalid school data or backup.');
  }
  return Object.fromEntries(Object.keys(empty).map(key => [key, data[key]]));
}
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon' };

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  try {
    const url = new URL(req.url, 'http://localhost');
    const route = url.pathname;
    const method = req.method;
    if (!route.startsWith('/api/')) {
      if (route === '/admin' && (method === 'GET' || method === 'HEAD')) {
        res.writeHead(308, { Location: '/admin/' });
        return res.end();
      }
      if (method !== 'GET' && method !== 'HEAD') fail(405, 'Method not allowed.');
      const relative = decodeURIComponent(route).replace(/^\/+/, '') + (route.endsWith('/') ? 'index.html' : '');
      const file = path.resolve(root, relative);
      if (!file.startsWith(root) || !mime[path.extname(file)] || !fs.statSync(file, { throwIfNoEntry: false })?.isFile()) fail(404, 'Page not found.');
      res.writeHead(200, { 'Content-Type': mime[path.extname(file)], ...(relative.startsWith('admin/') ? {
        'Cache-Control': 'no-store',
        'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
      } : {}) });
      if (method === 'HEAD') return res.end();
      return fs.createReadStream(file).pipe(res);
    }

    if (method !== 'GET' && (req.headers['sec-fetch-site'] === 'cross-site' ||
      (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host))) fail(403, 'Cross-origin request denied.');

    if (route === '/api/login' && method === 'POST') {
      const { username, password } = await json(req) || {};
      const key = req.socket.remoteAddress;
      const now = Date.now();
      for (const [ip, attempt] of attempts) if (attempt.until <= now) attempts.delete(ip);
      for (const [token, session] of sessions) if (session.until <= now) sessions.delete(token);
      const attempt = attempts.get(key) || { count: 0, until: now + 10 * 60 * 1000 };
      if (attempt.count >= 12) fail(429, 'Too many attempts. Try again in 10 minutes.');
      const login = String(username || '').trim().toLowerCase();
      let account = store.accounts.find(item => item.username === login);
      if (!account && !store.accounts.length && login === 'admin' && validPassword(password) &&
        hash(password) === hash(process.env.SCHOOL_ADMIN_PASSWORD)) {
        account = { id: randomBytes(16).toString('hex'), name: 'School administrator', username: 'admin',
          admin: true, active: true, permissions: {}, ...passwordRecord(password) };
        commit({ ...store, accounts: [account] });
      } else if (!validPassword(password) || !verify(password, account) || !account?.active) {
        attempt.count++;
        attempts.set(key, attempt);
        fail(401, 'The username or password is incorrect.');
      }
      attempts.delete(key);
      const token = randomBytes(32).toString('hex');
      sessions.set(token, { id: account.id, until: now + maxAge * 1000 });
      return send(res, 200, publicAccount(account), { 'Set-Cookie': cookie(token, maxAge) });
    }

    const token = req.headers.cookie?.match(/(?:^|;\s*)lm_session=([a-f0-9]{64})(?:;|$)/)?.[1];
    const session = sessions.get(token);
    if (route === '/api/logout' && method === 'POST') {
      sessions.delete(token);
      return send(res, 200, {}, { 'Set-Cookie': cookie('', 0) });
    }
    const currentAccount = () => {
      const account = session && sessions.has(token) && session.until > Date.now() &&
        store.accounts.find(item => item.id === session.id && item.active);
      if (!account) fail(401, 'Please sign in again.');
      return account;
    };
    let account = currentAccount();
    if (route === '/api/state' && method === 'GET') {
      return send(res, 200, { account: publicAccount(account), data: availableData(account), revision: store.revision });
    }
    if (route === '/api/state' && method === 'PUT') {
      const { scope, revision, changes, restore, createInvoice } = await json(req) || {};
      account = currentAccount();
      if (restore && !account.admin) fail(403, 'Only the administrator can restore school data.');
      if (!restore && (!Object.hasOwn(scopes, scope) || !can(account, scope, true))) fail(403, 'You do not have edit access to this section.');
      if (revision !== store.revision) fail(409, 'School records changed. The latest version has been loaded.');
      if (restore) {
        updateData(checkData(changes));
      } else {
        const data = { ...store.data };
        for (const key of scopes[scope]) data[key] = changes?.[key];
        if (scope === 'packages') {
          if (store.data.students.some(student => student.pkgId && store.data.packages.some(p => p.id === student.pkgId) &&
            !data.packages?.some(p => p.id === student.pkgId))) fail(409, 'An enrolled student uses that package.');
        }
        if (scope === 'daycare') {
          if (store.data.students.some(student => student.dcCat && store.data.daycare.cats.some(c => c.id === student.dcCat) &&
            !data.daycare?.cats?.some(c => c.id === student.dcCat))) fail(409, 'An enrolled student uses that category.');
        }
        if (scope === 'corporates') {
          if (!Array.isArray(data.corporates) || !Array.isArray(data.corpBills)) fail(400, 'Invalid corporate records.');
          if (store.data.students.some(student => student.corpId && (store.data.corporates || []).some(c => c.id === student.corpId) &&
            !data.corporates.some(c => c.id === student.corpId))) fail(409, 'Students are linked to that corporate.');
          const before = new Map((store.data.corpBills || []).map(bill => [bill.id, bill]));
          if (new Set(data.corpBills.map(bill => bill.id)).size !== data.corpBills.length ||
            new Set(data.corpBills.map(bill => bill.no)).size !== data.corpBills.length ||
            data.corpBills.some(bill => before.has(bill.id) && before.get(bill.id).no !== bill.no)) {
            fail(409, 'Corporate bill numbers must stay unique and fixed. Check the next bill number.');
          }
        }
        if (scope === 'invoices') {
          if (!Array.isArray(data.invoices)) fail(400, 'Invalid invoices.');
          const existing = new Map(store.data.invoices.map(invoice => [invoice.id, invoice]));
          const added = data.invoices.filter(invoice => !existing.has(invoice.id));
          if ((createInvoice && added.length !== 1) || (!createInvoice && added.length)) fail(400, 'Invalid invoice creation request.');
          if (new Set(data.invoices.map(invoice => invoice.id)).size !== data.invoices.length ||
            data.invoices.some(invoice => existing.has(invoice.id) && existing.get(invoice.id).no !== invoice.no)) {
            fail(400, 'Invoice numbers and IDs must stay unique and fixed.');
          }
          if (createInvoice) {
            const number = data.settings.prefix + '-' + String(data.settings.next).padStart(4, '0');
            if (added[0].no !== number || store.data.invoices.some(invoice => invoice.no === number)) fail(409, 'That invoice number is already in use. Check the invoice numbering in Settings.');
            data.settings = { ...data.settings, next: data.settings.next + 1 };
            if (changes.students && can(account, 'students', true)) data.students = changes.students;
          }
        }
        updateData(checkData(data));
      }
      return send(res, 200, { revision: store.revision });
    }
    if (route === '/api/accounts') {
      if (!account.admin) fail(403, 'Only the administrator can manage login accounts.');
      if (method === 'GET') return send(res, 200, store.accounts.filter(item => !item.admin).map(publicAccount));
      if (method === 'POST' || method === 'PUT') {
        const input = await json(req) || {};
        account = currentAccount();
        const existing = method === 'PUT' ? store.accounts.find(item => item.id === input.id && !item.admin) : null;
        if (method === 'PUT' && !existing) fail(404, 'Staff account not found.');
        const name = String(input.name || '').trim();
        const username = String(input.username || '').trim().toLowerCase();
        if (!name || name.length > 80 || !/^[a-z0-9][a-z0-9._-]{2,39}$/.test(username)) fail(400, 'Enter a name and a username of 3–40 letters, numbers, dots, underscores or hyphens.');
        if (store.accounts.some(item => item.username === username && item.id !== existing?.id)) fail(409, 'That username is already in use.');
        if ((!existing || input.password) && !validPassword(input.password)) fail(400, 'Use a password of 12–128 characters.');
        const permissions = Object.fromEntries(Object.keys(scopes).filter(scope => scope !== 'settings').map(scope =>
          [scope, ['view', 'edit'].includes(input.permissions?.[scope]) ? input.permissions[scope] : 'none']));
        if (permissions.invoices === 'edit' &&
          ['students', 'packages', 'daycare'].some(scope => permissions[scope] === 'none')) {
          fail(400, 'Invoice editing requires View or Edit access to Students, Fee packages and Day care fees.');
        }
        if (permissions.corporates === 'edit' && ['students', 'daycare'].some(scope => permissions[scope] === 'none')) {
          fail(400, 'Corporate editing requires View or Edit access to Students and Day care fees.');
        }
        if (permissions.students === 'edit' && ['packages', 'daycare'].some(scope => permissions[scope] === 'none')) {
          fail(400, 'Student editing requires View or Edit access to Fee packages and Day care fees.');
        }
        const record = { ...existing, id: existing?.id || randomBytes(16).toString('hex'), name, username, admin: false,
          active: input.active !== false, permissions, ...(input.password ? passwordRecord(input.password) : {}) };
        commit({ ...store, accounts: store.accounts.filter(item => item.id !== record.id).concat(record) });
        invalidate(record.id);
        return send(res, 200, publicAccount(record));
      }
    }
    if (route === '/api/password' && method === 'PUT') {
      const { current, password } = await json(req) || {};
      account = currentAccount();
      if (!validPassword(current) || !verify(current, account)) fail(400, 'The current password is incorrect.');
      if (!validPassword(password)) fail(400, 'Use a password of 12–128 characters.');
      commit({ ...store, accounts: store.accounts.map(item => item.id === account.id ? { ...item, ...passwordRecord(password) } : item) });
      invalidate(account.id);
      return send(res, 200, {}, { 'Set-Cookie': cookie('', 0) });
    }
    fail(404, 'Endpoint not found.');
  } catch (error) {
    if (!error.status) console.error(error);
    if (!res.headersSent) send(res, error.status || 500, { error: error.status ? error.message : 'The server could not complete the request.' });
  }
});
server.listen(port, host, () => console.log('School website and admin listening on http://' + host + ':' + server.address().port));
