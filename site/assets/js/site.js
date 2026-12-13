/* SPDX-License-Identifier: AGPL-3.0-only */
/* Site shell: theme, mobile menu, reading progress, copy buttons, toasts. */
(function () {
  'use strict';

  var root = document.documentElement;
  var THEME_KEY = 'gam3eya.theme';

  /* ---------- theme ---------- */
  function effectiveTheme() {
    var t = root.dataset.theme || 'auto';
    if (t === 'auto') {
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return t;
  }

  function setTheme(theme, announce) {
    root.dataset.theme = theme;
    try { localStorage.setItem(THEME_KEY, theme); } catch (e) { /* ignore */ }
    var btn = document.getElementById('theme-toggle');
    if (btn) {
      var eff = effectiveTheme();
      btn.setAttribute('aria-label', 'Switch to ' + (eff === 'dark' ? 'light' : 'dark') + ' theme');
      btn.setAttribute('title', 'Switch to ' + (eff === 'dark' ? 'light' : 'dark') + ' theme (T)');
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', effectiveTheme() === 'dark' ? '#0a0e13' : '#0e7c6b');
    if (announce) {
      toast('Theme: ' + theme, theme === 'auto' ? 'Following your system setting.' : 'Saved on this device.', 'ok');
    }
    document.dispatchEvent(new CustomEvent('themechange', { detail: { theme: theme } }));
  }

  function toggleTheme() {
    setTheme(effectiveTheme() === 'dark' ? 'light' : 'dark', false);
  }

  /* ---------- toast ---------- */
  var toastTimers = [];
  function toast(title, message, kind) {
    var stack = document.getElementById('toast-stack');
    if (!stack) return;
    var el = document.createElement('div');
    el.className = 'toast' + (kind === 'danger' ? ' is-danger' : '');
    el.innerHTML =
      '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>' +
      '<div><b></b><span></span></div>';
    el.querySelector('b').textContent = title;
    el.querySelector('span').textContent = message || '';
    stack.appendChild(el);
    var timer = setTimeout(function () { el.remove(); }, 3800);
    toastTimers.push(timer);
  }
  window.toast = toast;

  /* Public theme API for the demo app (Account settings). */
  window.Gam3eyaTheme = {
    set: setTheme,
    toggle: toggleTheme,
    effective: effectiveTheme,
    get: function () { return root.dataset.theme || 'auto'; }
  };

  /* ---------- mobile menu ---------- */
  function initMenu() {
    var header = document.getElementById('site-header');
    var btn = document.getElementById('menu-toggle');
    var nav = document.getElementById('site-nav');
    if (!header || !btn || !nav) return;

    function close() {
      header.classList.remove('is-open');
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-label', 'Open menu');
    }
    btn.addEventListener('click', function () {
      var open = header.classList.toggle('is-open');
      btn.setAttribute('aria-expanded', String(open));
      btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    document.addEventListener('click', function (e) {
      if (header.classList.contains('is-open') && !header.contains(e.target)) close();
    });
  }

  /* ---------- reading progress ---------- */
  function initProgress() {
    var bar = document.getElementById('read-progress');
    if (!bar) return;
    var ticking = false;
    function update() {
      var h = document.documentElement.scrollHeight - window.innerHeight;
      var pct = h > 0 ? Math.min(100, (window.scrollY / h) * 100) : 0;
      bar.style.width = pct.toFixed(2) + '%';
      ticking = false;
    }
    function onScroll() {
      if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    update();
  }

  /* ---------- copy buttons on code blocks ---------- */
  function initCopy() {
    document.querySelectorAll('.prose pre').forEach(function (pre) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'copy-btn';
      btn.textContent = 'Copy';
      btn.setAttribute('aria-label', 'Copy code');
      btn.addEventListener('click', function () {
        var code = pre.querySelector('code');
        var text = code ? code.innerText : pre.innerText;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () {
            btn.textContent = 'Copied';
            setTimeout(function () { btn.textContent = 'Copy'; }, 1600);
          });
        }
      });
      pre.appendChild(btn);
    });
  }

  /* ---------- keyboard shortcuts ---------- */
  function initKeys() {
    document.addEventListener('keydown', function (e) {
      var tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 't' || e.key === 'T') toggleTheme();
    });
  }

  /* ---------- boot ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    setTheme(root.dataset.theme || 'auto', false);
    var btn = document.getElementById('theme-toggle');
    if (btn) btn.addEventListener('click', toggleTheme);
    initMenu();
    initProgress();
    initCopy();
    initKeys();

    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', function () {
        if ((root.dataset.theme || 'auto') === 'auto') setTheme('auto', false);
      });
    }
  });
})();
