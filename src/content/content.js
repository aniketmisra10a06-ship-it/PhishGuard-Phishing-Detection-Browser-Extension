// PhishGuard content script. Runs in an isolated world in the top frame of every page.
//
// It is deliberately "dumb": it only *collects facts* about the page (forms, links, frames...)
// and sends them to the background script, which runs all detection logic. That keeps one
// copy of the logic and means this file needs no ES-module imports (content scripts can't use them).
//
// Page-controlled strings are only ever inserted with textContent – never innerHTML.

(() => {
  'use strict';
  if (window.top !== window) return;
  const api = globalThis.browser ?? globalThis.chrome;

  const MAX_LINKS = 300;
  const MAX_TEXT = 4000;
  const MAX_SENDS = 3;
  let sends = 0;
  let lastPasswordCount = -1;
  let bannerShown = false;

  function isHidden(el) {
    const r = el.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1) return true;
    const cs = getComputedStyle(el);
    return cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0';
  }

  function scriptStats() {
    const stats = { eval: 0, atob: 0, unescape: 0, fromCharCode: 0 };
    let budget = 200000; // chars of inline script to scan
    for (const s of document.scripts) {
      if (s.src || budget <= 0) continue;
      const code = s.textContent.slice(0, budget);
      budget -= code.length;
      stats.eval += (code.match(/\beval\s*\(/g) || []).length;
      stats.atob += (code.match(/\batob\s*\(/g) || []).length;
      stats.unescape += (code.match(/\bunescape\s*\(/g) || []).length;
      stats.fromCharCode += (code.match(/fromCharCode/g) || []).length;
    }
    return stats;
  }

  function collect() {
    const passwordFields = document.querySelectorAll('input[type="password"]');
    const cardSelector = 'input[autocomplete="cc-number"], input[name*="card" i][type="text"], input[name*="cardnumber" i], input[name*="cc-num" i]';

    const forms = [...document.forms].slice(0, 20).map((f) => ({
      action: f.action || location.href, // DOM resolves relative actions to absolute URLs
      method: (f.method || 'get').toLowerCase(),
      hasPassword: !!f.querySelector('input[type="password"]'),
      hasCard: !!f.querySelector(cardSelector),
    }));
    // Password fields outside any <form> (SPA-style logins) post via JS; record them too.
    if (passwordFields.length && ![...passwordFields].every((p) => p.form)) {
      forms.push({ action: 'javascript:', method: 'post', hasPassword: true, hasCard: false });
    }

    const anchors = [...document.querySelectorAll('a[href]')];
    const links = anchors.slice(0, MAX_LINKS).map((a) => ({ text: (a.textContent || '').trim().slice(0, 120), href: a.href }));
    const emptyLinkCount = anchors.filter((a) => /^(#|javascript:)/i.test(a.getAttribute('href') || '')).length;

    const metaRefreshEl = document.querySelector('meta[http-equiv="refresh" i]');
    let metaRefresh = null;
    if (metaRefreshEl) {
      const m = (metaRefreshEl.content || '').match(/^\s*(\d+)\s*;\s*url\s*=\s*['"]?([^'"]+)/i);
      if (m) metaRefresh = { delay: Number(m[1]), url: m[2] };
    }

    return {
      url: location.href,
      title: document.title.slice(0, 200),
      headings: [...document.querySelectorAll('h1, h2')].slice(0, 6).map((h) => (h.textContent || '').trim().slice(0, 150)),
      forms,
      passwordFieldCount: passwordFields.length,
      iframes: [...document.querySelectorAll('iframe[src]')].slice(0, 20).map((f) => ({ src: f.src, hidden: isHidden(f) })),
      links,
      linkCount: anchors.length,
      emptyLinkCount,
      metaRefresh,
      contextMenuBlocked: typeof document.oncontextmenu === 'function' || document.body?.getAttribute('oncontextmenu')?.includes('false') === true,
      scriptStats: scriptStats(),
      textSample: (document.body?.innerText || '').toLowerCase().slice(0, MAX_TEXT),
    };
  }

  // ---- warning banner (Shadow DOM so page CSS can't hide or restyle it) -----------
  function showBanner(result) {
    if (bannerShown || !result?.showBanner || result.verdict !== 'suspicious') return;
    bannerShown = true;
    const host = document.createElement('div');
    host.style.cssText = 'all:initial;position:fixed;top:0;left:0;right:0;z-index:2147483647;';
    const root = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = `
      .bar{font:14px/1.4 system-ui,sans-serif;background:#fff8e1;color:#4e342e;border-bottom:3px solid #f9a825;padding:10px 16px;display:flex;gap:12px;align-items:flex-start;box-shadow:0 2px 8px rgba(0,0,0,.25)}
      .icon{font-size:20px}.body{flex:1}.title{font-weight:700}ul{margin:4px 0 0;padding-left:18px}
      button{font:inherit;cursor:pointer;border:1px solid #8d6e63;background:#fff;color:#4e342e;border-radius:6px;padding:4px 10px}
      button.leave{background:#d32f2f;border-color:#d32f2f;color:#fff}`;
    const bar = document.createElement('div');
    bar.className = 'bar';
    bar.setAttribute('role', 'alert');

    const icon = document.createElement('div');
    icon.className = 'icon';
    icon.textContent = '⚠️';
    const body = document.createElement('div');
    body.className = 'body';
    const title = document.createElement('div');
    title.className = 'title';
    title.textContent = 'PhishGuard: this page looks suspicious — don’t enter passwords or payment details.';
    const list = document.createElement('ul');
    for (const s of result.signals || []) {
      const li = document.createElement('li');
      li.textContent = s.title;
      list.append(li);
    }
    body.append(title, list);

    const leave = document.createElement('button');
    leave.className = 'leave';
    leave.textContent = 'Leave this site';
    leave.addEventListener('click', () => (history.length > 1 ? history.back() : (location.href = 'about:blank')));
    const dismiss = document.createElement('button');
    dismiss.textContent = 'Dismiss';
    dismiss.addEventListener('click', () => host.remove());

    bar.append(icon, body, leave, dismiss);
    root.append(style, bar);
    document.documentElement.append(host);
  }

  // ---- send snapshot ------------------------------------------------------------------
  async function send() {
    if (sends >= MAX_SENDS) return;
    sends++;
    try {
      const snapshot = collect();
      lastPasswordCount = snapshot.passwordFieldCount;
      const result = await api.runtime.sendMessage({ type: 'pageSnapshot', snapshot });
      showBanner(result);
    } catch {
      /* extension reloaded / background asleep – nothing to do */
    }
  }

  send();

  // Pages often inject their login form late (SPAs, lazy iframes). Re-check when a password field appears.
  let timer = 0;
  new MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (document.querySelectorAll('input[type="password"]').length > Math.max(lastPasswordCount, 0)) send();
    }, 1200);
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
