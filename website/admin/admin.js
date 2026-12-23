/* Little Millennium · School administration */
(function () {
'use strict';
var $ = function (s, c) { return (c || document).querySelector(s); };
var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
var uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };
var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
var num = function (v) { var n = parseFloat(String(v).replace(/,/g, '')); return isFinite(n) ? n : 0; };
var inr = function (n) { return '₹' + Math.round(num(n)).toLocaleString('en-IN'); };
var today = function () { return new Date().toISOString().slice(0, 10); };
var fdate = function (d) { if (!d) return '—'; var x = new Date(d + (d.length === 10 ? 'T00:00:00' : '')); return isNaN(x) ? esc(d) : x.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); };
var fmonth = function (ym) { if (!ym) return ''; var x = new Date(ym + '-01T00:00:00'); return x.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }); };
var addMonths = function (ym, k) { var p = ym.split('-'), d = new Date(+p[0], +p[1] - 1 + k, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };

/* ---------- data ---------- */
function inst(a, b, c) { return [{ label: '1st Installment', due: '2027-04-05', amount: a }, { label: '2nd Installment', due: '2027-07-05', amount: b }, { label: '3rd Installment', due: '2027-10-05', amount: c }]; }
function pkg(code, name, age, yearly, i) { return { id: uid(), year: '2027-28', code: code, name: name, age: age, yearly: yearly, inst: i, half: ['2027-04-05', '2027-10-05'] }; }
function defaults() {
  var rows = [[3, 5000, 6000, 5000], [4, 6000, 7000, 6500], [5, 7000, 8000, 7000], [6, 8000, 9000, 8000], [7, 9000, 10000, 9000], [8, 10000, 11000, 10000], [9, 11000, 12000, 12000], [10, 12000, 14000, 13000], [11, 11500, 15000, 14000], [12, 12500, 16000, 15000]];
  return {
    v: 1,
    settings: { school: 'Little Millennium Preschool', branch: 'Saiyed Vasna (Vasna–Bhayli)', address: 'Nandidham Society Bunglows No. 5, Vasna Main Road, Vasna - Bhayli Main Rd, opposite Bright Laundry, Vadodara, Gujarat 390020', phone: '091710 53096', director: '', email: '', gstin: '', prefix: 'LM', next: 1, footer: 'Fees once paid are non-refundable. Please keep this receipt for your records.' },
    roles: ['Centre Head', 'Class Teacher', 'Assistant Teacher', 'Day Care Caretaker', 'Admin / Accounts', 'Driver', 'Housekeeping', 'Security'],
    packages: [pkg('DR', 'Developing Roots', '2–3 yrs', 56800, inst(20000, 20000, 16800)), pkg('EW', 'Emerging Wings', '3–4 yrs', 60200, inst(25000, 20000, 15200)), pkg('RTF1', 'Ready To Fly I', '4–5 yrs', 62500, inst(25000, 20000, 17500)), pkg('RTF2', 'Ready To Fly II', '5–6 yrs', 65000, inst(25000, 20000, 20000))],
    daycare: { cats: [{ id: 'ot', name: 'Old toddlers' }, { id: 'i1', name: 'Infants (6–12 months)' }, { id: 'i2', name: 'Infants (12–24 months)' }], rows: rows.map(function (r) { return { hours: r[0], fees: { ot: r[1], i1: r[2], i2: r[3] } }; }) },
    students: [], staff: [], invoices: [],
    corporates: [], corpBills: [], corpSeq: { prefix: '', next: 1 }
  };
}
var db, account, revision;
var writes = Promise.resolve();
var writeGeneration = 0;
var sections = { students: ['students'], staff: ['staff', 'roles'], packages: ['packages'],
  daycare: ['daycare'], invoices: ['invoices'], corporates: ['corporates', 'corpBills', 'corpSeq'], settings: ['settings'] };
var byId = function (list, id) { return list.find(function (x) { return x.id === id; }); };

function can(section, edit) {
  if (!account) return false;
  return account.admin || account.permissions[section] === 'edit' || (!edit && account.permissions[section] === 'view');
}
async function api(path, method, data) {
  var options = { method: method || 'GET' };
  if (data !== undefined) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(data);
  }
  var res = await fetch('/api/' + path, options);
  var result;
  try { result = await res.json(); }
  catch (error) { throw new Error('Connect to the school server to use the dashboard.'); }
  if (!res.ok) throw Object.assign(new Error(result.error), { status: res.status });
  return result;
}
async function loadState() {
  var state = await api('state');
  account = state.account;
  revision = state.revision;
  db = state.data;
  if (!db && account.admin) {
    db = defaults();
    try { revision = (await api('state', 'PUT', { revision: revision, changes: db, restore: true })).revision; }
    catch (error) { if (error.status === 409) return loadState(); throw error; }
  }
  db = db || defaults();
  db.corporates = db.corporates || []; db.corpBills = db.corpBills || []; db.corpSeq = db.corpSeq || { prefix: '', next: 1 };
  $('#account-name').textContent = account.name;
  $('#lock').classList.add('hide');
  $('#app').classList.remove('hide');
  route();
}
function signedOut(message) {
  writeGeneration++;
  account = db = null;
  $('#app').classList.add('hide');
  $('#view').replaceChildren();
  $('#modals').replaceChildren();
  $('#print-root').replaceChildren();
  $('#lock').classList.remove('hide');
  $('#password').value = '';
  $('#lock-err').textContent = message || '';
}
function save(options) {
  options = options || {};
  var scope = options.scope || activeView;
  var restore = options.restore === true;
  if (!can(scope, true) || (!restore && !Object.hasOwn(sections, scope))) return Promise.resolve(false);
  var changes = restore ? db : Object.fromEntries(sections[scope].map(function (key) { return [key, db[key]]; }));
  if (options.createInvoice && can('students', true)) changes.students = db.students;
  var snapshot = structuredClone(changes);
  var generation = writeGeneration;
  var task = writes.then(async function () {
    if (!account || generation !== writeGeneration) return false;
    try {
      revision = (await api('state', 'PUT', { scope: scope, revision: revision, changes: snapshot,
        restore: restore, createInvoice: options.createInvoice })).revision;
      return true;
    } catch (error) {
      writeGeneration++;
      $('#modals').replaceChildren();
      try { await loadState(); }
      catch (_) { signedOut(error.message); }
      toast(error.message);
      return false;
    }
  });
  writes = task;
  return task;
}
function setupLock() {
  $('#lock-form').onsubmit = async function (e) {
    e.preventDefault();
    var button = $('#lock-form button');
    button.disabled = true;
    $('#lock-err').textContent = '';
    try {
      await api('login', 'POST', { username: $('#username').value, password: $('#password').value });
      $('#password').value = '';
      await loadState();
    } catch (error) { signedOut(error.message); }
    finally { button.disabled = false; }
  };
  loadState().catch(function (error) { if (error.status !== 401) signedOut(error.message); });
}

/* ---------- UI helpers ---------- */
function toast(msg) { var t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2400); }
function modal(title, body, foot, mw) {
  var m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = '<div class="modal-c" style="--mw:' + (mw || 640) + 'px"><div class="modal-h"><h2>' + esc(title) + '</h2><button class="btn g ic" data-x type="button" aria-label="Close">✕</button></div><div class="modal-b">' + body + '</div><div class="modal-f">' + (foot || '') + '</div></div>';
  $('#modals').appendChild(m);
  m.addEventListener('click', function (e) { if (e.target === m || e.target.closest('[data-x]')) m.remove(); });
  var f = m.querySelector('input:not([type=hidden]),select,textarea'); f && setTimeout(function () { f.focus(); }, 50);
  return m;
}
function field(f, v) {
  var val = v == null ? (f.def == null ? '' : f.def) : v, req = f.req ? ' required' : '', cls = f.full ? ' class="full"' : '';
  var ctl;
  if (f.type === 'select') ctl = '<select class="in" name="' + f.n + '"' + req + '>' + (f.ph ? '<option value="">' + esc(f.ph) + '</option>' : '') + f.opts.map(function (o) { var ov = typeof o === 'object' ? o.v : o, ol = typeof o === 'object' ? o.l : o; return '<option value="' + esc(ov) + '"' + (String(ov) === String(val) ? ' selected' : '') + '>' + esc(ol) + '</option>'; }).join('') + '</select>';
  else if (f.type === 'textarea') ctl = '<textarea class="in" name="' + f.n + '">' + esc(val) + '</textarea>';
  else ctl = '<input class="in" name="' + f.n + '" type="' + (f.type || 'text') + '" value="' + esc(val) + '"' + req + (f.ph ? ' placeholder="' + esc(f.ph) + '"' : '') + (f.type === 'tel' ? ' inputmode="numeric" maxlength="10"' : '') + '>';
  if (f.sec) return '<div class="sec-t">' + esc(f.sec) + '</div>';
  return '<label' + cls + '>' + esc(f.l) + (f.req ? ' *' : '') + ctl + '</label>';
}
function readForm(root) { var o = {}; $$('[name]', root).forEach(function (el) { o[el.name] = el.type === 'checkbox' ? el.checked : el.value.trim(); }); return o; }
function confirmDel(what, fn) { var m = modal('Delete ' + what + '?', '<p>This cannot be undone.</p>', '<button class="btn g" data-x>Cancel</button><button class="btn r" id="yes">Delete</button>', 420); $('#yes', m).onclick = function () { fn(); m.remove(); }; }
function badge(st) { return '<span class="badge b-' + esc(st) + '">' + ({ paid: 'Paid', unpaid: 'Unpaid', partial: 'Part paid' }[st] || esc(st)) + '</span>'; }
function words(n) {
  n = Math.round(n); if (!n) return 'Zero';
  var a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'], b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  var two = function (x) { return x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? ' ' + a[x % 10] : ''); };
  var three = function (x) { return (x >= 100 ? a[Math.floor(x / 100)] + ' Hundred' + (x % 100 ? ' ' : '') : '') + (x % 100 ? two(x % 100) : ''); };
  var out = [], cr = Math.floor(n / 1e7), l = Math.floor(n / 1e5) % 100, th = Math.floor(n / 1e3) % 100, r = n % 1000;
  if (cr) out.push(three(cr) + ' Crore'); if (l) out.push(two(l) + ' Lakh'); if (th) out.push(two(th) + ' Thousand'); if (r) out.push(three(r));
  return out.join(' ');
}

/* ---------- derived ---------- */
function invTotal(i) { return num(i.total); }
function invPaid(i) { return num(i.received); }
function studentLabel(s) { var p = byId(db.packages, s.pkgId); var t = []; if (s.type !== 'daycare' && p) t.push(p.name); if (s.type !== 'preschool' && s.dcCat) { var c = byId(db.daycare.cats, s.dcCat); t.push('Day Care' + (c ? ' · ' + c.name : '') + (s.dcHours ? ' · ' + s.dcHours + 'h' : '')); } return t.join(' + ') || '—'; }
function pkgAccount(s) {
  var p = byId(db.packages, s.pkgId); if (!p || s.type === 'daycare') return null;
  var invs = db.invoices.filter(function (i) { return i.studentId === s.id && i.pkg && i.pkg.id === p.id; });
  var paid = invs.reduce(function (t, i) { return t + (i.pkg.amount ? Math.min(invPaid(i), i.pkg.amount) : 0); }, 0);
  return { pkg: p, fee: p.yearly, paid: paid, bal: Math.max(0, p.yearly - paid) };
}
function invoicedParts(studentId, pkgId) { // {plan:{idx:invoiceNo}}
  var map = { full: {}, half: {}, inst: {} };
  db.invoices.forEach(function (i) { if (i.studentId === studentId && i.pkg && i.pkg.id === pkgId) i.pkg.parts.forEach(function (k) { map[i.pkg.plan][k] = i.no; }); });
  return map;
}
function dcFee(cat, hours) { var r = db.daycare.rows.find(function (x) { return String(x.hours) === String(hours); }); return r ? num(r.fees[cat]) : 0; }

/* ---------- router ---------- */
var IC = {
  dashboard: '<path d="M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z"/>',
  students: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M17 11a3 3 0 1 0 0-6M22 21c0-3-2-5-4-5.6"/>',
  staff: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
  packages: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  daycare: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  invoices: '<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6M9 13h7M9 17h7"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'
};
var VIEWS = { dashboard: ['Dashboard', vDash], students: ['Students', vStudents], corporates: ['Corporates', vCorporates], staff: ['Staff & roles', vStaff], packages: ['Fee packages', vPackages], daycare: ['Day care fees', vDaycare], invoices: ['Invoices', vInvoices], accounts: ['Login accounts', vAccounts], settings: ['Settings', vSettings] };
IC.accounts = IC.students;
IC.corporates = '<path d="M3 21h18M5 21V5l7-3 7 3v16"/><path d="M9 9h1M14 9h1M9 13h1M14 13h1M10 21v-4h4v4"/>';
var activeView;
var q = {};
function renderReadOnly(section, el) {
  if (can(section, true)) return;
  $('#top-acts').replaceChildren();
  var selectors = {
    students: '[data-e], [data-d], #add2',
    staff: '[data-e], [data-d], [data-rd], #rf',
    packages: '[data-ri], [data-ai], [data-dp]',
    daycare: '[data-cd], [data-rd], #ar, #ac',
    invoices: '[data-ip], [data-id]',
    corporates: '#cadd, #cbnew, [data-cbn], [data-ce], [data-cdel], [data-cbp], [data-cbd], #cseq-card'
  };
  $$(selectors[section] || '[data-unused]', el).forEach(function (node) { node.remove(); });
  if (section === 'packages' || section === 'daycare') {
    $$('input', el).forEach(function (input) { input.readOnly = true; input.onchange = null; });
    $('.hint', el).textContent = section === 'packages'
      ? 'View only · Annual fees, installment amounts and due dates.'
      : 'View only · Monthly fee (₹) by hours per day.';
  }
}
function route() {
  if (!account || !db) return;
  var v = location.hash.slice(1) || 'dashboard';
  activeView = Object.hasOwn(VIEWS, v) && can(v) ? v : 'dashboard';
  $('#nav').innerHTML = Object.keys(VIEWS).filter(function (k) { return k === 'dashboard' || can(k); }).map(function (k) {
    return '<a href="#' + k + '" class="' + (k === activeView ? 'on' : '') + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + IC[k] + '</svg>' + VIEWS[k][0] + '</a>';
  }).join('');
  $('#title').textContent = VIEWS[activeView][0];
  $('#top-acts').innerHTML = '';
  $('#side').classList.remove('open');
  $('.top [data-act="new-invoice"]').classList.toggle('hide', !can('invoices', true));
  var el = $('#view');
  if (activeView === 'dashboard' && !account.admin) {
    el.innerHTML = '<div class="card"><h3>Welcome, ' + esc(account.name) + '</h3><p>' +
      (Object.keys(VIEWS).some(function (key) { return can(key); }) ? 'Choose an available section from the menu.' : 'Ask the administrator to assign access for your account.') + '</p></div>';
    return;
  }
  VIEWS[activeView][1](el);
  renderReadOnly(activeView, el);
}
function rerender() { route(); }
addEventListener('hashchange', route);
$('#menu').onclick = function () { $('#side').classList.toggle('open'); };
$('#lock-btn').onclick = async function () {
  try { await writes; await api('logout', 'POST'); signedOut(); }
  catch (error) { toast(error.message); }
};
document.addEventListener('click', function (e) { var b = e.target.closest('[data-act="new-invoice"]'); if (b && can('invoices', true)) invoiceForm(b.dataset.sid); });
window.addEventListener('focus', async function () {
  if (!account) return;
  try { await api('state'); }
  catch (error) { if (error.status === 401) signedOut(error.message); }
});

/* ---------- Dashboard ---------- */
function vDash(el) {
  var act = db.students.filter(function (s) { return s.status !== 'Left'; });
  var billed = 0, got = 0; db.invoices.forEach(function (i) { billed += invTotal(i); got += invPaid(i); });
  if (can('corporates')) db.corpBills.forEach(function (b) { billed += num(b.total); got += num(b.received); });
  var byPkg = db.packages.map(function (p) { return { p: p, n: act.filter(function (s) { return s.type !== 'daycare' && s.pkgId === p.id; }).length }; });
  var dcN = act.filter(function (s) { return s.type !== 'preschool'; }).length;
  var dues = act.map(function (s) { return { s: s, a: pkgAccount(s) }; }).filter(function (x) { return x.a && x.a.bal > 0; }).sort(function (a, b) { return b.a.bal - a.a.bal; }).slice(0, 8);
  var recent = db.invoices.slice().reverse().slice(0, 6);
  var maxN = Math.max(1, dcN, Math.max.apply(null, byPkg.map(function (x) { return x.n; })));
  var pct = billed ? Math.round(got / billed * 100) : 0, h = new Date().getHours();
  var ic = function (d) { return '<i class="si"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg></i>'; };
  var bar = function (name, sub, n, c) { return '<div class="pbar"><div class="row"><span><b>' + esc(name) + '</b> <span class="muted">' + esc(sub) + '</span></span><span class="sp"></span><b>' + n + '</b></div><div class="track"><span style="width:' + (n / maxN * 100) + '%;background:' + c + '"></span></div></div>'; };
  var cols = ['#6C4CF1', '#FF8A5B', '#1EB980', '#2F9BFF'];
  el.innerHTML =
    '<div class="hero-card"><div><small>' + new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + '</small><h2>' + (h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening') + ' 👋</h2><p>Here is what is happening at ' + esc(db.settings.school || 'your school') + ' today.</p>' +
    '<div class="row"><button class="btn y" data-act="new-invoice">+ New invoice</button><a class="btn glass" href="#students">Manage students</a></div></div>' +
    '<div class="ring" style="--v:' + pct + '"><div><b>' + pct + '%</b><small>fees collected</small></div></div></div>' +
    '<div class="grid g4" style="margin-bottom:18px">' +
    '<div class="card stat c1">' + ic(IC.students) + '<small>Active students</small><b>' + act.length + '</b></div>' +
    '<div class="card stat c2">' + ic(IC.staff) + '<small>Staff members</small><b>' + db.staff.filter(function (s) { return s.status !== 'Left'; }).length + '</b></div>' +
    '<div class="card stat c3">' + ic('<path d="M20 6 9 17l-5-5"/>') + '<small>Collected</small><b>' + inr(got) + '</b></div>' +
    '<div class="card stat c4">' + ic('<circle cx="12" cy="12" r="9"/><path d="M12 7v5M12 16h.01"/>') + '<small>Pending on invoices</small><b>' + inr(billed - got) + '</b></div></div>' +
    '<div class="grid g2">' +
    '<div class="card"><h3>Students by program</h3>' + byPkg.map(function (x, i) { return bar(x.p.name, x.p.age, x.n, cols[i % 4]); }).join('') + bar('Day Care', 'all categories', dcN, '#FFC93C') + '</div>' +
    '<div class="card"><h3>Package fee balances</h3>' + (dues.length ? dues.map(function (x) { return '<div class="due"><span class="av">' + esc((x.s.name || '?').charAt(0).toUpperCase()) + '</span><span><b>' + esc(x.s.name) + '</b><small class="muted">' + esc(x.a.pkg.name) + '</small></span><span class="sp"></span><b class="amt">' + inr(x.a.bal) + '</b><button class="btn sm" data-act="new-invoice" data-sid="' + x.s.id + '">Invoice</button></div>'; }).join('') : '<div class="empty"><span class="em">🎉</span><b>All clear</b>No outstanding package fees.</div>') + '</div>' +
    '</div><div class="card" style="margin-top:18px"><div class="row" style="margin-bottom:12px"><h3 style="margin:0">Recent invoices</h3><span class="sp"></span><a class="btn g sm" href="#invoices">See all →</a></div>' + invTable(recent) + '</div>' + corpDashCard();
  bindInvTable(el);
}

/* ---------- Students ---------- */
function studentFields() {
  return [
    { n: 'name', l: "Child's full name", req: 1 }, { n: 'dob', l: 'Date of birth', type: 'date' },
    { n: 'gender', l: 'Gender', type: 'select', ph: 'Select', opts: ['Girl', 'Boy'] }, { n: 'admission', l: 'Admission date', type: 'date', def: today() },
    { sec: 'Parent / guardian' }, { n: 'parent', l: 'Parent name', req: 1 }, { n: 'phone', l: 'Mobile', type: 'tel', req: 1, ph: '10-digit number' }, { n: 'mother', l: "Mother's name" },
    { n: 'email', l: 'Email', type: 'email' }, { n: 'address', l: 'Address', full: 1 },
    { sec: 'Enrolment' }, { n: 'type', l: 'Enrolled for', type: 'select', opts: [{ v: 'preschool', l: 'Preschool program' }, { v: 'daycare', l: 'Day care only' }, { v: 'both', l: 'Preschool + Day care' }], def: 'preschool' },
    { n: 'pkgId', l: 'Program / package', type: 'select', ph: 'Select program', opts: db.packages.map(function (p) { return { v: p.id, l: p.name + ' · ' + p.year + ' · ' + inr(p.yearly) }; }) },
    { n: 'dcCat', l: 'Day care category', type: 'select', ph: 'Select', opts: db.daycare.cats.map(function (c) { return { v: c.id, l: c.name }; }) },
    { n: 'dcHours', l: 'Day care hours / day', type: 'select', ph: 'Select', opts: db.daycare.rows.map(function (r) { return { v: r.hours, l: r.hours + ' hours' }; }) },
    { sec: 'Corporate partner' }, { n: 'corpId', l: 'Corporate partner', type: 'select', ph: 'None — family pays directly', opts: (db.corporates || []).map(function (c) { return { v: c.id, l: c.name }; }) },
    { n: 'corpFee', l: 'Corporate monthly fee (₹)', type: 'number', ph: 'Blank = corporate default' },
    { n: 'status', l: 'Status', type: 'select', opts: ['Active', 'Left'], def: 'Active' }, { n: 'notes', l: 'Notes', type: 'textarea', full: 1 }
  ];
}
function toggleEnrol(root) { var t = $('[name=type]', root).value; $('[name=pkgId]', root).closest('label').style.display = t === 'daycare' ? 'none' : ''; ['dcCat', 'dcHours'].forEach(function (n) { $('[name=' + n + ']', root).closest('label').style.display = t === 'preschool' ? 'none' : ''; }); $('[name=corpFee]', root).closest('label').style.display = $('[name=corpId]', root).value ? '' : 'none'; }
function studentForm(s, done) {
  if (!can('students', true)) return;
  var m = modal(s ? 'Edit student' : 'Add student', '<form class="form" id="sf">' + studentFields().map(function (f) { return field(f, s && s[f.n]); }).join('') + '</form>', '<button class="btn g" data-x>Cancel</button><button class="btn" id="sv">Save student</button>', 720);
  var f = $('#sf', m); toggleEnrol(f); $('[name=type]', f).onchange = $('[name=corpId]', f).onchange = function () { toggleEnrol(f); };
  $('#sv', m).onclick = function () {
    var d = readForm(f);
    if (!d.name || !d.parent || !/^[6-9]\d{9}$/.test(d.phone)) { toast(!d.name || !d.parent ? 'Name and parent name are required' : 'Enter a valid 10-digit mobile number'); return; }
    if (d.type !== 'daycare' && !d.pkgId) { toast('Select a program'); return; }
    if (d.type !== 'preschool' && (!d.dcCat || !d.dcHours)) { toast('Select day care category and hours'); return; }
    if (s) Object.assign(s, d); else { s = Object.assign({ id: uid(), created: today() }, d); db.students.push(s); }
    save({ scope: 'students' }); m.remove(); toast('Student saved'); done ? done(s) : rerender();
  };
}
function vStudents(el) {
  $('#top-acts').innerHTML = '<button class="btn" id="add">+ Add student</button>'; $('#add').onclick = function () { studentForm(); };
  var st = q.students || (q.students = { t: '', f: 'all' });
  var list = db.students.filter(function (s) {
    var t = st.t.toLowerCase(); if (t && (s.name + ' ' + s.parent + ' ' + (s.mother || '') + ' ' + s.phone + ' ' + corpName(s.corpId)).toLowerCase().indexOf(t) < 0) return false;
    if (st.f.indexOf('corp:') === 0) return s.corpId === st.f.slice(5) && s.status !== 'Left';
    if (st.f === 'all') return true; if (st.f === 'left') return s.status === 'Left'; if (st.f === 'daycare') return s.type !== 'preschool' && s.status !== 'Left';
    return s.pkgId === st.f && s.type !== 'daycare' && s.status !== 'Left';
  });
  el.innerHTML = '<div class="toolbar"><input class="in" id="q" placeholder="Search name, parent or mobile…" value="' + esc(st.t) + '"><select class="in" id="fl" style="max-width:240px"><option value="all">All students</option>' + db.packages.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>'; }).join('') + '<option value="daycare">Day care</option>' + (db.corporates || []).map(function (c) { return '<option value="corp:' + esc(c.id) + '">Corporate · ' + esc(c.name) + '</option>'; }).join('') + '<option value="left">Left</option></select></div>' +
    (db.students.length ? '<div class="tbl-w"><table class="tbl"><thead><tr><th>Student</th><th>Parent</th><th>Enrolled for</th><th class="num">Package fee</th><th class="num">Paid</th><th class="num">Balance</th><th></th></tr></thead><tbody>' +
      (list.map(function (s) { var a = can('packages') && can('invoices') ? pkgAccount(s) : null; return '<tr><td><div class="who"><span class="av">' + esc((s.name || '?').charAt(0).toUpperCase()) + '</span><div><b>' + esc(s.name) + '</b>' + (s.status === 'Left' ? ' <span class="badge b-n">Left</span>' : '') + '<div class="muted">' + (s.dob ? 'DOB ' + fdate(s.dob) : '') + '</div></div></div></td><td>' + esc(s.parent) + '<div class="muted">' + esc(s.phone) + '</div></td><td>' + esc(studentLabel(s)) + (s.corpId && corpName(s.corpId) ? '<div><span class="badge b-y">🏢 ' + esc(corpName(s.corpId)) + '</span></div>' : '') + '</td><td class="num">' + (a ? inr(a.fee) : '—') + '</td><td class="num">' + (a ? inr(a.paid) : '—') + '</td><td class="num">' + (a ? (a.bal ? '<b style="color:var(--bad)">' + inr(a.bal) + '</b>' : '<span class="badge b-paid">Cleared</span>') : '—') + '</td><td><div class="acts"><button class="btn sm" data-act="new-invoice" data-sid="' + esc(s.id) + '">Invoice</button><button class="btn g sm" data-e="' + esc(s.id) + '">Edit</button><button class="btn r sm" data-d="' + esc(s.id) + '">✕</button></div></td></tr>'; }).join('') || '<tr><td colspan="7" class="empty">No students match.</td></tr>') +
      '</tbody></table></div>' : '<div class="card empty"><b>No students yet</b>Add your first student, or create an invoice and save the student from there.<br><br><button class="btn" id="add2">+ Add student</button></div>');
  $('#fl', el).value = st.f;
  if (!can('invoices', true)) $$('[data-act="new-invoice"]', el).forEach(function (button) { button.remove(); });
  $('#q', el).oninput = function (e) { st.t = e.target.value; var p = e.target.selectionStart; vStudents(el); renderReadOnly('students', el); var i = $('#q', el); i.focus(); i.setSelectionRange(p, p); };
  $('#fl', el).onchange = function (e) { st.f = e.target.value; vStudents(el); renderReadOnly('students', el); };
  var a2 = $('#add2', el); a2 && (a2.onclick = function () { studentForm(); });
  $$('[data-e]', el).forEach(function (b) { b.onclick = function () { studentForm(byId(db.students, b.dataset.e)); }; });
  $$('[data-d]', el).forEach(function (b) { b.onclick = function () { confirmDel('student', function () { db.students = db.students.filter(function (x) { return x.id !== b.dataset.d; }); save(); rerender(); }); }; });
}

/* ---------- Staff & roles ---------- */
function vStaff(el) {
  $('#top-acts').innerHTML = '<button class="btn" id="add">+ Add staff</button>'; $('#add').onclick = function () { staffForm(); };
  el.innerHTML = '<div class="grid" style="grid-template-columns:minmax(0,1fr) 300px;align-items:start" id="sg"><div>' +
    (db.staff.length ? '<div class="tbl-w"><table class="tbl"><thead><tr><th>Name</th><th>Role</th><th>Contact</th><th>Joined</th><th class="num">Salary / month</th><th></th></tr></thead><tbody>' + db.staff.map(function (s) { return '<tr><td><b>' + esc(s.name) + '</b>' + (s.status === 'Left' ? ' <span class="badge b-n">Left</span>' : '') + '</td><td><span class="badge b-p">' + esc(s.role) + '</span></td><td>' + esc(s.phone) + '<div class="muted">' + esc(s.email) + '</div></td><td>' + fdate(s.joined) + '</td><td class="num">' + (s.salary ? inr(s.salary) : '—') + '</td><td><div class="acts"><button class="btn g sm" data-e="' + esc(s.id) + '">Edit</button><button class="btn r sm" data-d="' + esc(s.id) + '">✕</button></div></td></tr>'; }).join('') + '</tbody></table></div>'
      : '<div class="card empty"><b>No staff yet</b>Add teachers, caretakers and other staff with their roles.</div>') +
    '</div><div class="card"><h3>Roles</h3>' + db.roles.map(function (r, i) { var n = db.staff.filter(function (s) { return s.role === r; }).length; return '<div class="row" style="padding:6px 0;border-bottom:1px dashed var(--line)"><span>' + esc(r) + '</span><span class="sp"></span><span class="badge b-n">' + n + '</span><button class="btn g sm" data-rd="' + i + '" title="Remove role">✕</button></div>'; }).join('') +
    '<form class="row" id="rf" style="margin-top:12px"><input class="in" id="rn" placeholder="New role" style="flex:1"><button class="btn sm">Add</button></form></div></div>';
  if (innerWidth < 900) $('#sg', el).style.gridTemplateColumns = '1fr';
  $('#rf', el).onsubmit = function (e) { e.preventDefault(); var v = $('#rn', el).value.trim(); if (v && db.roles.indexOf(v) < 0) { db.roles.push(v); save(); rerender(); } };
  $$('[data-rd]', el).forEach(function (b) { b.onclick = function () { var r = db.roles[+b.dataset.rd]; if (db.staff.some(function (s) { return s.role === r; })) return toast('Role is in use — change those staff first'); db.roles.splice(+b.dataset.rd, 1); save(); rerender(); }; });
  $$('[data-e]', el).forEach(function (b) { b.onclick = function () { staffForm(byId(db.staff, b.dataset.e)); }; });
  $$('[data-d]', el).forEach(function (b) { b.onclick = function () { confirmDel('staff member', function () { db.staff = db.staff.filter(function (x) { return x.id !== b.dataset.d; }); save(); rerender(); }); }; });
}
function staffForm(s) {
  var F = [{ n: 'name', l: 'Full name', req: 1 }, { n: 'role', l: 'Role', type: 'select', req: 1, ph: 'Select role', opts: db.roles }, { n: 'phone', l: 'Mobile', type: 'tel' }, { n: 'email', l: 'Email', type: 'email' }, { n: 'joined', l: 'Joining date', type: 'date', def: today() }, { n: 'salary', l: 'Salary / month (₹)', type: 'number' }, { n: 'qual', l: 'Qualification' }, { n: 'status', l: 'Status', type: 'select', opts: ['Active', 'Left'], def: 'Active' }, { n: 'notes', l: 'Notes', type: 'textarea', full: 1 }];
  var m = modal(s ? 'Edit staff' : 'Add staff', '<form class="form" id="ff">' + F.map(function (f) { return field(f, s && s[f.n]); }).join('') + '</form>', '<button class="btn g" data-x>Cancel</button><button class="btn" id="sv">Save</button>');
  $('#sv', m).onclick = function () { var d = readForm($('#ff', m)); if (!d.name || !d.role) return toast('Name and role are required'); if (s) Object.assign(s, d); else db.staff.push(Object.assign({ id: uid() }, d)); save({ scope: 'staff' }); m.remove(); toast('Staff saved'); rerender(); };
}

/* ---------- Packages ---------- */
var pkgOpen = {};
function vPackages(el) {
  $('#top-acts').innerHTML = '<button class="btn" id="add">+ Add package</button>';
  $('#add').onclick = function () { db.packages.push(pkg('NEW', 'New package', '', 0, inst(0, 0, 0))); save(); rerender(); };
  var COL = ['#6C4CF1', '#FF7A45', '#14A363', '#2F9BFF', '#E0488B', '#C27A0E'];
  el.innerHTML = '<div class="hint">✏️ Edit any value — it saves automatically. Invoices already created keep the fees they were made with.</div><div class="grid g2">' + db.packages.map(function (p, pi) {
    var sum = p.inst.reduce(function (t, i) { return t + num(i.amount); }, 0), ok = sum === num(p.yearly), c = COL[pi % COL.length];
    var money = function (attrs, v) { return '<span class="money"><i>₹</i><input class="in" type="number" min="0" ' + attrs + ' value="' + esc(v) + '"></span>'; };
    return '<div class="card pkg" data-p="' + pi + '" style="--c:' + c + '">' +
      '<div class="pkg-h"><span class="pkg-code">' + esc(p.code || '—') + '</span><div class="sp"><h3>' + esc(p.name) + '</h3><small>' + esc(p.age || 'Age group not set') + ' · ' + esc(p.year || '') + '</small></div><div class="pkg-fee"><small>Yearly fee</small><b>' + inr(p.yearly) + '</b></div></div>' +
      '<div class="pkg-split">' + (sum ? p.inst.map(function (it) { return '<span style="flex:' + Math.max(num(it.amount), 0.0001) + '" title="' + esc(it.label) + ' · ' + inr(it.amount) + '"></span>'; }).join('') : '<span style="flex:1;opacity:.2"></span>') + '</div>' +
      '<details class="pkg-edit"' + (pkgOpen[pi] ? ' open' : '') + ' data-open="' + pi + '"><summary>Program details</summary><div class="form">' +
      field({ n: 'name', l: 'Program name' }, p.name) + field({ n: 'code', l: 'Short code' }, p.code) + field({ n: 'age', l: 'Age group' }, p.age) + field({ n: 'year', l: 'Academic year' }, p.year) +
      '<label class="full">Yearly fee' + money('name="yearly"', p.yearly) + '</label></div></details>' +
      '<div class="pkg-t">Installments</div>' +
      p.inst.map(function (it, ii) { return '<div class="irow"><span class="ino">' + (ii + 1) + '</span><input class="in" data-i="' + ii + '" data-k="label" value="' + esc(it.label) + '" placeholder="Label"><input class="in" type="date" data-i="' + ii + '" data-k="due" value="' + esc(it.due) + '">' + money('data-i="' + ii + '" data-k="amount"', it.amount) + '<button class="btn g ic sm" data-ri="' + ii + '" title="Remove">✕</button></div>'; }).join('') +
      '<div class="irow tot"><span></span><b>Total</b><span></span><b class="' + (ok ? 'ok' : 'bad') + '">' + inr(sum) + '</b><span></span></div>' +
      '<div class="pkg-t">Half payments <span class="muted">· 2 × ' + inr(Math.ceil(num(p.yearly) / 2)) + '</span></div>' +
      '<div class="halfs"><label>1st half due<input class="in" type="date" data-h="0" value="' + esc(p.half[0]) + '"></label><label>2nd half due<input class="in" type="date" data-h="1" value="' + esc(p.half[1]) + '"></label></div>' +
      '<div class="pkg-f"><button class="btn g sm" data-ai>+ Installment</button><span class="sp"></span><span class="badge ' + (ok ? 'b-paid">Matches yearly fee' : 'b-unpaid">Off by ' + inr(Math.abs(num(p.yearly) - sum))) + '</span><button class="btn r sm" data-dp>Delete</button></div></div>';
  }).join('') + '</div>';
  $$('[data-open]', el).forEach(function (d) { d.ontoggle = function () { pkgOpen[d.dataset.open] = d.open; }; });
  $$('[data-p]', el).forEach(function (card) {
    var p = db.packages[+card.dataset.p];
    $$('[name]', card).forEach(function (i) { i.onchange = function () { p[i.name] = i.name === 'yearly' ? num(i.value) : i.value; save(); rerender(); }; });
    $$('[data-h]', card).forEach(function (i) { i.onchange = function () { p.half[+i.dataset.h] = i.value; save(); }; });
    $$('[data-i]', card).forEach(function (i) { i.onchange = function () { p.inst[+i.dataset.i][i.dataset.k] = i.dataset.k === 'amount' ? num(i.value) : i.value; save(); rerender(); }; });
    $$('[data-ri]', card).forEach(function (b) { b.onclick = function () { p.inst.splice(+b.dataset.ri, 1); save(); rerender(); }; });
    $('[data-ai]', card).onclick = function () { p.inst.push({ label: (p.inst.length + 1) + 'th Installment', due: '', amount: 0 }); save(); rerender(); };
    $('[data-dp]', card).onclick = function () { if (db.students.some(function (s) { return s.pkgId === p.id; })) return toast('Students are using this package'); confirmDel('package', function () { db.packages.splice(db.packages.indexOf(p), 1); save(); rerender(); }); };
  });
}

/* ---------- Day care ---------- */
function vDaycare(el) {
  var D = db.daycare;
  el.innerHTML = '<div class="hint">🕒 Monthly fee (₹) by hours per day. Click any cell to edit — it saves automatically.</div><div class="tbl-w"><table class="tbl grid-tbl"><thead><tr><th>Hours / day</th>' + D.cats.map(function (c, ci) { return '<th><div class="row" style="flex-wrap:nowrap"><input class="in" data-cn="' + ci + '" value="' + esc(c.name) + '" style="min-width:150px;text-transform:none;font-weight:800"><button class="btn g sm" data-cd="' + ci + '" title="Remove column">✕</button></div></th>'; }).join('') + '<th></th></tr></thead><tbody>' +
    D.rows.map(function (r, ri) { return '<tr><td><input class="in" type="number" data-rh="' + ri + '" value="' + esc(r.hours) + '" style="max-width:90px"></td>' + D.cats.map(function (c) { return '<td><input class="in" type="number" data-r="' + ri + '" data-c="' + esc(c.id) + '" value="' + esc(r.fees[c.id]) + '" style="text-align:right"></td>'; }).join('') + '<td><button class="btn g sm" data-rd="' + ri + '">✕</button></td></tr>'; }).join('') +
    '</tbody></table></div><div class="row" style="margin-top:12px"><button class="btn g" id="ar">+ Add hours row</button><button class="btn g" id="ac">+ Add category</button></div>';
  $$('[data-r]', el).forEach(function (i) { i.onchange = function () { D.rows[+i.dataset.r].fees[i.dataset.c] = num(i.value); save(); }; });
  $$('[data-rh]', el).forEach(function (i) { i.onchange = function () { D.rows[+i.dataset.rh].hours = num(i.value); D.rows.sort(function (a, b) { return a.hours - b.hours; }); save(); rerender(); }; });
  $$('[data-cn]', el).forEach(function (i) { i.onchange = function () { D.cats[+i.dataset.cn].name = i.value; save(); }; });
  $$('[data-rd]', el).forEach(function (b) { b.onclick = function () { D.rows.splice(+b.dataset.rd, 1); save(); rerender(); }; });
  $$('[data-cd]', el).forEach(function (b) { b.onclick = function () { var c = D.cats[+b.dataset.cd]; if (db.students.some(function (s) { return s.dcCat === c.id; })) return toast('Students are using this category'); confirmDel('category', function () { D.cats.splice(+b.dataset.cd, 1); save(); rerender(); }); }; });
  $('#ar', el).onclick = function () { var last = D.rows[D.rows.length - 1]; D.rows.push({ hours: last ? last.hours + 1 : 1, fees: {} }); save(); rerender(); };
  $('#ac', el).onclick = function () { D.cats.push({ id: uid(), name: 'New category' }); save(); rerender(); };
}

/* ---------- Invoices ---------- */
function invTable(list) {
  if (!list.length) return '<div class="empty"><b>No invoices to display</b></div>';
  return '<div class="tbl-w"><table class="tbl"><thead><tr><th>Invoice</th><th>Date</th><th>Student</th><th>For</th><th class="num">Total</th><th class="num">Received</th><th>Status</th><th></th></tr></thead><tbody>' + list.map(function (i) {
    return '<tr><td><b>' + esc(i.no) + '</b></td><td>' + fdate(i.date) + '</td><td>' + esc(i.student.name) + '<div class="muted">' + esc(i.student.parent) + '</div></td><td>' + esc(i.forText) + '</td><td class="num">' + inr(i.total) + '</td><td class="num">' + inr(i.received) + '</td><td>' + badge(i.status) + '</td><td><div class="acts"><button class="btn sm" data-iv="' + esc(i.id) + '">View</button>' + (can('invoices', true) && i.status !== 'paid' ? '<button class="btn y sm" data-ip="' + esc(i.id) + '">Payment</button>' : '') + '<button class="btn r sm" data-id="' + esc(i.id) + '">✕</button></div></td></tr>';
  }).join('') + '</tbody></table></div>';
}
function bindInvTable(el) {
  $$('[data-iv]', el).forEach(function (b) { b.onclick = function () { viewInvoice(byId(db.invoices, b.dataset.iv)); }; });
  $$('[data-ip]', el).forEach(function (b) { b.onclick = function () { payForm(byId(db.invoices, b.dataset.ip)); }; });
  $$('[data-id]', el).forEach(function (b) { b.onclick = function () { confirmDel('invoice', function () { db.invoices = db.invoices.filter(function (x) { return x.id !== b.dataset.id; }); save({ scope: 'invoices' }); rerender(); }); }; });
}
function vInvoices(el) {
  var st = q.inv || (q.inv = { t: '', f: 'all' });
  var list = db.invoices.slice().reverse().filter(function (i) { var t = st.t.toLowerCase(); return (!t || (i.no + ' ' + i.student.name + ' ' + i.student.parent + ' ' + i.student.phone).toLowerCase().indexOf(t) >= 0) && (st.f === 'all' || i.status === st.f); });
  var tot = list.reduce(function (a, i) { a[0] += invTotal(i); a[1] += invPaid(i); return a; }, [0, 0]);
  el.innerHTML = '<div class="toolbar"><input class="in" id="q" placeholder="Search invoice no., student, parent…" value="' + esc(st.t) + '"><div class="seg" id="sf">' + [['all', 'All'], ['paid', 'Paid'], ['partial', 'Part paid'], ['unpaid', 'Unpaid']].map(function (x) { return '<button data-f="' + x[0] + '" class="' + (st.f === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div></div>' +
    '<div class="row muted" style="margin-bottom:10px">' + list.length + ' invoices · Billed ' + inr(tot[0]) + ' · Received ' + inr(tot[1]) + ' · Pending ' + inr(tot[0] - tot[1]) + '</div>' + invTable(list);
  $('#q', el).oninput = function (e) { st.t = e.target.value; var p = e.target.selectionStart; vInvoices(el); renderReadOnly('invoices', el); var i = $('#q', el); i.focus(); i.setSelectionRange(p, p); };
  $$('[data-f]', el).forEach(function (b) { b.onclick = function () { st.f = b.dataset.f; vInvoices(el); renderReadOnly('invoices', el); }; });
  bindInvTable(el);
}
function payForm(i) {
  if (!can('invoices', true) || !i) return;
  var due = invTotal(i) - invPaid(i);
  var m = modal('Record payment · ' + i.no, '<div class="sum" style="margin-bottom:14px"><div><span>Invoice total</span><b>' + inr(i.total) + '</b></div><div><span>Received so far</span><b>' + inr(i.received) + '</b></div><div><span>Balance</span><b>' + inr(due) + '</b></div></div><div class="form">' +
    field({ n: 'amt', l: 'Amount received now (₹)', type: 'number' }, due) + field({ n: 'mode', l: 'Payment mode', type: 'select', opts: ['Cash', 'UPI', 'Bank transfer', 'Cheque', 'Card'] }, i.mode) + field({ n: 'ref', l: 'Reference / UTR / cheque no.' }, '') + '</div>', '<button class="btn g" data-x>Cancel</button><button class="btn" id="sv">Save payment</button>', 480);
  $('#sv', m).onclick = function () { var d = readForm(m), a = num(d.amt); if (a <= 0) return toast('Enter an amount'); i.received = Math.min(invTotal(i), invPaid(i) + a); i.mode = d.mode; if (d.ref) i.ref = (i.ref ? i.ref + ', ' : '') + d.ref; i.status = i.received >= invTotal(i) ? 'paid' : 'partial'; i.payments = (i.payments || []).concat([{ date: today(), amt: a, mode: d.mode, ref: d.ref }]); save({ scope: 'invoices' }); m.remove(); toast('Payment recorded'); rerender(); };
}

/* invoice builder */
function invoiceForm(sid) {
  if (!can('invoices', true)) return;
  var s0 = sid ? byId(db.students, sid) : null;
  var f = { mode: s0 ? 'existing' : (db.students.length ? 'existing' : 'new'), sid: s0 ? s0.id : '', s: { name: '', parent: '', phone: '', email: '', address: '' }, saveStu: true,
    kind: 'package', pkgId: db.packages[0] && db.packages[0].id, plan: 'inst', parts: [], dcCat: db.daycare.cats[0] && db.daycare.cats[0].id, dcHours: db.daycare.rows[0] && db.daycare.rows[0].hours, dcMonths: 1, dcFrom: today().slice(0, 7),
    extras: [], discount: 0, date: today(), status: 'paid', received: '', pmode: 'Cash', ref: '', notes: '' };
  function fromStudent() {
    var s = byId(db.students, f.sid); if (!s) return;
    f.kind = s.type === 'daycare' ? 'daycare' : s.type === 'both' ? 'both' : 'package';
    if (s.pkgId) f.pkgId = s.pkgId; if (s.dcCat) f.dcCat = s.dcCat; if (s.dcHours) f.dcHours = s.dcHours;
    autoParts();
  }
  function autoParts() {
    var p = byId(db.packages, f.pkgId); f.parts = []; if (!p) return;
    var done = f.mode === 'existing' && f.sid ? invoicedParts(f.sid, p.id) : { full: {}, half: {}, inst: {} };
    if (f.plan === 'full') f.parts = done.full[0] ? [] : [0];
    else { var n = f.plan === 'half' ? 2 : p.inst.length; for (var k = 0; k < n; k++) if (!done[f.plan][k]) { f.parts = [k]; break; } }
  }
  if (s0) fromStudent(); else autoParts();

  function build() {
    var lines = [], p = byId(db.packages, f.pkgId), pk = null, sched = null;
    if ((f.kind === 'package' || f.kind === 'both') && p) {
      var head = p.name + (p.age ? ' (' + p.age + ')' : '') + ' — ' + p.year;
      var amt = 0, parts = f.parts.slice().sort();
      if (f.plan === 'full') { if (parts.length) { lines.push({ desc: head + ' · Yearly fee (full payment)', qty: 1, rate: p.yearly }); amt = p.yearly; } }
      else if (f.plan === 'half') { var h1 = Math.ceil(p.yearly / 2), hv = [h1, p.yearly - h1]; parts.forEach(function (k) { lines.push({ desc: head + ' · Half payment ' + (k + 1) + ' of 2 (due ' + fdate(p.half[k]) + ')', qty: 1, rate: hv[k] }); amt += hv[k]; }); sched = hv.map(function (v, k) { return { label: 'Half payment ' + (k + 1), due: p.half[k], amount: v, k: k }; }); }
      else { parts.forEach(function (k) { var it = p.inst[k]; lines.push({ desc: head + ' · ' + it.label + (it.due ? ' (due ' + fdate(it.due) + ')' : ''), qty: 1, rate: num(it.amount) }); amt += num(it.amount); }); sched = p.inst.map(function (it, k) { return { label: it.label, due: it.due, amount: num(it.amount), k: k }; }); }
      pk = { id: p.id, name: p.name, year: p.year, yearly: p.yearly, plan: f.plan, parts: parts, amount: amt, sched: sched };
    }
    if (f.kind === 'daycare' || f.kind === 'both') {
      var c = byId(db.daycare.cats, f.dcCat), fee = dcFee(f.dcCat, f.dcHours), mo = Math.max(1, Math.round(num(f.dcMonths)));
      var period = fmonth(f.dcFrom) + (mo > 1 ? ' – ' + fmonth(addMonths(f.dcFrom, mo - 1)) : '');
      lines.push({ desc: 'Day Care — ' + (c ? c.name : '') + ', ' + f.dcHours + ' hrs/day · ' + period, qty: mo, rate: fee, unit: 'month' });
    }
    f.extras.forEach(function (x) { if (x.desc || num(x.amt)) lines.push({ desc: x.desc || 'Other charge', qty: 1, rate: num(x.amt) }); });
    lines.forEach(function (l) { l.amt = num(l.qty) * num(l.rate); });
    var sub = lines.reduce(function (t, l) { return t + l.amt; }, 0), disc = Math.min(sub, Math.max(0, num(f.discount)));
    return { lines: lines, pkg: pk, sub: sub, disc: disc, total: sub - disc };
  }

  var m = modal('New invoice', '<div id="ib"></div>', '<button class="btn g" data-x>Cancel</button><button class="btn" id="mk">Create invoice</button>', 860);
  var box = $('#ib', m);
  function seg(key, opts) { return '<div class="seg" data-seg="' + key + '">' + opts.map(function (o) { return '<button type="button" data-val="' + o[0] + '" class="' + (f[key] === o[0] ? 'on' : '') + '">' + o[1] + '</button>'; }).join('') + '</div>'; }
  function draw() {
    var p = byId(db.packages, f.pkgId), done = f.mode === 'existing' && f.sid && p ? invoicedParts(f.sid, p.id) : { full: {}, half: {}, inst: {} };
    var h = '<div class="form">';
    h += '<div class="sec-t" style="border:none;margin:0;padding:0">1 · Student</div><div class="full">' + seg('mode', [['existing', 'Existing student'], ['new', 'New / walk-in']]) + '</div>';
    if (f.mode === 'existing') h += '<label class="full">Select student<select class="in" data-k="sid"><option value="">— Choose a student —</option>' + db.students.filter(function (s) { return s.status !== 'Left'; }).map(function (s) { return '<option value="' + esc(s.id) + '"' + (s.id === f.sid ? ' selected' : '') + '>' + esc(s.name) + ' · ' + esc(s.parent) + ' · ' + esc(studentLabel(s)) + '</option>'; }).join('') + '</select></label>';
    else h += ['name|Child\'s name *', 'parent|Parent name *', 'phone|Mobile *', 'email|Email', 'address|Address'].map(function (x) { var a = x.split('|'); return '<label' + (a[0] === 'address' ? ' class="full"' : '') + '>' + a[1] + '<input class="in" data-s="' + a[0] + '" value="' + esc(f.s[a[0]]) + '"' + (a[0] === 'phone' ? ' inputmode="numeric" maxlength="10"' : '') + '></label>'; }).join('') + '<label class="chk full' + (f.saveStu ? ' on' : '') + '"><input type="checkbox" data-k="saveStu"' + (f.saveStu ? ' checked' : '') + '> Also save to Students list</label>';
    h += '<div class="sec-t">2 · Fees</div><div class="full">' + seg('kind', [['package', 'Preschool package'], ['daycare', 'Day care only'], ['both', 'Package + Day care'], ['other', 'Other charges']]) + '</div>';
    if ((f.kind === 'package' || f.kind === 'both') && p) {
      h += '<label>Program<select class="in" data-k="pkgId">' + db.packages.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === f.pkgId ? ' selected' : '') + '>' + esc(x.name) + ' · ' + esc(x.year) + ' · ' + inr(x.yearly) + '/yr</option>'; }).join('') + '</select></label><div class="fl">Payment plan' + seg('plan', [['full', 'Full'], ['half', 'Half (2 parts)'], ['inst', 'Installments']]) + '</div>';
      var opts = f.plan === 'full' ? [{ k: 0, t: 'Full yearly fee', a: p.yearly }] : f.plan === 'half' ? [0, 1].map(function (k) { var h1 = Math.ceil(p.yearly / 2); return { k: k, t: 'Half ' + (k + 1) + ' · due ' + fdate(p.half[k]), a: k ? p.yearly - h1 : h1 }; }) : p.inst.map(function (it, k) { return { k: k, t: it.label + ' · due ' + fdate(it.due), a: it.amount }; });
      h += '<div class="full fl">This invoice covers<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px">' + opts.map(function (o) { var on = f.parts.indexOf(o.k) >= 0, d = done[f.plan][o.k]; return '<label class="chk' + (on ? ' on' : '') + '"><input type="checkbox" data-part="' + o.k + '"' + (on ? ' checked' : '') + '><span style="flex:1">' + esc(o.t) + (d ? '<br><span class="muted">Already invoiced · ' + esc(d) + '</span>' : '') + '</span><b>' + inr(o.a) + '</b></label>'; }).join('') + '</div></div>';
    }
    if (f.kind === 'daycare' || f.kind === 'both') {
      h += '<label>Day care category<select class="in" data-k="dcCat">' + db.daycare.cats.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === f.dcCat ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></label>' +
        '<label>Hours per day<select class="in" data-k="dcHours">' + db.daycare.rows.map(function (r) { return '<option value="' + esc(r.hours) + '"' + (String(r.hours) === String(f.dcHours) ? ' selected' : '') + '>' + esc(r.hours) + ' hours · ' + inr(r.fees[f.dcCat]) + '/month</option>'; }).join('') + '</select></label>' +
        '<label>From month<input class="in" type="month" data-k="dcFrom" value="' + esc(f.dcFrom) + '"></label><label>Number of months<input class="in" type="number" min="1" max="12" data-k="dcMonths" value="' + esc(f.dcMonths) + '"></label>';
    }
    h += '<div class="full fl">Other charges (admission, uniform, books, transport…)' + f.extras.map(function (x, i) { return '<div class="row" style="flex-wrap:nowrap"><input class="in" data-x-d="' + i + '" placeholder="Description" value="' + esc(x.desc) + '"><input class="in" type="number" data-x-a="' + i + '" placeholder="₹" value="' + esc(x.amt) + '" style="max-width:140px"><button type="button" class="btn g ic" data-x-r="' + i + '">✕</button></div>'; }).join('') + '<div><button type="button" class="btn g sm" data-x-add>+ Add charge</button></div></div>';
    h += '<label>Discount (₹)<input class="in" type="number" data-k="discount" value="' + esc(f.discount || '') + '" placeholder="0"></label><label>Invoice date<input class="in" type="date" data-k="date" value="' + esc(f.date) + '"></label>';
    h += '<div class="sec-t">3 · Payment</div><div class="full">' + seg('status', [['paid', 'Paid in full'], ['partial', 'Part paid'], ['unpaid', 'Not paid yet']]) + '</div>';
    if (f.status !== 'unpaid') h += '<label>Payment mode<select class="in" data-k="pmode">' + ['Cash', 'UPI', 'Bank transfer', 'Cheque', 'Card'].map(function (x) { return '<option' + (x === f.pmode ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></label><label>Reference / UTR / cheque no.<input class="in" data-k="ref" value="' + esc(f.ref) + '"></label>' + (f.status === 'partial' ? '<label>Amount received (₹)<input class="in" type="number" data-k="received" value="' + esc(f.received) + '"></label>' : '');
    h += '<label class="full">Notes on invoice<input class="in" data-k="notes" value="' + esc(f.notes) + '"></label>';
    h += '<div class="full sum" id="sum"></div></div>';
    box.innerHTML = h; summary();
  }
  function summary() {
    var b = build();
    var saveStudent = $('[data-k=saveStu]', box);
    if (saveStudent && !can('students', true)) saveStudent.closest('label').remove();
    $('#sum', box).innerHTML = (b.lines.length ? b.lines.map(function (l) { return '<div><span>' + esc(l.desc) + (l.qty > 1 ? ' × ' + l.qty : '') + '</span><span>' + inr(l.amt) + '</span></div>'; }).join('') : '<div class="muted">Nothing selected yet</div>') + (b.disc ? '<div><span>Discount</span><span>− ' + inr(b.disc) + '</span></div>' : '') + '<div class="tot"><span>Total</span><span>' + inr(b.total) + '</span></div>';
  }
  box.addEventListener('click', function (e) {
    var sb = e.target.closest('[data-seg] button'); if (sb) { var k = sb.parentNode.dataset.seg; f[k] = sb.dataset.val; if (k === 'plan' || k === 'kind') autoParts(); if (k === 'mode' && f.mode === 'new') f.sid = ''; draw(); return; }
    if (e.target.closest('[data-x-add]')) { f.extras.push({ desc: '', amt: '' }); draw(); return; }
    var xr = e.target.closest('[data-x-r]'); if (xr) { f.extras.splice(+xr.dataset.xR, 1); draw(); }
  });
  box.addEventListener('change', function (e) {
    var t = e.target, k = t.dataset.k;
    if (t.dataset.part != null) { var n = +t.dataset.part, i = f.parts.indexOf(n); if (t.checked && i < 0) f.parts.push(n); if (!t.checked && i >= 0) f.parts.splice(i, 1); draw(); return; }
    if (k === 'saveStu') { f.saveStu = t.checked; draw(); return; }
    if (k) { f[k] = t.value; if (k === 'sid') fromStudent(); if (k === 'pkgId') autoParts(); if (['sid', 'pkgId', 'dcCat'].indexOf(k) >= 0) draw(); else summary(); }
  });
  box.addEventListener('input', function (e) {
    var t = e.target;
    if (t.dataset.s) { f.s[t.dataset.s] = t.dataset.s === 'phone' ? (t.value = t.value.replace(/\D/g, '').slice(0, 10)) : t.value; return; }
    if (t.dataset.xD != null) f.extras[+t.dataset.xD].desc = t.value; else if (t.dataset.xA != null) f.extras[+t.dataset.xA].amt = t.value; else if (t.dataset.k && t.type !== 'checkbox') f[t.dataset.k] = t.value;
    summary();
  });
  draw();

  $('#mk', m).onclick = async function () {
    f.saveStu = f.saveStu && can('students', true);
    var stu;
    if (f.mode === 'existing') { stu = byId(db.students, f.sid); if (!stu) return toast('Choose a student'); }
    else {
      if (!f.s.name || !f.s.parent) return toast("Enter child's name and parent name"); if (!/^[6-9]\d{9}$/.test(f.s.phone)) return toast('Enter a valid 10-digit mobile number');
      stu = Object.assign({ id: uid(), created: today(), status: 'Active', admission: f.date, type: f.kind === 'daycare' ? 'daycare' : f.kind === 'both' ? 'both' : 'preschool' }, f.s);
      if (f.kind !== 'daycare') stu.pkgId = f.pkgId; if (f.kind === 'daycare' || f.kind === 'both') { stu.dcCat = f.dcCat; stu.dcHours = f.dcHours; }
    }
    var b = build(); if (!b.lines.length || b.total <= 0) return toast('Add at least one fee to the invoice');
    var dup = b.pkg && f.mode === 'existing' ? b.pkg.parts.filter(function (k) { return invoicedParts(stu.id, b.pkg.id)[b.pkg.plan][k]; }) : [];
    if (dup.length && !m.dataset.ok) { m.dataset.ok = 1; return toast('Some selected parts were already invoiced — click Create again to continue'); }
    var rec = f.status === 'paid' ? b.total : f.status === 'partial' ? Math.min(b.total, num(f.received)) : 0;
    if (f.status === 'partial' && rec <= 0) return toast('Enter the amount received');
    var S = db.settings, inv = {
      id: uid(), no: S.prefix + '-' + String(S.next).padStart(4, '0'), date: f.date, studentId: f.saveStu || f.mode === 'existing' ? stu.id : null,
      student: { name: stu.name, parent: stu.parent, phone: stu.phone, email: stu.email || '', address: stu.address || '', dob: stu.dob || '', gender: stu.gender || '', admission: stu.admission || '', type: stu.type || '', program: studentLabel(stu) },
      lines: b.lines, pkg: b.pkg, sub: b.sub, discount: b.disc, total: b.total, received: rec, status: rec >= b.total ? 'paid' : rec > 0 ? 'partial' : 'unpaid',
      mode: f.status === 'unpaid' ? '' : f.pmode, ref: f.status === 'unpaid' ? '' : f.ref, notes: f.notes,
      forText: [b.pkg ? b.pkg.name + ' · ' + ({ full: 'Full', half: 'Half', inst: 'Installment' }[b.pkg.plan]) : '', f.kind === 'daycare' || f.kind === 'both' ? 'Day care' : '', f.extras.length ? 'Other' : ''].filter(Boolean).join(' + ')
    };
    if (rec) inv.payments = [{ date: f.date, amt: rec, mode: inv.mode, ref: inv.ref }];
    if (f.mode !== 'existing' && f.saveStu) db.students.push(stu);
    S.next++; db.invoices.push(inv); $('#mk', m).disabled = true;
    if (!await save({ scope: 'invoices', createInvoice: true })) return;
    m.remove(); toast('Invoice ' + inv.no + ' created'); viewInvoice(inv);
    if ((location.hash || '#dashboard') !== '#invoices') location.hash = '#invoices'; else rerender();
  };
}

function invoiceHTML(i) {
  var S = db.settings, P = i.pkg, sn = i.student || {};
  var live = (i.studentId && byId(db.students, i.studentId)) || {};
  var g = function (k) { return sn[k] || live[k] || ''; };
  var kv = function (label, value, raw) { return value === '' || value == null ? '' : '<div class="kv"><span>' + esc(label) + '</span><b>' + (raw ? value : esc(value)) + '</b></div>'; };
  var sec = function (title, body) { return body ? '<section class="inv-sec"><h4>' + esc(title) + '</h4>' + body + '</section>' : ''; };
  var grid = function (body) { return body ? '<div class="kv-grid">' + body + '</div>' : ''; };
  var stLabel = { paid: 'Paid in full', partial: 'Part paid', unpaid: 'Unpaid' }[i.status];
  var color = { paid: '#1E9E61', partial: '#B7791F', unpaid: '#D23B3B' }[i.status];
  var bal = invTotal(i) - invPaid(i);
  var plan = P ? { full: 'Full yearly payment', half: 'Half yearly (2 parts)', inst: 'Installments' }[P.plan] : '';
  var enrol = g('type') ? { preschool: 'Preschool program', daycare: 'Day care only', both: 'Preschool + Day care' }[g('type')] : '';
  var program = g('program') || (live.id ? studentLabel(live) : '') || (P ? P.name : '');
  var dueDates = P && P.sched ? P.sched.filter(function (r) { return P.parts.indexOf(r.k) >= 0 && r.due; }).map(function (r) { return r.due; }).sort() : [];
  var gender = g('gender'), dob = g('dob'), adm = g('admission');

  var head = '<header class="inv-h"><img src="../assets/logo.png" alt=""><div class="sch"><b>' + esc(S.school) + '</b>' + (S.branch ? '<span>' + esc(S.branch) + '</span>' : '') + (S.address ? '<span>' + esc(S.address) + '</span>' : '') +
    '<span>' + [S.phone && 'Phone: ' + esc(S.phone), S.email && 'Email: ' + esc(S.email)].filter(Boolean).join(' · ') + '</span>' + (S.gstin ? '<span>GSTIN: ' + esc(S.gstin) + '</span>' : '') + '</div></header>' +
    '<div class="inv-t"><h2>' + (i.status === 'paid' ? 'FEE RECEIPT' : 'FEE INVOICE') + '</h2><span class="stamp" style="color:' + color + '">' + ({ paid: 'PAID', partial: 'PART PAID', unpaid: 'UNPAID' }[i.status]) + '</span></div>';

  var details = kv('Invoice number', i.no) + kv('Invoice date', fdate(i.date)) + (P ? kv('Academic year', P.year) + kv('Payment plan', plan) : '') +
    (i.status !== 'paid' && dueDates.length ? kv('Payment due by', fdate(dueDates[0])) : '') + kv('Invoice for', i.forText) + kv('Payment status', stLabel);

  var student = kv('Student name', g('name')) + kv('Date of birth', dob ? fdate(dob) : '') + kv('Gender', gender) + kv('Enrolled for', enrol) + kv('Program / class', program) +
    kv('Admission date', adm ? fdate(adm) : '') + kv('Parent / guardian', g('parent')) + kv('Mobile', g('phone')) + kv('Email', g('email')) + kv('Address', g('address'));

  var lines = '<table class="lines"><thead><tr><th>#</th><th>Description</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead><tbody>' + i.lines.map(function (l, k) { return '<tr><td>' + (k + 1) + '</td><td>' + esc(l.desc) + '</td><td class="r">' + esc(l.qty) + (l.unit ? ' ' + esc(l.unit) + (l.qty > 1 ? 's' : '') : '') + '</td><td class="r">' + inr(l.rate) + '</td><td class="r">' + inr(l.amt) + '</td></tr>'; }).join('') + '</tbody></table>' +
    '<div class="totals">' + kv('Subtotal', inr(i.sub)) + (i.discount ? kv('Discount', '− ' + inr(i.discount)) : '') + '<div class="kv gt"><span>Total amount</span><b>' + inr(i.total) + '</b></div>' + kv('Amount received', inr(i.received)) + '<div class="kv due"><span>Balance due</span><b>' + inr(bal) + '</b></div></div>' +
    '<div class="words">Amount in words: <b>Rupees ' + words(i.total) + ' only</b></div>';

  var pays = (i.payments || []).length ? '<table class="lines sm"><thead><tr><th>Date</th><th>Mode</th><th>Reference</th><th class="r">Amount</th></tr></thead><tbody>' + i.payments.map(function (p) { return '<tr><td>' + fdate(p.date) + '</td><td>' + esc(p.mode || '—') + '</td><td>' + esc(p.ref || '—') + '</td><td class="r">' + inr(p.amt) + '</td></tr>'; }).join('') + '</tbody></table>' : '';
  var payment = pays || grid(kv('Payment mode', i.mode) + kv('Reference / UTR', i.ref)) || '<p>No payment received yet. Balance due: <b>' + inr(bal) + '</b></p>';

  var account = '', sched = '';
  if (P) {
    var related = i.studentId ? db.invoices.filter(function (o) { return o.studentId === i.studentId && o.pkg && o.pkg.id === P.id; }) : [i];
    if (related.indexOf(i) < 0) related.push(i);
    var paidAll = related.reduce(function (t, o) { return t + (o.pkg.amount ? Math.min(invPaid(o), o.pkg.amount) : 0); }, 0);
    account = kv('Total yearly fee', inr(P.yearly)) + kv('Billed on this invoice', inr(P.amount)) + kv('Paid towards program to date', inr(paidAll)) + '<div class="kv due"><span>Remaining yearly balance</span><b>' + inr(Math.max(0, num(P.yearly) - paidAll)) + '</b></div>';
    if (P.sched) sched = '<table class="lines sm"><thead><tr><th>Part</th><th>Due date</th><th class="r">Amount</th><th>Status</th></tr></thead><tbody>' + P.sched.map(function (r) {
      var paidBefore = i.studentId && db.invoices.some(function (o) { return o !== i && o.studentId === i.studentId && o.pkg && o.pkg.id === P.id && o.pkg.plan === P.plan && o.pkg.parts.indexOf(r.k) >= 0 && o.status === 'paid'; });
      var st = P.parts.indexOf(r.k) >= 0 ? 'This invoice' : paidBefore ? 'Paid earlier' : 'Upcoming';
      return '<tr><td>' + esc(r.label) + '</td><td>' + fdate(r.due) + '</td><td class="r">' + inr(r.amount) + '</td><td>' + st + '</td></tr>';
    }).join('') + '<tr class="tr-t"><td colspan="2">Total yearly fee</td><td class="r">' + inr(P.yearly) + '</td><td></td></tr></tbody></table>';
  }

  return '<div class="inv">' + head +
    sec('Invoice details', grid(details)) + sec('Student & parent details', grid(student)) + sec('Fee details', lines) + sec('Payment details', payment) +
    sec(P ? P.name + ' · ' + P.year + ' · fee account & schedule' : '', grid(account) + sched) + sec('Notes', i.notes ? '<p>' + esc(i.notes) + '</p>' : '') +
    '<footer class="inv-f"><div class="sig"><span></span>Authorised signatory<small>' + esc(S.school) + '</small></div><p>' + esc(S.footer) + '</p><p class="muted">This is a computer-generated document. Generated on ' + fdate(today()) + '.</p></footer></div>';
}
// Scale a long invoice (down to 78%) so it prints on one A4 portrait page; longer ones flow onto page two.
function fitPage(root) {
  var inv = root.firstElementChild; root.classList.add('measure');
  var pageH = root.getBoundingClientRect().width * 277 / 190, h = inv.getBoundingClientRect().height;
  root.classList.remove('measure');
  inv.style.zoom = h > pageH ? Math.max(0.78, (pageH - 6) / h).toFixed(3) : '';
}
function viewInvoice(i) {
  var m = modal(i.no, invoiceHTML(i), '<button class="btn g" data-x>Close</button>' + (can('invoices', true) && i.status !== 'paid' ? '<button class="btn y" id="pay">Record payment</button>' : '') + '<button class="btn" id="pr">🖨 Print / Save PDF</button>', 860);
  $('#pr', m).onclick = function () { var root = $('#print-root'); root.innerHTML = invoiceHTML(i); fitPage(root); document.title = i.no + ' - ' + i.student.name; window.print(); };
  var p = $('#pay', m); p && (p.onclick = function () { m.remove(); payForm(i); });
}
addEventListener('afterprint', function () { document.title = 'Admin · Little Millennium Saiyed Vasna'; });

/* ---------- Corporate partners ---------- */
var fmShort = function (ym) { if (!ym) return ''; var x = new Date(ym + '-01T00:00:00'); return isNaN(x) ? esc(ym) : x.toLocaleDateString('en-IN', { month: 'short' }) + '’' + ym.slice(2, 4); };
var fmLong = function (ym) { if (!ym) return ''; var x = new Date(ym + '-01T00:00:00'); return isNaN(x) ? esc(ym) : x.toLocaleDateString('en-IN', { month: 'long' }) + '’' + ym.slice(2, 4); };
function corpName(id) { var c = id && byId(db.corporates || [], id); return c ? c.name : ''; }
function corpKids(cid, all) { return db.students.filter(function (s) { return s.corpId === cid && (all || s.status !== 'Left'); }); }
function corpFee(s, c) { return num(s.corpFee) || num(c && c.rate) || (s.type !== 'preschool' && s.dcCat ? dcFee(s.dcCat, s.dcHours) : 0); }
function corpTotals(cid) { return db.corpBills.reduce(function (a, b) { if (!cid || b.corpId === cid) { a.billed += num(b.total); a.got += num(b.received); a.n++; } return a; }, { billed: 0, got: 0, n: 0 }); }
var nl2br = function (v) { return esc(v).replace(/\n/g, '<br>'); };

function corpBillTable(list) {
  if (!list.length) return '<div class="empty"><b>No corporate bills yet</b>Create a monthly bill from a corporate card.</div>';
  return '<div class="tbl-w"><table class="tbl"><thead><tr><th>Bill no.</th><th>Date</th><th>Corporate</th><th>Month</th><th class="num">Children</th><th class="num">Total</th><th class="num">Received</th><th>Status</th><th></th></tr></thead><tbody>' + list.map(function (b) {
    return '<tr><td><b>' + esc(b.no) + '</b></td><td>' + fdate(b.date) + '</td><td>' + esc(b.corp.name) + '</td><td>' + fmShort(b.month) + '</td><td class="num">' + b.rows.length + '</td><td class="num">' + inr(b.total) + '</td><td class="num">' + inr(b.received) + '</td><td>' + badge(b.status) + '</td><td><div class="acts"><button class="btn sm" data-cbv="' + esc(b.id) + '">View</button>' + (b.status !== 'paid' ? '<button class="btn y sm" data-cbp="' + esc(b.id) + '">Payment</button>' : '') + '<button class="btn r sm" data-cbd="' + esc(b.id) + '">✕</button></div></td></tr>';
  }).join('') + '</tbody></table></div>';
}
function bindCorpBills(el) {
  $$('[data-cbv]', el).forEach(function (b) { b.onclick = function () { viewCorpBill(byId(db.corpBills, b.dataset.cbv)); }; });
  $$('[data-cbp]', el).forEach(function (b) { b.onclick = function () { corpPayForm(byId(db.corpBills, b.dataset.cbp)); }; });
  $$('[data-cbd]', el).forEach(function (b) { b.onclick = function () { confirmDel('corporate bill', function () { db.corpBills = db.corpBills.filter(function (x) { return x.id !== b.dataset.cbd; }); save({ scope: 'corporates' }); $$('.modal').forEach(function (m) { m.remove(); }); rerender(); }); }; });
}
function vCorporates(el) {
  $('#top-acts').innerHTML = '<button class="btn g" id="cadd">+ Add corporate</button>' + (db.corporates.length ? '<button class="btn" id="cbnew">+ Corporate bill</button>' : '');
  $('#cadd').onclick = function () { corpForm(); };
  var nb = $('#cbnew'); nb && (nb.onclick = function () { corpBillForm(); });
  var st = q.corp || (q.corp = { t: '', f: 'all' });
  var all = corpTotals();
  var bills = db.corpBills.slice().reverse().filter(function (b) { var t = st.t.toLowerCase(); return (!t || (b.no + ' ' + b.corp.name + ' ' + fmShort(b.month)).toLowerCase().indexOf(t) >= 0) && (st.f === 'all' || b.status === st.f); });
  el.innerHTML = '<div class="hint"><span>🏢 Corporate partners pay for their employees’ children. Link a child to a corporate in <b>Students → Edit</b>, then create one monthly bill for all of that corporate’s children.</span></div>' +
    (db.corporates.length ? '<div class="grid g3c">' + db.corporates.map(function (c) {
      var kids = corpKids(c.id), t = corpTotals(c.id);
      return '<div class="card corp"><div class="corp-h"><span class="av">' + esc((c.name || '?').charAt(0).toUpperCase()) + '</span><div class="sp"><h3>' + esc(c.name) + '</h3><small class="muted">' + esc([c.contact, c.phone].filter(Boolean).join(' · ') || 'No contact added') + '</small></div></div>' +
        '<div class="corp-s"><div><small>Children</small><b>' + kids.length + '</b></div><div><small>Billed</small><b>' + inr(t.billed) + '</b></div><div><small>Pending</small><b' + (t.billed - t.got > 0 ? ' class="bad"' : '') + '>' + inr(t.billed - t.got) + '</b></div></div>' +
        '<div class="acts"><button class="btn sm" data-cv="' + esc(c.id) + '">Children & bills</button><button class="btn y sm" data-cbn="' + esc(c.id) + '">New bill</button><button class="btn g sm" data-ce="' + esc(c.id) + '">Edit</button><button class="btn r sm" data-cdel="' + esc(c.id) + '">✕</button></div></div>';
    }).join('') + '</div>' : '<div class="card empty"><span class="em">🏢</span><b>No corporate partners yet</b>Register a company that pays for its employees’ children.<br><br><button class="btn" id="cadd2">+ Add corporate</button></div>') +
    '<div class="card" style="margin-top:18px"><div class="row" style="margin-bottom:12px"><h3 style="margin:0">Corporate bills</h3><span class="sp"></span><span class="muted">' + all.n + ' bills · Billed ' + inr(all.billed) + ' · Received ' + inr(all.got) + ' · Pending ' + inr(all.billed - all.got) + '</span></div>' +
    '<div class="toolbar"><input class="in" id="cq" placeholder="Search bill no., corporate or month…" value="' + esc(st.t) + '"><div class="seg">' + [['all', 'All'], ['paid', 'Paid'], ['partial', 'Part paid'], ['unpaid', 'Unpaid']].map(function (x) { return '<button data-cf="' + x[0] + '" class="' + (st.f === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div></div>' + corpBillTable(bills) + '</div>' +
    '<div class="card" id="cseq-card" style="margin-top:18px;max-width:560px"><h3>Corporate bill numbering</h3><p class="muted">Separate from student invoices. Next bill: <b>' + esc(db.corpSeq.prefix + db.corpSeq.next) + '</b></p><form class="form" id="cseq">' + field({ n: 'prefix', l: 'Prefix (optional)', ph: 'e.g. LMC-' }, db.corpSeq.prefix) + field({ n: 'next', l: 'Next bill number', type: 'number' }, db.corpSeq.next) + '<div class="full"><button class="btn sm">Save numbering</button></div></form></div>';
  var a2 = $('#cadd2', el); a2 && (a2.onclick = function () { corpForm(); });
  $$('[data-cv]', el).forEach(function (b) { b.onclick = function () { corpView(byId(db.corporates, b.dataset.cv)); }; });
  $$('[data-cbn]', el).forEach(function (b) { b.onclick = function () { corpBillForm(b.dataset.cbn); }; });
  $$('[data-ce]', el).forEach(function (b) { b.onclick = function () { corpForm(byId(db.corporates, b.dataset.ce)); }; });
  $$('[data-cdel]', el).forEach(function (b) { b.onclick = function () {
    if (db.students.some(function (s) { return s.corpId === b.dataset.cdel; })) return toast('Children are linked to this corporate — change them in Students first');
    confirmDel('corporate', function () { db.corporates = db.corporates.filter(function (x) { return x.id !== b.dataset.cdel; }); save({ scope: 'corporates' }); rerender(); });
  }; });
  $('#cq', el).oninput = function (e) { st.t = e.target.value; var p = e.target.selectionStart; vCorporates(el); renderReadOnly('corporates', el); var i = $('#cq', el); i.focus(); i.setSelectionRange(p, p); };
  $$('[data-cf]', el).forEach(function (b) { b.onclick = function () { st.f = b.dataset.cf; vCorporates(el); renderReadOnly('corporates', el); }; });
  $('#cseq', el).onsubmit = function (e) {
    e.preventDefault(); var d = readForm(e.target), n = Math.round(num(d.next));
    if (n < 1) return toast('Enter a bill number of 1 or more');
    if (db.corpBills.some(function (b) { return b.no === d.prefix + n; })) return toast('Bill ' + d.prefix + n + ' already exists');
    db.corpSeq = { prefix: d.prefix, next: n }; save({ scope: 'corporates' }); toast('Bill numbering saved'); rerender();
  };
  bindCorpBills(el);
}
function corpForm(c) {
  if (!can('corporates', true)) return;
  var F = [{ n: 'name', l: 'Company name', req: 1, full: 1 }, { n: 'contact', l: 'Contact person (HR / admin)' }, { n: 'phone', l: 'Contact mobile / phone' }, { n: 'email', l: 'Billing email', type: 'email' }, { n: 'gstin', l: 'Company GSTIN (optional)' },
    { n: 'address', l: 'Billing address', type: 'textarea', full: 1 }, { sec: 'Billing defaults' }, { n: 'rate', l: 'Default monthly fee per child (₹)', type: 'number', ph: 'Blank = day care fee table' }, { n: 'desc', l: 'Bill description', def: 'Day Care' },
    { n: 'since', l: 'Partner since', type: 'date' }, { n: 'notes', l: 'Agreement notes', type: 'textarea', full: 1 }];
  var m = modal(c ? 'Edit corporate' : 'Add corporate partner', '<form class="form" id="cf">' + F.map(function (f) { return field(f, c && c[f.n]); }).join('') + '</form>', '<button class="btn g" data-x>Cancel</button><button class="btn" id="sv">Save corporate</button>', 720);
  $('#sv', m).onclick = function () {
    var d = readForm($('#cf', m)); if (!d.name) return toast('Enter the company name');
    if (d.phone && !/^[0-9+\-\s()]{6,20}$/.test(d.phone)) return toast('Enter a valid phone number');
    if (db.corporates.some(function (x) { return x !== c && x.name.trim().toLowerCase() === d.name.toLowerCase(); })) return toast('A corporate with this name already exists');
    if (c) Object.assign(c, d); else db.corporates.push(Object.assign({ id: uid(), created: today() }, d));
    save({ scope: 'corporates' }); m.remove(); toast('Corporate saved'); rerender();
  };
}
function corpView(c) {
  if (!c) return;
  var kids = corpKids(c.id, true), bills = db.corpBills.filter(function (b) { return b.corpId === c.id; }).reverse(), t = corpTotals(c.id), edit = can('corporates', true);
  var info = [['Contact', c.contact], ['Phone', c.phone], ['Email', c.email], ['GSTIN', c.gstin], ['Billing address', c.address], ['Default fee / child', c.rate ? inr(c.rate) + ' per month' : 'From day care fee table'], ['Partner since', c.since ? fdate(c.since) : '']].filter(function (x) { return x[1]; });
  var m = modal(c.name, '<div class="grid g2" style="align-items:start;margin-bottom:16px"><div class="kvs">' + info.map(function (x) { return '<div><span>' + esc(x[0]) + '</span><b>' + (x[0] === 'Billing address' ? nl2br(x[1]) : esc(x[1])) + '</b></div>'; }).join('') + '</div>' +
    '<div class="corp-s"><div><small>Children</small><b>' + corpKids(c.id).length + '</b></div><div><small>Billed</small><b>' + inr(t.billed) + '</b></div><div><small>Pending</small><b>' + inr(t.billed - t.got) + '</b></div></div></div>' +
    '<h3>Children under ' + esc(c.name) + '</h3>' + (kids.length ? '<div class="tbl-w"><table class="tbl"><thead><tr><th>Child</th><th>Mother’s name</th><th>Joining date</th><th>Enrolled for</th><th class="num">Monthly fee</th></tr></thead><tbody>' + kids.map(function (s) {
      return '<tr><td><b>' + esc(s.name) + '</b>' + (s.status === 'Left' ? ' <span class="badge b-n">Left</span>' : '') + '</td><td>' + esc(s.mother || s.parent) + '</td><td>' + fdate(s.admission) + '</td><td>' + esc(studentLabel(s)) + '</td><td class="num">' + inr(corpFee(s, c)) + '</td></tr>';
    }).join('') + '</tbody></table></div>' : '<div class="empty"><b>No children linked yet</b>Open <b>Students → Edit</b> (or add a student) and choose “' + esc(c.name) + '” as the corporate partner.</div>') +
    '<h3 style="margin-top:18px">Bills</h3><div id="cvb">' + corpBillTable(bills) + '</div>',
    '<button class="btn g" data-x>Close</button>' + (edit && corpKids(c.id).length ? '<button class="btn y" id="nb">+ New bill</button>' : ''), 900);
  if (!edit) $$('[data-cbp], [data-cbd]', m).forEach(function (n) { n.remove(); });
  bindCorpBills(m);
  var nb = $('#nb', m); nb && (nb.onclick = function () { m.remove(); corpBillForm(c.id); });
}

function corpBillForm(cid) {
  if (!can('corporates', true) || !db.corporates.length) return;
  var f = { cid: cid || db.corporates[0].id, month: addMonths(today().slice(0, 7), -1), date: today(), desc: '', rows: [], status: 'unpaid', received: '', pmode: 'Bank transfer', ref: '', notes: '' };
  function corp() { return byId(db.corporates, f.cid); }
  function load() { var c = corp(); f.desc = (c && c.desc) || 'Day Care'; f.rows = corpKids(f.cid).map(function (s) { return { sid: s.id, on: true, name: s.name, mother: s.mother || s.parent || '', joined: s.admission || '', desc: f.desc, amt: corpFee(s, c) }; }); }
  load();
  var m = modal('New corporate bill', '<div id="cbb"></div>', '<button class="btn g" data-x>Cancel</button><button class="btn" id="mk">Create bill</button>', 960);
  var box = $('#cbb', m);
  function total() { return f.rows.reduce(function (t, r) { return t + (r.on ? num(r.amt) : 0); }, 0); }
  function draw() {
    var h = '<div class="form"><div class="sec-t" style="border:none;margin:0;padding:0">1 · Corporate & month</div>' +
      '<label>Corporate partner<select class="in" data-k="cid">' + db.corporates.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === f.cid ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></label>' +
      '<label>Invoice month<input class="in" type="month" data-k="month" value="' + esc(f.month) + '"></label><label>Bill submission date<input class="in" type="date" data-k="date" value="' + esc(f.date) + '"></label>' +
      '<label>Description (all rows)<input class="in" data-k="desc" value="' + esc(f.desc) + '"></label>' +
      '<div class="sec-t">2 · Children on this bill · ' + fmLong(f.month) + '</div><div class="full tbl-w"><table class="tbl cb-rows"><thead><tr><th></th><th>Child’s name</th><th>Mother’s name</th><th>Joining date</th><th>Description</th><th class="num">Amount (₹)</th><th></th></tr></thead><tbody>' +
      (f.rows.length ? f.rows.map(function (r, i) {
        var ro = r.sid ? ' readonly' : '';
        return '<tr class="' + (r.on ? '' : 'off') + '"><td><input type="checkbox" data-on="' + i + '"' + (r.on ? ' checked' : '') + ' aria-label="Include"></td><td><input class="in" data-r="' + i + '" data-f="name" value="' + esc(r.name) + '"' + ro + ' placeholder="Child’s name"></td><td><input class="in" data-r="' + i + '" data-f="mother" value="' + esc(r.mother) + '" placeholder="Mother’s name"></td><td><input class="in" type="date" data-r="' + i + '" data-f="joined" value="' + esc(r.joined) + '"></td><td><input class="in" data-r="' + i + '" data-f="desc" value="' + esc(r.desc) + '"></td><td><input class="in" type="number" min="0" data-r="' + i + '" data-f="amt" value="' + esc(r.amt) + '" style="text-align:right"></td><td>' + (r.sid ? '' : '<button type="button" class="btn g ic sm" data-rm="' + i + '">✕</button>') + '</td></tr>';
      }).join('') : '<tr><td colspan="7" class="empty">No active children are linked to this corporate. Link them in Students, or add a row below.</td></tr>') +
      '</tbody></table></div><div class="full"><button type="button" class="btn g sm" data-add>+ Add row</button></div>' +
      '<div class="sec-t">3 · Payment</div><div class="full"><div class="seg" data-seg="status">' + [['unpaid', 'Not paid yet'], ['partial', 'Part paid'], ['paid', 'Paid in full']].map(function (o) { return '<button type="button" data-val="' + o[0] + '" class="' + (f.status === o[0] ? 'on' : '') + '">' + o[1] + '</button>'; }).join('') + '</div></div>';
    if (f.status !== 'unpaid') h += '<label>Payment mode<select class="in" data-k="pmode">' + ['Bank transfer', 'Cheque', 'UPI', 'Cash', 'Card'].map(function (x) { return '<option' + (x === f.pmode ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></label><label>Reference / UTR / cheque no.<input class="in" data-k="ref" value="' + esc(f.ref) + '"></label>' + (f.status === 'partial' ? '<label>Amount received (₹)<input class="in" type="number" data-k="received" value="' + esc(f.received) + '"></label>' : '');
    h += '<label class="full">Notes on bill<input class="in" data-k="notes" value="' + esc(f.notes) + '" placeholder="e.g. PO number, payment terms"></label><div class="full sum" id="sum"></div></div>';
    box.innerHTML = h; summary();
  }
  function summary() {
    var n = f.rows.filter(function (r) { return r.on; }).length;
    $('#sum', box).innerHTML = '<div><span>' + esc((corp() || {}).name || '') + ' · ' + fmLong(f.month) + '</span><span>' + n + ' child' + (n === 1 ? '' : 'ren') + '</span></div><div class="tot"><span>Total</span><span>' + inr(total()) + '</span></div>';
  }
  box.addEventListener('click', function (e) {
    var sb = e.target.closest('[data-seg] button'); if (sb) { f.status = sb.dataset.val; draw(); return; }
    if (e.target.closest('[data-add]')) { f.rows.push({ sid: null, on: true, name: '', mother: '', joined: '', desc: f.desc, amt: '' }); draw(); return; }
    var rm = e.target.closest('[data-rm]'); if (rm) { f.rows.splice(+rm.dataset.rm, 1); draw(); }
  });
  box.addEventListener('change', function (e) {
    var t = e.target;
    if (t.dataset.on != null) { f.rows[+t.dataset.on].on = t.checked; t.closest('tr').classList.toggle('off', !t.checked); summary(); return; }
    var k = t.dataset.k; if (!k) return;
    if (k === 'desc') { var old = f.desc; f.desc = t.value; f.rows.forEach(function (r) { if (r.desc === old) r.desc = t.value; }); draw(); return; }
    f[k] = t.value; if (k === 'cid') load(); if (k === 'cid' || k === 'month') draw(); else summary();
  });
  box.addEventListener('input', function (e) {
    var t = e.target;
    if (t.dataset.r != null) { f.rows[+t.dataset.r][t.dataset.f] = t.value; summary(); return; }
    if (t.dataset.k && t.dataset.k !== 'desc' && t.type !== 'month' && t.tagName !== 'SELECT') { f[t.dataset.k] = t.value; summary(); }
  });
  draw();
  $('#mk', m).onclick = async function () {
    var c = corp(); if (!c) return toast('Choose a corporate');
    if (!/^\d{4}-\d{2}$/.test(f.month)) return toast('Choose the invoice month');
    var rows = f.rows.filter(function (r) { return r.on; });
    if (!rows.length) return toast('Include at least one child');
    if (rows.some(function (r) { return !r.name.trim(); })) return toast('Enter a name on every row');
    if (rows.some(function (r) { return num(r.amt) <= 0; })) return toast('Enter an amount for every child');
    var tot = rows.reduce(function (t, r) { return t + num(r.amt); }, 0);
    var dup = db.corpBills.filter(function (b) { return b.corpId === c.id && b.month === f.month; });
    if (dup.length && !m.dataset.ok) { m.dataset.ok = 1; return toast(c.name + ' already has bill ' + dup[0].no + ' for ' + fmShort(f.month) + ' — click Create again to continue'); }
    var rec = f.status === 'paid' ? tot : f.status === 'partial' ? Math.min(tot, num(f.received)) : 0;
    if (f.status === 'partial' && rec <= 0) return toast('Enter the amount received');
    var no = db.corpSeq.prefix + db.corpSeq.next;
    if (db.corpBills.some(function (b) { return b.no === no; })) return toast('Bill ' + no + ' already exists — change the next bill number');
    var bill = { id: uid(), no: no, date: f.date, month: f.month, corpId: c.id,
      corp: { name: c.name, contact: c.contact || '', phone: c.phone || '', email: c.email || '', address: c.address || '', gstin: c.gstin || '' },
      rows: rows.map(function (r) { return { sid: r.sid, name: r.name.trim(), mother: r.mother.trim(), joined: r.joined, desc: r.desc || f.desc, amt: num(r.amt) }; }),
      total: tot, received: rec, status: rec >= tot ? 'paid' : rec > 0 ? 'partial' : 'unpaid', mode: f.status === 'unpaid' ? '' : f.pmode, ref: f.status === 'unpaid' ? '' : f.ref, notes: f.notes, created: today() };
    if (rec) bill.payments = [{ date: f.date, amt: rec, mode: bill.mode, ref: bill.ref }];
    db.corpBills.push(bill); db.corpSeq.next++; $('#mk', m).disabled = true;
    if (!await save({ scope: 'corporates' })) return;
    m.remove(); toast('Corporate bill ' + bill.no + ' created'); rerender(); viewCorpBill(bill);
  };
}
function corpPayForm(b) {
  if (!can('corporates', true) || !b) return;
  var due = num(b.total) - num(b.received);
  var m = modal('Record payment · Bill ' + b.no, '<div class="sum" style="margin-bottom:14px"><div><span>Bill total</span><b>' + inr(b.total) + '</b></div><div><span>Received so far</span><b>' + inr(b.received) + '</b></div><div><span>Balance</span><b>' + inr(due) + '</b></div></div><div class="form">' +
    field({ n: 'amt', l: 'Amount received now (₹)', type: 'number' }, due) + field({ n: 'date', l: 'Payment date', type: 'date' }, today()) + field({ n: 'mode', l: 'Payment mode', type: 'select', opts: ['Bank transfer', 'Cheque', 'UPI', 'Cash', 'Card'] }, b.mode || 'Bank transfer') + field({ n: 'ref', l: 'Reference / UTR / cheque no.' }, '') + '</div>', '<button class="btn g" data-x>Cancel</button><button class="btn" id="sv">Save payment</button>', 520);
  $('#sv', m).onclick = function () {
    var d = readForm(m), a = num(d.amt); if (a <= 0) return toast('Enter an amount');
    b.received = Math.min(num(b.total), num(b.received) + a); b.mode = d.mode; if (d.ref) b.ref = (b.ref ? b.ref + ', ' : '') + d.ref;
    b.status = b.received >= num(b.total) ? 'paid' : 'partial'; b.payments = (b.payments || []).concat([{ date: d.date || today(), amt: a, mode: d.mode, ref: d.ref }]);
    save({ scope: 'corporates' }); $$('.modal').forEach(function (x) { x.remove(); }); toast('Payment recorded'); rerender();
  };
}
function corpBillHTML(b) {
  var S = db.settings, c = b.corp, bal = num(b.total) - num(b.received);
  var color = { paid: '#1E9E61', partial: '#B7791F', unpaid: '#D23B3B' }[b.status];
  var kv = function (l, v) { return v === '' || v == null ? '' : '<div class="kv"><span>' + esc(l) + '</span><b>' + esc(v) + '</b></div>'; };
  var head = '<header class="inv-h"><img src="../assets/logo.png" alt=""><div class="sch"><b>' + esc(S.school) + '</b>' + (S.branch ? '<span>' + esc(S.branch) + '</span>' : '') + (S.address ? '<span>' + esc(S.address) + '</span>' : '') +
    '<span>' + [S.phone && 'Phone: ' + esc(S.phone), S.email && 'Email: ' + esc(S.email)].filter(Boolean).join(' · ') + '</span>' + (S.gstin ? '<span>GSTIN: ' + esc(S.gstin) + '</span>' : '') + '</div></header>' +
    '<div class="inv-t"><h2>' + (b.status === 'paid' ? 'CORPORATE FEE RECEIPT' : 'CORPORATE INVOICE') + '</h2><span class="stamp" style="color:' + color + '">' + ({ paid: 'PAID', partial: 'PART PAID', unpaid: 'UNPAID' }[b.status]) + '</span></div>';
  var details = '<div class="kv-grid">' + kv('Bill no.', b.no) + kv('Bill submission date', fdate(b.date)) + kv('Invoice month', fmLong(b.month)) + kv('Children billed', String(b.rows.length)) + kv('Payment status', { paid: 'Paid in full', partial: 'Part paid', unpaid: 'Unpaid' }[b.status]) + kv('Balance due', inr(bal)) + '</div>';
  var from = '<div class="addr"><b>' + esc(S.director || S.school) + '</b>' + (S.director ? '<br>Director · ' + esc(S.school) : '') + (S.branch ? '<br>' + esc(S.branch) : '') + (S.address ? '<br>' + esc(S.address) : '') + (S.phone ? '<br>Phone: ' + esc(S.phone) : '') + '</div>';
  var to = '<div class="addr"><b>' + esc(c.name) + '</b>' + (c.address ? '<br>' + nl2br(c.address) : '') + (c.contact ? '<br>Attn: ' + esc(c.contact) : '') + (c.phone ? '<br>Phone: ' + esc(c.phone) : '') + (c.email ? '<br>Email: ' + esc(c.email) : '') + (c.gstin ? '<br>GSTIN: ' + esc(c.gstin) : '') + '</div>';
  var descs = b.rows.map(function (r) { return r.desc; }).filter(function (v, i, a) { return v && a.indexOf(v) === i; });
  var title = (descs.length === 1 ? descs[0] : 'Fee') + ' invoice · Month: ' + fmLong(b.month);
  var rows = '<table class="lines"><thead><tr><th>#</th><th>Name</th><th>Mother’s name</th><th>Joining date</th><th>Description</th><th>Month</th><th class="r">Amount</th></tr></thead><tbody>' + b.rows.map(function (r, i) {
    return '<tr><td>' + (i + 1) + '</td><td>' + esc(r.name) + '</td><td>' + esc(r.mother || '—') + '</td><td>' + (r.joined ? fdate(r.joined) : '—') + '</td><td>' + esc(r.desc) + '</td><td>' + fmShort(b.month) + '</td><td class="r">' + inr(r.amt) + '</td></tr>';
  }).join('') + '<tr class="tr-t"><td colspan="6">Total</td><td class="r">' + inr(b.total) + '</td></tr></tbody></table>' +
    '<div class="totals"><div class="kv gt"><span>Total amount</span><b>' + inr(b.total) + '</b></div><div class="kv"><span>Amount received</span><b>' + inr(b.received) + '</b></div><div class="kv due"><span>Balance due</span><b>' + inr(bal) + '</b></div></div>' +
    '<div class="words">Amount in words: <b>Rupees ' + words(b.total) + ' only</b></div>';
  var pays = (b.payments || []).length ? '<table class="lines sm"><thead><tr><th>Date</th><th>Mode</th><th>Reference</th><th class="r">Amount</th></tr></thead><tbody>' + b.payments.map(function (p) { return '<tr><td>' + fdate(p.date) + '</td><td>' + esc(p.mode || '—') + '</td><td>' + esc(p.ref || '—') + '</td><td class="r">' + inr(p.amt) + '</td></tr>'; }).join('') + '</tbody></table>' : '<p>No payment received yet. Balance due: <b>' + inr(bal) + '</b></p>';
  var sec = function (t, body) { return '<section class="inv-sec"><h4>' + esc(t) + '</h4>' + body + '</section>'; };
  return '<div class="inv corp-bill">' + head + sec('Bill details', details) + sec('Bill from', from) + sec('Bill to', to) + sec(title, rows) + sec('Payment details', pays) + (b.notes ? sec('Notes', '<p>' + esc(b.notes) + '</p>') : '') +
    '<footer class="inv-f"><div class="sig"><span></span>' + esc(S.director || 'Authorised signatory') + '<small>Director · ' + esc(S.school) + (S.branch ? ', ' + esc(S.branch) : '') + '</small></div><p>' + esc(S.footer) + '</p><p class="muted">This is a computer-generated document. Generated on ' + fdate(today()) + '.</p></footer></div>';
}
function viewCorpBill(b) {
  if (!b) return;
  var m = modal('Corporate bill ' + b.no, corpBillHTML(b), '<button class="btn g" data-x>Close</button>' + (can('corporates', true) && b.status !== 'paid' ? '<button class="btn y" id="pay">Record payment</button>' : '') + '<button class="btn" id="pr">🖨 Print / Save PDF</button>', 860);
  $('#pr', m).onclick = function () { var root = $('#print-root'); root.innerHTML = corpBillHTML(b); fitPage(root); document.title = 'Bill ' + b.no + ' - ' + b.corp.name + ' - ' + fmShort(b.month); window.print(); };
  var p = $('#pay', m); p && (p.onclick = function () { m.remove(); corpPayForm(b); });
}
function corpDashCard() {
  if (!can('corporates') || !db.corporates.length) return '';
  return '<div class="card" style="margin-top:18px"><div class="row" style="margin-bottom:12px"><h3 style="margin:0">Corporate partners</h3><span class="sp"></span><a class="btn g sm" href="#corporates">Manage →</a></div>' + db.corporates.map(function (c) {
    var t = corpTotals(c.id), last = db.corpBills.filter(function (b) { return b.corpId === c.id; }).pop();
    return '<div class="due"><span class="av">' + esc((c.name || '?').charAt(0).toUpperCase()) + '</span><span><b>' + esc(c.name) + '</b><small class="muted">' + corpKids(c.id).length + ' children' + (last ? ' · last bill ' + esc(last.no) + ' (' + fmShort(last.month) + ')' : ' · no bills yet') + '</small></span><span class="sp"></span><b class="amt">' + inr(t.billed - t.got) + '</b></div>';
  }).join('') + '</div>';
}

/* ---------- Settings ---------- */
function vSettings(el) {
  var S = db.settings, F = [{ n: 'school', l: 'School name' }, { n: 'branch', l: 'Branch' }, { n: 'address', l: 'Address', full: 1 }, { n: 'phone', l: 'Phone' }, { n: 'email', l: 'Email' }, { n: 'director', l: 'Director / signatory name' }, { n: 'gstin', l: 'GSTIN (optional)' }, { n: 'prefix', l: 'Invoice prefix' }, { n: 'next', l: 'Next invoice number', type: 'number' }, { n: 'footer', l: 'Invoice footer note', full: 1 }];
  el.innerHTML = '<div class="grid g2" style="align-items:start"><div class="card"><h3>School & invoice details</h3><form class="form" id="sf">' + F.map(function (f) { return field(f, S[f.n]); }).join('') + '</form><div class="modal-f"><button class="btn" id="ss">Save details</button></div></div>' +
    '<div class="grid"><div class="card"><h3>Backup</h3><p class="muted">Export school records for safekeeping or restore a school-data backup. Login accounts are managed separately.</p><div class="row"><button class="btn" id="ex">⬇ Download backup</button><label class="btn g">⬆ Restore backup<input type="file" accept=".json" id="im" hidden></label></div></div>' +
    '<div class="card"><h3>Change administrator password</h3><form class="form" id="pf"><label>Current password<input class="in" name="current" type="password" autocomplete="current-password" required></label><label>New password<input class="in" name="password" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label><button class="btn">Update password</button></form></div>' +
    '<div class="card"><h3>Reset</h3><p class="muted">Delete all students, staff and invoices and restore the default fee tables.</p><button class="btn r" id="rs">Reset everything</button></div></div></div>';
  $('#ss', el).onclick = function () { var d = readForm($('#sf', el)); d.next = Math.max(1, Math.round(num(d.next))); Object.assign(S, d); save(); toast('Details saved'); };
  $('#ex', el).onclick = function () { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(db, null, 1)], { type: 'application/json' })); a.download = 'little-millennium-backup-' + today() + '.json'; a.click(); };
  $('#im', el).onchange = async function (e) {
    var file = e.target.files[0]; if (!file) return;
    try {
      var data = JSON.parse(await file.text());
      if (!data || !Array.isArray(data.packages) || !Array.isArray(data.invoices)) throw new Error('Select a valid school-data backup.');
      db = data;
      if (await save({ restore: true })) { await loadState(); toast('Backup restored'); }
    } catch (error) { toast(error.message); }
    finally { e.target.value = ''; }
  };
  $('#pf', el).onsubmit = async function (e) {
    e.preventDefault();
    try {
      await api('password', 'PUT', { current: e.target.elements.current.value, password: e.target.elements.password.value });
      signedOut('Password updated. Sign in with your new password.');
    } catch (error) { toast(error.message); }
  };
  $('#rs', el).onclick = function () {
    confirmDel('all school records', async function () {
      db = defaults();
      if (await save({ restore: true })) { toast('School records reset'); rerender(); }
    });
  };
}

/* ---------- Login accounts ---------- */
async function vAccounts(el) {
  if (!account.admin) return;
  $('#top-acts').innerHTML = '<button class="btn" id="account-add">+ Create account</button>';
  $('#account-add').onclick = function () { accountForm(); };
  el.innerHTML = '<div class="hint">Create individual sign-ins for office staff and managers. Use No access, View only, or View and edit for each section.</div><div id="account-list" class="card">Loading accounts…</div>';
  var list = $('#account-list', el);
  try {
    var accounts = await api('accounts');
    if (!list.isConnected) return;
    list.innerHTML = accounts.length ? '<div class="tbl-w"><table class="tbl"><thead><tr><th>Name</th><th>Username</th><th>Status</th><th>Section access</th><th></th></tr></thead><tbody>' +
      accounts.map(function (user) {
        var access = Object.keys(user.permissions).filter(function (key) { return user.permissions[key] !== 'none'; }).map(function (key) {
          return esc(VIEWS[key][0]) + ' · ' + (user.permissions[key] === 'edit' ? 'View and edit' : 'View only');
        });
        return '<tr><td><b>' + esc(user.name) + '</b></td><td>' + esc(user.username) + '</td><td><span class="badge ' +
          (user.active ? 'b-paid">Active' : 'b-n">Disabled') + '</span></td><td>' + (access.join('<br>') || 'No assigned access') +
          '</td><td><button class="btn g sm" data-account="' + user.id + '">Edit access</button></td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="empty">No staff login accounts yet.</div>';
    $$('[data-account]', list).forEach(function (button) {
      button.onclick = function () { accountForm(byId(accounts, button.dataset.account)); };
    });
  } catch (error) { list.textContent = error.message; }
}
function accountForm(user) {
  var keys = Object.keys(sections).filter(function (key) { return key !== 'settings'; });
  var m = modal(user ? 'Edit login account' : 'Create login account',
    '<form class="form" id="account-form">' +
    field({ n: 'name', l: 'Display name', req: true }, user && user.name) +
    field({ n: 'username', l: 'Username', req: true }, user && user.username) +
    '<label>Password<input class="in" name="password" type="password" autocomplete="new-password" minlength="12" maxlength="128"' +
    (user ? ' placeholder="Leave blank to keep current password"' : ' required placeholder="At least 12 characters"') + '></label>' +
    '<label>Account status<select class="in" name="active"><option value="yes">Active</option><option value="no"' +
    (user && !user.active ? ' selected' : '') + '>Disabled</option></select></label>' +
    '<div class="full"><h3>Section permissions</h3><p class="muted">Student editing needs access to both fee tables. Invoice editing also needs access to Students. Corporate editing needs access to Students and Day care fees.</p></div>' +
    keys.map(function (key) {
      return field({ n: key, l: VIEWS[key][0], type: 'select', opts: [
        { v: 'none', l: 'No access' }, { v: 'view', l: 'View only' }, { v: 'edit', l: 'View and edit' }
      ] }, user ? user.permissions[key] : 'none');
    }).join('') +
    '<div class="full muted" role="alert" id="account-error"></div></form>',
    '<button class="btn g" data-x>Cancel</button><button class="btn" id="account-save" type="submit" form="account-form">Save account</button>', 680);
  var form = $('#account-form', m);
  form.onsubmit = async function (event) {
    event.preventDefault();
    var values = readForm(form);
    var button = $('#account-save', m);
    button.disabled = true;
    $('#account-error', m).textContent = '';
    try {
      await api('accounts', user ? 'PUT' : 'POST', { id: user && user.id, name: values.name, username: values.username,
        password: form.elements.password.value, active: values.active === 'yes',
        permissions: Object.fromEntries(keys.map(function (key) { return [key, values[key]]; })) });
      m.remove();
      toast(user ? 'Login account updated' : 'Login account created');
      rerender();
    } catch (error) { $('#account-error', m).textContent = error.message; }
    finally { button.disabled = false; }
  };
}

setupLock();
})();
