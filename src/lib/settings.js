import { api } from './browser-api.js';
import { DEFAULT_SETTINGS } from './analyzer.js';

export { DEFAULT_SETTINGS };

export async function getSettings() {
  const { settings } = await api.storage.local.get('settings');
  return { ...DEFAULT_SETTINGS, ...(settings ?? {}) };
}

export async function saveSettings(patch) {
  const next = { ...(await getSettings()), ...patch };
  await api.storage.local.set({ settings: next });
  return next;
}

export async function addToAllowlist(registrable) {
  const s = await getSettings();
  if (!s.allowlist.includes(registrable)) s.allowlist = [...s.allowlist, registrable];
  return saveSettings({ allowlist: s.allowlist });
}

export async function removeFromAllowlist(registrable) {
  const s = await getSettings();
  return saveSettings({ allowlist: s.allowlist.filter((d) => d !== registrable) });
}
