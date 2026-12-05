// PhishGuard background script (service worker in Chrome, event page in Firefox).
//
// Flow:
//   webNavigation.onBeforeNavigate  → analyse the URL before any request is made
//   webRequest.onBeforeRedirect     → track + analyse every server redirect hop
//   webNavigation.onCommitted       → build the final redirect chain, analyse, set badge
//   runtime.onMessage(pageSnapshot) → content script sends the DOM summary → re-analyse
// A "dangerous" verdict replaces the tab with warning/warning.html before the user can interact.

import { api } from '../lib/browser-api.js';
import { analyze } from '../lib/analyzer.js';
import { getSettings, addToAllowlist, removeFromAllowlist } from '../lib/settings.js';
import { parseUrl, getRegistrableDomain } from '../lib/domain.js';
import * as state from './tab-state.js';

const HTTP_FILTER = { urls: ['http://*/*', 'https://*/*'], types: ['main_frame'] };
const BADGE = {
  dangerous: { text: '!', color: '#d32f2f' },
  suspicious: { text: '?', color: '#f9a825' },
  safe: { text: '', color: '#2e7d32' },
  trusted: { text: '', color: '#2e7d32' },
  unsupported: { text: '', color: '#757575' },
};

// ---------------------------------------------------------------------------------
async function setBadge(tabId, verdict) {
  const b = BADGE[verdict] ?? BADGE.safe;
  try {
    await api.action.setBadgeText({ tabId, text: b.text });
    await api.action.setBadgeBackgroundColor({ tabId, color: b.color });
  } catch {
    /* tab may have closed */
  }
}

/** Replace the tab with the full-page warning. `committed` = the bad page was already loaded. */
async function block(tabId, report, committed) {
  const blocked = { ...report, blocked: true, blockedCommitted: committed };
  await state.setReport(tabId, blocked);
  await setBadge(tabId, 'dangerous');
  const url = `${api.runtime.getURL('warning/warning.html')}?u=${encodeURIComponent(report.url)}&back=${committed ? 2 : 1}`;
  try {
    await api.tabs.update(tabId, { url });
  } catch {
    /* tab closed */
  }
}

async function shouldBlock(tabId, report, settings) {
  if (report.verdict !== 'dangerous' || !settings.blockDangerous) return false;
  return !(await state.isBypassed(tabId, report.registrable));
}

// ---- 1. before the request is even sent -------------------------------------------
api.webNavigation.onBeforeNavigate.addListener(async (d) => {
  if (d.frameId !== 0 || !parseUrl(d.url)) return;
  state.resetInflight(d.tabId);
  const settings = await getSettings();
  if (!settings.enabled) return;
  const report = analyze({ url: d.url, settings });
  if (await shouldBlock(d.tabId, report, settings)) await block(d.tabId, report, false);
});

// ---- 2. every server-side redirect (301/302/303/307/308) --------------------------
api.webRequest.onBeforeRedirect.addListener(async (d) => {
  if (d.tabId < 0 || !d.redirectUrl) return;
  const chain = state.pushServerRedirect(d.tabId, d.url, d.redirectUrl, d.statusCode);
  const settings = await getSettings();
  if (!settings.enabled) return;
  const report = analyze({ url: d.redirectUrl, chain, settings });
  if (await shouldBlock(d.tabId, report, settings)) await block(d.tabId, report, false);
}, HTTP_FILTER);

// ---- 3. navigation committed: we now know the whole chain --------------------------
api.webNavigation.onCommitted.addListener(async (d) => {
  if (d.frameId !== 0 || !parseUrl(d.url)) return;
  const settings = await getSettings();
  const previous = await state.getReport(d.tabId);
  let hops = state.takeInflight(d.tabId);
  if (!hops.length) hops = [{ url: d.url, type: 'start' }];

  // JS / meta-refresh redirects arrive as a *new* navigation flagged "client_redirect".
  // Stitch it onto the chain of the page we just left so we see the whole journey.
  const isClient = (d.transitionQualifiers ?? []).includes('client_redirect');
  let chain = hops;
  if (isClient && previous?.chain?.length) {
    chain = [...previous.chain, { ...hops[0], type: 'client' }, ...hops.slice(1)];
  }

  if (!settings.enabled) {
    await setBadge(d.tabId, 'safe');
    return;
  }
  const report = analyze({ url: d.url, chain, settings });
  await state.setReport(d.tabId, report);
  await setBadge(d.tabId, report.verdict);
  if (await shouldBlock(d.tabId, report, settings)) await block(d.tabId, report, true);
});

api.tabs.onRemoved.addListener((tabId) => state.clearTab(tabId));

// ---- 4. content script: page snapshot ----------------------------------------------
async function onPageSnapshot(msg, sender) {
  const tabId = sender.tab?.id;
  if (tabId == null || sender.frameId !== 0) return {};
  const settings = await getSettings();
  if (!settings.enabled || !settings.pageAnalysis) return { showBanner: false };

  const previous = await state.getReport(tabId);
  const chain = previous?.chain?.length ? previous.chain : [{ url: msg.snapshot.url, type: 'start' }];
  const report = analyze({ url: msg.snapshot.url, chain, snapshot: msg.snapshot, settings });
  await state.setReport(tabId, report);
  await setBadge(tabId, report.verdict);
  if (await shouldBlock(tabId, report, settings)) {
    await block(tabId, report, true);
  }
  return { verdict: report.verdict, score: report.score, signals: report.signals.slice(0, 3), showBanner: settings.showBanner };
}

// ---- 5. popup / warning page messages -----------------------------------------------
async function handleMessage(msg, sender) {
  switch (msg?.type) {
    case 'pageSnapshot':
      return onPageSnapshot(msg, sender);

    case 'getReport': {
      const tabId = msg.tabId ?? sender.tab?.id;
      return { report: tabId == null ? null : await state.getReport(tabId) };
    }

    case 'trust': {
      const domain = getRegistrableDomain(parseUrl(msg.url)?.hostname ?? '');
      if (domain) await addToAllowlist(domain);
      await refresh(msg.tabId);
      return { ok: true };
    }

    case 'untrust': {
      const domain = getRegistrableDomain(parseUrl(msg.url)?.hostname ?? '');
      if (domain) await removeFromAllowlist(domain);
      await refresh(msg.tabId);
      return { ok: true };
    }

    case 'proceed': {
      // Sent from the warning page: remember the choice for this tab, then go to the site.
      const tabId = sender.tab?.id;
      const target = parseUrl(msg.url);
      if (tabId == null || !target) return { ok: false };
      const domain = getRegistrableDomain(target.hostname);
      await state.addBypass(tabId, domain);
      if (msg.alwaysTrust) await addToAllowlist(domain);
      await api.tabs.update(tabId, { url: target.href });
      return { ok: true };
    }

    default:
      return { error: 'unknown message' };
  }
}

async function refresh(tabId) {
  if (tabId == null) return;
  const report = await state.getReport(tabId);
  if (!report) return;
  const settings = await getSettings();
  const next = analyze({ url: report.url, chain: report.chain, settings });
  await state.setReport(tabId, next);
  await setBadge(tabId, next.verdict);
}

api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  handleMessage(msg, sender).then(sendResponse, (e) => sendResponse({ error: String(e) }));
  return true; // async response
});

api.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason === 'install') await api.runtime.openOptionsPage();
});
