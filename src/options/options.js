import { getSettings, saveSettings } from '../lib/settings.js';
import { splitHost, parseUrl } from '../lib/domain.js';

const $ = (id) => document.getElementById(id);
const BOOLS = ['enabled', 'blockDangerous', 'pageAnalysis', 'showBanner'];

/** Accept "mybank.com", "https://www.mybank.com/login" etc. and reduce to the registrable domain. */
function normalizeDomain(line) {
  const t = line.trim().toLowerCase();
  if (!t) return '';
  const host = parseUrl(/^https?:\/\//.test(t) ? t : `https://${t}`)?.hostname;
  return host ? splitHost(host).registrable : '';
}

const parseList = (text) => [...new Set(text.split(/\r?\n/).map(normalizeDomain).filter(Boolean))];

async function load() {
  const s = await getSettings();
  for (const key of BOOLS) $(key).checked = s[key];
  document.querySelector(`input[name="sensitivity"][value="${s.sensitivity}"]`).checked = true;
  $('allowlist').value = s.allowlist.join('\n');
  $('protectedDomains').value = s.protectedDomains.join('\n');
}

$('save').addEventListener('click', async () => {
  const patch = {
    sensitivity: document.querySelector('input[name="sensitivity"]:checked').value,
    allowlist: parseList($('allowlist').value),
    protectedDomains: parseList($('protectedDomains').value),
  };
  for (const key of BOOLS) patch[key] = $(key).checked;
  await saveSettings(patch);
  await load();
  $('status').textContent = 'Saved ✓';
  setTimeout(() => ($('status').textContent = ''), 2000);
});

load();
