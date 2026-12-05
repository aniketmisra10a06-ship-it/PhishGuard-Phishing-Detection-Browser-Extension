// Per-tab state. MV3 service workers are killed after ~30s of inactivity, so anything
// that must survive is mirrored into storage.session (cleared when the browser closes,
// never written to disk, not readable by content scripts).

import { api } from '../lib/browser-api.js';

const inflight = new Map(); // tabId -> server-redirect hops since the last onBeforeNavigate
const reports = new Map(); // tabId -> latest report
const bypass = new Map(); // tabId -> Set<registrable domain> the user chose to continue to

const session = api.storage?.session;

async function persist(key, value) {
  try {
    await session?.set({ [key]: value });
  } catch {
    /* storage.session unavailable – memory only */
  }
}

async function load(key) {
  try {
    const out = await session?.get(key);
    return out?.[key];
  } catch {
    return undefined;
  }
}

// ---- in-flight redirect hops --------------------------------------------------
export function resetInflight(tabId) {
  inflight.delete(tabId);
}

export function pushServerRedirect(tabId, fromUrl, toUrl, status) {
  const hops = inflight.get(tabId) ?? [];
  if (!hops.length) hops.push({ url: fromUrl, type: 'start' });
  hops.push({ url: toUrl, type: 'server', status });
  inflight.set(tabId, hops.slice(-20));
  return inflight.get(tabId);
}

export function takeInflight(tabId) {
  const hops = inflight.get(tabId) ?? [];
  inflight.delete(tabId);
  return hops;
}

export function peekInflight(tabId) {
  return inflight.get(tabId) ?? [];
}

// ---- reports -----------------------------------------------------------------------
export async function setReport(tabId, report) {
  reports.set(tabId, report);
  await persist(`report:${tabId}`, report);
}

export async function getReport(tabId) {
  return reports.get(tabId) ?? (await load(`report:${tabId}`)) ?? null;
}

// ---- "continue anyway" bypass ------------------------------------------------------
export async function addBypass(tabId, registrable) {
  const set = bypass.get(tabId) ?? new Set((await load(`bypass:${tabId}`)) ?? []);
  set.add(registrable);
  bypass.set(tabId, set);
  await persist(`bypass:${tabId}`, [...set]);
}

export async function isBypassed(tabId, registrable) {
  const set = bypass.get(tabId) ?? new Set((await load(`bypass:${tabId}`)) ?? []);
  bypass.set(tabId, set);
  return set.has(registrable);
}

export async function clearTab(tabId) {
  inflight.delete(tabId);
  reports.delete(tabId);
  bypass.delete(tabId);
  try {
    await session?.remove([`report:${tabId}`, `bypass:${tabId}`]);
  } catch {
    /* ignore */
  }
}
