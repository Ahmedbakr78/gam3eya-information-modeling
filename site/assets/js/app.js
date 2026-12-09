/* ==========================================================================
   Gam'eya Ledger -- interactive demo
   Reads window.GAM3EYA_DATA (exported from the real SQLite database) and
   mirrors the database rules in the browser: balances, late penalties,
   turn swaps, waivers. Changes are kept in localStorage; nothing is uploaded.
   ========================================================================== */
(function () {
  'use strict';

  var DATA = window.GAM3EYA_DATA;
  if (!DATA) return;

  var APP_KEY = 'gam3eya.app.v1';
  var PREFS_KEY = 'gam3eya.prefs.v1';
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
    green: { light: ['#15803d', '#166534', 'rgba(21,128,61,.10)'], dark: ['#4ade80', '#86efac', 'rgba(74,222,128,.12)'] }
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
  function money(n) {
    var v = n || 0;
    return (v < 0 ? '-' : '') + 'EGP ' + num(Math.abs(v));
  }
  function fmtDate(iso) {
    if (!iso) return '--';
    var d = new Date(iso + 'T00:00:00');
    if (isNaN(d)) return iso;
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function dayDiff(a, b) { return Math.round((new Date(b) - new Date(a)) / 86400000); }
  function todayIso() { return new Date().toISOString().slice(0, 10); }
  function initials(name) {
    return String(name || '?').split(/\s+/).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase();
  }
  function nextId(table) {
    return state[table].reduce(function (m, r) { return Math.max(m, +r[PK[table]] || 0); }, 0) + 1;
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
    spark: '<path d="m12 3 1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4Z"/><path d="M19 15l.8 2.4L22 18l-2.2.6L19 21l-.8-2.4L16 18l2.2-.6Z"/>'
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

  var state = loadJson(APP_KEY) || clone(DATA);
  // guard against an older/partial snapshot
  TABLES.forEach(function (t) { if (!Array.isArray(state[t])) state[t] = clone(DATA[t]); });

  var prefs = Object.assign({
    view: 'dashboard',
    circleId: 1,
    statementMembership: 9,
    asOf: DATA.as_of || todayIso(),
    accent: 'teal',
    density: 'comfortable',
    motion: 'off',
    compactMoney: false,
    overdueHighlight: true,
    confirmActions: true,
    profile: { name: 'Sanaa Abdel-Rahman', role: 'Organizer', phone: '01000000013' }
  }, loadJson(PREFS_KEY) || {});

  var D = {};

  function recompute() {
    D = { idx: {}, balances: new Map(), memberBalance: new Map(), potReceived: new Map(),
          payByContribution: new Map(), penByContribution: new Map(),
          contribByRound: new Map(), contribByMembership: new Map(), shareByMembership: new Map(),
          turns: [], guaranteeExposure: new Map() };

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
      var person = D.idx.person.get(mem.person_id);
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
      var key = po.received_by_person_id + ':' + round.circle_id;
      D.potReceived.set(key, (D.potReceived.get(key) || 0) + po.amount);
    });

    state.turn.forEach(function (t) {
      var cur = D.idx.share.get(t.current_share_id);
      var org = D.idx.share.get(t.original_share_id);
      var curMem = D.idx.membership.get(cur.current_membership_id);
      var orgMem = org ? D.idx.membership.get(org.current_membership_id) : null;
      // agreed holder: membership before the first transfer of that share
      var firstTransfer = state.share_transfer.filter(function (x) { return x.share_id === org.share_id; })
        .sort(function (a, b) { return a.transferred_on < b.transferred_on ? -1 : 1; })[0];
      if (firstTransfer) orgMem = D.idx.membership.get(firstTransfer.from_membership_id);
      var swaps = state.turn_swap.filter(function (s) { return s.turn_a_id === t.turn_id || s.turn_b_id === t.turn_id; });
      D.turns.push({
        turn: t, circle: D.idx.circle.get(t.circle_id), share: cur, membership: curMem,
        person: D.idx.person.get(curMem.person_id), originalPerson: orgMem ? D.idx.person.get(orgMem.person_id) : null,
        originalShare: org, swaps: swaps
      });
    });

    state.guarantee.forEach(function (g) {
      var mem = D.idx.membership.get(g.membership_id);
      var mb = D.memberBalance.get(g.membership_id) || { outstanding: 0 };
      var covered = sum(state.payment.filter(function (p) { return p.guarantee_id === g.guarantee_id; }), function (p) { return p.amount; });
      D.guaranteeExposure.set(g.guarantee_id, { memberOutstanding: mb.outstanding, covered: covered });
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
    var ok = saveJson(APP_KEY, state);
    var stamp = document.getElementById('save-state');
    if (stamp) stamp.textContent = ok ? 'Saved · ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : 'Not saved (storage blocked)';
  }
  function persistPrefs() { saveJson(PREFS_KEY, prefs); }

  function applyPrefs() {
    var root = document.documentElement;
    root.dataset.density = prefs.density;
    root.dataset.motion = prefs.motion;
    var mode = window.Gam3eyaTheme ? window.Gam3eyaTheme.effective() : 'light';
    var set = (ACCENTS[prefs.accent] || ACCENTS.teal)[mode] || ACCENTS.teal.light;
    root.style.setProperty('--accent', set[0]);
    root.style.setProperty('--accent-strong', set[1]);
    root.style.setProperty('--accent-soft', set[2]);
  }

  /* ---------- shared UI pieces ---------- */
  function kpi(label, value, sub, cls) {
    return '<div class="kpi ' + (cls || '') + '"><span class="kpi-label">' + esc(label) + '</span>' +
      '<span class="kpi-value">' + value + '</span>' +
      (sub ? '<span class="kpi-sub">' + sub + '</span>' : '') + '</div>';
  }
  function panel(title, body, headExtra, flush) {
    return '<section class="panel"><div class="panel-head"><h3>' + title + '</h3>' +
      (headExtra || '') + '</div><div class="panel-body' + (flush ? ' flush' : '') + '">' + body + '</div></section>';
  }
  function avatar(person, cls) {
    return '<span class="avatar ' + (cls || '') + '">' + esc(initials(person.full_name)) + '</span>';
  }
  function memberCell(person, sub) {
    return '<div class="member-cell">' + avatar(person) + '<div><b>' + esc(person.full_name) + '</b>' +
      (sub ? '<span>' + esc(sub) + '</span>' : '') + '</div></div>';
  }
  function badge(text, kind) {
    return '<span class="chip ' + (kind ? 'chip-' + kind : '') + '">' + esc(text) + '</span>';
  }
  function stateBadge(s) {
    var map = { paid_late: ['late, paid', 'gold'], paid_on_time: ['paid', 'ok'], partial_overdue: ['partial · overdue', 'danger'], unpaid_overdue: ['overdue', 'danger'], pending: ['pending', ''] };
    var m = map[s] || ['--', ''];
    return badge(m[0], m[1]);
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
    account: { title: 'Account & settings', icon: 'settings', render: viewAccount }
  };

  function circle() { return D.idx.circle.get(prefs.circleId) || state.circle[0]; }
  function membershipsOfCircle() { return state.membership.filter(function (m) { return m.circle_id === prefs.circleId; }); }
  function roundsOfCircle() { return state.round.filter(function (r) { return r.circle_id === prefs.circleId; }).sort(function (a, b) { return a.round_no - b.round_no; }); }
  function sharesOfCircle() { return state.share.filter(function (s) { return s.circle_id === prefs.circleId; }); }
  function paymentCircle(p) {
    var c = D.idx.contribution.get(p.contribution_id);
    return c ? D.idx.round.get(c.round_id).circle_id : null;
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
    var currentPaid = currentContribs.filter(function (x) { return D.balances.get(x.contribution_id).paid > 0; }).length;
    var currentCollected = sum(currentContribs, function (x) { return D.balances.get(x.contribution_id).paid; });
    var outstanding = sum(mems, function (m) { var b = D.memberBalance.get(m.membership_id); return b ? b.outstanding : 0; });
    var potPaid = sum(state.payout.filter(function (p) { return D.idx.round.get(p.round_id).circle_id === c.circle_id; }), function (p) { return p.amount; });
    var shortfall = sum(rounds.filter(function (r) { return r.status === 'closed'; }), function (r) {
      var collected = sum(D.contribByRound.get(r.round_id) || [], function (x) { return D.balances.get(x.contribution_id).paid; });
      return Math.max(0, r.pot_amount - collected);
    });

    var html = '<div class="stack">';

    html += '<div class="kpi-grid">' +
      kpi('Shares', shares.length, mems.length + ' members · ' + c.name, 'is-accent') +
      kpi('Pot per round', money(c.monthly_contribution * shares.length), 'fixed commitment') +
      kpi('Collected this round', money(currentCollected), current ? 'round ' + current.round_no + ' · ' + currentPaid + '/' + currentContribs.length + ' paid' : '--', currentCollected < (current ? current.pot_amount : 0) ? 'is-danger' : '') +
      kpi('Outstanding', money(outstanding), 'contributions + penalties') +
      kpi('Pot paid out', money(potPaid), state.payout.length + ' payouts in total') +
      kpi('Organizer shortfall', money(shortfall), 'covered on closed rounds', shortfall > 0 ? 'is-danger' : '');

    // current round + turn order
    var roundList = current ? (D.contribByRound.get(current.round_id) || []).map(function (x) { return D.balances.get(x.contribution_id); })
      .sort(function (a, b) { return b.balance - a.balance; }) : [];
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
      panel('Current round', currentPanel) +
      panel('Turn order after swaps', turnList, '<button class="btn btn-secondary btn-sm" data-action="swap-open">' + icon('swap', 'i i-sm') + ' Swap turns</button>') +
      '</div>';

    // chart
    var maxPot = Math.max.apply(null, rounds.map(function (r) { return r.pot_amount; }));
    var chart = '<div class="bar-chart">' + rounds.map(function (r) {
      var collected = sum(D.contribByRound.get(r.round_id) || [], function (x) { return D.balances.get(x.contribution_id).paid; });
      var h = Math.max(3, Math.round(collected / maxPot * 100));
      var short = r.status !== 'scheduled' && collected < r.pot_amount;
      return '<div class="bar ' + (short ? 'is-short' : '') + '" title="Round ' + r.round_no + ': ' + money(collected) + ' of ' + money(r.pot_amount) + '">' +
        '<b>' + Math.round(collected / 1000) + 'k</b><i style="height:' + h + '%"></i><span>' + r.round_no + '</span></div>';
    }).join('') + '</div><p class="faint" style="font-size:11.5px;margin-top:8px">Collected per round (red = pot not fully funded). Hover a bar for exact amounts.</p>';

    // top debtors
    var debtors = mems.map(function (m) {
      var b = D.memberBalance.get(m.membership_id) || { outstanding: 0 };
      return { mem: m, person: D.idx.person.get(m.person_id), out: b.outstanding };
    }).filter(function (x) { return x.out > 0; }).sort(function (a, b) { return b.out - a.out; }).slice(0, 5);
    var debtorTable = '<div class="table-wrap"><table class="data-table"><thead><tr><th>Member</th><th class="num">Outstanding</th><th></th></tr></thead><tbody>' +
      (debtors.length ? debtors.map(function (d) {
        return '<tr><td>' + memberCell(d.person, d.mem.status) + '</td><td class="num">' + money(d.out) + '</td>' +
          '<td class="num"><button class="btn btn-ghost btn-sm" data-action="statement" data-membership="' + d.mem.membership_id + '">Statement ' + icon('chevron', 'i i-sm') + '</button></td></tr>';
      }).join('') : '<tr><td colspan="3" class="empty">Everybody is square.</td></tr>') + '</tbody></table></div>';

    // recent payments
    var recent = state.payment.filter(function (p) { return paymentCircle(p) === c.circle_id; })
      .sort(function (a, b) { return a.paid_on < b.paid_on ? 1 : -1; }).slice(0, 6);
    var recentList = '<div class="detail-list">' + recent.map(function (p) {
      var con = D.idx.contribution.get(p.contribution_id);
      var b = D.balances.get(p.contribution_id);
      var payer = D.idx.person.get(p.paid_by_person_id);
      return '<div class="detail-row"><span class="dt">' + fmtDate(p.paid_on) + ' · ' + esc(payer.full_name) + '</span>' +
        '<span class="dd">' + money(p.amount) + ' <span class="faint">R' + b.round.round_no + '</span></span></div>';
    }).join('') + '</div>';

    html += '<div class="two-col">' +
      panel('Collection by round', chart) +
      panel('Top outstanding members', debtorTable, '', true) +
      '</div>';

    html += '<div class="two-col">' +
      panel('Latest payments', recentList) +
      panel('Circle facts', '<div class="detail-list">' +
        '<div class="detail-row"><span class="dt">Organizer</span><span class="dd">' + esc(D.idx.person.get(c.organizer_id).full_name) + '</span></div>' +
        '<div class="detail-row"><span class="dt">Started</span><span class="dd">' + fmtDate(c.start_date) + '</span></div>' +
        '<div class="detail-row"><span class="dt">Monthly contribution</span><span class="dd">' + money(c.monthly_contribution) + '</span></div>' +
        '<div class="detail-row"><span class="dt">Penalty</span><span class="dd">' + money(c.penalty_per_late_day) + ' / day (cap 300)</span></div>' +
        '<div class="detail-row"><span class="dt">Status</span><span class="dd">' + badge(c.status, c.status === 'active' ? 'ok' : '') + '</span></div>' +
        '<div class="detail-row"><span class="dt">Transfers</span><span class="dd">' + state.share_transfer.filter(function (t) { return D.idx.share.get(t.share_id).circle_id === c.circle_id; }).length + '</span></div>' +
        '</div>') +
      '</div>';

    return html + '</div>';
  }

  /* Members --------------------------------------------------------------- */
  var memberFilter = { q: '', status: 'all' };
  function viewMembers() {
    var mems = membershipsOfCircle();
    var rows = mems.map(function (m) {
      var person = D.idx.person.get(m.person_id);
      var bal = D.memberBalance.get(m.membership_id) || { due: 0, paid: 0, penalties: 0, outstanding: 0 };
      var shares = D.shareByMembership.get(m.membership_id) || [];
      var pot = D.potReceived.get(m.person_id + ':' + m.circle_id) || 0;
      var guarantees = state.guarantee.filter(function (g) { return g.membership_id === m.membership_id; });
      return { m: m, person: person, bal: bal, shares: shares, pot: pot, guarantees: guarantees };
    }).filter(function (r) {
      var q = memberFilter.q.toLowerCase();
      var matchQ = !q || r.person.full_name.toLowerCase().indexOf(q) >= 0 || r.person.phone.indexOf(q) >= 0;
      var matchS = memberFilter.status === 'all' || r.m.status === memberFilter.status;
      return matchQ && matchS;
    }).sort(function (a, b) { return b.bal.outstanding - a.bal.outstanding; });

    var body = '<div class="toolbar-mini" style="margin-bottom:10px">' +
      '<span class="search-box">' + icon('search') + '<input class="input" id="member-search" aria-label="Search members by name or phone" placeholder="Search name or phone" value="' + esc(memberFilter.q) + '"></span>' +
      '<select class="select" id="member-status" aria-label="Filter members by status" style="max-width:160px">' +
      ['all', 'active', 'dropped', 'completed'].map(function (s) { return '<option value="' + s + '"' + (memberFilter.status === s ? ' selected' : '') + '>' + (s === 'all' ? 'All statuses' : s) + '</option>'; }).join('') +
      '</select><span class="chip">' + rows.length + ' shown</span></div>' +
      '<div class="table-wrap"><table class="data-table"><thead><tr><th>Member</th><th>Status</th><th class="num">Shares</th><th class="num">Due</th><th class="num">Paid</th><th class="num">Penalties</th><th class="num">Outstanding</th><th class="num">Pot received</th><th></th></tr></thead><tbody>' +
      (rows.length ? rows.map(function (r) {
        return '<tr><td>' + memberCell(r.person, r.person.phone) + '</td>' +
          '<td>' + badge(r.m.status, r.m.status === 'active' ? 'ok' : r.m.status === 'dropped' ? 'danger' : '') + '</td>' +
          '<td class="num">' + r.shares.length + '</td>' +
          '<td class="num">' + money(r.bal.due) + '</td>' +
          '<td class="num">' + money(r.bal.paid) + '</td>' +
          '<td class="num">' + money(r.bal.penalties) + '</td>' +
          '<td class="num"><b>' + money(r.bal.outstanding) + '</b></td>' +
          '<td class="num">' + (r.pot ? money(r.pot) : '--') + '</td>' +
          '<td class="num"><button class="btn btn-ghost btn-sm" data-action="statement" data-membership="' + r.m.membership_id + '">Open ' + icon('chevron', 'i i-sm') + '</button></td></tr>';
      }).join('') : '<tr><td colspan="9" class="empty">No member matches that filter.</td></tr>') +
      '</tbody></table></div>';

    return panel('All members of ' + esc(circle().name), body, '<span class="chip">' + membershipsOfCircle().length + ' memberships</span>', true);
  }

  /* Rounds & turns -------------------------------------------------------- */
  function viewRounds() {
    var rounds = roundsOfCircle();
    var turns = D.turns.filter(function (t) { return t.circle.circle_id === prefs.circleId; }).sort(function (a, b) { return a.turn.turn_no - b.turn.turn_no; });

    var roundRows = rounds.map(function (r) {
      var contribs = D.contribByRound.get(r.round_id) || [];
      var collected = sum(contribs, function (x) { return D.balances.get(x.contribution_id).paid; });
      var paidCount = contribs.filter(function (x) { return D.balances.get(x.contribution_id).paid > 0; }).length;
      var po = state.payout.filter(function (p) { return p.round_id === r.round_id; })[0];
      var turn = D.idx.turn.get(r.turn_id);
      var holder = D.turns.filter(function (t) { return t.turn.turn_id === turn.turn_id; })[0];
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

    var swapHistory = state.turn_swap.filter(function (s) { return s.circle_id === prefs.circleId; }).map(function (s) {
      var a = D.idx.turn.get(s.turn_a_id), b = D.idx.turn.get(s.turn_b_id);
      return '<div class="detail-row"><span class="dt">' + fmtDate(s.swapped_on) + ' · turns ' + a.turn_no + ' ↔ ' + b.turn_no + '</span><span class="dd">' + esc(s.reason) + '</span></div>';
    }).join('') || '<p class="faint">No swaps yet.</p>';

    return '<div class="stack">' +
      panel('Rounds', '<div class="table-wrap"><table class="data-table"><thead><tr><th>#</th><th>Due</th><th>Recipient (turn)</th><th class="num">Collected</th><th class="num">Paid shares</th><th class="num">Pot</th><th class="num">Pot paid</th><th class="num">Funding</th><th>Status</th></tr></thead><tbody>' + roundRows + '</tbody></table></div>', '', true) +
      '<div class="two-col">' +
      panel('Turn order (live)', turnList, '<button class="btn btn-secondary btn-sm" data-action="swap-open">' + icon('swap', 'i i-sm') + ' Swap</button>') +
      panel('Swap history', '<div class="detail-list">' + swapHistory + '</div>') +
      '</div>' +
      '</div>';
  }

  /* Payments ------------------------------------------------------------- */
  var payFilter = { q: '', method: 'all' };
  function viewPayments() {
    var rows = state.payment.filter(function (p) { return paymentCircle(p) === prefs.circleId; })
      .map(function (p) {
        var c = D.idx.contribution.get(p.contribution_id);
        var b = D.balances.get(p.contribution_id);
        return { p: p, b: b, payer: D.idx.person.get(p.paid_by_person_id) };
      }).filter(function (r) {
        var q = payFilter.q.toLowerCase();
        var matchQ = !q || r.payer.full_name.toLowerCase().indexOf(q) >= 0 || r.p.receipt_no.toLowerCase().indexOf(q) >= 0 || r.b.person.full_name.toLowerCase().indexOf(q) >= 0;
        return matchQ && (payFilter.method === 'all' || r.p.method === payFilter.method);
      }).sort(function (a, b) { return a.p.paid_on < b.p.paid_on ? 1 : -1; });

    var total = sum(rows, function (r) { return r.p.amount; });
    var body = '<div class="toolbar-mini" style="margin-bottom:10px">' +
      '<span class="search-box">' + icon('search') + '<input class="input" id="pay-search" aria-label="Search payments by member or receipt" placeholder="Search member or receipt" value="' + esc(payFilter.q) + '"></span>' +
      '<select class="select" id="pay-method" aria-label="Filter payments by method" style="max-width:170px">' + ['all', 'cash', 'bank_transfer', 'wallet', 'guarantor'].map(function (m) { return '<option value="' + m + '"' + (payFilter.method === m ? ' selected' : '') + '>' + (m === 'all' ? 'All methods' : m.replace('_', ' ')) + '</option>'; }).join('') + '</select>' +
      '<span class="chip">' + rows.length + ' payments · ' + money(total) + '</span></div>' +
      '<div class="table-wrap"><table class="data-table"><thead><tr><th>Receipt</th><th>Paid by</th><th>For</th><th>Round</th><th class="num">Amount</th><th>Date</th><th>Method</th><th>State</th></tr></thead><tbody>' +
      (rows.length ? rows.map(function (r) {
        return '<tr><td class="mono">' + esc(r.p.receipt_no) + '</td>' +
          '<td>' + memberCell(r.payer, r.p.method === 'guarantor' ? 'guarantor payment' : '') + '</td>' +
          '<td>' + esc(r.b.person.full_name) + '<br><span class="faint" style="font-size:11px">share ' + r.b.share.share_no + '</span></td>' +
          '<td>' + r.b.round.round_no + '</td>' +
          '<td class="num"><b>' + money(r.p.amount) + '</b></td>' +
          '<td>' + fmtDate(r.p.paid_on) + '</td>' +
          '<td>' + badge(r.p.method.replace('_', ' '), r.p.method === 'guarantor' ? 'gold' : '') + '</td>' +
          '<td>' + (r.p.paid_on > r.b.dueDate ? badge('late', 'danger') : badge('on time', 'ok')) + '</td></tr>';
      }).join('') : '<tr><td colspan="8" class="empty">No payments match.</td></tr>') +
      '</tbody></table></div>';

    return panel('Payment ledger', body, '<button class="btn btn-primary btn-sm" data-action="payment-open">' + icon('plus', 'i i-sm') + ' Record payment</button>', true);
  }

  /* Penalties ------------------------------------------------------------- */
  function viewPenalties() {
    var rows = state.penalty.filter(function (p) {
      var c = D.idx.contribution.get(p.contribution_id);
      return c && D.idx.round.get(c.round_id).circle_id === prefs.circleId;
    }).sort(function (a, b) { return b.penalty_id - a.penalty_id; });

    var posted = sum(rows.filter(function (r) { return !r.waived; }), function (r) { return r.amount; });
    var waived = sum(rows.filter(function (r) { return r.waived; }), function (r) { return r.amount; });

    var body = '<div class="kpi-grid" style="margin-bottom:14px">' +
      kpi('Posted', money(posted), rows.filter(function (r) { return !r.waived; }).length + ' penalties') +
      kpi('Waived', money(waived), rows.filter(function (r) { return r.waived; }).length + ' penalty') +
      kpi('Rule', '10 EGP/day', 'cap 300 · per contribution') +
      '</div>' +
      '<div class="table-wrap"><table class="data-table"><thead><tr><th>#</th><th>Member</th><th>Round</th><th class="num">Amount</th><th>Reason</th><th>Imposed</th><th>State</th><th></th></tr></thead><tbody>' +
      rows.map(function (p) {
        var b = D.balances.get(p.contribution_id);
        return '<tr><td>' + p.penalty_id + '</td><td>' + memberCell(b.person) + '</td><td>' + b.round.round_no + '</td>' +
          '<td class="num"><b>' + money(p.amount) + '</b></td><td>' + esc(p.reason) + '</td><td>' + fmtDate(p.imposed_on) + '</td>' +
          '<td>' + (p.waived ? badge('waived', 'gold') : badge('posted', 'danger')) + (p.waived && p.waived_reason ? '<br><span class="faint" style="font-size:11px">' + esc(p.waived_reason) + '</span>' : '') + '</td>' +
          '<td class="num">' + (!p.waived ? '<button class="btn btn-ghost btn-sm" data-action="waive-open" data-penalty="' + p.penalty_id + '">Waive</button>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    return panel('Penalty ledger', body, '', true);
  }

  /* Guarantees ------------------------------------------------------------ */
  function viewGuarantees() {
    var rows = state.guarantee.filter(function (g) {
      var m = D.idx.membership.get(g.membership_id);
      return m.circle_id === prefs.circleId;
    });
    var cards = rows.map(function (g) {
      var guarantor = D.idx.person.get(g.guarantor_person_id);
      var mem = D.idx.membership.get(g.membership_id);
      var member = D.idx.person.get(mem.person_id);
      var exp = D.guaranteeExposure.get(g.guarantee_id) || { memberOutstanding: 0, covered: 0 };
      var pct = exp.memberOutstanding + exp.covered > 0 ? Math.round(exp.covered / (exp.covered + exp.memberOutstanding) * 100) : 100;
      return '<div class="panel"><div class="panel-head"><h3>' + esc(guarantor.full_name) + ' → ' + esc(member.full_name) + '</h3>' +
        badge(g.status, g.status === 'active' ? 'ok' : g.status === 'called' ? 'danger' : '') + '</div>' +
        '<div class="panel-body"><div class="detail-list">' +
        '<div class="detail-row"><span class="dt">Guaranteed membership</span><span class="dd">#' + g.membership_id + ' · ' + esc(member.full_name) + '</span></div>' +
        '<div class="detail-row"><span class="dt">Period</span><span class="dd">' + fmtDate(g.started_on) + ' → ' + (g.ended_on ? fmtDate(g.ended_on) : 'open') + '</span></div>' +
        '<div class="detail-row"><span class="dt">Member still owes</span><span class="dd">' + money(exp.memberOutstanding) + '</span></div>' +
        '<div class="detail-row"><span class="dt">Guarantor already paid</span><span class="dd">' + money(exp.covered) + '</span></div>' +
        '</div><div class="progress mt-2"><i style="width:' + pct + '%"></i></div>' +
        '<p class="faint" style="font-size:11.5px;margin-top:6px">' + pct + '% of this guarantee\'s exposure is already covered.</p></div></div>';
    }).join('');
    return '<div class="grid grid-2">' + (cards || emptyState('No guarantees in this circle', '')) + '</div>';
  }

  /* Statements ------------------------------------------------------------ */
  function viewStatements() {
    var mems = membershipsOfCircle();
    if (!mems.some(function (m) { return m.membership_id === +prefs.statementMembership; })) {
      prefs.statementMembership = mems[0] ? mems[0].membership_id : null;
    }
    var mem = D.idx.membership.get(+prefs.statementMembership);
    if (!mem) return emptyState('No members', '');
    var person = D.idx.person.get(mem.person_id);
    var rows = (D.contribByMembership.get(mem.membership_id) || []).map(function (c) { return D.balances.get(c.contribution_id); })
      .sort(function (a, b) { return a.round.round_no - b.round.round_no; });
    var bal = D.memberBalance.get(mem.membership_id) || { due: 0, paid: 0, penalties: 0, outstanding: 0 };
    var pot = D.potReceived.get(mem.person_id + ':' + mem.circle_id) || 0;
    var running = 0;

    var head = '<div class="statement-head">' + avatar(person, 'is-gold') +
      '<div><h3>' + esc(person.full_name) + '</h3><p>' + esc(circle().name) + ' · membership #' + mem.membership_id + ' · ' + mem.status + ' · ' + esc(person.phone) + '</p></div>' +
      '<div class="statement-total"><b>' + money(bal.outstanding) + '</b><span>Outstanding</span></div></div>' +
      '<div class="kpi-grid mt-3">' +
      kpi('Total due', money(bal.due)) + kpi('Paid', money(bal.paid)) + kpi('Penalties', money(bal.penalties)) +
      kpi('Pot received', pot ? money(pot) : '--') +
      '</div>';

    var table = '<div class="table-wrap mt-2"><table class="data-table"><thead><tr><th>Round</th><th>Due date</th><th class="num">Due</th><th class="num">Paid</th><th class="num">Penalty</th><th class="num">Balance</th><th class="num">Running</th><th>Payments</th><th>State</th></tr></thead><tbody>' +
      rows.map(function (b) {
        running += b.balance;
        return '<tr><td>' + b.round.round_no + '</td><td>' + fmtDate(b.dueDate) + '</td>' +
          '<td class="num">' + money(b.due) + '</td><td class="num">' + money(b.paid) + '</td>' +
          '<td class="num">' + money(b.penalties) + '</td><td class="num"><b>' + money(b.balance) + '</b></td>' +
          '<td class="num">' + money(running) + '</td>' +
          '<td style="font-size:11.5px">' + (b.payments.length ? b.payments.map(function (p) { return fmtDate(p.paid_on) + ' · ' + money(p.amount); }).join('<br>') : '<span class="faint">--</span>') + '</td>' +
          '<td>' + stateBadge(b.state) + '</td></tr>';
      }).join('') + '</tbody></table></div>';

    var select = '<select class="select" id="statement-member" aria-label="Choose a member for the statement" style="max-width:280px">' + mems.map(function (m) {
      var p = D.idx.person.get(m.person_id);
      return '<option value="' + m.membership_id + '"' + (m.membership_id === mem.membership_id ? ' selected' : '') + '>' + esc(p.full_name) + '</option>';
    }).join('') + '</select>';

    return panel('Statement', head + table, select + '<button class="btn btn-secondary btn-sm" data-action="print">' + icon('print', 'i i-sm') + ' Print</button>', false);
  }

  /* Proofs: the four required queries, in the browser --------------------- */
  function viewProofs() {
    // Q1: pot received but not fully paid
    var q1 = [];
    membershipsOfCircle().forEach(function (m) {
      var pot = D.potReceived.get(m.person_id + ':' + m.circle_id) || 0;
      var bal = D.memberBalance.get(m.membership_id) || { outstanding: 0 };
      if (pot > 0 && bal.outstanding > 0) {
        q1.push({ person: D.idx.person.get(m.person_id), pot: pot, out: bal.outstanding });
      }
    });
    q1.sort(function (a, b) { return b.out - a.out; });
    var q1Table = miniTable(['Member', 'Pot received', 'Still owed', 'Net position'], q1.map(function (r) {
      return [esc(r.person.full_name), money(r.pot), money(r.out), money(r.pot - r.out)];
    }), 'Nobody who received the pot still owes money.');

    // Q2: total owed by member
    var q2 = membershipsOfCircle().map(function (m) {
      var b = D.memberBalance.get(m.membership_id) || { due: 0, paid: 0, penalties: 0, outstanding: 0 };
      return { m: m, person: D.idx.person.get(m.person_id), b: b };
    }).sort(function (a, b) { return b.b.outstanding - a.b.outstanding; });
    var q2Table = miniTable(['Member', 'Status', 'Due', 'Paid', 'Penalties', 'Owed'], q2.map(function (r) {
      return [esc(r.person.full_name), r.m.status, money(r.b.due), money(r.b.paid), money(r.b.penalties), '<b>' + money(r.b.outstanding) + '</b>'];
    }));

    // Q3: turn order
    var turns = D.turns.filter(function (t) { return t.circle.circle_id === prefs.circleId; }).sort(function (a, b) { return a.turn.turn_no - b.turn.turn_no; });
    var q3Table = miniTable(['Turn', 'Share', 'Current holder', 'Agreed holder', 'Swaps'], turns.map(function (t) {
      return [String(t.turn.turn_no), String(t.share.share_no), esc(t.person.full_name), esc(t.originalPerson ? t.originalPerson.full_name : t.person.full_name), String(t.swaps.length)];
    }));

    // Q4: late payments per member
    var groups = new Map();
    Array.from(D.balances.values()).filter(function (b) { return b.circle.circle_id === prefs.circleId; }).forEach(function (b) {
      if (b.state === 'paid_on_time' || b.state === 'pending') return;
      var k = b.membership.membership_id;
      var g = groups.get(k) || { person: b.person, paidLate: 0, overdue: 0, worst: 0, amount: 0 };
      if (b.state === 'paid_late') g.paidLate++;
      else g.overdue++;
      g.worst = Math.max(g.worst, b.daysLate);
      g.amount += b.balance;
      groups.set(k, g);
    });
    var q4 = Array.from(groups.values()).sort(function (a, b) { return b.overdue - a.overdue || b.paidLate - a.paidLate; });
    var q4Table = miniTable(['Member', 'Late but paid', 'Overdue now', 'Worst days', 'Amount involved'], q4.map(function (g) {
      return [esc(g.person.full_name), String(g.paidLate), String(g.overdue), String(g.worst), money(g.amount)];
    }), 'No late payments.');

    return '<div class="stack">' +
      '<p class="muted" style="font-size:13.5px">These four panels run the same logic as <span class="mono">sql/04_queries.sql</span> on the exported rows. The numbers match the saved SQL output for the reporting date <b>' + fmtDate(prefs.asOf) + '</b>.</p>' +
      panel('Q1 · Received the pot but not fully paid', q1Table) +
      panel('Q2 · Total owed by each member in the circle', q2Table, '', true) +
      panel('Q3 · Turn order after all swaps', q3Table, '', true) +
      panel('Q4 · Late payments per member', q4Table, '', true) +
      '</div>';
  }
  function miniTable(headers, rows, emptyText) {
    if (!rows.length) return emptyState(emptyText || 'No rows', '');
    return '<div class="table-wrap"><table class="data-table"><thead><tr>' + headers.map(function (h) { return '<th>' + h + '</th>'; }).join('') +
      '</tr></thead><tbody>' + rows.map(function (r) {
        return '<tr>' + r.map(function (v, i) { return '<td' + (i > 0 ? ' class="num"' : '') + '>' + v + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  /* Account --------------------------------------------------------------- */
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

    return '<div class="stack">' +
      '<div class="settings-grid">' +
        '<div class="setting-card"><h3>' + icon('users', 'i i-sm') + ' Profile</h3>' +
          '<form id="profile-form" class="stack" style="gap:8px">' +
          '<div class="field"><label for="pf-name">Display name</label><input class="input" id="pf-name" name="name" value="' + esc(profile.name) + '" required></div>' +
          '<div class="field"><label for="pf-role">Role</label><input class="input" id="pf-role" name="role" value="' + esc(profile.role) + '"></div>' +
          '<div class="field"><label for="pf-phone">Phone</label><input class="input" id="pf-phone" name="phone" value="' + esc(profile.phone) + '"></div>' +
          '<button class="btn btn-secondary btn-sm" type="submit">Save profile</button></form></div>' +

        '<div class="setting-card"><h3>' + icon('spark', 'i i-sm') + ' Appearance</h3>' +
          '<div class="field"><label>Theme</label>' + seg('theme', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']], theme) + '</div>' +
          '<div class="field"><label>Accent</label><div class="swatch-row">' +
          Object.keys(ACCENTS).map(function (a) {
            return '<button type="button" class="swatch" data-setting="accent" data-value="' + a + '" aria-pressed="' + (prefs.accent === a) + '" style="background:' + ACCENTS[a].light[0] + '" title="' + a + '"></button>';
          }).join('') + '</div></div>' +
          '<div class="field"><label>Density</label>' + seg('density', [['comfortable', 'Comfortable'], ['compact', 'Compact']], prefs.density) + '</div>' +
          '<div class="field"><label>Motion</label>' + seg('motion', [['off', 'Off (instant)'], ['on', 'On']], prefs.motion) + '</div>' +
        '</div>' +

        '<div class="setting-card"><h3>' + icon('settings', 'i i-sm') + ' Behaviour</h3>' +
          sw('compactMoney', 'Compact money labels', prefs.compactMoney) +
          sw('overdueHighlight', 'Highlight overdue rows', prefs.overdueHighlight) +
          sw('confirmActions', 'Confirm destructive actions', prefs.confirmActions) +
          '<div class="field"><label for="as-of">Reporting date (as-of)</label><input class="input" type="date" id="as-of" data-setting="asOf" value="' + esc(prefs.asOf) + '">' +
          '<span class="hint">Changes which contributions count as overdue in proofs and statements.</span></div>' +
        '</div>' +

        '<div class="setting-card"><h3>' + icon('book', 'i i-sm') + ' Data</h3>' +
          '<p>Your edits live only in this browser (localStorage). Nothing is uploaded.</p>' +
          '<div class="flex gap-1 wrap">' +
          '<button class="btn btn-secondary btn-sm" data-action="export">' + icon('download', 'i i-sm') + ' Export JSON</button>' +
          '<button class="btn btn-secondary btn-sm" data-action="import">' + icon('upload', 'i i-sm') + ' Import</button>' +
          '<button class="btn btn-danger btn-sm" data-action="reset-app">' + icon('trash', 'i i-sm') + ' Reset</button></div>' +
          '<input type="file" id="import-file" accept="application/json" class="visually-hidden" aria-label="Import a JSON backup">' +
        '</div>' +

        '<div class="setting-card"><h3>' + icon('clock', 'i i-sm') + ' Session</h3>' +
          '<div class="detail-list">' +
          '<div class="detail-row"><span class="dt">Circle</span><span class="dd">' + esc(circle().name) + '</span></div>' +
          '<div class="detail-row"><span class="dt">Saved rows</span><span class="dd">' + TABLES.reduce(function (n, t) { return n + state[t].length; }, 0) + '</span></div>' +
          '<div class="detail-row"><span class="dt">Storage</span><span class="dd">localStorage</span></div>' +
          '<div class="detail-row"><span class="dt">Theme</span><span class="dd">' + theme + '</span></div>' +
          '</div></div>' +

        '<div class="setting-card"><h3>' + icon('check', 'i i-sm') + ' Shortcuts</h3>' +
          '<div class="detail-list">' +
          '<div class="detail-row"><span class="dt">Switch theme</span><span class="dd"><span class="mono">T</span></span></div>' +
          '<div class="detail-row"><span class="dt">Close dialog</span><span class="dd"><span class="mono">Esc</span></span></div>' +
          '<div class="detail-row"><span class="dt">Open payment form</span><span class="dd"><span class="mono">P</span></span></div>' +
          '<div class="detail-row"><span class="dt">Open swap form</span><span class="dd"><span class="mono">S</span></span></div>' +
          '</div></div>' +
      '</div></div>';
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
    var methodOptions = ['cash', 'bank_transfer', 'wallet', 'guarantor'].map(function (m) { return '<option value="' + m + '">' + m.replace('_', ' ') + '</option>'; }).join('');
    var personOptions = state.person.map(function (p) { return '<option value="' + p.person_id + '">' + esc(p.full_name) + '</option>'; }).join('');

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
    var turns = D.turns.filter(function (t) { return t.circle.circle_id === prefs.circleId; }).sort(function (a, b) { return a.turn.turn_no - b.turn.turn_no; });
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
        p.waived = 1;
        p.waived_reason = fd.get('reason');
        audit('waive_penalty', 'penalty', p.penalty_id, 'Waived: ' + p.waived_reason);
        persist(); recompute(); renderApp();
        toast('Penalty waived', money(p.amount) + ' removed from the balance.');
      }
    });
  }

  /* ---------- mutations ---------- */
  function audit(action, entity, entityId, details) {
    state.audit_event.push({
      event_id: nextId('audit_event'),
      happened_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
      actor_person_id: circle().organizer_id,
      action: action, entity: entity, entity_id: entityId, details: details
    });
  }

  function recordPayment(p) {
    if (!p.contribution_id || !(p.amount > 0) || !p.paid_on) {
      toast('Check the form', 'Choose an obligation, a positive amount and a date.', 'danger');
      return false;
    }
    var id = nextId('payment');
    state.payment.push({
      payment_id: id, contribution_id: p.contribution_id, amount: p.amount, paid_on: p.paid_on,
      method: p.method, paid_by_person_id: p.paid_by_person_id, guarantee_id: null,
      receipt_no: 'WEB-' + String(id).padStart(4, '0'), note: 'Recorded in the web demo'
    });
    // mirror the database trigger
    var c = D.idx.contribution.get(p.contribution_id);
    var r = D.idx.round.get(c.round_id);
    var ci = D.idx.circle.get(r.circle_id);
    var hasPenalty = state.penalty.some(function (x) { return x.contribution_id === p.contribution_id; });
    if (!hasPenalty && p.paid_on > r.due_date) {
      var days = dayDiff(r.due_date, p.paid_on);
      var amount = Math.min(300, days * ci.penalty_per_late_day);
      if (amount > 0) {
        state.penalty.push({
          penalty_id: nextId('penalty'), contribution_id: p.contribution_id, amount: amount,
          reason: 'Late payment (' + days + ' days)', imposed_on: p.paid_on, waived: 0, waived_reason: null
        });
        toast('Late payment', 'A ' + money(amount) + ' penalty was posted automatically.', 'danger');
      }
    }
    audit('web_payment', 'payment', id, 'Recorded ' + money(p.amount) + ' for contribution ' + p.contribution_id);
    persist(); recompute(); renderApp();
    toast('Payment recorded', money(p.amount) + ' · receipt WEB-' + String(id).padStart(4, '0'));
    return true;
  }

  function applySwap(a, b, date, reason) {
    if (!a || !b || a === b) { toast('Choose two different turns', '', 'danger'); return false; }
    var ta = D.idx.turn.get(a), tb = D.idx.turn.get(b);
    if (ta.circle_id !== tb.circle_id) { toast('Turns must be in one circle', '', 'danger'); return false; }
    var tmp = ta.current_share_id;
    ta.current_share_id = tb.current_share_id;
    tb.current_share_id = tmp;
    state.turn_swap.push({
      swap_id: nextId('turn_swap'), circle_id: ta.circle_id, turn_a_id: a, turn_b_id: b,
      swapped_on: date, reason: reason, agreed_by_id: circle().organizer_id
    });
    audit('web_swap', 'turn_swap', nextId('turn_swap') - 1, 'Turns ' + ta.turn_no + ' and ' + tb.turn_no + ' swapped.');
    persist(); recompute(); renderApp();
    toast('Turns swapped', 'Turn ' + ta.turn_no + ' ↔ ' + tb.turn_no + '.');
    return true;
  }

  /* ---------- render shell ---------- */
  function renderTabs() {
    var nav = document.getElementById('app-tabs');
    if (!nav) return;
    var counts = {
      members: membershipsOfCircle().length,
      rounds: roundsOfCircle().length,
      payments: state.payment.filter(function (p) { return paymentCircle(p) === prefs.circleId; }).length,
      penalties: state.penalty.filter(function (p) { var c = D.idx.contribution.get(p.contribution_id); return c && D.idx.round.get(c.round_id).circle_id === prefs.circleId && !p.waived; }).length,
      guarantees: state.guarantee.filter(function (g) { return D.idx.membership.get(g.membership_id).circle_id === prefs.circleId; }).length
    };
    nav.innerHTML = Object.keys(VIEWS).map(function (key) {
      var v = VIEWS[key];
      return '<button class="app-tab" role="tab" data-tab="' + key + '" aria-selected="' + (prefs.view === key) + '">' +
        icon(v.icon) + '<span>' + v.title + '</span>' + (counts[key] != null ? '<span class="tab-count">' + counts[key] + '</span>' : '') + '</button>';
    }).join('');
  }

  function toolbarFor(view) {
    var map = {
      dashboard: '<button class="btn btn-secondary btn-sm" data-action="swap-open">' + icon('swap', 'i i-sm') + ' Swap turns</button><button class="btn btn-primary btn-sm" data-action="payment-open">' + icon('plus', 'i i-sm') + ' Record payment</button>',
      members: '<button class="btn btn-primary btn-sm" data-action="payment-open">' + icon('plus', 'i i-sm') + ' Record payment</button>',
      rounds: '<button class="btn btn-secondary btn-sm" data-action="swap-open">' + icon('swap', 'i i-sm') + ' Swap turns</button>',
      payments: '<button class="btn btn-primary btn-sm" data-action="payment-open">' + icon('plus', 'i i-sm') + ' Record payment</button>',
      statements: '<button class="btn btn-secondary btn-sm" data-action="print">' + icon('print', 'i i-sm') + ' Print statement</button>',
      proofs: '<span class="chip chip-accent">mirrors SQL Q1-Q4</span>',
      account: '<button class="btn btn-secondary btn-sm" data-action="export">' + icon('download', 'i i-sm') + ' Backup</button>'
    };
    return map[view] || '';
  }

  function renderApp() {
    var view = VIEWS[prefs.view] ? prefs.view : 'dashboard';
    prefs.view = view;
    if (!D.idx.circle.get(prefs.circleId)) prefs.circleId = state.circle[0].circle_id;

    var cs = document.getElementById('circle-select');
    if (cs) {
      cs.innerHTML = state.circle.map(function (c) { return '<option value="' + c.circle_id + '"' + (c.circle_id === prefs.circleId ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('');
    }
    renderTabs();
    var title = document.getElementById('view-title');
    if (title) title.textContent = VIEWS[view].title;
    var actions = document.getElementById('toolbar-actions');
    if (actions) actions.innerHTML = toolbarFor(view);
    var root = document.getElementById('view-root');
    if (root) root.innerHTML = VIEWS[view].render();
    persistPrefs();
  }

  /* ---------- events ---------- */
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-action]');
    if (el) {
      var action = el.dataset.action;
      if (action === 'payment-open') paymentModal();
      if (action === 'swap-open') swapModal();
      if (action === 'waive-open') waiveModal(+el.dataset.penalty);
      if (action === 'statement') {
        prefs.statementMembership = +el.dataset.membership;
        prefs.view = 'statements';
        renderApp();
        document.getElementById('view-root').scrollIntoView({ block: 'start' });
      }
      if (action === 'print') window.print();
      if (action === 'export') exportData();
      if (action === 'import') document.getElementById('import-file').click();
      if (action === 'reset-app') resetApp();
      if (action === 'modal-close') closeModal();
      return;
    }
    var tab = e.target.closest('[data-tab]');
    if (tab) { prefs.view = tab.dataset.tab; renderApp(); return; }
    var setBtn = e.target.closest('[data-setting][data-value]');
    if (setBtn) {
      var name = setBtn.dataset.setting, value = setBtn.dataset.value;
      if (name === 'theme' && window.Gam3eyaTheme) window.Gam3eyaTheme.set(value, false);
      else prefs[name] = value;
      persistPrefs(); applyPrefs(); renderApp();
      return;
    }
    var backdrop = e.target.closest('[data-modal-backdrop]');
    if (backdrop && e.target === backdrop) closeModal();
  });

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.id === 'circle-select') { prefs.circleId = +t.value; renderApp(); }
    if (t.id === 'member-status') { memberFilter.status = t.value; renderApp(); }
    if (t.id === 'pay-method') { payFilter.method = t.value; renderApp(); }
    if (t.id === 'statement-member') { prefs.statementMembership = +t.value; renderApp(); }
    if (t.id === 'import-file' && t.files[0]) importData(t.files[0]);
    if (t.matches('[data-setting][type="checkbox"]')) {
      prefs[t.dataset.setting] = t.checked;
      persistPrefs(); applyPrefs(); renderApp();
    }
    if (t.id === 'as-of') { prefs.asOf = t.value || DATA.as_of; persistPrefs(); recompute(); renderApp(); }
  });

  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id === 'member-search') { memberFilter.q = t.value; var pos = t.selectionStart; renderApp(); var n = document.getElementById('member-search'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }
    if (t.id === 'pay-search') { payFilter.q = t.value; var pos2 = t.selectionStart; renderApp(); var n2 = document.getElementById('pay-search'); if (n2) { n2.focus(); n2.setSelectionRange(pos2, pos2); } }
  });

  document.addEventListener('submit', function (e) {
    if (e.target.id !== 'profile-form') return;
    e.preventDefault();
    var fd = new FormData(e.target);
    prefs.profile = { name: fd.get('name'), role: fd.get('role'), phone: fd.get('phone') };
    persistPrefs(); renderApp();
    toast('Profile saved', 'Kept in this browser only.');
  });

  document.addEventListener('keydown', function (e) {
    var tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Escape') closeModal();
    if (e.key === 'p' || e.key === 'P') paymentModal();
    if (e.key === 's' || e.key === 'S') swapModal();
  });

  /* ---------- import / export / reset ---------- */
  function exportData() {
    var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'gam3eya-ledger-' + todayIso() + '.json';
    a.click();
    URL.revokeObjectURL(a.href);
    toast('Backup exported', 'The JSON contains every edited row.');
  }
  function importData(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(reader.result);
        TABLES.forEach(function (t) {
          if (!Array.isArray(parsed[t])) throw new Error('missing table ' + t);
        });
        state = parsed;
        persist(); recompute(); renderApp();
        toast('Backup imported', 'All tables were replaced.');
      } catch (err) {
        toast('Import failed', String(err.message || err), 'danger');
      }
    };
    reader.readAsText(file);
  }
  function resetApp() {
    if (prefs.confirmActions && !window.confirm('Reset every local edit and reload the seeded demo data?')) return;
    try { localStorage.removeItem(APP_KEY); } catch (e) { /* ignore */ }
    state = clone(DATA);
    persist(); recompute(); renderApp();
    toast('Demo data restored', 'All local edits were discarded.');
  }

  /* ---------- boot ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    recompute();
    applyPrefs();
    renderApp();
    persistPrefs();
    document.addEventListener('themechange', function () { applyPrefs(); renderApp(); });
    if (window.Gam3eyaTheme) window.Gam3eyaTheme.set(window.Gam3eyaTheme.get(), false);
  });
})();
