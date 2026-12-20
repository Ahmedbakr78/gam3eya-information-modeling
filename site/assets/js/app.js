/* SPDX-License-Identifier: AGPL-3.0-only */
/* ==========================================================================
   Gam'eya Ledger -- the real app
   Runs SQLite (compiled to WebAssembly) directly in the browser. Every read
   and write is SQL against the same schema, views and triggers as the CLI
   database; the file is persisted in IndexedDB. Nothing is preloaded: you
   start empty or explicitly load the course sample. Nothing is uploaded.
   ========================================================================== */
(function () {
  'use strict';

  var APP_SQL = window.APP_SQL;
  if (!APP_SQL) return;

  var PREFS_KEY = 'gam3eya.prefs.v1';
  var IDB_NAME = 'gam3eya';
  var IDB_STORE = 'kv';
  var DB_KEY = 'sqlite';
  var SAMPLE_FLAG = 'gam3eya.sampleLoaded';
  var TABLES = ['person', 'circle', 'membership', 'share', 'share_transfer', 'turn',
    'turn_swap', 'round', 'contribution', 'guarantee', 'payment', 'penalty',
    'payout', 'audit_event'];
  var PK = {
    person: 'person_id', circle: 'circle_id', membership: 'membership_id',
    share: 'share_id', share_transfer: 'transfer_id', turn: 'turn_id',
    turn_swap: 'swap_id', round: 'round_id', contribution: 'contribution_id',
    guarantee: 'guarantee_id', payment: 'payment_id', penalty: 'penalty_id',
    payout: 'payout_id', audit_event: 'event_id'
  };
  var ACCENTS = {
    teal: { light: ['#0e7c6b', '#0a5f52', 'rgba(14,124,107,.10)'], dark: ['#2dd4bf', '#5eead4', 'rgba(45,212,191,.12)'] },
    indigo: { light: ['#4f46e5', '#3730a3', 'rgba(79,70,229,.10)'], dark: ['#a5b4fc', '#c7d2fe', 'rgba(165,180,252,.12)'] },
    amber: { light: ['#b45309', '#92400e', 'rgba(180,83,9,.10)'], dark: ['#fbbf24', '#fcd34d', 'rgba(251,191,36,.12)'] },
    rose: { light: ['#be123c', '#9f1239', 'rgba(190,18,60,.10)'], dark: ['#fb7185', '#fda4af', 'rgba(251,113,133,.12)'] },
    green: { light: ['#15803d', '#166534', 'rgba(21,128,61,.10)'], dark: ['#4ade80', '#86efac', 'rgba(74,222,128,.12)'] },
    sky: { light: ['#0369a1', '#075985', 'rgba(3,105,161,.10)'], dark: ['#38bdf8', '#7dd3fc', 'rgba(56,189,248,.12)'] },
    violet: { light: ['#6d28d9', '#5b21b6', 'rgba(109,40,217,.10)'], dark: ['#c4b5fd', '#ddd6fe', 'rgba(196,181,253,.12)'] }
  };

  /* ---------- tiny helpers ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.from((root || document).querySelectorAll(sel)); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function sum(arr, fn) { return arr.reduce(function (a, x) { return a + (fn ? fn(x) : x); }, 0); }

  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  // A turn is "paid out" once its round has a payout: swapping it afterwards
  // would rewrite history.
  function turnHasPayout(turnId) {
    return state.round.some(function (r) {
      return r.turn_id === turnId && state.payout.some(function (po) { return po.round_id === r.round_id; });
    });
  }
  function group(arr, key) {
    var m = new Map();
    arr.forEach(function (x) {
      var k = x[key];
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(x);
    });
    return m;
  }
  function num(n) {
    return new Intl.NumberFormat('en-EG', { maximumFractionDigits: 2 }).format(n || 0);
  }
  function shortNum(n) {
    var abs = Math.abs(n || 0);
    if (abs >= 995000) return (n / 1000000).toFixed(abs >= 10000000 ? 0 : 1) + 'M';
    if (abs >= 1000) return (n / 1000).toFixed(abs >= 100000 ? 0 : 1) + 'k';
    return String(Math.round(n || 0));
  }
  function money(n) {
    if (prefs && prefs.privacy) return '••••';
    var v = n || 0;
    var label = prefs && prefs.currency === 'ar' ? 'ج.م' : 'EGP';
    if (prefs && prefs.compactMoney && Math.abs(v) >= 1000) {
      return (v < 0 ? '-' : '') + label + ' ' + shortNum(Math.abs(v));
    }
    return (v < 0 ? '-' : '') + label + ' ' + num(Math.abs(v));
  }
  function fmtDate(iso) {
    if (!iso) return '--';
    if (prefs && prefs.dateStyle === 'iso') return iso;
    var d = new Date(iso + 'T00:00:00');
    if (isNaN(d)) return iso;
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function dayDiff(a, b) { return Math.round((new Date(b) - new Date(a)) / 86400000); }
  function todayIso() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function initials(name) {
    return String(name || '?').split(/\s+/).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase();
  }

  /* ---------- icons ---------- */
  var ICONS = {
    dashboard: '<rect x="3" y="3" width="7.5" height="7.5" rx="3"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="3"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="3"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="3"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    wallet: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5"/><path d="M16 12h.01"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    swap: '<path d="M7 16H3M7 16l4 4M7 16l4-4M17 8h4M17 8l-4-4M17 8l-4 4"/>',
    x: '<path d="m5 5 14 14M19 5 5 19"/>',
    chevron: '<path d="m9 6 6 6-6 6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
    trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M10 11v6M14 11v6"/>',
    print: '<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    coins: '<circle cx="8" cy="8" r="6"/><path d="M18.1 10.4a6 6 0 1 1-7.7 7.7"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4a2 2 0 0 0-2-2H6.5A2.5 2.5 0 0 0 4 4.5Z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
    spark: '<path d="m12 3 1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4Z"/><path d="M19 15l.8 2.4L22 18l-2.2.6L19 21l-.8-2.4L16 18l2.2-.6Z"/>',
    activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    filter: '<path d="M22 3H2l8 9.5V19l4 2v-8.5Z"/>',
    sort: '<path d="M11 5h10M11 9h7M11 13h4M3 17l3 3 3-3M6 18V4"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4M21 3v6h-6"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m11.5 11.5 9-9M17 6l3 3M14 9l3 3"/>',
    layers: '<path d="m12 2 9 5-9 5-9-5Z"/><path d="m3 12 9 5 9-5M3 17l9 5 9-5"/>',
    archive: '<rect x="3" y="3" width="18" height="5" rx="1"/><path d="M5 8v11a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8M10 12h4"/>',
    zap: '<path d="M13 2 3 14h7l-1 8 10-12h-7l1-8Z"/>',
    palette: '<path d="M12 3a9 9 0 1 0 0 18h1.5a2.5 2.5 0 0 0 0-5H12a2 2 0 0 1 0-4h5a4 4 0 0 0 4-4c0-3-4-5-9-5Z"/><circle cx="7.5" cy="10.5" r="1"/><circle cx="9.5" cy="6.5" r="1"/><circle cx="14.5" cy="6.5" r="1"/>',
    sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8"/>',
    moon: '<path d="M20.2 14.5A8.5 8.5 0 0 1 9.5 3.8a8.5 8.5 0 1 0 10.7 10.7Z"/>',
    type: '<path d="M4 7V4h16v3M9 20h6M12 4v16"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    external: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    terminal: '<path d="m4 17 6-6-6-6M12 19h8"/>',
    sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>'
  };
  function icon(name, cls) {
    return '<svg class="' + (cls || 'i') + '" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
  }

  /* ---------- state ---------- */
  function loadJson(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
  }
  function saveJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  }

  /* ---------- the real database ---------- */
  var db = null;
  var SQL = null;
  var state = {};
  TABLES.forEach(function (t) { state[t] = []; });

  function query(sql, params) {
    var stmt = db.prepare(sql, params || []);
    var rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    stmt.free();
    return rows;
  }
  function run(sql, params) {
    // sql.js executes only one statement when params are passed; multi-statement
    // scripts (the schema, the seed) need the no-params path.
    if (params && params.length) db.run(sql, params);
    else db.run(sql);
  }
  // Every write keeps the database image from before the transaction. The last
  // ten images stay in memory so one click can restore the previous state.
  var undoStack = [];
  function transaction(fn) {
    var snapshot = null;
    try { snapshot = db.export(); } catch (e) { snapshot = null; }
    run('BEGIN IMMEDIATE;');
    try {
      var out = fn();
      run('COMMIT;');
      if (snapshot) { undoStack.push(snapshot); if (undoStack.length > 10) undoStack.shift(); }
      return out;
    } catch (err) {
      try { run('ROLLBACK;'); } catch (ignored) { /* already rolled back */ }
      throw err;
    }
  }
  function undoLast() {
    if (!undoStack.length) { toast('Nothing to undo', 'Make a change first.', 'danger'); return; }
    var bytes = undoStack.pop();
    try {
      db = new SQL.Database(bytes);
      run('PRAGMA foreign_keys = ON;');
      persist();
      loadState();
      recompute();
      renderApp();
      toast('Last change undone', 'The database is back to the state before the last write.');
    } catch (err) {
      toast('Could not undo', String(err.message || err), 'danger');
    }
  }
  function loadState() {
    TABLES.forEach(function (t) { state[t] = query('SELECT * FROM ' + t + ' ORDER BY 1'); });
  }
  function afterWrite() {
    persist();
    loadState();
    recompute();
    renderApp();
  }
  function openIdb() {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = function () { req.result.createObjectStore(IDB_STORE); };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }
  function idbGet(key) {
    return openIdb().then(function (idb) {
      return new Promise(function (resolve, reject) {
        var tx = idb.transaction(IDB_STORE, 'readonly');
        var req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }
  function idbSet(key, value) {
    return openIdb().then(function (idb) {
      return new Promise(function (resolve, reject) {
        var tx = idb.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(value, key);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }
  function nowStamp() { return new Date().toISOString().slice(0, 19).replace('T', ' '); }
  function addMonths(iso, n) {
    var d = new Date(iso + 'T00:00:00');
    var day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + n);
    var last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, last));
    return d.toISOString().slice(0, 10);
  }

  async function initDb() {
    SQL = await initSqlJs();
    var saved = null;
    try { saved = await idbGet(DB_KEY); } catch (e) { saved = null; }
    if (saved && saved.byteLength) {
      db = new SQL.Database(new Uint8Array(saved));
      run('PRAGMA foreign_keys = ON;');
      var hasSchema = query("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name='circle'")[0].n;
      if (!hasSchema) {
        db = new SQL.Database();
        run(APP_SQL.schema);
        run('PRAGMA foreign_keys = ON;');
        persist();
      }
    } else {
      db = new SQL.Database();
      run(APP_SQL.schema);
      run('PRAGMA foreign_keys = ON;');
      persist();
    }
    loadState();
    var stamp = document.getElementById('save-state');
    if (stamp) stamp.textContent = 'SQLite ready · ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    // small console handle for power users and automated checks
    window.Gam3eyaApp = {
      query: query, run: run, exportDb: function () { return db.export(); },
      views: VIEWS, prefs: prefs,
      refresh: function () { loadState(); recompute(); renderApp(); },
      open: function (view) { if (VIEWS[view]) { prefs.view = view; renderApp(); } }
    };
  }

  var prefs = Object.assign({
    view: 'dashboard',
    startView: 'last',
    circleId: 1,
    statementMembership: 9,
    asOf: todayIso(),
    accent: 'teal',
    density: 'comfortable',
    motion: 'off',
    contrast: 'normal',
    compactMoney: false,
    overdueHighlight: true,
    confirmActions: true,
    currency: 'EGP',
    dateStyle: 'short',
    zebra: false,
    showCounts: true,
    stickySidebar: true,
    privacy: false,
    navCompact: false,
    fontSize: 'normal',
    corners: 'round',
    payMethod: 'cash',
    statementNewest: false,
    pageSize: 100,
    profile: { name: 'Sanaa Abdel-Rahman', role: 'Organizer', phone: '01000000013' }
  }, loadJson(PREFS_KEY) || {});

  var D = {};

  function recompute() {
    D = { idx: {}, balances: new Map(), memberBalance: new Map(), potReceived: new Map(),
          payByContribution: new Map(), penByContribution: new Map(),
          contribByRound: new Map(), contribByMembership: new Map(), shareByMembership: new Map(),
          turns: [], guaranteeExposure: new Map(), circleOutstanding: new Map(), sharesByCircle: new Map() };

    TABLES.forEach(function (t) {
      D.idx[t] = new Map(state[t].map(function (r) { return [r[PK[t]], r]; }));
    });
    D.payByContribution = group(state.payment, 'contribution_id');
    D.penByContribution = group(state.penalty, 'contribution_id');
    D.contribByRound = group(state.contribution, 'round_id');
    D.contribByMembership = group(state.contribution, 'responsible_membership_id');
    D.shareByMembership = group(state.share, 'current_membership_id');

    state.contribution.forEach(function (c) {
      var pays = D.payByContribution.get(c.contribution_id) || [];
      var pens = D.penByContribution.get(c.contribution_id) || [];
      var round = D.idx.round.get(c.round_id);
      var share = D.idx.share.get(c.share_id);
      var mem = D.idx.membership.get(c.responsible_membership_id);
      if (!round || !share || !mem) return;
      var person = D.idx.person.get(mem.person_id) || { full_name: 'Unknown', person_id: null };
      var paid = sum(pays, function (p) { return p.amount; });
      var pen = sum(pens.filter(function (p) { return !p.waived; }), function (p) { return p.amount; });
      var last = pays.reduce(function (m, p) { return !m || p.paid_on > m ? p.paid_on : m; }, null);
      var b = {
        contribution: c, round: round, share: share, membership: mem, person: person,
        circle: D.idx.circle.get(round.circle_id), dueDate: round.due_date,
        due: c.amount_due, paid: paid, penalties: pen, balance: c.amount_due + pen - paid,
        lastPaid: last, payments: pays, penaltyRows: pens
      };
      b.state = classify(b, prefs.asOf);
      b.daysLate = daysLate(b, prefs.asOf);
      D.balances.set(c.contribution_id, b);

      var mb = D.memberBalance.get(mem.membership_id) || { due: 0, paid: 0, penalties: 0, outstanding: 0 };
      mb.due += b.due; mb.paid += b.paid; mb.penalties += b.penalties; mb.outstanding += b.balance;
      D.memberBalance.set(mem.membership_id, mb);
    });

    state.payout.forEach(function (po) {
      var round = D.idx.round.get(po.round_id);
      if (!round) return;
      var key = po.received_by_person_id + ':' + round.circle_id;
      D.potReceived.set(key, (D.potReceived.get(key) || 0) + po.amount);
    });

    state.turn.forEach(function (t) {
      var cur = D.idx.share.get(t.current_share_id);
      var org = D.idx.share.get(t.original_share_id);
      if (!cur) return;
      var curMem = D.idx.membership.get(cur.current_membership_id);
      if (!curMem) return;
      var orgMem = org ? D.idx.membership.get(org.current_membership_id) : null;
      // agreed holder: membership before the first transfer of that share
      var firstTransfer = org ? state.share_transfer.filter(function (x) { return x.share_id === org.share_id; })
        .sort(function (a, b) { return a.transferred_on < b.transferred_on ? -1 : 1; })[0] : null;
      if (firstTransfer) orgMem = D.idx.membership.get(firstTransfer.from_membership_id);
      var swaps = state.turn_swap.filter(function (s) { return s.turn_a_id === t.turn_id || s.turn_b_id === t.turn_id; });
      D.turns.push({
        turn: t, circle: D.idx.circle.get(t.circle_id), share: cur, membership: curMem,
        person: D.idx.person.get(curMem.person_id) || { full_name: 'Unknown', person_id: null },
        originalPerson: orgMem ? D.idx.person.get(orgMem.person_id) : null,
        originalShare: org, swaps: swaps
      });
    });

    state.guarantee.forEach(function (g) {
      var mb = D.memberBalance.get(g.membership_id) || { outstanding: 0 };
      var covered = sum(state.payment.filter(function (p) { return p.guarantee_id === g.guarantee_id; }), function (p) { return p.amount; });
      D.guaranteeExposure.set(g.guarantee_id, { memberOutstanding: mb.outstanding, covered: covered });
    });

    state.membership.forEach(function (m) {
      var mb = D.memberBalance.get(m.membership_id);
      if (!mb) return;
      D.circleOutstanding.set(m.circle_id, (D.circleOutstanding.get(m.circle_id) || 0) + mb.outstanding);
    });

    state.share.forEach(function (s) {
      D.sharesByCircle.set(s.circle_id, (D.sharesByCircle.get(s.circle_id) || 0) + 1);
    });
  }

  function classify(b, asOf) {
    if (b.paid >= b.due && b.lastPaid && b.lastPaid > b.dueDate) return 'paid_late';
    if (b.paid >= b.due) return 'paid_on_time';
    if (b.paid > 0 && asOf > b.dueDate) return 'partial_overdue';
    if (b.paid === 0 && asOf > b.dueDate) return 'unpaid_overdue';
    return 'pending';
  }
  function daysLate(b, asOf) {
    if (b.paid >= b.due && b.lastPaid && b.lastPaid > b.dueDate) return dayDiff(b.dueDate, b.lastPaid);
    if (b.paid < b.due && asOf > b.dueDate) return dayDiff(b.dueDate, asOf);
    return 0;
  }

  function persist() {
    var stamp = document.getElementById('save-state');
    if (!db) return;
    try {
      var bytes = db.export();
      idbSet(DB_KEY, bytes).then(function () {
        if (stamp) stamp.textContent = 'SQLite saved · ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      }).catch(function () {
        if (stamp) stamp.textContent = 'Not saved (storage blocked)';
      });
    } catch (e) {
      if (stamp) stamp.textContent = 'Not saved';
    }
  }
  function persistPrefs() { saveJson(PREFS_KEY, prefs); }

  function applyPrefs() {
    var root = document.documentElement;
    root.dataset.density = prefs.density;
    root.dataset.motion = prefs.motion;
    root.dataset.zebra = prefs.zebra ? 'on' : 'off';
    root.dataset.sidebar = prefs.stickySidebar ? 'sticky' : 'flow';
    root.dataset.overdue = prefs.overdueHighlight ? 'on' : 'off';
    root.dataset.contrast = prefs.contrast || 'normal';
    root.dataset.font = prefs.fontSize || 'normal';
    root.dataset.corners = prefs.corners || 'round';
    root.dataset.nav = prefs.navCompact ? 'compact' : 'full';
    var mode = window.Gam3eyaTheme ? window.Gam3eyaTheme.effective() : 'light';
    var set = (ACCENTS[prefs.accent] || ACCENTS.teal)[mode] || ACCENTS.teal.light;
    root.style.setProperty('--accent', set[0]);
    root.style.setProperty('--accent-strong', set[1]);
    root.style.setProperty('--accent-soft', set[2]);
  }

  /* ---------- shared UI pieces ---------- */
  function kpi(label, value, sub, cls, ico) {
    return '<div class="kpi ' + (cls || '') + '">' +
      '<div class="kpi-top"><span class="kpi-label">' + esc(label) + '</span>' +
      (ico ? '<span class="kpi-ico" aria-hidden="true">' + icon(ico) + '</span>' : '') + '</div>' +
      '<span class="kpi-value">' + value + '</span>' +
      (sub ? '<span class="kpi-sub">' + sub + '</span>' : '') + '</div>';
  }
  function panel(title, body, headExtra, flush, ico) {
    return '<section class="panel"><div class="panel-head"><h3>' +
      (ico ? icon(ico, 'i i-sm panel-ico') : '') + title + '</h3>' +
      (headExtra || '') + '</div><div class="panel-body' + (flush ? ' flush' : '') + '">' + body + '</div></section>';
  }
  function avatar(person, cls) {
    return '<span class="avatar ' + (cls || '') + '">' + esc(initials(person.full_name)) + '</span>';
  }
  function memberCell(person, sub) {
    return '<div class="member-cell">' + avatar(person) + '<div><b>' + esc(person.full_name) + '</b>' +
      (sub ? '<span>' + esc(sub) + '</span>' : '') + '</div></div>';
  }
  function badge(text, kind, ico) {
    return '<span class="chip ' + (kind ? 'chip-' + kind : '') + '">' +
      (ico ? icon(ico, 'i i-sm') : '') + esc(text) + '</span>';
  }
  function stateBadge(s) {
    var map = {
      paid_late: ['late, paid', 'gold', 'clock'],
      paid_on_time: ['paid', 'ok', 'check'],
      partial_overdue: ['partial · overdue', 'danger', 'coins'],
      unpaid_overdue: ['overdue', 'danger', 'alert'],
      pending: ['pending', '', 'clock']
    };
    var m = map[s] || ['--', '', null];
    return badge(m[0], m[1], m[2]);
  }
  function emptyState(title, sub) {
    return '<div class="empty-state">' + icon('search') + '<b>' + esc(title) + '</b><span>' + esc(sub || '') + '</span></div>';
  }

  /* ---------- views ---------- */
  var VIEWS = {
    dashboard: { title: 'Dashboard', icon: 'dashboard', render: viewDashboard },
    members: { title: 'Members', icon: 'users', render: viewMembers },
    rounds: { title: 'Rounds & turns', icon: 'calendar', render: viewRounds },
    payments: { title: 'Payments', icon: 'wallet', render: viewPayments },
    penalties: { title: 'Penalties', icon: 'alert', render: viewPenalties },
    guarantees: { title: 'Guarantees', icon: 'shield', render: viewGuarantees },
    statements: { title: 'Statements', icon: 'file', render: viewStatements },
    proofs: { title: 'Proofs (Q1-Q4)', icon: 'check', render: viewProofs },
    activity: { title: 'Activity log', icon: 'activity', render: viewActivity },
    account: { title: 'Account & settings', icon: 'settings', render: viewAccount },
    sqlconsole: { title: 'SQL console', icon: 'terminal', render: viewSqlConsole }
  };

  function circle() { return D.idx.circle.get(prefs.circleId) || state.circle[0]; }
  function membershipsOfCircle() { return state.membership.filter(function (m) { return m.circle_id === prefs.circleId; }); }
  function roundsOfCircle() { return state.round.filter(function (r) { return r.circle_id === prefs.circleId; }).sort(function (a, b) { return a.round_no - b.round_no; }); }
  function sharesOfCircle() { return state.share.filter(function (s) { return s.circle_id === prefs.circleId; }); }
  function paymentCircle(p) {
    var c = D.idx.contribution.get(p.contribution_id);
    var r = c ? D.idx.round.get(c.round_id) : null;
    return r ? r.circle_id : null;
  }

  /* Dashboard ------------------------------------------------------------- */
  /* ---------- mini charts: inline SVG, no dependencies ---------- */
  function lineChart(labels, series, opts) {
    opts = opts || {};
    var w = opts.width || 460, h = opts.height || 150, pad = 8, padB = 18;
    var max = Math.max.apply(null, series.reduce(function (acc, s) { return acc.concat(s.values); }, [1]));
    var n = labels.length;
    var x = function (i) { return pad + i * (w - pad * 2) / Math.max(1, n - 1); };
    var y = function (v) { return h - padB - (v / max) * (h - padB - pad); };
    var body = series.map(function (s) {
      var d = s.values.map(function (v, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); }).join(' ');
      var out = '';
      if (s.area) {
        out += '<path d="' + d + ' L' + x(n - 1).toFixed(1) + ' ' + (h - padB) + ' L' + x(0).toFixed(1) + ' ' + (h - padB) +
          ' Z" fill="' + s.color + '" opacity=".12"/>';
      }
      out += '<path d="' + d + '" fill="none" stroke="' + s.color + '" stroke-width="2" stroke-linejoin="round"/>';
      out += s.values.map(function (v, i) {
        return '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(v).toFixed(1) + '" r="2.4" fill="' + s.color +
          '"><title>' + esc(labels[i] + ' · ' + s.name + ': ' + (opts.fmt ? opts.fmt(v) : v)) + '</title></circle>';
      }).join('');
      return out;
    }).join('');
    var ticks = labels.map(function (l, i) {
      if (n > 10 && i % 2) return '';
      return '<text x="' + x(i).toFixed(1) + '" y="' + (h - 5) + '" text-anchor="middle" class="axis">' + esc(l) + '</text>';
    }).join('');
    var legend = '<div class="legend-inline">' + series.map(function (s) {
      return '<span class="key"><i style="background:' + s.color + '"></i>' + esc(s.name) + '</span>';
    }).join('') + '</div>';
    return '<svg class="line-chart" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' +
      esc(opts.aria || 'line chart') + '">' + body + ticks + '</svg>' + legend;
  }
  function gauge(pct, opts) {
    opts = opts || {};
    var size = opts.size || 118, stroke = opts.stroke || 12;
    var r = (size - stroke) / 2, c = size / 2, circ = 2 * Math.PI * r;
    var p = Math.max(0, Math.min(100, pct));
    return '<svg viewBox="0 0 ' + size + ' ' + size + '" width="' + size + '" height="' + size +
      '" role="img" aria-label="' + esc((opts.label || '') + ' ' + Math.round(p) + '%') + '">' +
      '<circle cx="' + c + '" cy="' + c + '" r="' + r + '" fill="none" stroke="var(--surface-2)" stroke-width="' + stroke + '"/>' +
      '<circle cx="' + c + '" cy="' + c + '" r="' + r + '" fill="none" stroke="' + (opts.color || 'var(--accent)') +
      '" stroke-width="' + stroke + '" stroke-linecap="round" stroke-dasharray="' + (circ * p / 100).toFixed(1) + ' ' +
      circ.toFixed(1) + '" transform="rotate(-90 ' + c + ' ' + c + ')"/>' +
      '<text x="' + c + '" y="' + (c + 1) + '" text-anchor="middle" class="donut-value">' + Math.round(p) + '%</text>' +
      '<text x="' + c + '" y="' + (c + 15) + '" text-anchor="middle" class="donut-sub">' + esc(opts.label || '') + '</text></svg>';
  }
  /* ---------- small chart helpers ---------- */
  function donut(segments, center, sub) {
    var total = sum(segments, function (s) { return s.value; });
    if (!total) return emptyState('Nothing to chart yet', '');
    var R = 54, C = 2 * Math.PI * R, offset = 0;
    var arcs = segments.filter(function (s) { return s.value > 0; }).map(function (s) {
      var len = s.value / total * C;
      var arc = '<circle cx="70" cy="70" r="' + R + '" fill="none" stroke="' + s.color + '" stroke-width="16" ' +
        'stroke-dasharray="' + len.toFixed(2) + ' ' + (C - len).toFixed(2) + '" ' +
        'stroke-dashoffset="' + (-offset).toFixed(2) + '" transform="rotate(-90 70 70)"/>';
      offset += len;
      return arc;
    }).join('');
    var legend = segments.map(function (s) {
      return '<span class="legend-item"><i class="legend-dot" style="background:' + s.color + '"></i>' +
        esc(s.label) + ' <b>' + num(s.value) + '</b></span>';
    }).join('');
    return '<div class="donut-wrap"><svg class="donut" viewBox="0 0 140 140" role="img" aria-label="' + esc(center + ' ' + sub) + '">' +
      '<circle cx="70" cy="70" r="' + R + '" fill="none" stroke="var(--surface-2)" stroke-width="16"/>' + arcs +
      '<text x="70" y="68" text-anchor="middle" class="donut-big">' + esc(center) + '</text>' +
      '<text x="70" y="84" text-anchor="middle" class="donut-sub">' + esc(sub) + '</text></svg>' +
      '<div class="donut-legend">' + legend + '</div></div>';
  }

  function hbars(items) {
    if (!items.length) return emptyState('No rows', '');
    var max = Math.max.apply(null, items.map(function (i) { return i.value; }).concat([1]));
    return '<div class="hbar-list">' + items.map(function (i) {
      return '<div class="hbar"><span title="' + esc(i.label) + '">' + esc(i.label) + '</span>' +
        '<span class="track"><i style="width:' + Math.max(2, Math.round(i.value / max * 100)) + '%;' + (i.color ? 'background:' + i.color : '') + '"></i></span>' +
        '<b>' + (i.display || money(i.value)) + '</b></div>';
    }).join('') + '</div>';
  }

  function miniBars(values, labels, color) {
    var max = Math.max.apply(null, values.concat([1]));
    return '<div class="bar-chart" style="height:130px">' + values.map(function (v, i) {
      return '<div class="bar" title="' + esc(labels[i]) + ': ' + money(v) + '"><b>' + (v ? Math.round(v) : '') + '</b>' +
        '<i style="height:' + Math.max(3, Math.round(v / max * 100)) + '%;' + (color ? 'background:' + color : '') + '"></i>' +
        '<span>' + esc(labels[i]) + '</span></div>';
    }).join('') + '</div>';
  }

  /* Dashboard ------------------------------------------------------------- */
  function viewDashboard() {
    var c = circle();
    var rounds = roundsOfCircle();
    var shares = sharesOfCircle();
    var mems = membershipsOfCircle();
    var current = rounds.filter(function (r) { return r.status === 'collecting'; })[0] ||
      rounds.filter(function (r) { return r.status === 'scheduled'; })[0] || rounds[rounds.length - 1];
    var currentContribs = current ? (D.contribByRound.get(current.round_id) || []) : [];
    var currentPaid = currentContribs.filter(function (x) { return (D.balances.get(x.contribution_id) || { paid: 0 }).paid > 0; }).length;
    var currentCollected = sum(currentContribs, function (x) { return (D.balances.get(x.contribution_id) || { paid: 0 }).paid; });
    var outstanding = sum(mems, function (m) { var b = D.memberBalance.get(m.membership_id); return b ? b.outstanding : 0; });
    var circlePayouts = state.payout.filter(function (p) { var r = D.idx.round.get(p.round_id); return r && r.circle_id === c.circle_id; });
    var potPaid = sum(circlePayouts, function (p) { return p.amount; });
    var closed = rounds.filter(function (r) { return r.status === 'closed'; });
    // M5: penalty money is not contribution money -- cap each contribution at
    // what it owed so a penalty can never make a round look funded.
    function roundCollected(r) {
      return sum(D.contribByRound.get(r.round_id) || [], function (x) {
        var b = D.balances.get(x.contribution_id) || { paid: 0 };
        return Math.min(b.paid, x.amount_due);
      });
    }
    var shortfall = sum(closed, function (r) {
      return Math.max(0, r.pot_amount - roundCollected(r));
    });
    var closedPot = sum(closed, function (r) { return r.pot_amount; });
    var closedCollected = sum(closed, roundCollected);
    var collectionRate = closedPot ? Math.round(closedCollected / closedPot * 100) : 100;
    var circlePayments = state.payment.filter(function (p) { return paymentCircle(p) === c.circle_id; });
    var onTimeCount = circlePayments.filter(function (p) { var b = D.balances.get(p.contribution_id); return b && p.paid_on <= b.dueDate; }).length;
    var onTimeRate = circlePayments.length ? Math.round(onTimeCount / circlePayments.length * 100) : 100;
    var guaranteeCover = sum(state.guarantee.filter(function (g) { return D.idx.membership.get(g.membership_id).circle_id === c.circle_id; }),
      function (g) { return (D.guaranteeExposure.get(g.guarantee_id) || {}).covered || 0; });

    var html = '<div class="stack">';

    // --- live strip ---
    var dbRows = TABLES.reduce(function (n, t) { return n + state[t].length; }, 0);
    html += '<div class="live-strip"><span class="live-dot" aria-hidden="true"></span><b>Live</b>' +
      '<span class="muted">SQLite · ' + num(dbRows) + ' rows · ' + TABLES.length + ' tables · as of ' + fmtDate(prefs.asOf) + '</span>' +
      '<button class="btn btn-ghost btn-sm" data-action="refresh">' + icon('refresh', 'i i-sm') + ' Refresh from database</button></div>';

    // --- KPIs ---
    html += '<div class="kpi-grid">' +
      kpi('Shares', shares.length, mems.length + ' members · ' + c.name, 'is-accent', 'layers') +
      kpi('Pot per round', money(c.monthly_contribution * shares.length), 'fixed commitment', '', 'coins') +
      kpi('Collected this round', money(currentCollected), current ? 'round ' + current.round_no + ' · ' + currentPaid + '/' + currentContribs.length + ' paid' : '--', currentCollected < (current ? current.pot_amount : 0) ? 'is-danger' : '', 'wallet') +
      kpi('Outstanding', money(outstanding), 'contributions + penalties', '', 'alert') +
      kpi('Pot paid out', money(potPaid), circlePayouts.length + ' payouts in this circle', '', 'archive') +
      kpi('Organizer shortfall', money(shortfall), 'covered on closed rounds', shortfall > 0 ? 'is-danger' : '', 'coins') +
      kpi('On-time rate', onTimeRate + '%', onTimeCount + ' of ' + circlePayments.length + ' payments', '', 'clock') +
      kpi('Guarantor cover', money(guaranteeCover), 'paid by guarantors', '', 'shield') +
      '</div>';

    // --- current round + turn order ---
    var currentPanel = '<div class="detail-list">' +
      '<div class="detail-row"><span class="dt">Round</span><span class="dd">' + (current ? current.round_no : '--') + ' of ' + rounds.length + '</span></div>' +
      '<div class="detail-row"><span class="dt">Due date</span><span class="dd">' + (current ? fmtDate(current.due_date) : '--') + '</span></div>' +
      '<div class="detail-row"><span class="dt">Pot</span><span class="dd">' + (current ? money(current.pot_amount) : '--') + '</span></div>' +
      '<div class="detail-row"><span class="dt">Collected</span><span class="dd">' + money(currentCollected) + '</span></div>' +
      '<div class="detail-row"><span class="dt">Unpaid shares</span><span class="dd">' + (currentContribs.length - currentPaid) + '</span></div>' +
      '</div>' +
      '<div class="progress mt-2 ' + (currentCollected < (current ? current.pot_amount : 0) ? 'is-danger' : '') + '"><i style="width:' +
      (current ? Math.min(100, Math.round(currentCollected / current.pot_amount * 100)) : 0) + '%"></i></div>' +
      '<p class="faint mt-1" style="font-size:12px">' + (current ? Math.min(100, Math.round(currentCollected / current.pot_amount * 100)) : 0) + '% of the pot is collected.</p>';

    var turns = D.turns.filter(function (t) { return t.circle.circle_id === c.circle_id; }).sort(function (a, b) { return a.turn.turn_no - b.turn.turn_no; });
    var turnList = '<div class="turn-order">' + turns.map(function (t) {
      var isCurrent = current && D.idx.round.get(current.round_id).turn_id === t.turn.turn_id;
      return '<div class="turn-item ' + (isCurrent ? 'is-current' : '') + '">' +
        '<span class="turn-no">' + t.turn.turn_no + '</span>' +
        '<span class="grow"><b>' + esc(t.person.full_name) + '</b><span>share ' + t.share.share_no +
        (t.originalPerson && t.originalPerson.person_id !== t.person.person_id ? ' · was ' + esc(t.originalPerson.full_name) : '') + '</span></span>' +
        (t.swaps.length ? '<span class="swap-badge">' + t.swaps.length + ' swap' + (t.swaps.length > 1 ? 's' : '') + '</span>' : '') +
        '</div>';
    }).join('') + '</div>';

    html += '<div class="two-col">' +
      panel('Current round', currentPanel, '', false, 'calendar') +
      panel('Turn order after swaps', turnList, '<button class="btn btn-secondary btn-sm" data-action="swap-open">' + icon('swap', 'i i-sm') + ' Swap turns</button>', false, 'swap') +
      '</div>';

    // --- charts: cash flow + share status ---
    var maxPot = Math.max.apply(null, rounds.map(function (r) { return r.pot_amount; }));
    var chart = '<div class="bar-chart">' + rounds.map(function (r) {
      var collected = sum(D.contribByRound.get(r.round_id) || [], function (x) { return (D.balances.get(x.contribution_id) || { paid: 0 }).paid; });
      var h = Math.max(3, Math.round(collected / maxPot * 100));
      var short = r.status !== 'scheduled' && collected < r.pot_amount;
      return '<div class="bar ' + (short ? 'is-short' : '') + '" title="Round ' + r.round_no + ': ' + money(collected) + ' of ' + money(r.pot_amount) + '">' +
        '<b>' + Math.round(collected / 1000) + 'k</b><i style="height:' + h + '%"></i><span>' + r.round_no + '</span></div>';
    }).join('') + '</div><p class="faint" style="font-size:11.5px;margin-top:8px">Collected per round (red = pot not fully funded). Hover a bar for exact amounts.</p>';

    var statusSeg = [
      { label: 'Paid', value: 0, color: 'var(--ok)' },
      { label: 'Partial', value: 0, color: 'var(--gold)' },
      { label: 'Overdue', value: 0, color: 'var(--danger)' },
      { label: 'Pending', value: 0, color: 'var(--faint)' }
    ];
    Array.from(D.balances.values()).filter(function (b) { return b.circle.circle_id === c.circle_id; }).forEach(function (b) {
      if (b.paid >= b.due) statusSeg[0].value++;
      else if (b.paid > 0) statusSeg[1].value++;
      else if (prefs.asOf > b.dueDate) statusSeg[2].value++;
      else statusSeg[3].value++;
    });
    var statusDonut = donut(statusSeg, String(statusSeg.reduce(function (n, s) { return n + s.value; }, 0)), 'obligations');

    html += '<div class="two-col">' +
      panel('Collection by round', chart, '', false, 'coins') +
      panel('Share status (as of ' + fmtDate(prefs.asOf) + ')', statusDonut, '', false, 'check') +
      '</div>';

    // --- payment methods + penalty trend ---
    var methodMap = new Map();
    state.payment.filter(function (p) { return paymentCircle(p) === c.circle_id; }).forEach(function (p) {
      methodMap.set(p.method, (methodMap.get(p.method) || 0) + p.amount);
    });
    var methodColors = { cash: 'var(--accent)', bank_transfer: 'var(--gold)', wallet: 'var(--ok)', guarantor: 'var(--danger)' };
    var methodSeg = Array.from(methodMap.entries()).sort(function (a, b) { return b[1] - a[1]; }).map(function (e) {
      return { label: e[0].replace('_', ' '), value: Math.round(e[1]), color: methodColors[e[0]] || 'var(--muted)' };
    });
    var methodDonut = donut(methodSeg, String(state.payment.filter(function (p) { return paymentCircle(p) === c.circle_id; }).length), 'payments');

    var penaltyPerRound = rounds.map(function (r) {
      return sum(state.penalty.filter(function (p) {
        var con = D.idx.contribution.get(p.contribution_id);
        return con && con.round_id === r.round_id && !p.waived;
      }), function (p) { return p.amount; });
    });
    var penaltyChart = miniBars(penaltyPerRound, rounds.map(function (r) { return String(r.round_no); }), 'var(--gold)');

    html += '<div class="two-col">' +
      panel('How people paid', methodDonut, '', false, 'wallet') +
      panel('Posted penalties by round', penaltyChart, '', false, 'alert') +
      '</div>';

    // --- cash flow over time: money in vs pots out ---
    var payMonths = new Map();
    circlePayments.forEach(function (p) {
      var k = p.paid_on.slice(0, 7);
      payMonths.set(k, (payMonths.get(k) || 0) + p.amount);
    });
    var payoutMonths = new Map();
    state.payout.filter(function (p) { return D.idx.round.get(p.round_id).circle_id === c.circle_id; }).forEach(function (p) {
      var k = p.paid_on.slice(0, 7);
      payoutMonths.set(k, (payoutMonths.get(k) || 0) + p.amount);
    });
    var monthKeys = Array.from(new Set(Array.from(payMonths.keys()).concat(Array.from(payoutMonths.keys())))).sort().slice(-12);
    var flowChart = monthKeys.length ? lineChart(monthKeys.map(function (k) { return k.slice(2); }), [
      { name: 'Collected', color: 'var(--accent)', values: monthKeys.map(function (k) { return Math.round(payMonths.get(k) || 0); }), area: true },
      { name: 'Pots paid', color: 'var(--gold)', values: monthKeys.map(function (k) { return Math.round(payoutMonths.get(k) || 0); }) }
    ], { aria: 'Money collected and pots paid per month', fmt: function (v) { return money(v); } }) : emptyState('No payments yet', '');

    // --- arrears ageing ---
    var ageBuckets = [0, 0, 0, 0, 0];
    Array.from(D.balances.values()).filter(function (b) { return b.circle.circle_id === c.circle_id && b.balance > 0; }).forEach(function (b) {
      var late = prefs.asOf > b.dueDate ? dayDiff(b.dueDate, prefs.asOf) : 0;
      var i = late <= 0 ? 0 : late <= 30 ? 1 : late <= 60 ? 2 : late <= 90 ? 3 : 4;
      ageBuckets[i] += b.balance;
    });
    var ageLabels = ['Not due', '1-30 days', '31-60 days', '61-90 days', '90+ days'];
    var ageColors = ['var(--ok)', 'var(--gold)', 'var(--orange)', 'var(--danger)', 'var(--plum)'];
    var ageing = hbars(ageLabels.map(function (label, i) {
      return { label: label, value: ageBuckets[i], display: money(ageBuckets[i]), color: ageColors[i] };
    }));

    // --- collection quality: gauge + the numbers behind it ---
    var totalDue = sum(Array.from(D.balances.values()).filter(function (b) { return b.circle.circle_id === c.circle_id; }), function (b) { return b.due + b.penalties; });
    var totalPaid = sum(Array.from(D.balances.values()).filter(function (b) { return b.circle.circle_id === c.circle_id; }), function (b) { return b.paid; });
    var qualityPct = totalDue ? Math.round(totalPaid / totalDue * 100) : 100;
    var quality = '<div class="donut-wrap">' + gauge(qualityPct, { label: 'collected' }) +
      '<div class="donut-legend">' +
      '<span class="legend-item">Assessed <b>' + money(totalDue) + '</b></span>' +
      '<span class="legend-item">Collected <b>' + money(totalPaid) + '</b></span>' +
      '<span class="legend-item">Outstanding <b>' + money(totalDue - totalPaid) + '</b></span>' +
      '<span class="legend-item">On time <b>' + onTimeRate + '%</b></span>' +
      '</div></div>';

    // --- database snapshot: every table, live ---
    var snapshot = hbars(TABLES.map(function (t) {
      return { label: t.replace(/_/g, ' '), value: state[t].length, display: num(state[t].length) };
    }).sort(function (a, b) { return b.value - a.value; }));

    html += '<div class="two-col">' +
      panel('Cash flow -- last 12 months', flowChart, '', false, 'activity') +
      panel('Arrears ageing', ageing, '', false, 'clock') +
      '</div>';
    html += '<div class="two-col">' +
      panel('Collection quality', quality, '', false, 'check') +
      panel('Database snapshot -- ' + num(dbRows) + ' rows', snapshot, '', false, 'database') +
      '</div>';

    // --- top debtors + insights ---
    var debtors = mems.map(function (m) {
      var b = D.memberBalance.get(m.membership_id) || { outstanding: 0 };
      return { mem: m, person: D.idx.person.get(m.person_id) || { full_name: 'Unknown', person_id: null }, out: b.outstanding };
    }).filter(function (x) { return x.out > 0; }).sort(function (a, b) { return b.out - a.out; }).slice(0, 5);
    var debtorTable = '<div class="table-wrap"><table class="data-table"><thead><tr><th>Member</th><th class="num">Outstanding</th><th><span class="visually-hidden">Actions</span></th></tr></thead><tbody>' +
      (debtors.length ? debtors.map(function (d) {
        return '<tr><td>' + memberCell(d.person, d.mem.status) + '</td><td class="num">' + money(d.out) + '</td>' +
          '<td class="num"><button class="btn btn-ghost btn-sm" data-action="statement" data-membership="' + d.mem.membership_id + '">Statement ' + icon('chevron', 'i i-sm') + '</button></td></tr>';
      }).join('') : '<tr><td colspan="3" class="empty">Everybody is square.</td></tr>') + '</tbody></table></div>';

    var potRisk = mems.filter(function (m) {
      return (D.potReceived.get(m.person_id + ':' + m.circle_id) || 0) > 0 &&
        ((D.memberBalance.get(m.membership_id) || {}).outstanding || 0) > 0;
    });
    var potRiskAmount = sum(potRisk, function (m) { return D.memberBalance.get(m.membership_id).outstanding; });
    var guaranteePaid = sum(state.guarantee.filter(function (g) { return D.idx.membership.get(g.membership_id).circle_id === c.circle_id; }),
      function (g) { return (D.guaranteeExposure.get(g.guarantee_id) || {}).covered || 0; });
    var waivedRows = state.penalty.filter(function (p) {
      var con = D.idx.contribution.get(p.contribution_id);
      return con && D.idx.round.get(con.round_id).circle_id === c.circle_id && p.waived;
    });
    var insights = [
      ['check', 'Collection covers <b>' + collectionRate + '%</b> of the pot across ' + closed.length + ' closed rounds.'],
      ['coins', 'The organizer covered <b>' + money(shortfall) + '</b> on this circle.'],
      ['users', potRisk.length + ' pot receivers still owe <b>' + money(potRiskAmount) + '</b>.'],
      ['shield', 'Guarantors covered <b>' + money(guaranteePaid) + '</b> in this circle.'],
      ['alert', waivedRows.length + ' penalties were waived (<b>' + money(sum(waivedRows, function (p) { return p.amount; })) + '</b>).']
    ];
    var insightList = '<div class="insight-list">' + insights.map(function (i) {
      return '<div class="insight">' + icon(i[0], 'i i-sm') + '<span>' + i[1] + '</span></div>';
    }).join('') + '</div>';

    html += '<div class="two-col">' +
      panel('Top outstanding members', debtorTable, '', true, 'users') +
      panel('What the numbers say', insightList, '', false, 'spark') +
      '</div>';

    // --- circle health across the whole book + upcoming rounds ---
    var health = state.circle.map(function (ci) { return { c: ci, out: D.circleOutstanding.get(ci.circle_id) || 0 }; })
      .sort(function (a, b) { return b.out - a.out; });
    var healthMax = health[0] ? health[0].out : 1;
    var healthShown = health.slice(0, 60);
    var healthRows = healthShown.map(function (h) {
      return '<div class="mini-circle"><span class="mini-name" title="' + esc(h.c.name) + '">' + esc(h.c.name) + '</span>' +
        '<span class="progress"><i style="width:' + Math.round(h.out / (healthMax || 1) * 100) + '%"></i></span>' +
        '<b>' + money(h.out) + '</b></div>';
    }).join('') + (health.length > healthShown.length
      ? '<p class="faint" style="font-size:11.5px;padding-top:8px">Showing the 60 largest of ' + health.length + ' circles.</p>' : '');

    var upcoming = rounds.filter(function (r) { return r.status !== 'closed'; }).slice(0, 4);
    var upcomingList = '<div class="detail-list">' + (upcoming.length ? upcoming.map(function (r) {
      var holder = D.turns.filter(function (t) { return t.turn.turn_id === r.turn_id; })[0];
      return '<div class="detail-row"><span class="dt">Round ' + r.round_no + ' · ' + fmtDate(r.due_date) + '</span>' +
        '<span class="dd">' + (holder ? esc(holder.person.full_name) : '--') + ' · ' + money(r.pot_amount) + '</span></div>';
    }).join('') : '<p class="faint">The circle is complete.</p>') + '</div>';

    html += '<div class="two-col">' +
      panel('Circle health -- all ' + state.circle.length + ' circles', '<div class="scroll-box">' + healthRows + '</div>', '', false, 'layers') +
      panel('Upcoming rounds', upcomingList + '<p class="faint mt-2" style="font-size:11.5px">Outstanding is ordered from the largest.</p>', '', false, 'calendar') +
      '</div>';

    // --- latest payments + recent activity ---
    var recent = state.payment.filter(function (p) { return paymentCircle(p) === c.circle_id; })
      .sort(function (a, b) { return a.paid_on < b.paid_on ? 1 : -1; }).slice(0, 6);
    var recentList = '<div class="detail-list">' + (recent.length ? recent.map(function (p) {
      var b = D.balances.get(p.contribution_id);
      if (!b) return '';
      var payer = D.idx.person.get(p.paid_by_person_id) || { full_name: 'Unknown' };
      return '<div class="detail-row"><span class="dt">' + fmtDate(p.paid_on) + ' · ' + esc(payer.full_name) + '</span>' +
        '<span class="dd">' + money(p.amount) + ' <span class="faint">R' + b.round.round_no + '</span></span></div>';
    }).join('') : '<p class="faint">No payments yet.</p>') + '</div>';

    var events = state.audit_event.slice().sort(function (a, b) { return a.happened_at < b.happened_at ? 1 : -1; }).slice(0, 6);
    var eventList = '<div class="detail-list">' + events.map(function (ev) {
      return '<div class="detail-row"><span class="dt">' + esc(ev.happened_at.slice(0, 10)) + ' · ' + esc(ev.action.replace(/_/g, ' ')) + '</span>' +
        '<span class="dd" style="max-width:60%;font-weight:500">' + esc((ev.details || '').slice(0, 58)) + '</span></div>';
    }).join('') + '</div>';

    html += '<div class="two-col">' +
      panel('Latest payments', recentList, '', false, 'wallet') +
      panel('Recent activity (audit log)', eventList, '', false, 'activity') +
      '</div>';

    // --- circle facts ---
    var organizer = D.idx.person.get(c.organizer_id);
    html += panel('Circle facts', '<div class="detail-list">' +
      '<div class="detail-row"><span class="dt">Organizer</span><span class="dd">' + esc(organizer ? organizer.full_name : '--') + '</span></div>' +
      '<div class="detail-row"><span class="dt">Started</span><span class="dd">' + fmtDate(c.start_date) + '</span></div>' +
      '<div class="detail-row"><span class="dt">Monthly contribution</span><span class="dd">' + money(c.monthly_contribution) + '</span></div>' +
      '<div class="detail-row"><span class="dt">Penalty</span><span class="dd">' + money(c.penalty_per_late_day) + ' / day (cap 300)</span></div>' +
      '<div class="detail-row"><span class="dt">Status</span><span class="dd">' + badge(c.status, c.status === 'active' ? 'ok' : '', c.status === 'active' ? 'check' : 'archive') + '</span></div>' +
      '<div class="detail-row"><span class="dt">Transfers</span><span class="dd">' + state.share_transfer.filter(function (t) { var sh = D.idx.share.get(t.share_id); return sh && sh.circle_id === c.circle_id; }).length + '</span></div>' +
      '</div>', '', false, 'info');

    return html + '</div>';
  }

  /* Members --------------------------------------------------------------- */
  var memberFilter = { q: '', status: 'all', sort: 'outstanding' };
  function viewMembers() {
    var mems = membershipsOfCircle();
    var rows = mems.map(function (m) {
      var person = D.idx.person.get(m.person_id) || { full_name: 'Unknown', phone: '', person_id: null };
      var bal = D.memberBalance.get(m.membership_id) || { due: 0, paid: 0, penalties: 0, outstanding: 0 };
      var shares = D.shareByMembership.get(m.membership_id) || [];
      var pot = D.potReceived.get(m.person_id + ':' + m.circle_id) || 0;
      var guarantees = state.guarantee.filter(function (g) { return g.membership_id === m.membership_id; });
      return { m: m, person: person, bal: bal, shares: shares, pot: pot, guarantees: guarantees };
    }).filter(function (r) {
      var q = memberFilter.q.toLowerCase();
      var matchQ = !q || r.person.full_name.toLowerCase().indexOf(q) >= 0 || String(r.person.phone || '').indexOf(q) >= 0;
      var matchS = memberFilter.status === 'all' || r.m.status === memberFilter.status;
      return matchQ && matchS;
    }).sort(function (a, b) {
      if (memberFilter.sort === 'name') return a.person.full_name.localeCompare(b.person.full_name);
      if (memberFilter.sort === 'pot') return b.pot - a.pot;
      if (memberFilter.sort === 'paid') return b.bal.paid - a.bal.paid;
      return b.bal.outstanding - a.bal.outstanding;
    });

    var body = '<div class="toolbar-mini" style="margin-bottom:10px">' +
      '<span class="search-box">' + icon('search') + '<input class="input" id="member-search" aria-label="Search members by name or phone" placeholder="Search name or phone" value="' + esc(memberFilter.q) + '"></span>' +
      '<select class="select" id="member-status" aria-label="Filter members by status" style="max-width:160px">' +
      ['all', 'active', 'dropped', 'completed'].map(function (s) { return '<option value="' + s + '"' + (memberFilter.status === s ? ' selected' : '') + '>' + (s === 'all' ? 'All statuses' : s) + '</option>'; }).join('') +
      '</select><select class="select" id="member-sort" aria-label="Sort members" style="max-width:170px">' +
      [['outstanding', 'Most owed'], ['name', 'Name A-Z'], ['pot', 'Pot received'], ['paid', 'Most paid']].map(function (s) { return '<option value="' + s[0] + '"' + (memberFilter.sort === s[0] ? ' selected' : '') + '>' + s[1] + '</option>'; }).join('') +
      '</select><span class="chip">' + icon('users', 'i i-sm') + rows.length + ' shown</span></div>' +
      '<div class="table-wrap"><table class="data-table"><thead><tr><th>Member</th><th>Status</th><th class="num">Shares</th><th class="num">Due</th><th class="num">Paid</th><th class="num">Penalties</th><th class="num">Outstanding</th><th class="num">Pot received</th><th><span class="visually-hidden">Actions</span></th></tr></thead><tbody>' +
      (rows.length ? rows.map(function (r) {
        return '<tr><td>' + memberCell(r.person, r.person.phone) + '</td>' +
          '<td>' + badge(r.m.status, r.m.status === 'active' ? 'ok' : r.m.status === 'dropped' ? 'danger' : '', r.m.status === 'active' ? 'check' : r.m.status === 'dropped' ? 'x' : 'archive') + '</td>' +
          '<td class="num">' + r.shares.length + '</td>' +
          '<td class="num">' + money(r.bal.due) + '</td>' +
          '<td class="num">' + money(r.bal.paid) + '</td>' +
          '<td class="num">' + money(r.bal.penalties) + '</td>' +
          '<td class="num"><b>' + money(r.bal.outstanding) + '</b></td>' +
          '<td class="num">' + (r.pot ? money(r.pot) : '--') + '</td>' +
          '<td class="num"><button class="btn btn-ghost btn-sm" data-action="statement" data-membership="' + r.m.membership_id + '">Open ' + icon('chevron', 'i i-sm') + '</button></td></tr>';
      }).join('') : '<tr><td colspan="9" class="empty">No member matches that filter.</td></tr>') +
      '</tbody></table></div>';

    return panel('All members of ' + esc(circle().name), body, '<span class="chip">' + icon('users', 'i i-sm') + membershipsOfCircle().length + ' memberships</span>', true, 'users');
  }

  /* Rounds & turns -------------------------------------------------------- */
  function viewRounds() {
    var rounds = roundsOfCircle();
    var turns = D.turns.filter(function (t) { return t.circle.circle_id === prefs.circleId; }).sort(function (a, b) { return a.turn.turn_no - b.turn.turn_no; });

    var roundRows = rounds.map(function (r) {
      var contribs = D.contribByRound.get(r.round_id) || [];
      // Cap at the amount due: penalty money is cash, but it does not fund the pot.
      var collected = sum(contribs, function (x) {
        var b = D.balances.get(x.contribution_id) || { paid: 0 };
        return Math.min(b.paid, x.amount_due);
      });
      var paidCount = contribs.filter(function (x) { return (D.balances.get(x.contribution_id) || { paid: 0 }).paid > 0; }).length;
      var po = state.payout.filter(function (p) { return p.round_id === r.round_id; })[0];
      var turn = D.idx.turn.get(r.turn_id);
      var holder = turn ? D.turns.filter(function (t) { return t.turn.turn_id === turn.turn_id; })[0] : null;
      return '<tr><td><b>' + r.round_no + '</b></td><td>' + fmtDate(r.due_date) + '</td>' +
        '<td>' + (holder ? memberCell(holder.person, 'turn ' + holder.turn.turn_no + ' · share ' + holder.share.share_no) : '--') + '</td>' +
        '<td class="num">' + money(collected) + '</td>' +
        '<td class="num">' + paidCount + '/' + contribs.length + '</td>' +
        '<td class="num">' + money(r.pot_amount) + '</td>' +
        '<td class="num">' + (po ? money(po.amount) : '--') + '</td>' +
        '<td class="num">' + (collected < r.pot_amount && r.status !== 'scheduled' ? '<span class="chip chip-danger">-' + money(r.pot_amount - collected) + '</span>' : '<span class="chip chip-ok">funded</span>') + '</td>' +
        '<td>' + badge(r.status, r.status === 'closed' ? 'ok' : r.status === 'collecting' ? 'gold' : '') + '</td></tr>';
    }).join('');

    var turnList = '<div class="turn-order">' + turns.map(function (t) {
      return '<div class="turn-item">' +
        '<span class="turn-no">' + t.turn.turn_no + '</span>' +
        '<span class="grow"><b>' + esc(t.person.full_name) + '</b><span>share ' + t.share.share_no +
        ' · agreed: ' + esc(t.originalPerson ? t.originalPerson.full_name : t.person.full_name) + '</span></span>' +
        (t.swaps.length ? '<span class="swap-badge">' + t.swaps.length + ' swap' + (t.swaps.length > 1 ? 's' : '') + '</span>' : '') +
        '</div>';
    }).join('') + '</div>';

    var circleTurnIds = {};
    turns.forEach(function (t) { circleTurnIds[t.turn.turn_id] = true; });
    var swapHistory = state.turn_swap.filter(function (s) {
      return circleTurnIds[s.turn_a_id] || circleTurnIds[s.turn_b_id];
    }).map(function (s) {
      var a = D.idx.turn.get(s.turn_a_id), b = D.idx.turn.get(s.turn_b_id);
      return '<div class="detail-row"><span class="dt">' + fmtDate(s.swapped_on) + ' · turns ' + a.turn_no + ' ↔ ' + b.turn_no + '</span><span class="dd">' + esc(s.reason) + '</span></div>';
    }).join('') || '<p class="faint">No swaps yet.</p>';

    return '<div class="stack">' +
      panel('Rounds', '<div class="table-wrap"><table class="data-table"><thead><tr><th>#</th><th>Due</th><th>Recipient (turn)</th><th class="num">Collected</th><th class="num">Paid shares</th><th class="num">Pot</th><th class="num">Pot paid</th><th class="num">Funding</th><th>Status</th></tr></thead><tbody>' + roundRows + '</tbody></table></div>', '', true, 'calendar') +
      '<div class="two-col">' +
      panel('Turn order (live)', turnList, '<button class="btn btn-secondary btn-sm" data-action="swap-open">' + icon('swap', 'i i-sm') + ' Swap</button>', false, 'swap') +
      panel('Swap history', '<div class="detail-list">' + swapHistory + '</div>', '', false, 'activity') +
      '</div>' +
      '</div>';
  }

  /* Payments ------------------------------------------------------------- */
  var payFilter = { q: '', method: 'all', limit: prefs.pageSize || 100 };
  function viewPayments() {
    var all = state.payment.filter(function (p) { return paymentCircle(p) === prefs.circleId; })
      .map(function (p) {
        var b = D.balances.get(p.contribution_id);
        return { p: p, b: b, payer: D.idx.person.get(p.paid_by_person_id) || { full_name: 'Unknown', person_id: null } };
      }).filter(function (r) {
        var q = payFilter.q.toLowerCase();
        var matchQ = !q || r.payer.full_name.toLowerCase().indexOf(q) >= 0 ||
          String(r.p.receipt_no || '').toLowerCase().indexOf(q) >= 0 ||
          (r.b && r.b.person.full_name.toLowerCase().indexOf(q) >= 0);
        return r.b && matchQ && (payFilter.method === 'all' || r.p.method === payFilter.method);
      }).sort(function (a, b) { return a.p.paid_on < b.p.paid_on ? 1 : -1; });

    var total = sum(all, function (r) { return r.p.amount; });
    var rows = all.slice(0, payFilter.limit);
    var body = '<div class="toolbar-mini" style="margin-bottom:10px">' +
      '<span class="search-box">' + icon('search') + '<input class="input" id="pay-search" aria-label="Search payments by member or receipt" placeholder="Search member or receipt" value="' + esc(payFilter.q) + '"></span>' +
      '<select class="select" id="pay-method" aria-label="Filter payments by method" style="max-width:170px">' + ['all', 'cash', 'bank_transfer', 'wallet', 'guarantor'].map(function (m) { return '<option value="' + m + '"' + (payFilter.method === m ? ' selected' : '') + '>' + (m === 'all' ? 'All methods' : m.replace('_', ' ')) + '</option>'; }).join('') + '</select>' +
      '<span class="chip">' + icon('wallet', 'i i-sm') + all.length + ' payments · ' + money(total) + '</span></div>' +
      '<div class="table-wrap"><table class="data-table"><thead><tr><th>Receipt</th><th>Paid by</th><th>For</th><th>Round</th><th class="num">Amount</th><th>Date</th><th>Method</th><th>State</th></tr></thead><tbody>' +
      (rows.length ? rows.map(function (r) {
        return '<tr><td class="mono">' + esc(r.p.receipt_no) + '</td>' +
          '<td>' + memberCell(r.payer, r.p.method === 'guarantor' ? 'guarantor payment' : '') + '</td>' +
          '<td>' + esc(r.b.person.full_name) + '<span class="cell-sub">share ' + r.b.share.share_no + '</span></td>' +
          '<td>' + r.b.round.round_no + '</td>' +
          '<td class="num"><b>' + money(r.p.amount) + '</b></td>' +
          '<td>' + fmtDate(r.p.paid_on) + '</td>' +
          '<td>' + badge(r.p.method.replace('_', ' '), r.p.method === 'guarantor' ? 'gold' : '', r.p.method === 'guarantor' ? 'shield' : 'wallet') + '</td>' +
          '<td>' + (r.p.paid_on > r.b.dueDate ? badge('late', 'danger', 'clock') : badge('on time', 'ok', 'check')) + '</td></tr>';
      }).join('') : '<tr><td colspan="8" class="empty">No payments match.</td></tr>') +
      '</tbody></table></div>' +
      (all.length > rows.length ? '<div class="flex items-center gap-1 mt-2"><span class="faint" style="font-size:12px">Showing ' + rows.length + ' of ' + all.length + '</span><button class="btn btn-secondary btn-sm" data-action="pay-more">' + icon('plus', 'i i-sm') + ' Show ' + Math.min(prefs.pageSize, all.length - rows.length) + ' more</button></div>' : '');

    return panel('Payment ledger', body, '<button class="btn btn-primary btn-sm" data-action="payment-open">' + icon('plus', 'i i-sm') + ' Record payment</button>', true, 'wallet');
  }

  /* Penalties ------------------------------------------------------------- */
  var penFilter = { q: '', state: 'all', limit: prefs.pageSize || 100 };
  function viewPenalties() {
    var all = state.penalty.filter(function (p) {
      var c = D.idx.contribution.get(p.contribution_id);
      var r = c ? D.idx.round.get(c.round_id) : null;
      return r && r.circle_id === prefs.circleId;
    }).filter(function (p) {
      var b = D.balances.get(p.contribution_id);
      var q = penFilter.q.toLowerCase();
      var matchQ = !q || (b && b.person.full_name.toLowerCase().indexOf(q) >= 0) || String(p.reason || '').toLowerCase().indexOf(q) >= 0;
      var matchS = penFilter.state === 'all' || (penFilter.state === 'waived' ? p.waived : !p.waived);
      return b && matchQ && matchS;
    }).sort(function (a, b) { return b.penalty_id - a.penalty_id; });

    var posted = sum(all.filter(function (r) { return !r.waived; }), function (r) { return r.amount; });
    var waived = sum(all.filter(function (r) { return r.waived; }), function (r) { return r.amount; });
    var rows = all.slice(0, penFilter.limit);

    var body = '<div class="kpi-grid" style="margin-bottom:14px">' +
      kpi('Posted', money(posted), plural(all.filter(function (r) { return !r.waived; }).length, 'penalty', 'penalties'), '', 'alert') +
      kpi('Waived', money(waived), plural(all.filter(function (r) { return r.waived; }).length, 'penalty', 'penalties'), '', 'check') +
      kpi('Rule', money(circle().penalty_per_late_day) + '/day', 'cap 300 · per contribution', '', 'clock') +
      '</div>' +
      '<div class="toolbar-mini" style="margin-bottom:10px">' +
      '<span class="search-box">' + icon('search') + '<input class="input" id="pen-search" aria-label="Search penalties by member or reason" placeholder="Search member or reason" value="' + esc(penFilter.q) + '"></span>' +
      '<select class="select" id="pen-state" aria-label="Filter penalties" style="max-width:150px">' +
      [['all', 'All'], ['posted', 'Posted'], ['waived', 'Waived']].map(function (s) { return '<option value="' + s[0] + '"' + (penFilter.state === s[0] ? ' selected' : '') + '>' + s[1] + '</option>'; }).join('') +
      '</select><span class="chip">' + icon('alert', 'i i-sm') + all.length + ' penalties</span></div>' +
      '<div class="table-wrap"><table class="data-table"><thead><tr><th>#</th><th>Member</th><th>Round</th><th class="num">Amount</th><th>Reason</th><th>Imposed</th><th>State</th><th><span class="visually-hidden">Actions</span></th></tr></thead><tbody>' +
      (rows.length ? rows.map(function (p) {
        var b = D.balances.get(p.contribution_id);
        return '<tr><td>' + p.penalty_id + '</td><td>' + memberCell(b.person) + '</td><td>' + b.round.round_no + '</td>' +
          '<td class="num"><b>' + money(p.amount) + '</b></td><td>' + esc(p.reason) + '</td><td>' + fmtDate(p.imposed_on) + '</td>' +
          '<td>' + (p.waived ? badge('waived', 'gold', 'check') : badge('posted', 'danger', 'alert')) + (p.waived && p.waived_reason ? '<span class="cell-sub">' + esc(p.waived_reason) + '</span>' : '') + '</td>' +
          '<td class="num">' + (!p.waived ? '<button class="btn btn-ghost btn-sm" data-action="waive-open" data-penalty="' + p.penalty_id + '">' + icon('check', 'i i-sm') + ' Waive</button>' : '') + '</td></tr>';
      }).join('') : '<tr><td colspan="8" class="empty">No penalties match.</td></tr>') + '</tbody></table></div>' +
      (all.length > rows.length ? '<div class="flex items-center gap-1 mt-2"><span class="faint" style="font-size:12px">Showing ' + rows.length + ' of ' + all.length + '</span><button class="btn btn-secondary btn-sm" data-action="pen-more">' + icon('plus', 'i i-sm') + ' Show ' + Math.min(prefs.pageSize, all.length - rows.length) + ' more</button></div>' : '');
    return panel('Penalty ledger', body, '', true, 'alert');
  }

  /* Guarantees ------------------------------------------------------------ */
  var guarFilter = { status: 'all' };
  function viewGuarantees() {
    var all = state.guarantee.filter(function (g) {
      var m = D.idx.membership.get(g.membership_id);
      return m && m.circle_id === prefs.circleId;
    });
    var rows = all.filter(function (g) { return guarFilter.status === 'all' || g.status === guarFilter.status; });
    var cards = rows.map(function (g) {
      var guarantor = D.idx.person.get(g.guarantor_person_id) || { full_name: 'Unknown' };
      var mem = D.idx.membership.get(g.membership_id);
      var member = D.idx.person.get(mem.person_id) || { full_name: 'Unknown' };
      var exp = D.guaranteeExposure.get(g.guarantee_id) || { memberOutstanding: 0, covered: 0 };
      var pct = exp.memberOutstanding + exp.covered > 0 ? Math.round(exp.covered / (exp.covered + exp.memberOutstanding) * 100) : 100;
      return '<div class="panel"><div class="panel-head"><h3>' + icon('shield', 'i i-sm panel-ico') + esc(guarantor.full_name) + ' → ' + esc(member.full_name) + '</h3>' +
        (g.status === 'active' ? '<button class="btn btn-secondary btn-sm" data-action="guarantee-call" data-guarantee="' + g.guarantee_id + '">' + icon('alert', 'i i-sm') + ' Call</button>' : '') +
        (g.status !== 'released' ? '<button class="btn btn-ghost btn-sm" data-action="guarantee-release" data-guarantee="' + g.guarantee_id + '">' + icon('check', 'i i-sm') + ' Release</button>' : '') +
        badge(g.status, g.status === 'active' ? 'ok' : g.status === 'called' ? 'danger' : '') + '</div>' +
        '<div class="panel-body"><div class="detail-list">' +
        '<div class="detail-row"><span class="dt">Guaranteed membership</span><span class="dd">#' + g.membership_id + ' · ' + esc(member.full_name) + '</span></div>' +
        '<div class="detail-row"><span class="dt">Period</span><span class="dd">' + fmtDate(g.started_on) + ' → ' + (g.ended_on ? fmtDate(g.ended_on) : 'open') + '</span></div>' +
        '<div class="detail-row"><span class="dt">Member still owes</span><span class="dd">' + money(exp.memberOutstanding) + '</span></div>' +
        '<div class="detail-row"><span class="dt">Guarantor already paid</span><span class="dd">' + money(exp.covered) + '</span></div>' +
        '</div><div class="progress mt-2"><i style="width:' + pct + '%"></i></div>' +
        '<p class="faint" style="font-size:11.5px;margin-top:6px">' + pct + '% of this guarantee\'s exposure is already covered.</p></div></div>';
    }).join('');
    var bar = '<div class="toolbar-mini mb-2">' +
      '<select class="select" id="guar-status" aria-label="Filter guarantees by status" style="max-width:170px">' +
      ['all', 'active', 'called', 'released'].map(function (s) { return '<option value="' + s + '"' + (guarFilter.status === s ? ' selected' : '') + '>' + (s === 'all' ? 'All statuses' : s) + '</option>'; }).join('') +
      '</select><span class="chip">' + icon('shield', 'i i-sm') + rows.length + ' of ' + all.length + '</span></div>';
    return bar + '<div class="grid grid-2">' + (cards || emptyState('No guarantees match', 'Add one with the button above.')) + '</div>';
  }

  /* Statements ------------------------------------------------------------ */
  function viewStatements() {
    var mems = membershipsOfCircle();
    if (!mems.some(function (m) { return m.membership_id === +prefs.statementMembership; })) {
      prefs.statementMembership = mems[0] ? mems[0].membership_id : null;
    }
    var mem = D.idx.membership.get(+prefs.statementMembership);
    if (!mem) return emptyState('No members', '');
    var person = D.idx.person.get(mem.person_id) || { full_name: 'Unknown', phone: '' };
    var rowsAsc = (D.contribByMembership.get(mem.membership_id) || []).map(function (c) { return D.balances.get(c.contribution_id); })
      .filter(Boolean)
      .sort(function (a, b) { return a.round.round_no - b.round.round_no; });
    var run = 0;
    rowsAsc.forEach(function (b) { run += b.balance; b.running = run; });
    var rows = prefs.statementNewest ? rowsAsc.slice().reverse() : rowsAsc;
    var bal = D.memberBalance.get(mem.membership_id) || { due: 0, paid: 0, penalties: 0, outstanding: 0 };
    var pot = D.potReceived.get(mem.person_id + ':' + mem.circle_id) || 0;

    var head = '<div class="statement-head">' + avatar(person, 'is-gold') +
      '<div><h3>' + esc(person.full_name) + '</h3><p>' + esc(circle().name) + ' · membership #' + mem.membership_id + ' · ' + mem.status + ' · ' + esc(person.phone || '--') + '</p></div>' +
      '<div class="statement-total"><b>' + money(bal.outstanding) + '</b><span>Outstanding</span></div></div>' +
      '<div class="kpi-grid mt-3">' +
      kpi('Total due', money(bal.due), '', '', 'coins') + kpi('Paid', money(bal.paid), '', '', 'check') +
      kpi('Penalties', money(bal.penalties), '', '', 'alert') +
      kpi('Pot received', pot ? money(pot) : '--', '', '', 'archive') +
      '</div>';

    var table = '<div class="table-wrap mt-2"><table class="data-table"><thead><tr><th>Round</th><th>Due date</th><th class="num">Due</th><th class="num">Paid</th><th class="num">Penalty</th><th class="num">Balance</th><th class="num">Running</th><th>Payments</th><th>State</th></tr></thead><tbody>' +
      (rows.length ? rows.map(function (b) {
        var late = b.state === 'partial_overdue' || b.state === 'unpaid_overdue';
        return '<tr' + (late && prefs.overdueHighlight ? ' class="is-overdue"' : '') + '><td>' + b.round.round_no + '</td><td>' + fmtDate(b.dueDate) + '</td>' +
          '<td class="num">' + money(b.due) + '</td><td class="num">' + money(b.paid) + '</td>' +
          '<td class="num">' + money(b.penalties) + '</td><td class="num"><b>' + money(b.balance) + '</b></td>' +
          '<td class="num">' + money(b.running) + '</td>' +
          '<td style="font-size:11.5px">' + (b.payments.length ? b.payments.map(function (p) { return fmtDate(p.paid_on) + ' · ' + money(p.amount); }).join('<br>') : '<span class="faint">--</span>') + '</td>' +
          '<td>' + stateBadge(b.state) + '</td></tr>';
      }).join('') : '<tr><td colspan="9" class="empty">No contributions for this membership.</td></tr>') + '</tbody></table></div>';

    var select = '<select class="select" id="statement-member" aria-label="Choose a member for the statement" style="max-width:280px">' + mems.map(function (m) {
      var p = D.idx.person.get(m.person_id);
      return '<option value="' + m.membership_id + '"' + (m.membership_id === mem.membership_id ? ' selected' : '') + '>' + esc(p ? p.full_name : 'Unknown') + '</option>';
    }).join('') + '</select>';

    return panel('Statement', head + table, select + '<button class="btn btn-secondary btn-sm" data-action="print">' + icon('print', 'i i-sm') + ' Print</button>', false, 'file');
  }

  /* Proofs: the four required queries, in the browser --------------------- */
  var proofSqlCache = {};
  function viewProofs() {
    var circleId = prefs.circleId;
    var asOf = prefs.asOf;

    var q1 = "WITH pot_received AS (" +
      " SELECT po.received_by_person_id AS person_id, r.circle_id, SUM(po.amount) AS pot_received" +
      " FROM payout po JOIN round r ON r.round_id = po.round_id" +
      " GROUP BY po.received_by_person_id, r.circle_id)," +
      " owed AS (SELECT m.person_id, m.circle_id, SUM(b.balance) AS outstanding" +
      " FROM v_contribution_balance b JOIN membership m ON m.membership_id = b.responsible_membership_id" +
      " GROUP BY m.person_id, m.circle_id)" +
      " SELECT p.full_name AS member, c.name AS circle," +
      " printf('%,.2f', pr.pot_received) AS pot_received," +
      " printf('%,.2f', COALESCE(o.outstanding, 0)) AS still_owed," +
      " printf('%,.2f', pr.pot_received - COALESCE(o.outstanding, 0)) AS net_position" +
      " FROM pot_received pr JOIN person p ON p.person_id = pr.person_id" +
      " JOIN circle c ON c.circle_id = pr.circle_id" +
      " LEFT JOIN owed o ON o.person_id = pr.person_id AND o.circle_id = pr.circle_id" +
      " WHERE pr.circle_id = ? AND COALESCE(o.outstanding, 0) > 0 ORDER BY o.outstanding DESC";

    var q2 = "SELECT circle_name AS circle, member, membership_status AS status," +
      " printf('%,.2f', total_due) AS total_due, printf('%,.2f', total_paid) AS total_paid," +
      " printf('%,.2f', total_penalties) AS penalties, printf('%,.2f', outstanding) AS total_owed" +
      " FROM v_member_circle_balance WHERE circle_id = ? ORDER BY outstanding DESC, member";

    var q3 = "SELECT turn_no AS turn, current_share_no AS share_now, current_holder," +
      " original_share_no AS share_agreed, original_holder, times_swapped" +
      " FROM v_turn_order WHERE circle_id = ? ORDER BY turn_no";

    var q4 = "WITH classified AS (SELECT b.responsible_person AS member, b.circle_name, b.balance, b.penalty_total," +
      " b.amount_due, b.amount_paid," +
      " CASE WHEN b.amount_paid >= b.amount_due AND b.last_paid_on > b.due_date THEN 'paid_late'" +
      " WHEN b.amount_paid >= b.amount_due THEN 'paid_on_time'" +
      " WHEN b.amount_paid > 0 AND ? > b.due_date THEN 'partial_overdue'" +
      " WHEN b.amount_paid = 0 AND ? > b.due_date THEN 'unpaid_overdue' ELSE 'pending' END AS state," +
      " CASE WHEN b.amount_paid >= b.amount_due AND b.last_paid_on > b.due_date" +
      " THEN CAST(julianday(b.last_paid_on) - julianday(b.due_date) AS INTEGER)" +
      " WHEN b.amount_paid < b.amount_due AND ? > b.due_date" +
      " THEN CAST(julianday(?) - julianday(b.due_date) AS INTEGER) ELSE 0 END AS days_late" +
      " FROM v_contribution_balance b WHERE b.circle_id = ?)" +
      " SELECT member, circle_name AS circle, SUM(state = 'paid_late') AS late_but_paid," +
      " SUM(state IN ('partial_overdue','unpaid_overdue')) AS overdue_now, MAX(days_late) AS worst_days_late," +
      " printf('%,.2f', SUM(CASE WHEN state IN ('paid_late','partial_overdue','unpaid_overdue') THEN balance ELSE 0 END)) AS amount_in_late_items," +
      " printf('%,.2f', SUM(penalty_total)) AS penalties" +
      " FROM classified WHERE state NOT IN ('paid_on_time','pending')" +
      " GROUP BY member, circle_name ORDER BY overdue_now DESC, late_but_paid DESC, member";

    var q11 = "SELECT 'payout receiver is not the round''s turn holder' AS check_name, COUNT(*) AS violations" +
      " FROM payout po JOIN round r ON r.round_id = po.round_id JOIN turn t ON t.turn_id = r.turn_id" +
      " JOIN share s ON s.share_id = t.current_share_id JOIN membership m ON m.membership_id = s.current_membership_id" +
      " WHERE m.person_id <> po.received_by_person_id" +
      " AND NOT EXISTS (SELECT 1 FROM share_transfer st JOIN membership old ON old.membership_id = st.from_membership_id" +
      " WHERE st.share_id = s.share_id AND st.transferred_on >= po.paid_on AND old.person_id = po.received_by_person_id)" +
      " UNION ALL SELECT 'contribution share and round in different circles', COUNT(*)" +
      " FROM contribution co JOIN round r ON r.round_id = co.round_id JOIN share s ON s.share_id = co.share_id" +
      " WHERE r.circle_id <> s.circle_id" +
      " UNION ALL SELECT 'payment exceeds amount due plus unwaived penalties', COUNT(*)" +
      " FROM (SELECT contribution_id, SUM(amount) AS paid FROM payment GROUP BY contribution_id) p" +
      " JOIN contribution co ON co.contribution_id = p.contribution_id" +
      " WHERE p.paid > co.amount_due + COALESCE((SELECT SUM(amount) FROM penalty pe" +
      " WHERE pe.contribution_id = co.contribution_id AND pe.waived = 0), 0)" +
      " UNION ALL SELECT 'duplicate share numbers in a circle', COUNT(*)" +
      " FROM (SELECT circle_id, share_no FROM share GROUP BY circle_id, share_no HAVING COUNT(*) > 1)" +
      " UNION ALL SELECT 'a member holds a share but no membership in that circle', COUNT(*)" +
      " FROM share s JOIN membership m ON m.membership_id = s.current_membership_id WHERE m.circle_id <> s.circle_id" +
      " UNION ALL SELECT 'round paid out more than once', COUNT(*)" +
      " FROM (SELECT round_id FROM payout GROUP BY round_id HAVING COUNT(*) > 1)";

    proofSqlCache = { q1: q1, q2: q2, q3: q3, q4: q4, q11: q11 };
    function sqlBtn(key) {
      return '<button class="btn btn-ghost btn-sm" data-action="show-sql" data-proof="' + key + '">' + icon('list', 'i i-sm') + ' SQL</button>';
    }
    return '<div class="stack">' +
      '<p class="muted" style="font-size:13.5px">These panels are not imitations: each one executes the same SQL as <span class="mono">sql/04_queries.sql</span> (Q1-Q4) against the SQLite database in this tab, as of <b>' + fmtDate(asOf) + '</b>.</p>' +
      panel('Q1 · Received the pot but not fully paid', sqlTable(q1, [circleId], 'No pot receiver owes money.'), sqlBtn('q1'), false, 'coins') +
      panel('Q2 · Total owed by each member', sqlTable(q2, [circleId]), sqlBtn('q2'), true, 'users') +
      panel('Q3 · Turn order after all swaps', sqlTable(q3, [circleId]), sqlBtn('q3'), true, 'swap') +
      panel('Q4 · Late payments per member', sqlTable(q4, [asOf, asOf, asOf, asOf, circleId], 'No late payments.'), sqlBtn('q4'), true, 'clock') +
      panel('Q11 · Integrity checks -- every count must be 0', integrityTable(q11), sqlBtn('q11'), true, 'shield') +
      '</div>';
  }

  function integrityTable(sql) {
    var rows = query(sql);
    if (!rows.length) return emptyState('No checks ran', '');
    return '<div class="table-wrap"><table class="data-table"><thead><tr><th>Check</th><th class="num">Violations</th><th>Result</th></tr></thead><tbody>' +
      rows.map(function (r) {
        var v = r.violations;
        return '<tr><td>' + esc(r.check_name) + '</td><td class="num">' + v + '</td><td>' +
          (v ? badge('needs attention', 'danger', 'alert') : badge('pass', 'ok', 'check')) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function showSqlModal(key) {
    var sql = proofSqlCache[key];
    if (!sql) return;
    var title = { q1: 'Q1 · pot received, not fully paid', q2: 'Q2 · total owed by each member', q3: 'Q3 · turn order after swaps', q4: 'Q4 · late payments per member', q11: 'Q11 · integrity checks' }[key] || key;
    openModal({
      title: 'SQL · ' + title,
      form: '<pre class="code-block" id="proof-sql">' + esc(sql) + '</pre>' +
        '<p class="hint">This is the exact statement the panel above runs with the circle and as-of date as parameters. The same query, with comments, is in <span class="mono">sql/04_queries.sql</span>.</p>',
      footer: '<button type="button" class="btn btn-ghost" data-action="modal-close">Close</button>' +
        '<button type="button" class="btn btn-primary" data-action="copy-proof" data-proof="' + key + '">' + icon('copy', 'i i-sm') + ' Copy SQL</button>'
    });
  }

  function copyText(text, title, message) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        toast(title || 'Copied', message || '');
      }).catch(function () {
        toast('Could not copy', 'Your browser blocked the clipboard.', 'danger');
      });
    } else {
      toast('Could not copy', 'Your browser has no clipboard access.', 'danger');
    }
  }

  function sqlTable(sql, params, emptyText) {
    var rows = query(sql, params || []);
    if (!rows.length) return emptyState(emptyText || 'No rows', '');
    var cols = Object.keys(rows[0]);
    return '<div class="table-wrap"><table class="data-table"><thead><tr>' +
      cols.map(function (c) { return '<th>' + esc(c.replace(/_/g, ' ')) + '</th>'; }).join('') +
      '</tr></thead><tbody>' +
      rows.map(function (row) {
        return '<tr>' + cols.map(function (c) { return '<td>' + esc(row[c]) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  /* Activity -------------------------------------------------------------- */
  var activityFilter = { q: '', limit: prefs.pageSize || 100 };
  function viewActivity() {
    var all = state.audit_event.slice()
      .sort(function (a, b) { return a.happened_at < b.happened_at ? 1 : -1; })
      .filter(function (ev) {
        var q = activityFilter.q.toLowerCase();
        if (!q) return true;
        var actor = D.idx.person.get(ev.actor_person_id);
        return (ev.action + ' ' + ev.entity + ' ' + (ev.details || '') + ' ' + (actor ? actor.full_name : '')).toLowerCase().indexOf(q) >= 0;
      });
    var rows = all.slice(0, activityFilter.limit);
    var body = '<div class="toolbar-mini" style="margin-bottom:10px">' +
      '<span class="search-box">' + icon('search') + '<input class="input" id="act-search" aria-label="Search the activity log" placeholder="Search action, member or details" value="' + esc(activityFilter.q) + '"></span>' +
      '<span class="chip">' + icon('activity', 'i i-sm') + all.length + ' events</span></div>' +
      '<div class="table-wrap"><table class="data-table"><thead><tr><th>When</th><th>Action</th><th>Who</th><th>Entity</th><th>Details</th></tr></thead><tbody>' +
      (rows.length ? rows.map(function (ev) {
        var actor = D.idx.person.get(ev.actor_person_id);
        return '<tr><td class="nowrap">' + esc(String(ev.happened_at).replace('T', ' ').slice(0, 16)) + '</td>' +
          '<td>' + badge(String(ev.action).replace(/_/g, ' '), 'accent') + '</td>' +
          '<td>' + esc(actor ? actor.full_name : '--') + '</td>' +
          '<td class="mono">' + esc(ev.entity) + (ev.entity_id != null ? ' #' + esc(ev.entity_id) : '') + '</td>' +
          '<td>' + esc(ev.details || '') + '</td></tr>';
      }).join('') : '<tr><td colspan="5" class="empty">No activity matches.</td></tr>') + '</tbody></table></div>' +
      (all.length > rows.length ? '<div class="flex items-center gap-1 mt-2"><span class="faint" style="font-size:12px">Showing ' + rows.length + ' of ' + all.length + '</span><button class="btn btn-secondary btn-sm" data-action="act-more">' + icon('plus', 'i i-sm') + ' Show more</button></div>' : '');
    return panel('Activity log', body, '<span class="chip">' + icon('book', 'i i-sm') + 'audit_event</span>', true, 'activity');
  }

  /* Calls and releases a guarantee, both as audited SQL updates. */
  function callGuarantee(id) {
    var g = D.idx.guarantee.get(id);
    if (!g) return;
    if (g.status !== 'active') { toast('Only an active guarantee can be called', '', 'danger'); return; }
    try {
      transaction(function () {
        run("UPDATE guarantee SET status = 'called' WHERE guarantee_id = ?", [id]);
        auditSql('call_guarantee', 'guarantee', id, 'Guarantee called for membership ' + g.membership_id);
      });
    } catch (err) { toast('Could not call the guarantee', String(err.message || err), 'danger'); return; }
    afterWrite();
    toast('Guarantee called', 'The guarantor is now asked to cover the member.');
  }
  function releaseGuarantee(id) {
    var g = D.idx.guarantee.get(id);
    if (!g) return;
    if (g.status === 'released') { toast('This guarantee is already released', '', 'danger'); return; }
    if (prefs.confirmActions && !window.confirm('Release guarantee #' + id + '? The record stays in the book.')) return;
    var day = prefs.asOf || todayIso();
    if (day < g.started_on) day = g.started_on;
    try {
      transaction(function () {
        run("UPDATE guarantee SET status = 'released', ended_on = ? WHERE guarantee_id = ?", [day, id]);
        auditSql('release_guarantee', 'guarantee', id, 'Guarantee released on ' + day);
      });
    } catch (err) { toast('Could not release the guarantee', String(err.message || err), 'danger'); return; }
    afterWrite();
    toast('Guarantee released', 'Ended on ' + fmtDate(day) + '.');
  }

  /* SQL console: one read-only statement at a time ------------------------- */
  var consoleState = { sql: '', rows: null, cols: [], error: '', ms: 0, total: 0, ran: false };
  var CONSOLE_SAMPLES = [
    { label: 'Circles', sql: "SELECT circle_id, name, monthly_contribution, penalty_per_late_day, status FROM circle ORDER BY circle_id LIMIT 25;" },
    { label: 'Top debtors', sql: "SELECT member, circle_name, printf('%,.2f', outstanding) AS owed FROM v_member_circle_balance ORDER BY outstanding DESC LIMIT 15;" },
    { label: 'Turn order (circle 1)', sql: "SELECT turn_no, current_holder, current_share_no, original_holder, times_swapped FROM v_turn_order WHERE circle_id = 1 ORDER BY turn_no;" },
    { label: 'Late payments', sql: "SELECT responsible_person AS member, circle_name, printf('%,.2f', balance) AS balance, penalty_total FROM v_contribution_balance WHERE balance > 0 AND amount_paid > 0 ORDER BY balance DESC LIMIT 15;" },
    { label: 'Round funding (circle 1)', sql: "SELECT round_no, printf('%,.2f', pot_amount) AS pot, printf('%,.2f', collected) AS collected, printf('%,.2f', penalties) AS penalties, printf('%,.2f', paid_out) AS paid_out FROM v_pot_round WHERE circle_id = 1 ORDER BY round_no;" },
    { label: 'Tables and views', sql: "SELECT name, type FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY type, name;" },
    { label: 'Row counts', sql: "SELECT 'person' AS table_name, COUNT(*) AS rows FROM person UNION ALL SELECT 'circle', COUNT(*) FROM circle UNION ALL SELECT 'share', COUNT(*) FROM share UNION ALL SELECT 'contribution', COUNT(*) FROM contribution UNION ALL SELECT 'payment', COUNT(*) FROM payment UNION ALL SELECT 'penalty', COUNT(*) FROM penalty UNION ALL SELECT 'payout', COUNT(*) FROM payout;" },
    { label: 'Schema of payment', sql: "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'payment';" }
  ];
  function consoleGuard(sql) {
    var s = String(sql || '').replace(/--[^\n]*/g, ' ').replace(/\/\*[\s\S]*?\*\//g, ' ').trim();
    if (!s) return 'Write a query first.';
    if (/;\s*\S/.test(s.replace(/;\s*$/, ''))) return 'Run one statement at a time.';
    s = s.replace(/;\s*$/, '');
    var bare = s.replace(/'(?:''|[^'])*'/g, "''").replace(/"(?:""|[^"])*"/g, '""');
    if (!/^(select|with|pragma|explain|values)\b/i.test(bare)) return 'This console is read-only. Start with SELECT, WITH, PRAGMA, EXPLAIN or VALUES.';
    if (/\b(insert|update|delete|replace|drop|alter|create|attach|detach|vacuum|reindex|begin|commit|rollback|savepoint)\b/i.test(bare)) {
      return 'This console is read-only. Write operations are blocked: use the app buttons for real changes.';
    }
    return '';
  }
  function runConsoleSql(sql) {
    consoleState.sql = String(sql == null ? consoleState.sql : sql);
    var bad = consoleGuard(consoleState.sql);
    if (bad) {
      consoleState.error = bad; consoleState.rows = null; consoleState.cols = []; consoleState.ran = true; consoleState.total = 0; consoleState.ms = 0;
      renderView();
      return;
    }
    var t0 = (window.performance && performance.now) ? performance.now() : Date.now();
    try {
      var all = query(consoleState.sql.replace(/;\s*$/, ''));
      consoleState.total = all.length;
      consoleState.rows = all.slice(0, 250);
      consoleState.cols = all.length ? Object.keys(all[0]) : [];
      consoleState.error = '';
      consoleState.ran = true;
      consoleState.ms = Math.round(((window.performance && performance.now) ? performance.now() : Date.now()) - t0);
    } catch (err) {
      consoleState.error = String(err.message || err);
      consoleState.rows = null; consoleState.cols = []; consoleState.ran = true; consoleState.total = 0;
    }
    renderView();
    var ta = document.getElementById('console-sql');
    if (ta) ta.focus();
  }
  function exportConsoleCsv() {
    if (!consoleState.rows || !consoleState.rows.length) { toast('Nothing to export', 'Run a query that returns rows first.', 'danger'); return; }
    var cols = consoleState.cols;
    function cell(v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
    var lines = [cols.join(',')].concat(consoleState.rows.map(function (r) { return cols.map(function (c) { return cell(r[c]); }).join(','); }));
    var blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'gam3eya-query-' + todayIso() + '.csv';
    a.click();
    URL.revokeObjectURL(a.href);
    toast('CSV exported', lines.length - 1 + ' rows from your query.');
  }
  function viewSqlConsole() {
    var sql = consoleState.sql || (CONSOLE_SAMPLES[0] ? CONSOLE_SAMPLES[0].sql : '');
    var form = '<div class="field"><label for="console-sql">Your SQL (read-only)</label>' +
      '<textarea class="textarea console-input" id="console-sql" rows="6" spellcheck="false" aria-label="SQL query" placeholder="SELECT * FROM circle LIMIT 10;">' + esc(sql) + '</textarea>' +
      '<span class="hint">Press Ctrl + Enter to run. One read-only statement only: SELECT, WITH, PRAGMA, EXPLAIN or VALUES.</span></div>' +
      '<div class="toolbar-mini">' +
      '<button class="btn btn-primary btn-sm" data-action="console-run">' + icon('zap', 'i i-sm') + ' Run query</button>' +
      '<button class="btn btn-secondary btn-sm" data-action="console-csv">' + icon('download', 'i i-sm') + ' Export CSV</button>' +
      '<button class="btn btn-ghost btn-sm" data-action="console-clear">' + icon('trash', 'i i-sm') + ' Clear result</button>' +
      '<span class="chip">' + icon('key', 'i i-sm') + 'read-only</span></div>' +
      '<div class="flex gap-1 wrap mt-2">' + CONSOLE_SAMPLES.map(function (s, i) {
        return '<button class="btn btn-ghost btn-sm" type="button" data-action="console-sample" data-sample="' + i + '">' + icon('list', 'i i-sm') + ' ' + esc(s.label) + '</button>';
      }).join('') + '</div>';
    var out = '';
    if (consoleState.error) {
      out = '<div class="console-error">' + icon('alert', 'i i-sm') + '<span><b>Query did not run</b>' + esc(consoleState.error) + '</span></div>';
    } else if (consoleState.ran && consoleState.rows) {
      if (!consoleState.rows.length) {
        out = emptyState('Query ran, no rows returned', consoleState.ms + ' ms');
      } else {
        var cols = consoleState.cols;
        out = '<div class="toolbar-mini" style="margin-bottom:8px"><span class="chip chip-ok">' + icon('check', 'i i-sm') + consoleState.total + ' rows · ' + consoleState.ms + ' ms</span>' +
          (consoleState.total > consoleState.rows.length ? '<span class="chip">showing first ' + consoleState.rows.length + '</span>' : '') + '</div>' +
          '<div class="table-wrap"><table class="data-table"><thead><tr>' +
          cols.map(function (c) { return '<th>' + esc(c.replace(/_/g, ' ')) + '</th>'; }).join('') +
          '</tr></thead><tbody>' + consoleState.rows.map(function (row) {
            return '<tr>' + cols.map(function (c) { return '<td>' + esc(row[c] == null ? '' : row[c]) + '</td>'; }).join('') + '</tr>';
          }).join('') + '</tbody></table></div>';
      }
    } else {
      out = emptyState('Run a query', 'Pick a sample above or write your own SELECT statement.');
    }
    return '<div class="stack">' +
      panel('SQL console', form, '<span class="chip">' + icon('database', 'i i-sm') + 'real SQLite</span>', false, 'terminal') +
      panel('Result', out, '', consoleState.ran && !consoleState.error && consoleState.rows && consoleState.rows.length ? true : false, 'list') +
      '</div>';
  }
  function filterFeatures(q) {
    q = String(q || '').toLowerCase().trim();
    var shown = 0;
    Array.from(document.querySelectorAll('.feature-block')).forEach(function (block) {
      var visible = 0;
      Array.from(block.querySelectorAll('li')).forEach(function (li) {
        var hit = !q || li.textContent.toLowerCase().indexOf(q) >= 0;
        li.style.display = hit ? '' : 'none';
        if (hit) visible++;
      });
      block.style.display = visible ? '' : 'none';
      shown += visible;
    });
    var count = document.getElementById('feature-count');
    if (count) count.textContent = shown + ' shown';
  }
  function goView(key) {
    if (!VIEWS[key]) return;
    prefs.view = key;
    Array.from(document.querySelectorAll('.app-tab')).forEach(function (btn) {
      btn.setAttribute('aria-selected', String(btn.dataset.tab === prefs.view));
    });
    centerActiveTab();
    renderView();
  }

  /* Account --------------------------------------------------------------- */
  var FEATURES = [
    { title: 'Circles & members', icon: 'users', items: [
      ['Create a real circle', 'Name, monthly amount, penalty rate, members and shares -- written straight into SQLite.'],
      ['Switch circles', 'Search and pick any circle in the book; the whole app follows it.'],
      ['Several shares per member', 'A member who holds two shares has two turns and two contributions per round.'],
      ['Transfer a share', 'A dropout/replacement moves future rounds; old arrears stay with the old holder.'],
      ['Guarantees with a period', 'A guarantor backs a membership from a date, and exposure is shown per guarantee.'],
      ['Member statements', 'Every contribution, payment, penalty, running balance and pot received, printable.']
    ] },
    { title: 'Rounds & turns', icon: 'calendar', items: [
      ['Open the next round', 'Closes the current round and assesses one contribution per share.'],
      ['Live turn order', 'Agreed order and current order side by side, after every swap.'],
      ['Swap turns', 'Atomic swap with an immutable turn_swap log and a reason.'],
      ['Pot payout', 'Record who received the pot, when, how and for which round.'],
      ['Upcoming rounds', 'The next due dates and who receives each pot.']
    ] },
    { title: 'Money', icon: 'wallet', items: [
      ['Full or partial payments', 'Every payment is a row with amount, date, method, payer and receipt number.'],
      ['Automatic late penalty', 'The database trigger posts days x rate (cap 300) -- the app only reports it.'],
      ['Waive with a reason', 'A penalty can be waived, but never silently: the reason is stored.'],
      ['Penalty ledger', 'Posted and waived penalties, searchable and filterable.'],
      ['Guarantor payments', 'A guarantor can pay for a late member; the ledger shows who paid.'],
      ['Balances are derived', 'Owed = due + posted penalties - payments, so no stored number can drift.']
    ] },
    { title: 'Proofs & checks', icon: 'check', items: [
      ['Q1-Q4 in the browser', 'The four required queries run against this exact database.'],
      ['See and copy the SQL', 'Every proof panel opens the statement it runs.'],
      ['CSV export', 'The main table in the current view can be exported as CSV.'],
      ['Integrity checks', 'Cross-checks for payouts, circles, overpayment and duplicates.']
    ] },
    { title: 'Account controls', icon: 'settings', items: [
      ['Theme', 'Auto, light or dark -- plus a one-click toggle in the toolbar.'],
      ['Five accents', 'Teal, indigo, amber, rose and green, tuned for both themes.'],
      ['Density & motion', 'Comfortable or compact rows; motion is off unless you turn it on.'],
      ['Contrast', 'Normal or high contrast, in both themes.'],
      ['Money & dates', 'EGP or ج.م, compact amounts, short or ISO dates.'],
      ['Reading options', 'Overdue highlight, zebra rows, tab counts, sticky sidebar, confirmations.'],
      ['Privacy mode', 'Masks every amount on screen (toolbar eye or H) without touching the data.'],
      ['Compact sidebar', 'Icons only on desktop when you want more room for the book.'],
      ['As-of date', 'Changes what counts as late in proofs, statements and filters.'],
      ['Start view & page size', 'Open where you left off (or a fixed view) and choose how many rows to load.']
    ] },
    { title: 'Data', icon: 'database', items: [
      ['Local-first', 'The SQLite file lives in IndexedDB on this device. Nothing is uploaded.'],
      ['Export .sqlite', 'A real database file you can open with sqlite3.'],
      ['Export JSON', 'Every table as rows, for backup or a quick inspection.'],
      ['Import .sqlite', 'Replace the browser book with any valid gam\'eya database.'],
      ['Schema on demand', 'Download or copy the exact DDL the app is running.'],
      ['Diagnostics', 'One click copies the theme, view, table counts and preferences for a bug report.'],
      ['Sample or empty', 'Load the fictional course sample, or clear everything and start real.']
    ] },
    { title: 'Experience', icon: 'spark', items: [
      ['Silent reloads', 'Views re-render instantly: no spinners, no page transitions, no jump. The toolbar reload is silent too.'],
      ['Keyboard shortcuts', 'T theme, H privacy, P payment, S swap, G guarantee, R refresh, / search, 1-0 views, ? help.'],
      ['Mobile-first', 'The sidebar becomes a compact scrolling tab strip; tables scroll without a scrollbar.'],
      ['Works offline', 'No network, no fonts, no CDN, no tracker -- open the page and the book works.'],
      ['Console API', 'window.Gam3eyaApp exposes query, run, views, prefs, open and refresh for power users.'],
      ['Light and dark', 'Both themes are first-class, including charts and diagrams.']
    ] },
    { title: 'Power tools', icon: 'terminal', items: [
      ['SQL console', 'Run your own read-only SELECT, WITH, PRAGMA, EXPLAIN or VALUES query and see the rows in a table.'],
      ['Eight sample queries', 'One click loads and runs a ready statement: circles, debtors, turn order, funding, row counts, schema.'],
      ['Export a query as CSV', 'Save the rows of your own query to a CSV file.'],
      ['Undo the last change', 'Every write keeps a database snapshot; the last ten stay in memory and one click restores the previous one.'],
      ['Call a guarantee', 'Mark an active guarantee as called when the guarantor is asked to pay.'],
      ['Release a guarantee', 'Close a guarantee with an end date and keep the whole history.'],
      ['Integrity checks live', 'Six cross-checks run in the browser; every count must be zero.'],
      ['Safe SQL guard', 'The console blocks INSERT, UPDATE, DELETE, DDL and multiple statements, so your book cannot be changed by accident.']
    ] },
    { title: 'More appearance', icon: 'palette', items: [
      ['Seven accents', 'Teal, indigo, amber, rose, green, sky and violet, tuned for light and dark.'],
      ['Clean white mode', 'A crisp white and cool-grey light theme, paired with a deep ink dark theme.'],
      ['Three appearance presets', 'Paper, Ink and High contrast set theme, accent and contrast in one click.'],
      ['Text size', 'Normal or large text across the whole app.'],
      ['Corner style', 'Rounded or square cards, panels and inputs.'],
      ['Quick theme button', 'Every view has a one-click light/dark switch in its toolbar.'],
      ['Feature search', 'Find any feature in this list by typing a word.'],
      ['Grouped feature count', 'The list shows how many features each group holds and how many are shown.']
    ] },
    { title: 'More filters', icon: 'sliders', items: [
      ['Circle picker search', 'Type to filter circles by name, status or amount owed.'],
      ['Member search and sort', 'Search by name or phone; sort by most owed, name, pot received or most paid.'],
      ['Payment filters', 'Search receipt or member, and filter by payment method.'],
      ['Penalty filters', 'Search by member or reason and filter posted or waived.'],
      ['Guarantee status filter', 'Show all, active, called or released guarantees.'],
      ['Activity search', 'Search the audit trail by action, actor, entity or details.'],
      ['Paging', 'Payments, penalties and activity load a page at a time with Show more.'],
      ['Print-ready statement', 'A clean print layout for any member statement.']
    ] }
  ];

  function viewAccount() {
    var profile = prefs.profile;
    var theme = window.Gam3eyaTheme ? window.Gam3eyaTheme.get() : 'auto';
    var seg = function (name, options, value) {
      return '<div class="seg">' + options.map(function (o) {
        return '<button type="button" data-setting="' + name + '" data-value="' + o[0] + '" aria-pressed="' + (value === o[0]) + '">' + o[1] + '</button>';
      }).join('') + '</div>';
    };
    var sw = function (name, label, checked) {
      return '<label class="switch"><span>' + label + '</span><input type="checkbox" data-setting="' + name + '"' + (checked ? ' checked' : '') + '></label>';
    };
    var featureCount = FEATURES.reduce(function (n, g) { return n + g.items.length; }, 0);
    var featureGroups = FEATURES.map(function (g) {
      return '<div class="feature-block"><h4>' + icon(g.icon) + esc(g.title) + '<span class="feature-block-count">' + g.items.length + '</span></h4><ul>' +
        g.items.map(function (it) {
          return '<li>' + icon('check') + '<span><b>' + esc(it[0]) + '</b> -- ' + esc(it[1]) + '</span></li>';
        }).join('') + '</ul></div>';
    }).join('');
    var stats = schemaStats();
    var dbRows = TABLES.reduce(function (n, t) { return n + state[t].length; }, 0);

    return '<div class="stack">' +
      '<div class="settings-grid">' +
        '<div class="setting-card"><h3>' + icon('users', 'i i-sm') + ' Profile</h3>' +
          '<form id="profile-form" class="stack" style="gap:8px">' +
          '<div class="field"><label for="pf-name">Display name</label><input class="input" id="pf-name" name="name" value="' + esc(profile.name) + '" required></div>' +
          '<div class="field"><label for="pf-role">Role</label><input class="input" id="pf-role" name="role" value="' + esc(profile.role) + '"></div>' +
          '<div class="field"><label for="pf-phone">Phone</label><input class="input" id="pf-phone" name="phone" value="' + esc(profile.phone) + '"></div>' +
          '<button class="btn btn-secondary btn-sm" type="submit">' + icon('check', 'i i-sm') + ' Save profile</button></form></div>' +

        '<div class="setting-card"><h3>' + icon('palette', 'i i-sm') + ' Appearance</h3>' +
          '<div class="field"><label>Theme</label>' + seg('theme', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']], theme) + '</div>' +
          '<div class="field"><label>Quick preset</label><div class="preset-row">' +
          '<button type="button" class="btn btn-secondary btn-sm" data-preset="paper">' + icon('sun', 'i i-sm') + ' Paper</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-preset="ink">' + icon('moon', 'i i-sm') + ' Ink</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-preset="focus">' + icon('eye', 'i i-sm') + ' High contrast</button></div></div>' +
          '<div class="field"><label>Accent</label><div class="swatch-row">' +
          Object.keys(ACCENTS).map(function (a) {
            var swatchColor = (ACCENTS[a][window.Gam3eyaTheme ? window.Gam3eyaTheme.effective() : 'light'] || ACCENTS[a].light)[0];
            return '<button type="button" class="swatch" data-setting="accent" data-value="' + a + '" aria-pressed="' + (prefs.accent === a) + '" style="background:' + swatchColor + '" title="' + a + '"></button>';
          }).join('') + '</div></div>' +
          '<div class="field"><label>Density</label>' + seg('density', [['comfortable', 'Comfortable'], ['compact', 'Compact']], prefs.density) + '</div>' +
          '<div class="field"><label>Text size</label>' + seg('fontSize', [['normal', 'Normal'], ['large', 'Large']], prefs.fontSize || 'normal') + '</div>' +
          '<div class="field"><label>Corners</label>' + seg('corners', [['round', 'Rounded'], ['square', 'Square']], prefs.corners || 'round') + '</div>' +
          '<div class="field"><label>Motion</label>' + seg('motion', [['off', 'Off (instant)'], ['on', 'Subtle']], prefs.motion) + '</div>' +
          '<div class="field"><label>Contrast</label>' + seg('contrast', [['normal', 'Normal'], ['high', 'High']], prefs.contrast || 'normal') + '</div>' +
          '<div class="field"><label>Money label</label>' + seg('currency', [['EGP', 'EGP'], ['ar', 'ج.م']], prefs.currency) + '</div>' +
          '<div class="field"><label>Dates</label>' + seg('dateStyle', [['short', '9 Dec 2026'], ['iso', '2026-12-09']], prefs.dateStyle) + '</div>' +
        '</div>' +

        '<div class="setting-card"><h3>' + icon('settings', 'i i-sm') + ' Behaviour</h3>' +
          sw('compactMoney', 'Compact money labels', prefs.compactMoney) +
          sw('overdueHighlight', 'Highlight overdue rows', prefs.overdueHighlight) +
          sw('confirmActions', 'Confirm destructive actions', prefs.confirmActions) +
          sw('zebra', 'Zebra-striped tables', prefs.zebra) +
          sw('showCounts', 'Counts on the sidebar tabs', prefs.showCounts) +
          sw('stickySidebar', 'Keep the sidebar in view (desktop)', prefs.stickySidebar) +
          sw('navCompact', 'Compact sidebar -- icons only (desktop)', prefs.navCompact) +
          sw('privacy', 'Privacy mode -- mask every amount', prefs.privacy) +
          sw('statementNewest', 'Statements newest round first', prefs.statementNewest) +
          '<div class="field"><label>Default payment method</label>' + seg('payMethod', [['cash', 'Cash'], ['bank_transfer', 'Bank'], ['wallet', 'Wallet']], prefs.payMethod || 'cash') + '</div>' +
          '<div class="field"><label for="as-of">Reporting date (as-of)</label><input class="input" type="date" id="as-of" data-setting="asOf" value="' + esc(prefs.asOf) + '">' +
          '<span class="hint">Changes which contributions count as overdue in proofs and statements.</span></div>' +
          '<div class="field"><label for="start-view">Start view</label><select class="select" id="start-view" data-setting="startView">' +
          [['last', 'Last used']].concat(Object.keys(VIEWS).map(function (k) { return [k, VIEWS[k].title]; }))
            .map(function (o) { return '<option value="' + o[0] + '"' + (prefs.startView === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') +
          '</select></div>' +
          '<div class="field"><label for="page-size">Rows loaded per table</label><select class="select" id="page-size" data-setting="pageSize">' +
          [25, 50, 100, 250].map(function (n) { return '<option value="' + n + '"' + (+prefs.pageSize === n ? ' selected' : '') + '>' + n + ' rows</option>'; }).join('') +
          '</select></div>' +
          '<button class="btn btn-secondary btn-sm" data-action="reset-prefs">' + icon('refresh', 'i i-sm') + ' Reset preferences</button>' +
        '</div>' +

        '<div class="setting-card"><h3>' + icon('database', 'i i-sm') + ' Data</h3>' +
          '<p>The database lives in this browser (IndexedDB). Nothing is uploaded.</p>' +
          '<div class="flex gap-1 wrap">' +
          '<button class="btn btn-secondary btn-sm" data-action="circle-edit">' + icon('settings', 'i i-sm') + ' Circle settings</button>' +
          '<button class="btn btn-secondary btn-sm" data-action="export">' + icon('download', 'i i-sm') + ' Export .sqlite</button>' +
          '<button class="btn btn-secondary btn-sm" data-action="export-json">' + icon('file', 'i i-sm') + ' Export JSON</button>' +
          '<button class="btn btn-secondary btn-sm" data-action="import">' + icon('upload', 'i i-sm') + ' Import</button>' +
          '<button class="btn btn-secondary btn-sm" data-action="load-sample">' + icon('book', 'i i-sm') + ' Load sample</button>' +
          '<button class="btn btn-secondary btn-sm" data-action="undo">' + icon('undo', 'i i-sm') + ' Undo last change</button>' +
          '<button class="btn btn-secondary btn-sm" data-action="download-schema">' + icon('file', 'i i-sm') + ' Schema .sql</button>' +
          '<button class="btn btn-secondary btn-sm" data-action="copy-schema">' + icon('copy', 'i i-sm') + ' Copy DDL</button>' +
          '<button class="btn btn-secondary btn-sm" data-action="silent-refresh">' + icon('refresh', 'i i-sm') + ' Reload now (silent)</button>' +
          '<button class="btn btn-secondary btn-sm" data-action="diagnostics">' + icon('info', 'i i-sm') + ' Copy diagnostics</button>' +
          '<button class="btn btn-danger btn-sm" data-action="clear-db">' + icon('trash', 'i i-sm') + ' Clear</button></div>' +
          '<div class="detail-list mt-1">' +
          '<div class="detail-row"><span class="dt">Storage used</span><span class="dd" id="storage-estimate">checking…</span></div>' +
          '</div>' +
          '<input type="file" id="import-file" accept=".sqlite,.db,application/vnd.sqlite3,application/octet-stream" class="visually-hidden" aria-label="Import a SQLite database">' +
        '</div>' +

        '<div class="setting-card"><h3>' + icon('info', 'i i-sm') + ' Session &amp; about</h3>' +
          '<div class="detail-list">' +
          '<div class="detail-row"><span class="dt">Circle</span><span class="dd">' + esc(circle().name) + '</span></div>' +
          '<div class="detail-row"><span class="dt">Saved rows</span><span class="dd">' + num(dbRows) + '</span></div>' +
          '<div class="detail-row"><span class="dt">Tables · views · triggers</span><span class="dd">' + stats.tables + ' · ' + stats.views + ' · ' + stats.triggers + '</span></div>' +
          '<div class="detail-row"><span class="dt">Storage</span><span class="dd">IndexedDB · SQLite (WebAssembly)</span></div>' +
          '<div class="detail-row"><span class="dt">Theme</span><span class="dd">' + esc(theme) + ' · ' + esc(window.Gam3eyaTheme ? window.Gam3eyaTheme.effective() : 'light') + '</span></div>' +
          '<div class="detail-row"><span class="dt">Undo snapshots</span><span class="dd">' + undoStack.length + ' of 10</span></div>' +
          '<div class="detail-row"><span class="dt">Network</span><span class="dd">None -- fully offline</span></div>' +
          '</div></div>' +

        '<div class="setting-card"><h3>' + icon('key', 'i i-sm') + ' Shortcuts</h3>' +
          '<div class="detail-list">' +
          '<div class="detail-row"><span class="dt">Switch theme</span><span class="dd"><span class="mono">T</span></span></div>' +
          '<div class="detail-row"><span class="dt">Close dialog</span><span class="dd"><span class="mono">Esc</span></span></div>' +
          '<div class="detail-row"><span class="dt">Open payment form</span><span class="dd"><span class="mono">P</span></span></div>' +
          '<div class="detail-row"><span class="dt">Open swap form</span><span class="dd"><span class="mono">S</span></span></div>' +
          '<div class="detail-row"><span class="dt">Add a guarantee</span><span class="dd"><span class="mono">G</span></span></div>' +
          '<div class="detail-row"><span class="dt">Refresh from SQLite</span><span class="dd"><span class="mono">R</span></span></div>' +
          '<div class="detail-row"><span class="dt">Undo the last change</span><span class="dd"><span class="mono">U</span></span></div>' +
          '<div class="detail-row"><span class="dt">Open the SQL console</span><span class="dd"><span class="mono">Q</span></span></div>' +
          '<div class="detail-row"><span class="dt">Focus a search box</span><span class="dd"><span class="mono">/</span></span></div>' +
          '<div class="detail-row"><span class="dt">All shortcuts</span><span class="dd"><button class="btn btn-ghost btn-sm" data-action="shortcuts"><span class="mono">?</span> View</button></span></div>' +
          '</div></div>' +

        '<div class="setting-card setting-card-wide"><h3>' + icon('spark', 'i i-sm') + ' Everything this app can do ' + badge(featureCount + ' features', 'accent', 'check') + '</h3>' +
          '<p>One list, kept in the app: every feature below is implemented, not planned. It is grouped by the part of the book it serves. Type a word to filter it.</p>' +
          '<div class="toolbar-mini"><span class="search-box">' + icon('search') + '<input class="input" id="feature-search" type="search" placeholder="Search features..." aria-label="Search the feature list"></span><span class="chip" id="feature-count">' + featureCount + ' shown</span></div>' +
          '<div class="feature-groups">' + featureGroups + '</div></div>' +
      '</div></div>';
  }

  function schemaStats() {
    try {
      return query("SELECT (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%') AS tables," +
        " (SELECT COUNT(*) FROM sqlite_master WHERE type='view') AS views," +
        " (SELECT COUNT(*) FROM sqlite_master WHERE type='trigger') AS triggers")[0];
    } catch (e) {
      return { tables: 0, views: 0, triggers: 0 };
    }
  }

  function updateStorageEstimate(announce) {
    var el = document.getElementById('storage-estimate');
    if (!el) return;
    if (navigator.storage && navigator.storage.estimate) {
      navigator.storage.estimate().then(function (est) {
        var used = est.usage || 0;
        var quota = est.quota || 0;
        el.textContent = (used / 1048576).toFixed(1) + ' MB' + (quota ? ' of ' + (quota / 1048576).toFixed(0) + ' MB' : '');
        if (announce) toast('Storage checked', el.textContent + ' used by this origin.');
      }).catch(function () { el.textContent = 'not available'; });
    } else {
      el.textContent = 'not available';
    }
  }

  function downloadSchema() {
    var blob = new Blob([APP_SQL.schema], { type: 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'gam3eya-schema-' + todayIso() + '.sql';
    a.click();
    URL.revokeObjectURL(a.href);
    toast('Schema downloaded', 'The exact DDL this app runs.');
  }

  /* ---------- first run: a real circle, or the sample ---------- */
  function viewSetup() {
    return '<div class="stack">' +
      '<div class="panel"><div class="panel-head"><h3>Start a real circle</h3><span class="chip chip-accent">empty database</span></div>' +
      '<div class="panel-body">' +
      '<p class="muted" style="font-size:13.5px">There is no data here yet. Create your circle below, or load the course sample if you want the documented example. Every field is stored in SQLite.</p>' +
      '<form id="setup-form" class="stack mt-2" style="gap:12px">' +
      '<div class="form-grid">' +
      '<div class="field"><label for="setup-name">Circle name</label><input class="input" id="setup-name" name="name" required placeholder="Gam&#39;eya El-Nour"></div>' +
      '<div class="field"><label for="setup-monthly">Monthly contribution (EGP)</label><input class="input" id="setup-monthly" name="monthly" type="number" min="1" step="0.01" value="1000" required></div>' +
      '<div class="field"><label for="setup-penalty">Penalty per late day (EGP)</label><input class="input" id="setup-penalty" name="penalty" type="number" min="0" step="0.01" value="10"></div>' +
      '<div class="field"><label for="setup-start">First round due</label><input class="input" id="setup-start" name="start" type="date" required value="' + todayIso() + '"></div>' +
      '<div class="field"><label for="setup-org">Organizer name</label><input class="input" id="setup-org" name="organizer" required placeholder="Sanaa Abdel-Rahman"></div>' +
      '<div class="field"><label for="setup-org-phone">Organizer phone</label><input class="input" id="setup-org-phone" name="organizer_phone" required placeholder="01000000013"></div>' +
      '<div class="field span-2"><label for="setup-members">Members -- one per line: name | phone | shares</label>' +
      '<textarea class="textarea" id="setup-members" name="members" rows="7" required placeholder="Karim Fouad | 01000000011 | 2&#10;Mona El-Sayed | 01000000002 | 1"></textarea>' +
      '<span class="hint">At least two shares in total. A member can hold more than one share.</span></div>' +
      '</div>' +
      '<div class="flex gap-1 wrap"><button class="btn btn-primary" type="submit">' + icon('plus', 'i i-sm') + ' Create circle</button>' +
      '<button class="btn btn-secondary" type="button" data-action="load-sample">' + icon('book', 'i i-sm') + ' Load the course sample instead</button></div>' +
      '</form></div></div>' +
      '<div class="panel"><div class="panel-head"><h3>What is real here?</h3></div><div class="panel-body">' +
      '<p class="muted" style="font-size:13.5px">The database is SQLite compiled to WebAssembly, running in this tab. Every table, key, check, view and trigger is the same as in <span class="mono">sql/01_schema.sql</span>. Your data is stored in IndexedDB on this device and nothing is uploaded. The sample is optional and clearly labelled.</p>' +
      '</div></div></div>';
  }

  /* ---------- modal ---------- */
  function openModal(opts) {
    var root = document.getElementById('modal-root');
    root.innerHTML = '<div class="modal-backdrop" data-modal-backdrop>' +
      '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">' +
      '<div class="modal-head"><h3 id="modal-title">' + esc(opts.title) + '</h3><button class="icon-btn" data-action="modal-close" aria-label="Close">' + icon('x') + '</button></div>' +
      '<form id="modal-form">' + (opts.form ? '<div class="modal-body">' + opts.form + '</div>' : '') +
      '<div class="modal-foot">' + (opts.footer || '<button type="button" class="btn btn-ghost" data-action="modal-close">Cancel</button><button type="submit" class="btn btn-primary">' + esc(opts.submit || 'Save') + '</button>') + '</div></form></div></div>';
    var form = $('#modal-form');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!opts.onSubmit) return;
      var ok = opts.onSubmit(new FormData(form));
      if (ok !== false) closeModal();
    });
    if (opts.onMount) opts.onMount(root);
    var first = root.querySelector('input, select, textarea');
    if (first) first.focus();
  }
  function closeModal() { document.getElementById('modal-root').innerHTML = ''; }

  function paymentModal(preselect) {
    var mems = membershipsOfCircle();
    var memOptions = mems.map(function (m) {
      var p = D.idx.person.get(m.person_id);
      return '<option value="' + m.membership_id + '"' + (preselect && preselect.membership === m.membership_id ? ' selected' : '') + '>' + esc(p.full_name) + '</option>';
    }).join('');
    var methodOptions = ['cash', 'bank_transfer', 'wallet', 'guarantor'].map(function (m) {
      return '<option value="' + m + '"' + (prefs.payMethod === m ? ' selected' : '') + '>' + m.replace('_', ' ') + '</option>';
    }).join('');
    // m20: "Paid by" only needs people who can pay here -- the circle's
    // members, its guarantors and the organizer -- not all 2,010 people.
    var payerIds = {};
    payerIds[circle().organizer_id] = true;
    membershipsOfCircle().forEach(function (m) { payerIds[m.person_id] = true; });
    state.guarantee.forEach(function (g) {
      var mem = D.idx.membership.get(g.membership_id);
      if (mem && mem.circle_id === prefs.circleId) payerIds[g.guarantor_person_id] = true;
    });
    var personOptions = state.person.filter(function (p) { return payerIds[p.person_id]; })
      .map(function (p) { return '<option value="' + p.person_id + '">' + esc(p.full_name) + '</option>'; }).join('');

    openModal({
      title: 'Record a payment',
      submit: 'Record payment',
      form: '<div class="form-grid">' +
        '<div class="field span-2"><label for="pay-member">Member</label><select class="select" id="pay-member" name="membership_id">' + memOptions + '</select></div>' +
        '<div class="field span-2"><label for="pay-obligation">Obligation</label><select class="select" id="pay-obligation" name="contribution_id"></select></div>' +
        '<div class="field"><label for="pay-amount">Amount (EGP)</label><input class="input" id="pay-amount" name="amount" type="number" min="0.01" step="0.01" required></div>' +
        '<div class="field"><label for="pay-date">Paid on</label><input class="input" id="pay-date" name="paid_on" type="date" value="' + esc(prefs.asOf) + '" required></div>' +
        '<div class="field"><label for="pay-method">Method</label><select class="select" id="pay-method" name="method">' + methodOptions + '</select></div>' +
        '<div class="field"><label for="pay-payer">Paid by</label><select class="select" id="pay-payer" name="paid_by_person_id">' + personOptions + '</select></div>' +
        '</div><p class="hint">A late payment posts a penalty automatically (days × circle rate, cap 300), exactly like the database trigger.</p>',
      onMount: function (root) {
        var memberSel = $('#pay-member', root);
        var oblSel = $('#pay-obligation', root);
        var amount = $('#pay-amount', root);
        var payer = $('#pay-payer', root);
        function fillObligations() {
          var mid = +memberSel.value;
          var mem = D.idx.membership.get(mid);
          payer.value = mem.person_id;
          var list = (D.contribByMembership.get(mid) || []).map(function (c) { return D.balances.get(c.contribution_id); })
            .filter(function (b) { return b.balance > 0; })
            .sort(function (a, b) { return a.round.round_no - b.round.round_no; });
          oblSel.innerHTML = list.length ? list.map(function (b) {
            return '<option value="' + b.contribution.contribution_id + '" data-due="' + b.balance + '">Round ' + b.round.round_no + ' · share ' + b.share.share_no + ' · due ' + money(b.balance) + '</option>';
          }).join('') : '<option value="">Nothing outstanding</option>';
          if (list.length) amount.value = list[0].balance;
        }
        memberSel.addEventListener('change', fillObligations);
        oblSel.addEventListener('change', function () {
          var opt = oblSel.selectedOptions[0];
          if (opt && opt.dataset.due) amount.value = opt.dataset.due;
        });
        fillObligations();
      },
      onSubmit: function (fd) {
        return recordPayment({
          contribution_id: +fd.get('contribution_id'),
          amount: +fd.get('amount'),
          paid_on: fd.get('paid_on'),
          method: fd.get('method'),
          paid_by_person_id: +fd.get('paid_by_person_id')
        });
      }
    });
  }

  function swapModal() {
    var turns = D.turns.filter(function (t) { return t.circle.circle_id === prefs.circleId && !turnHasPayout(t.turn.turn_id); }).sort(function (a, b) { return a.turn.turn_no - b.turn.turn_no; });
    if (turns.length < 2) { toast('Nothing to swap', 'Two turns that have not been paid out are needed.', 'danger'); return; }
    var options = turns.map(function (t) {
      return '<option value="' + t.turn.turn_id + '">Turn ' + t.turn.turn_no + ' · ' + esc(t.person.full_name) + ' (share ' + t.share.share_no + ')</option>';
    }).join('');
    openModal({
      title: 'Swap two turns',
      submit: 'Apply swap',
      form: '<div class="form-grid">' +
        '<div class="field"><label for="swap-a">Turn A</label><select class="select" id="swap-a" name="turn_a">' + options + '</select></div>' +
        '<div class="field"><label for="swap-b">Turn B</label><select class="select" id="swap-b" name="turn_b">' + options + '</select></div>' +
        '<div class="field"><label for="swap-date">Agreed on</label><input class="input" id="swap-date" name="swapped_on" type="date" value="' + esc(prefs.asOf) + '" required></div>' +
        '<div class="field"><label for="swap-reason">Reason</label><input class="input" id="swap-reason" name="reason" placeholder="Why do the two members swap?" required></div>' +
        '</div>',
      onMount: function (root) {
        var selA = $('#swap-a', root), selB = $('#swap-b', root);
        if (selB.options.length > 1) selB.selectedIndex = 1;
      },
      onSubmit: function (fd) {
        return applySwap(+fd.get('turn_a'), +fd.get('turn_b'), fd.get('swapped_on'), fd.get('reason'));
      }
    });
  }

  function waiveModal(penaltyId) {
    var p = D.idx.penalty.get(penaltyId);
    var b = D.balances.get(p.contribution_id);
    openModal({
      title: 'Waive penalty #' + penaltyId,
      submit: 'Waive with reason',
      form: '<p class="muted" style="font-size:13.5px">' + esc(b.person.full_name) + ' · round ' + b.round.round_no + ' · ' + money(p.amount) + ' · ' + esc(p.reason) + '</p>' +
        '<div class="field"><label for="waive-reason">Reason (required)</label><textarea class="textarea" id="waive-reason" name="reason" rows="3" required placeholder="e.g. first offence, paid immediately"></textarea></div>',
      onSubmit: function (fd) {
        var reason = String(fd.get('reason') || '').trim();
        if (!reason) { toast('A reason is required', '', 'danger'); return false; }
        try {
          transaction(function () {
            run('UPDATE penalty SET waived = 1, waived_reason = ? WHERE penalty_id = ?', [reason, p.penalty_id]);
            auditSql('waive_penalty', 'penalty', p.penalty_id, 'Waived: ' + reason);
          });
        } catch (err) {
          toast('Could not waive the penalty', String(err.message || err), 'danger');
          return false;
        }
        afterWrite();
        toast('Penalty waived', money(p.amount) + ' removed from the balance.');
      }
    });
  }

  /* ---------- mutations: real SQL, real triggers ---------- */
  function auditSql(action, entity, entityId, details) {
    run('INSERT INTO audit_event (happened_at, actor_person_id, action, entity, entity_id, details) VALUES (?,?,?,?,?,?)',
      [nowStamp(), circle().organizer_id, action, entity, entityId, details]);
  }

  function recordPayment(p) {
    if (!p.contribution_id || !(p.amount > 0) || !p.paid_on) {
      toast('Check the form', 'Choose an obligation, a positive amount and a date.', 'danger');
      return false;
    }
    var receipt = null;
    var beforePen = query('SELECT COALESCE(MAX(penalty_id), 0) AS id FROM penalty')[0].id;
    var guaranteeId = null;
    if (p.method === 'guarantor') {
      var obligation = D.idx.contribution.get(p.contribution_id);
      var activeGuarantee = obligation ? query(
        "SELECT guarantee_id FROM guarantee WHERE membership_id = ? AND status IN ('active','called') ORDER BY started_on DESC, guarantee_id DESC LIMIT 1",
        [obligation.responsible_membership_id])[0] : null;
      guaranteeId = activeGuarantee ? activeGuarantee.guarantee_id : null;
    }
    try {
      transaction(function () {
        var next = query('SELECT COALESCE(MAX(payment_id), 0) + 1 AS id FROM payment')[0].id;
        receipt = 'WEB-' + String(next).padStart(4, '0');
        run('INSERT INTO payment (contribution_id, amount, paid_on, method, paid_by_person_id, guarantee_id, receipt_no, note) VALUES (?,?,?,?,?,?,?,?)',
          [p.contribution_id, p.amount, p.paid_on, p.method, p.paid_by_person_id, guaranteeId, receipt, 'Recorded in the ledger app']);
        auditSql('web_payment', 'payment', next, 'Recorded ' + money(p.amount) + ' for contribution ' + p.contribution_id);
      });
    } catch (err) {
      toast('Could not record the payment', String(err.message || err), 'danger');
      return false;
    }
    afterWrite();
    var pen = query('SELECT amount FROM penalty WHERE contribution_id = ? AND penalty_id > ? ORDER BY penalty_id DESC LIMIT 1', [p.contribution_id, beforePen])[0];
    if (pen) toast('Late payment', 'The database posted a ' + money(pen.amount) + ' penalty automatically.', 'danger');
    toast('Payment recorded', money(p.amount) + ' · receipt ' + receipt);
    return true;
  }

  function applySwap(a, b, date, reason) {
    if (!a || !b || a === b) { toast('Choose two different turns', '', 'danger'); return false; }
    var ta = query('SELECT * FROM turn WHERE turn_id = ?', [a])[0];
    var tb = query('SELECT * FROM turn WHERE turn_id = ?', [b])[0];
    if (!ta || !tb || ta.circle_id !== tb.circle_id) { toast('Turns must be in one circle', '', 'danger'); return false; }
    if (turnHasPayout(a) || turnHasPayout(b)) {
      toast('Already paid out', 'A turn that has received its pot cannot be swapped: that would rewrite history.', 'danger');
      return false;
    }
    try {
      transaction(function () {
        // trg_swap_apply exchanges the two turns' shares; the app only logs it.
        run('INSERT INTO turn_swap (turn_a_id, turn_b_id, swapped_on, reason, agreed_by_id) VALUES (?,?,?,?,?)',
          [a, b, date, reason, circle().organizer_id]);
        auditSql('web_swap', 'turn_swap', query('SELECT MAX(swap_id) AS id FROM turn_swap')[0].id,
          'Turns ' + ta.turn_no + ' and ' + tb.turn_no + ' swapped.');
      });
    } catch (err) {
      toast('Could not swap the turns', String(err.message || err), 'danger');
      return false;
    }
    afterWrite();
    toast('Turns swapped', 'Turn ' + ta.turn_no + ' ↔ ' + tb.turn_no + '.');
    return true;
  }

  /* ---------- more real operations ---------- */
  function guaranteeModal() {
    var mems = membershipsOfCircle();
    if (!mems.length) { toast('No members yet', 'Create or load a circle first.', 'danger'); return; }
    var memOptions = mems.map(function (m) {
      return '<option value="' + m.membership_id + '">' + esc(D.idx.person.get(m.person_id).full_name) + '</option>';
    }).join('');
    var peopleOptions = state.person.map(function (p) {
      return '<option value="' + p.person_id + '">' + esc(p.full_name) + '</option>';
    }).join('');
    openModal({
      title: 'Add a guarantee', submit: 'Add guarantee',
      form: '<div class="form-grid">' +
        '<div class="field"><label for="g-guarantor">Guarantor</label><select class="select" id="g-guarantor" name="guarantor">' + peopleOptions + '</select></div>' +
        '<div class="field"><label for="g-member">Guaranteed member</label><select class="select" id="g-member" name="membership">' + memOptions + '</select></div>' +
        '<div class="field"><label for="g-start">Started on</label><input class="input" id="g-start" name="started_on" type="date" value="' + esc(prefs.asOf) + '" required></div>' +
        '<div class="field"><label for="g-note">Note</label><input class="input" id="g-note" name="note" placeholder="Why does this guarantee exist?"></div>' +
        '</div>',
      onSubmit: function (fd) {
        var guarantor = +fd.get('guarantor'), membership = +fd.get('membership');
        var started = fd.get('started_on');
        if (!guarantor || !membership || !started) { toast('Check the form', 'A guarantor, a member and a date are required.', 'danger'); return false; }
        try {
          transaction(function () {
            run('INSERT INTO guarantee (guarantor_person_id, membership_id, started_on, status, note) VALUES (?,?,?,?,?)',
              [guarantor, membership, started, 'active', String(fd.get('note') || '').trim() || null]);
            auditSql('web_guarantee', 'guarantee', query('SELECT MAX(guarantee_id) AS id FROM guarantee')[0].id, 'Guarantee for membership ' + membership);
          });
        } catch (err) { toast('Could not add the guarantee', String(err.message || err), 'danger'); return false; }
        afterWrite(); toast('Guarantee added', 'The guarantor now stands behind that membership.');
      }
    });
  }

  function circleSettingsModal() {
    var c = circle();
    openModal({
      title: 'Circle settings', submit: 'Save settings',
      form: '<div class="form-grid">' +
        '<div class="field span-2"><label for="cs-name">Circle name</label><input class="input" id="cs-name" name="name" value="' + esc(c.name) + '" required></div>' +
        '<div class="field"><label for="cs-monthly">Monthly contribution (EGP)</label><input class="input" id="cs-monthly" name="monthly" type="number" min="1" step="0.01" value="' + c.monthly_contribution + '" required></div>' +
        '<div class="field"><label for="cs-penalty">Penalty per late day (EGP)</label><input class="input" id="cs-penalty" name="penalty" type="number" min="0" step="0.01" value="' + c.penalty_per_late_day + '"></div>' +
        '</div><p class="hint">Scheduled rounds are re-priced to shares × the new monthly amount. Contributions already assessed keep their amount.</p>',
      onSubmit: function (fd) {
        var name = String(fd.get('name') || '').trim();
        var monthly = +fd.get('monthly'), penalty = +fd.get('penalty') || 0;
        if (!name) { toast('A name is required', '', 'danger'); return false; }
        if (!(monthly > 0)) { toast('The monthly amount must be positive', '', 'danger'); return false; }
        try {
          transaction(function () {
            run('UPDATE circle SET name = ?, monthly_contribution = ?, penalty_per_late_day = ? WHERE circle_id = ?', [name, monthly, penalty, prefs.circleId]);
            var shares = query('SELECT COUNT(*) AS n FROM share WHERE circle_id = ?', [prefs.circleId])[0].n;
            run("UPDATE round SET pot_amount = ? WHERE circle_id = ? AND status = 'scheduled'", [shares * monthly, prefs.circleId]);
            auditSql('web_circle_settings', 'circle', prefs.circleId, 'Monthly ' + money(monthly) + ', penalty ' + money(penalty) + '/day');
          });
        } catch (err) { toast('Could not save the settings', String(err.message || err), 'danger'); return false; }
        afterWrite(); toast('Circle settings saved', name + ' · ' + money(monthly) + ' per share.');
      }
    });
  }

  function openNextRound() {
    var rounds = roundsOfCircle();
    var next = rounds.filter(function (r) { return r.status === 'scheduled'; }).sort(function (a, b) { return a.round_no - b.round_no; })[0];
    if (!next) { toast('No scheduled round left', 'Every round is already open or closed.', 'danger'); return; }
    // M4: a round that was paid out is finished too -- close it so the
    // organizer-shortfall figure sees it.
    var openRounds = rounds.filter(function (r) { return r.status === 'collecting' || r.status === 'paid_out'; })
      .sort(function (a, b) { return a.round_no - b.round_no; });
    var current = openRounds[0];
    if (current && prefs.confirmActions && !window.confirm('Close round ' + current.round_no + ' and open round ' + next.round_no + '?')) return;
    var shares = sharesOfCircle();
    var today = todayIso();
    try {
      transaction(function () {
        openRounds.forEach(function (r) {
          run("UPDATE round SET status = 'closed', closed_on = CASE WHEN ? < due_date THEN due_date ELSE ? END WHERE round_id = ?",
            [today, today, r.round_id]);
        });
        run("UPDATE round SET status = 'collecting' WHERE round_id = ?", [next.round_id]);
        var existing = query('SELECT COUNT(*) AS n FROM contribution WHERE round_id = ?', [next.round_id])[0].n;
        if (!existing) {
          shares.forEach(function (sh) {
            run('INSERT INTO contribution (round_id, share_id, responsible_membership_id, amount_due) VALUES (?,?,?,?)',
              [next.round_id, sh.share_id, sh.current_membership_id, circle().monthly_contribution]);
          });
        }
        auditSql('web_open_round', 'round', next.round_id, 'Opened round ' + next.round_no);
      });
    } catch (err) { toast('Could not open the round', String(err.message || err), 'danger'); return; }
    afterWrite(); toast('Round ' + next.round_no + ' is open', shares.length + ' contributions assessed.');
  }

  function payoutModal(preselect) {
    var rounds = roundsOfCircle().filter(function (r) { return !state.payout.some(function (p) { return p.round_id === r.round_id; }); });
    if (!rounds.length) { toast('Every round has a payout', 'Nothing left to pay out.', 'danger'); return; }
    var selected = preselect && rounds.some(function (r) { return r.round_id === preselect; }) ? preselect :
      (rounds.filter(function (r) { return r.status === 'collecting'; })[0] || rounds[0]).round_id;
    var options = rounds.map(function (r) {
      return '<option value="' + r.round_id + '"' + (r.round_id === selected ? ' selected' : '') + '>Round ' + r.round_no + ' · due ' + fmtDate(r.due_date) + ' · pot ' + money(r.pot_amount) + '</option>';
    }).join('');
    var memOptions = membershipsOfCircle().map(function (m) {
      return '<option value="' + m.person_id + '">' + esc(D.idx.person.get(m.person_id).full_name) + '</option>';
    }).join('');
    openModal({
      title: 'Record a pot payout', submit: 'Record payout',
      form: '<div class="form-grid">' +
        '<div class="field span-2"><label for="po-round">Round</label><select class="select" id="po-round" name="round_id">' + options + '</select></div>' +
        '<div class="field"><label for="po-amount">Amount (EGP)</label><input class="input" id="po-amount" name="amount" type="number" min="0.01" step="0.01" value="' + (D.idx.round.get(selected).pot_amount) + '" required></div>' +
        '<div class="field"><label for="po-date">Paid on</label><input class="input" id="po-date" name="paid_on" type="date" value="' + esc(prefs.asOf) + '" required></div>' +
        '<div class="field"><label for="po-method">Method</label><select class="select" id="po-method" name="method"><option value="cash">cash</option><option value="bank_transfer">bank transfer</option><option value="wallet">wallet</option></select></div>' +
        '<div class="field"><label for="po-receiver">Received by</label><select class="select" id="po-receiver" name="received_by">' + memOptions + '</select></div>' +
        '</div><p class="hint">The pot goes to the member who holds the round\'s turn. The payout is stored in SQLite and the round is marked paid out.</p>',
      onMount: function (root) {
        var roundSel = $('#po-round', root), amount = $('#po-amount', root), receiver = $('#po-receiver', root);
        function sync() {
          var r = D.idx.round.get(+roundSel.value);
          if (!r) return;
          amount.value = r.pot_amount;
          var t = D.turns.filter(function (x) { return x.turn.turn_id === r.turn_id; })[0];
          if (t && Array.from(receiver.options).some(function (o) { return +o.value === t.person.person_id; })) receiver.value = t.person.person_id;
        }
        roundSel.addEventListener('change', sync);
        sync();
      },
      onSubmit: function (fd) {
        var roundId = +fd.get('round_id'), amount = +fd.get('amount'), paidOn = fd.get('paid_on'), method = fd.get('method'), receiver = +fd.get('received_by');
        if (!roundId || !(amount > 0) || !paidOn || !receiver) { toast('Check the form', 'Round, amount, date and receiver are required.', 'danger'); return false; }
        try {
          transaction(function () {
            run('INSERT INTO payout (round_id, amount, paid_on, method, received_by_person_id, note) VALUES (?,?,?,?,?,?)',
              [roundId, amount, paidOn, method, receiver, 'Recorded in the ledger app']);
            run("UPDATE round SET status = 'paid_out' WHERE round_id = ?", [roundId]);
            auditSql('web_payout', 'payout', query('SELECT MAX(payout_id) AS id FROM payout')[0].id, 'Paid ' + money(amount) + ' for round ' + D.idx.round.get(roundId).round_no);
          });
        } catch (err) { toast('Could not record the payout', String(err.message || err), 'danger'); return false; }
        afterWrite(); toast('Payout recorded', money(amount) + ' handed to the turn holder.');
      }
    });
  }

  function transferShareModal() {
    var shares = sharesOfCircle();
    // M7: a dropped member can no longer receive a share.
    var mems = membershipsOfCircle().filter(function (m) { return m.status !== 'dropped'; });
    if (!shares.length || mems.length < 2) { toast('Nothing to transfer', 'A circle needs shares and at least two memberships.', 'danger'); return; }
    var shareOptions = shares.map(function (sh) {
      var holder = D.idx.membership.get(sh.current_membership_id);
      return '<option value="' + sh.share_id + '">Share ' + sh.share_no + ' · held by ' + esc(D.idx.person.get(holder.person_id).full_name) + '</option>';
    }).join('');
    var memOptions = mems.map(function (m) {
      return '<option value="' + m.membership_id + '">' + esc(D.idx.person.get(m.person_id).full_name) + '</option>';
    }).join('');
    openModal({
      title: 'Transfer a share', submit: 'Transfer share',
      form: '<div class="form-grid">' +
        '<div class="field"><label for="tr-share">Share</label><select class="select" id="tr-share" name="share_id">' + shareOptions + '</select></div>' +
        '<div class="field"><label for="tr-to">New holder</label><select class="select" id="tr-to" name="to_membership">' + memOptions + '</select></div>' +
        '<div class="field"><label for="tr-date">Transferred on</label><input class="input" id="tr-date" name="transferred_on" type="date" value="' + esc(prefs.asOf) + '" required></div>' +
        '<div class="field"><label for="tr-reason">Reason</label><input class="input" id="tr-reason" name="reason" placeholder="Replacement, dropout, family..." required></div>' +
        '</div><p class="hint">Arrears stay with the old holder (the contribution keeps its responsible membership); future rounds follow the share to its new holder.</p>',
      onMount: function (root) {
        var shareSel = $('#tr-share', root), toSel = $('#tr-to', root);
        function sync() {
          var sh = D.idx.share.get(+shareSel.value);
          Array.from(toSel.options).forEach(function (o) { o.disabled = +o.value === sh.current_membership_id; });
          var first = Array.from(toSel.options).filter(function (o) { return !o.disabled; })[0];
          if (first) toSel.value = first.value;
        }
        shareSel.addEventListener('change', sync);
        sync();
      },
      onSubmit: function (fd) {
        var shareId = +fd.get('share_id'), to = +fd.get('to_membership'), date = fd.get('transferred_on'), reason = String(fd.get('reason') || '').trim();
        var sh = D.idx.share.get(shareId);
        if (!sh || !to || !date || !reason) { toast('Check the form', 'Share, new holder, date and reason are required.', 'danger'); return false; }
        if (to === sh.current_membership_id) { toast('Choose a different holder', '', 'danger'); return false; }
        var shareNo = sh.share_no;
        try {
          transaction(function () {
            run('INSERT INTO share_transfer (share_id, from_membership_id, to_membership_id, transferred_on, reason, approved_by_id) VALUES (?,?,?,?,?,?)',
              [shareId, sh.current_membership_id, to, date, reason, circle().organizer_id]);
            auditSql('web_transfer', 'share', shareId, 'Share ' + shareNo + ' → membership ' + to);
          });
        } catch (err) { toast('Could not transfer the share', String(err.message || err), 'danger'); return false; }
        afterWrite(); toast('Share transferred', 'Share ' + shareNo + ' has a new holder.');
      }
    });
  }

  function shortcutsModal() {
    var rows = [
      ['T', 'Switch theme'],
      ['H', 'Hide or show every amount'],
      ['P', 'Record a payment'],
      ['S', 'Swap two turns'],
      ['G', 'Add a guarantee'],
      ['R', 'Refresh from the database'],
      ['U', 'Undo the last change'],
      ['Q', 'Open the SQL console'],
      ['Ctrl + Enter', 'Run the SQL console query'],
      ['/', 'Focus a search box'],
      ['1-9, 0', 'Jump to a view'],
      ['?', 'This shortcut list'],
      ['Esc', 'Close the dialog or circle picker']
    ];
    openModal({
      title: 'Keyboard shortcuts',
      form: '<div class="detail-list">' + rows.map(function (r) {
        return '<div class="detail-row"><span class="dt">' + esc(r[1]) + '</span><span class="dd"><span class="mono">' + esc(r[0]) + '</span></span></div>';
      }).join('') + '</div>',
      footer: '<button type="button" class="btn btn-primary" data-action="modal-close">Got it</button>'
    });
  }

  function exportCsv() {
    var table = document.querySelector('#view-root table.data-table');
    if (!table) { toast('Nothing to export', 'This view has no table.', 'danger'); return; }
    var lines = [];
    Array.from(table.querySelectorAll('tr')).forEach(function (tr) {
      var cells = Array.from(tr.children).map(function (cell) {
        var clean = cell.cloneNode(true);
        clean.querySelectorAll('button, svg, input, select, textarea').forEach(function (n) { n.remove(); });
        var v = String(clean.textContent || '').replace(/\s+/g, ' ').trim();
        return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
      });
      if (cells.length) lines.push(cells.join(','));
    });
    if (!lines.length) { toast('Nothing to export', '', 'danger'); return; }
    var blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'gam3eya-' + prefs.view + '-' + todayIso() + '.csv';
    a.click();
    URL.revokeObjectURL(a.href);
    toast('CSV exported', lines.length + ' rows from this view.');
  }

  /* One clipboard blob with everything needed to reproduce a problem:
     theme, view, circle, as-of date, table counts, schema stats, prefs. */
  function copyDiagnostics() {
    var counts = {};
    TABLES.forEach(function (t) { counts[t] = state[t].length; });
    var diag = {
      app: "Gam'eya ledger",
      generated_at: new Date().toISOString(),
      theme: window.Gam3eyaTheme ? window.Gam3eyaTheme.get() : 'auto',
      effective_theme: window.Gam3eyaTheme ? window.Gam3eyaTheme.effective() : 'light',
      view: prefs.view,
      circle: state.circle.length ? circle().name : null,
      as_of: prefs.asOf,
      viewport: window.innerWidth + 'x' + window.innerHeight,
      schema: schemaStats(),
      table_rows: counts,
      preferences: clone(prefs),
      user_agent: navigator.userAgent
    };
    copyText(JSON.stringify(diag, null, 2), 'Diagnostics copied',
      'Theme, view, table counts and preferences are on your clipboard.');
  }

  /* ---------- modern circle picker ---------- */
  function circleOutstanding(circleId) {
    return D.circleOutstanding.get(circleId) || 0;
  }

  function renderCirclePicker() {
    var trigger = document.getElementById('circle-trigger');
    if (!trigger) return;
    var nameEl = document.getElementById('circle-trigger-name');
    var metaEl = document.getElementById('circle-trigger-meta');
    var list = document.getElementById('circle-list');
    if (!state.circle.length) {
      trigger.disabled = true;
      if (nameEl) nameEl.textContent = 'No circle yet';
      if (metaEl) metaEl.textContent = 'Start a circle first';
      if (list) list.innerHTML = '';
      closeCirclePicker();
      return;
    }
    trigger.disabled = false;
    var c = circle();
    var shares = D.sharesByCircle.get(c.circle_id) || 0;
    if (nameEl) nameEl.textContent = c.name;
    if (metaEl) metaEl.textContent = c.status + ' · ' + shares + ' shares · ' + money(circleOutstanding(c.circle_id)) + ' owed';

    var sorted = state.circle.slice().sort(function (a, b) {
      if (a.circle_id === prefs.circleId) return -1;
      if (b.circle_id === prefs.circleId) return 1;
      if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
      return a.circle_id - b.circle_id;
    });
    if (list) {
      list.innerHTML = sorted.map(function (ci) {
        var n = D.sharesByCircle.get(ci.circle_id) || 0;
        return '<button type="button" class="circle-opt" role="option" aria-selected="' + (ci.circle_id === prefs.circleId) + '" data-circle="' + ci.circle_id + '">' +
          '<span class="status-dot ' + (ci.status === 'active' ? '' : 'completed') + '" aria-hidden="true"></span>' +
          '<span class="circle-opt-main"><b>' + esc(ci.name) + '</b><span>' + ci.status + ' · ' + n + ' shares</span></span>' +
          '<span class="circle-opt-side">' + money(circleOutstanding(ci.circle_id)) + '</span></button>';
      }).join('');
    }
  }

  function openCirclePicker() {
    var trigger = document.getElementById('circle-trigger');
    var pop = document.getElementById('circle-pop');
    if (!trigger || trigger.disabled || !pop) return;
    pop.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    var search = document.getElementById('circle-search');
    if (search) { search.value = ''; filterCircleOptions(''); search.focus(); }
  }
  function closeCirclePicker() {
    var trigger = document.getElementById('circle-trigger');
    var pop = document.getElementById('circle-pop');
    if (pop) pop.hidden = true;
    if (trigger) trigger.setAttribute('aria-expanded', 'false');
  }
  function filterCircleOptions(q) {
    q = String(q || '').toLowerCase();
    Array.from(document.querySelectorAll('.circle-opt')).forEach(function (opt) {
      opt.style.display = opt.innerText.toLowerCase().indexOf(q) >= 0 ? '' : 'none';
    });
  }

  function renderNotice() {
    var el = document.getElementById('app-notice');
    if (!el) return;
    var sample = false;
    try { sample = localStorage.getItem(SAMPLE_FLAG) === '1'; } catch (e) { sample = false; }
    el.innerHTML = sample
      ? '<div class="app-notice">' + icon('book', 'i i-sm') +
        '<div><b>Course sample loaded</b><span>This is the fictional example required by the brief -- not your data.</span></div>' +
        '<button class="btn btn-secondary btn-sm" data-action="clear-db">Clear and start real</button></div>'
      : '';
  }

  /* ---------- render shell ---------- */
  function renderTabs() {
    var nav = document.getElementById('app-tabs');
    if (!nav) return;
    var counts = {
      members: membershipsOfCircle().length,
      rounds: roundsOfCircle().length,
      payments: state.payment.filter(function (p) { return paymentCircle(p) === prefs.circleId; }).length,
      penalties: state.penalty.filter(function (p) { var c = D.idx.contribution.get(p.contribution_id); var r = c ? D.idx.round.get(c.round_id) : null; return r && r.circle_id === prefs.circleId && !p.waived; }).length,
      guarantees: state.guarantee.filter(function (g) { var m = D.idx.membership.get(g.membership_id); return m && m.circle_id === prefs.circleId; }).length,
      activity: state.audit_event.length
    };
    nav.innerHTML = Object.keys(VIEWS).map(function (key) {
      var v = VIEWS[key];
      return '<button class="app-tab" role="tab" data-tab="' + key + '" title="' + esc(v.title) + '" aria-selected="' + (prefs.view === key) + '">' +
        icon(v.icon) + '<span>' + esc(v.title) + '</span>' + (prefs.showCounts && counts[key] != null ? '<span class="tab-count">' + counts[key] + '</span>' : '') + '</button>';
    }).join('');
    centerActiveTab();
  }

  /* Keep the active pill visible in the mobile tab strip without animating. */
  function centerActiveTab() {
    var nav = document.getElementById('app-tabs');
    if (!nav || nav.scrollWidth <= nav.clientWidth) return;
    var active = nav.querySelector('[aria-selected="true"]');
    if (!active) return;
    var nr = nav.getBoundingClientRect(), ar = active.getBoundingClientRect();
    nav.scrollLeft += (ar.left - nr.left) - (nav.clientWidth - ar.width) / 2;
  }

  function toolbarFor(view) {
    var csv = '<button class="btn btn-ghost btn-sm" data-action="csv">' + icon('download', 'i i-sm') + ' CSV</button>';
    var map = {
      dashboard: '<button class="btn btn-secondary btn-sm" data-action="swap-open">' + icon('swap', 'i i-sm') + ' Swap turns</button>' +
        '<button class="btn btn-secondary btn-sm" data-action="round-open">' + icon('calendar', 'i i-sm') + ' Open round</button>' +
        '<button class="btn btn-primary btn-sm" data-action="payment-open">' + icon('plus', 'i i-sm') + ' Record payment</button>',
      members: '<button class="btn btn-secondary btn-sm" data-action="transfer-open">' + icon('swap', 'i i-sm') + ' Transfer share</button><button class="btn btn-primary btn-sm" data-action="payment-open">' + icon('plus', 'i i-sm') + ' Record payment</button>',
      rounds: '<button class="btn btn-secondary btn-sm" data-action="round-open">' + icon('calendar', 'i i-sm') + ' Open next round</button><button class="btn btn-secondary btn-sm" data-action="payout-open">' + icon('coins', 'i i-sm') + ' Pot payout</button>',
      payments: '<button class="btn btn-primary btn-sm" data-action="payment-open">' + icon('plus', 'i i-sm') + ' Record payment</button>' + csv,
      penalties: csv,
      guarantees: '<button class="btn btn-primary btn-sm" data-action="guarantee-add">' + icon('plus', 'i i-sm') + ' Add guarantee</button>',
      statements: '<button class="btn btn-secondary btn-sm" data-action="print">' + icon('print', 'i i-sm') + ' Print statement</button>' + csv,
      proofs: csv,
      activity: csv,
      account: '<button class="btn btn-secondary btn-sm" data-action="circle-edit">' + icon('settings', 'i i-sm') + ' Circle settings</button><button class="btn btn-secondary btn-sm" data-action="export">' + icon('download', 'i i-sm') + ' Backup</button>'
    };
    return map[view] || '';
  }

  function renderApp() {
    if (!db) return;
    if (!state.circle.length) {
      renderCirclePicker();
      var notice0 = document.getElementById('app-notice'); if (notice0) notice0.innerHTML = '';
      var nav0 = document.getElementById('app-tabs'); if (nav0) nav0.innerHTML = '';
      var title0 = document.getElementById('view-title');
      if (title0) title0.innerHTML = icon('settings', 'i view-title-ico') + '<span>Set up</span>';
      var act0 = document.getElementById('toolbar-actions'); if (act0) act0.innerHTML = '';
      var root0 = document.getElementById('view-root'); if (root0) root0.innerHTML = viewSetup();
      document.title = 'Set up · Gam\'eya ledger';
      return;
    }
    if (!D.idx.circle.get(prefs.circleId)) prefs.circleId = state.circle[0].circle_id;
    renderCirclePicker();
    renderNotice();
    renderTabs();
    renderView();
    persistPrefs();
  }

  /* Repaint only the current view. Used for filters, search and preferences
     so typing never rebuilds the circle list or the tab strip. */
  function renderView() {
    if (!db || !state.circle.length) { renderApp(); return; }
    var view = VIEWS[prefs.view] ? prefs.view : 'dashboard';
    prefs.view = view;
    var title = document.getElementById('view-title');
    if (title) title.innerHTML = icon(VIEWS[view].icon, 'i view-title-ico') + '<span>' + esc(VIEWS[view].title) + '</span>';
    var actions = document.getElementById('toolbar-actions');
    if (actions) {
      var mode = window.Gam3eyaTheme ? window.Gam3eyaTheme.effective() : 'light';
      actions.innerHTML =
        '<button class="btn btn-ghost btn-sm" data-action="privacy-toggle" aria-pressed="' + !!prefs.privacy +
        '" title="' + (prefs.privacy ? 'Show amounts' : 'Hide amounts') + ' (H)" aria-label="Toggle privacy mode">' + icon('eye', 'i i-sm') + '</button>' +
        '<button class="btn btn-ghost btn-sm" data-action="silent-refresh" title="Reload from the database (R)" aria-label="Reload from the database">' + icon('refresh', 'i i-sm') + '</button>' +
        '<button class="btn btn-ghost btn-sm" data-action="theme-cycle" title="Switch to ' + (mode === 'dark' ? 'light' : 'dark') +
        ' theme (T)" aria-label="Switch colour theme">' + icon(mode === 'dark' ? 'sun' : 'moon', 'i i-sm') + '</button>' +
        (undoStack.length ? '<button class="btn btn-ghost btn-sm" data-action="undo" title="Undo the last change (U)">' + icon('undo', 'i i-sm') + ' Undo</button>' : '') +
        toolbarFor(view);
    }
    var root = document.getElementById('view-root');
    if (root) root.innerHTML = VIEWS[view].render();
    document.title = VIEWS[view].title + ' · Gam\'eya ledger';
    if (view === 'account') updateStorageEstimate();
    persistPrefs();
  }

  /* ---------- events ---------- */
  document.addEventListener('click', function (e) {
    if (e.target.closest('#circle-trigger')) {
      var pop = document.getElementById('circle-pop');
      if (pop && pop.hidden) openCirclePicker(); else closeCirclePicker();
      return;
    }
    var opt = e.target.closest('[data-circle]');
    if (opt) {
      prefs.circleId = +opt.dataset.circle;
      prefs.view = 'dashboard';
      persistPrefs();
      closeCirclePicker();
      renderApp();
      return;
    }
    if (!e.target.closest('#circle-picker')) closeCirclePicker();
  });

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-action]');
    if (el) {
      var action = el.dataset.action;
      if (action === 'theme-cycle') {
        var cur = window.Gam3eyaTheme ? window.Gam3eyaTheme.get() : 'auto';
        var next = cur === 'auto' ? 'light' : cur === 'light' ? 'dark' : 'auto';
        if (window.Gam3eyaTheme) window.Gam3eyaTheme.set(next, false);
        return;
      }
      if (action === 'payment-open') paymentModal();
      if (action === 'privacy-toggle') {
        prefs.privacy = !prefs.privacy;
        persistPrefs(); applyPrefs(); renderApp();
        return;
      }
      if (action === 'silent-refresh') { loadState(); recompute(); renderApp(); return; }
      if (action === 'diagnostics') { copyDiagnostics(); return; }
      if (action === 'swap-open') swapModal();
      if (action === 'waive-open') waiveModal(+el.dataset.penalty);
      if (action === 'transfer-open') transferShareModal();
      if (action === 'payout-open') payoutModal(+el.dataset.round || null);
      if (action === 'round-open') openNextRound();
      if (action === 'guarantee-add') guaranteeModal();
      if (action === 'circle-edit') circleSettingsModal();
      if (action === 'csv') exportCsv();
      if (action === 'shortcuts') shortcutsModal();
      if (action === 'show-sql') showSqlModal(el.dataset.proof);
      if (action === 'copy-proof') copyText(proofSqlCache[el.dataset.proof] || '', 'SQL copied', 'Paste it into sqlite3 or the app console.');
      if (action === 'pay-more') { payFilter.limit += (+prefs.pageSize || 100); renderView(); }
      if (action === 'pen-more') { penFilter.limit += (+prefs.pageSize || 100); renderView(); }
      if (action === 'act-more') { activityFilter.limit += (+prefs.pageSize || 100); renderView(); }
      if (action === 'download-schema') downloadSchema();
      if (action === 'copy-schema') copyText(APP_SQL.schema, 'Schema copied', 'The full DDL is on your clipboard.');
      if (action === 'storage-refresh') updateStorageEstimate(true);
      if (action === 'statement') {
        prefs.statementMembership = +el.dataset.membership;
        prefs.view = 'statements';
        renderApp();
        document.getElementById('view-root').scrollIntoView({ block: 'start' });
      }
      if (action === 'print') window.print();
      if (action === 'export') exportData();
      if (action === 'export-json') exportJson();
      if (action === 'import') document.getElementById('import-file').click();
      if (action === 'clear-db') clearDatabase();
      if (action === 'reset-prefs') {
        if (prefs.confirmActions && !window.confirm('Reset every appearance and behaviour setting to its default?')) return;
        prefs.accent = 'teal'; prefs.density = 'comfortable'; prefs.motion = 'off';
        prefs.compactMoney = false; prefs.overdueHighlight = true; prefs.confirmActions = true;
        prefs.currency = 'EGP'; prefs.dateStyle = 'short'; prefs.zebra = false;
        prefs.showCounts = true; prefs.stickySidebar = true; prefs.asOf = todayIso();
        prefs.startView = 'last'; prefs.pageSize = 100;
        prefs.contrast = 'normal';
        prefs.fontSize = 'normal'; prefs.corners = 'round'; prefs.payMethod = 'cash'; prefs.statementNewest = false;
        if (window.Gam3eyaTheme) window.Gam3eyaTheme.set('auto', false);
        persistPrefs(); applyPrefs(); recompute(); renderApp();
        toast('Preferences reset', 'Everything is back to its default.');
      }
      if (action === 'refresh') { loadState(); recompute(); renderApp(); toast('Refreshed', 'Re-read from the SQLite database.'); }
      if (action === 'load-sample') loadSample();
      if (action === 'undo') undoLast();
      if (action === 'guarantee-call') callGuarantee(+el.dataset.guarantee);
      if (action === 'guarantee-release') releaseGuarantee(+el.dataset.guarantee);
      if (action === 'console-run') { var taEl = document.getElementById('console-sql'); runConsoleSql(taEl ? taEl.value : consoleState.sql); }
      if (action === 'console-csv') exportConsoleCsv();
      if (action === 'console-clear') { consoleState.ran = false; consoleState.rows = null; consoleState.error = ''; renderView(); }
      if (action === 'console-sample') { var smp = CONSOLE_SAMPLES[+el.dataset.sample]; if (smp) runConsoleSql(smp.sql); }
      if (action === 'modal-close') closeModal();
      return;
    }
    var presetBtn = e.target.closest('[data-preset]');
    if (presetBtn) {
      var presetName = presetBtn.dataset.preset;
      if (presetName === 'paper') { prefs.contrast = 'normal'; prefs.accent = 'teal'; prefs.corners = 'round'; if (window.Gam3eyaTheme) window.Gam3eyaTheme.set('light', false); }
      if (presetName === 'ink') { prefs.contrast = 'normal'; prefs.accent = 'teal'; if (window.Gam3eyaTheme) window.Gam3eyaTheme.set('dark', false); }
      if (presetName === 'focus') { prefs.contrast = 'high'; prefs.accent = 'indigo'; if (window.Gam3eyaTheme) window.Gam3eyaTheme.set(window.Gam3eyaTheme.effective() === 'dark' ? 'dark' : 'light', false); }
      persistPrefs(); applyPrefs(); renderApp();
      toast('Preset applied', presetBtn.textContent.trim() + ' appearance is on.');
      return;
    }
    var tab = e.target.closest('[data-tab]');
    if (tab) {
      if (prefs.view !== tab.dataset.tab) window.scrollTo(0, 0);  // instant: no smooth scrolling
      prefs.view = tab.dataset.tab;
      Array.from(document.querySelectorAll('.app-tab')).forEach(function (btn) {
        btn.setAttribute('aria-selected', String(btn.dataset.tab === prefs.view));
      });
      centerActiveTab();
      renderView();
      return;
    }
    var setBtn = e.target.closest('[data-setting][data-value]');
    if (setBtn) {
      var name = setBtn.dataset.setting, value = setBtn.dataset.value;
      if (name === 'theme' && window.Gam3eyaTheme) { window.Gam3eyaTheme.set(value, false); return; }
      prefs[name] = value;
      persistPrefs(); applyPrefs(); renderView();
      return;
    }
    var backdrop = e.target.closest('[data-modal-backdrop]');
    if (backdrop && e.target === backdrop) closeModal();
  });

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.id === 'member-status') { memberFilter.status = t.value; renderView(); }
    if (t.id === 'member-sort') { memberFilter.sort = t.value; renderView(); }
    if (t.id === 'pay-method') { payFilter.method = t.value; renderView(); }
    if (t.id === 'pen-state') { penFilter.state = t.value; renderView(); }
    if (t.id === 'guar-status') { guarFilter.status = t.value; renderView(); }
    if (t.id === 'statement-member') { prefs.statementMembership = +t.value; renderView(); }
    if (t.id === 'import-file' && t.files[0]) importData(t.files[0]);
    if (t.matches('[data-setting][type="checkbox"]')) {
      prefs[t.dataset.setting] = t.checked;
      persistPrefs(); applyPrefs(); renderApp();
      return;
    }
    if (t.matches('[data-setting]') && t.type !== 'checkbox') {
      var key = t.dataset.setting;
      var value = t.value;
      if (key === 'pageSize') value = +value || 100;
      if (key === 'pageSize') { payFilter.limit = value; penFilter.limit = value; activityFilter.limit = value; }
      if (key === 'startView' && value !== 'last') prefs.view = value;
      prefs[key] = value || (key === 'asOf' ? todayIso() : '');
      persistPrefs(); applyPrefs();
      if (key === 'asOf') recompute();
      if (key === 'startView') renderApp(); else renderView();
    }
  });

  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id === 'member-search') { memberFilter.q = t.value; var pos = t.selectionStart; renderView(); var n = document.getElementById('member-search'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }
    if (t.id === 'pay-search') { payFilter.q = t.value; payFilter.limit = +prefs.pageSize || 100; var pos2 = t.selectionStart; renderView(); var n2 = document.getElementById('pay-search'); if (n2) { n2.focus(); n2.setSelectionRange(pos2, pos2); } }
    if (t.id === 'pen-search') { penFilter.q = t.value; penFilter.limit = +prefs.pageSize || 100; var pos3 = t.selectionStart; renderView(); var n3 = document.getElementById('pen-search'); if (n3) { n3.focus(); n3.setSelectionRange(pos3, pos3); } }
    if (t.id === 'act-search') { activityFilter.q = t.value; activityFilter.limit = +prefs.pageSize || 100; var pos4 = t.selectionStart; renderView(); var n4 = document.getElementById('act-search'); if (n4) { n4.focus(); n4.setSelectionRange(pos4, pos4); } }
    if (t.id === 'circle-search') filterCircleOptions(t.value);
    if (t.id === 'console-sql') { consoleState.sql = t.value; }
    if (t.id === 'feature-search') { filterFeatures(t.value); }
  });

  document.addEventListener('submit', function (e) {
    if (e.target.id === 'setup-form') {
      e.preventDefault();
      createCircleFromForm(new FormData(e.target));
      return;
    }
    if (e.target.id !== 'profile-form') return;
    e.preventDefault();
    var fd = new FormData(e.target);
    prefs.profile = { name: fd.get('name'), role: fd.get('role'), phone: fd.get('phone') };
    persistPrefs(); renderApp();
    toast('Profile saved', 'Kept in this browser only.');
  });

  document.addEventListener('keydown', function (e) {
    if (e.target && e.target.id === 'console-sql' && (e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      runConsoleSql(e.target.value);
    }
  });

  document.addEventListener('keydown', function (e) {
    var tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Escape') { closeModal(); closeCirclePicker(); return; }
    if (document.getElementById('modal-root').innerHTML) return;
    if (e.key === 'p' || e.key === 'P') paymentModal();
    if (e.key === 'h' || e.key === 'H') { prefs.privacy = !prefs.privacy; persistPrefs(); applyPrefs(); renderApp(); }
    if (e.key === 's' || e.key === 'S') swapModal();
    if (e.key === 'g' || e.key === 'G') guaranteeModal();
    if (e.key === 'u' || e.key === 'U') undoLast();
    if (e.key === 'q' || e.key === 'Q') goView('sqlconsole');
    if (e.key === 'r' || e.key === 'R') { loadState(); recompute(); renderApp(); toast('Refreshed', 'Re-read from the SQLite database.'); }
    if (e.key === '?') shortcutsModal();
    if (/^[0-9]$/.test(e.key)) {
      var viewKeys = Object.keys(VIEWS);
      var idx = e.key === '0' ? 9 : (+e.key - 1);
      if (viewKeys[idx]) { prefs.view = viewKeys[idx]; renderApp(); }
    }
    if (e.key === '/') {
      var search = document.getElementById('member-search') || document.getElementById('pay-search') ||
        document.getElementById('pen-search') || document.getElementById('act-search');
      if (search) { e.preventDefault(); search.focus(); }
    }
  });

  /* ---------- create a circle from the setup form ---------- */
  function createCircleFromForm(fd) {
    try {
      var name = String(fd.get('name') || '').trim();
      var monthly = parseFloat(fd.get('monthly'));
      var penalty = parseFloat(fd.get('penalty') || '0');
      var start = fd.get('start');
      var orgName = String(fd.get('organizer') || '').trim();
      var orgPhone = String(fd.get('organizer_phone') || '').trim();
      var lines = String(fd.get('members') || '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
      var members = lines.map(function (line) {
        var parts = line.split('|').map(function (x) { return x.trim(); });
        return { name: parts[0], phone: parts[1], shares: parseInt(parts[2] || '1', 10) };
      });
      if (!name) throw new Error('Give the circle a name.');
      if (!(monthly > 0)) throw new Error('The monthly contribution must be positive.');
      if (!start) throw new Error('Choose the first due date.');
      if (!orgName || !orgPhone) throw new Error('The organizer needs a name and a phone.');
      if (!members.length) throw new Error('Add at least one member line.');
      members.forEach(function (m) {
        if (!m.name || !m.phone || !(m.shares > 0)) throw new Error('Each member line is: name | phone | shares.');
      });
      var totalShares = members.reduce(function (n, m) { return n + m.shares; }, 0);
      if (totalShares < 2) throw new Error('A circle needs at least two shares.');

      var circleId;
      // M6: the organizer may already exist (e.g. also listed as a member).
      // Look people up by phone before creating them.
      function findOrCreatePerson(name, phone, joined) {
        var row = query('SELECT person_id FROM person WHERE phone = ?', [phone])[0];
        if (row) return row.person_id;
        run('INSERT INTO person (full_name, phone, joined_on) VALUES (?,?,?)', [name, phone, joined]);
        return query('SELECT last_insert_rowid() AS id')[0].id;
      }
      transaction(function () {
        var orgId = findOrCreatePerson(orgName, orgPhone, start);
        run('INSERT INTO circle (name, monthly_contribution, penalty_per_late_day, start_date, status, organizer_id) VALUES (?,?,?,?,?,?)',
          [name, monthly, penalty, start, 'active', orgId]);
        circleId = query('SELECT last_insert_rowid() AS id')[0].id;

        members.forEach(function (m) {
          var pid = findOrCreatePerson(m.name, m.phone, start);
          run('INSERT INTO membership (circle_id, person_id, joined_on, status) VALUES (?,?,?,?)', [circleId, pid, start, 'active']);
          var mid = query('SELECT last_insert_rowid() AS id')[0].id;
          for (var k = 0; k < m.shares; k++) {
            var shareNo = query('SELECT COALESCE(MAX(share_no), 0) + 1 AS n FROM share WHERE circle_id = ?', [circleId])[0].n;
            run('INSERT INTO share (circle_id, share_no, current_membership_id, holder_since) VALUES (?,?,?,?)', [circleId, shareNo, mid, start]);
          }
        });

        var shareIds = query('SELECT share_id FROM share WHERE circle_id = ? ORDER BY share_no', [circleId])
          .map(function (r) { return r.share_id; });
        shareIds.forEach(function (sid, i) {
          run('INSERT INTO turn (circle_id, turn_no, original_share_id, current_share_id) VALUES (?,?,?,?)', [circleId, i + 1, sid, sid]);
        });

        var pot = totalShares * monthly;
        for (var n = 1; n <= totalShares; n++) {
          var turnId = query('SELECT turn_id FROM turn WHERE circle_id = ? AND turn_no = ?', [circleId, n])[0].turn_id;
          run('INSERT INTO round (circle_id, turn_id, round_no, due_date, pot_amount, status) VALUES (?,?,?,?,?,?)',
            [circleId, turnId, n, addMonths(start, n - 1), pot, n === 1 ? 'collecting' : 'scheduled']);
        }

        var round1 = query('SELECT round_id FROM round WHERE circle_id = ? AND round_no = 1', [circleId])[0].round_id;
        query('SELECT share_id, current_membership_id FROM share WHERE circle_id = ?', [circleId]).forEach(function (sh) {
          run('INSERT INTO contribution (round_id, share_id, responsible_membership_id, amount_due) VALUES (?,?,?,?)',
            [round1, sh.share_id, sh.current_membership_id, monthly]);
        });

        run('INSERT INTO audit_event (happened_at, actor_person_id, action, entity, entity_id, details) VALUES (?,?,?,?,?,?)',
          [nowStamp(), orgId, 'create_circle', 'circle', circleId, 'Created in the browser app']);
      });

      prefs.circleId = circleId;
      var firstMembership = query('SELECT membership_id FROM membership WHERE circle_id = ? ORDER BY membership_id LIMIT 1', [circleId])[0];
      prefs.statementMembership = firstMembership ? firstMembership.membership_id : null;
      prefs.asOf = start;
      prefs.view = 'dashboard';
      saveJson(PREFS_KEY, prefs);
      try { localStorage.removeItem(SAMPLE_FLAG); } catch (e) { /* ignore */ }
      afterWrite();
      toast('Circle created', totalShares + ' shares · ' + money(totalShares * monthly) + ' pot.');
    } catch (err) {
      toast('Could not create the circle', String(err.message || err), 'danger');
    }
  }

  /* ---------- data management: real .sqlite files ---------- */
  function exportData() {
    var bytes = db.export();
    var blob = new Blob([bytes], { type: 'application/vnd.sqlite3' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'gam3eya-' + todayIso() + '.sqlite';
    a.click();
    URL.revokeObjectURL(a.href);
    toast('Database exported', 'A real SQLite file -- open it with sqlite3.');
  }
  function exportJson() {
    var out = { exported_at: new Date().toISOString(), circle_id: prefs.circleId, tables: {} };
    TABLES.forEach(function (t) { out.tables[t] = state[t]; });
    var blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'gam3eya-' + todayIso() + '.json';
    a.click();
    URL.revokeObjectURL(a.href);
    toast('JSON exported', 'Every table, as rows.');
  }
  function importData(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var bytes = new Uint8Array(reader.result);
        var head = new TextDecoder('latin1').decode(bytes.slice(0, 16));
        if (head !== 'SQLite format 3\u0000') throw new Error('That is not a SQLite database file.');
        var next = new SQL.Database(bytes);
        next.run('PRAGMA foreign_keys = ON;');
        var stmt = next.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name='circle'");
        stmt.step();
        var n = stmt.getAsObject().n;
        stmt.free();
        if (!n) throw new Error("This SQLite file does not contain the gam'eya schema.");
        db = next;
        try { localStorage.removeItem(SAMPLE_FLAG); } catch (e) { /* ignore */ }
        persist(); loadState(); recompute(); renderApp();
        toast('Database imported', 'The file replaced the data in this browser.');
      } catch (err) {
        toast('Import failed', String(err.message || err), 'danger');
      }
    };
    reader.readAsArrayBuffer(file);
  }
  function clearDatabase() {
    if (prefs.confirmActions && !window.confirm('Delete every row in this browser database? Export a backup first.')) return;
    db = new SQL.Database();
    run(APP_SQL.schema);
    run('PRAGMA foreign_keys = ON;');
    try { localStorage.removeItem(SAMPLE_FLAG); } catch (e) { /* ignore */ }
    persist(); loadState(); recompute(); renderApp();
    toast('Database cleared', 'Every table is empty.');
  }
  function loadSample() {
    if (prefs.confirmActions && !window.confirm('Replace the database with the fictional course sample?')) return;
    db = new SQL.Database();
    run(APP_SQL.schema);
    run(APP_SQL.seed);
    run('PRAGMA foreign_keys = ON;');
    prefs.asOf = APP_SQL.asOf || todayIso();
    prefs.circleId = 1;
    prefs.statementMembership = 9;
    prefs.view = 'dashboard';
    saveJson(PREFS_KEY, prefs);
    try { localStorage.setItem(SAMPLE_FLAG, '1'); } catch (e) { /* ignore */ }
    persist(); loadState(); recompute(); renderApp();
    toast('Course sample loaded', 'The fictional data required by the brief -- clear it any time.');
  }

  /* ---------- boot ---------- */
  document.addEventListener('DOMContentLoaded', async function () {
    try {
      await initDb();
    } catch (err) {
      var root = document.getElementById('view-root');
      var hint = location.protocol === 'file:'
        ? ' Open the site through a local server (make serve) -- browsers block storage for file:// pages.'
        : '';
      if (root) root.innerHTML = '<div class="panel"><div class="panel-body"><b>SQLite could not start.</b>' +
        '<p class="muted mt-1">' + esc(String(err.message || err)) + esc(hint) + '</p></div></div>';
      return;
    }
    applyPrefs();
    if (prefs.startView && prefs.startView !== 'last' && VIEWS[prefs.startView]) prefs.view = prefs.startView;
    recompute();
    renderApp();
    persistPrefs();
    document.addEventListener('themechange', function () { applyPrefs(); renderView(); });
  });
})();
