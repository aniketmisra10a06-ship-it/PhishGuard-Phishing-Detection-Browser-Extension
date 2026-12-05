import { BRANDS } from './brands.js';
import { parseUrl, splitHost, isPrivateHost } from './domain.js';
import { detectLookalikes, protectedDomainsToBrands } from './lookalike.js';
import { analyzeUrlHeuristics } from './url-heuristics.js';
import { analyzeRedirects } from './redirects.js';
import { analyzePage } from './page-analysis.js';
import { scoreSignals } from './scoring.js';

export const DEFAULT_SETTINGS = {
  enabled: true,
  sensitivity: 'balanced', // relaxed | balanced | strict
  blockDangerous: true, // show the full-page warning before dangerous pages
  pageAnalysis: true, // inspect forms/links/frames after load
  showBanner: true, // in-page banner for suspicious pages
  allowlist: [], // registrable domains the user trusts
  protectedDomains: [], // extra domains to guard against impersonation
};

/**
 * Pure function: everything the extension knows -> a report.
 *
 * @param {Object} input
 * @param {string} input.url                 The page URL (last hop of the chain)
 * @param {{url:string,type?:string}[]} [input.chain]   Redirect chain, oldest first
 * @param {import('./page-analysis.js').PageSnapshot} [input.snapshot]  Page contents (if loaded)
 * @param {Partial<typeof DEFAULT_SETTINGS>} [input.settings]
 */
export function analyze({ url, chain = [], snapshot = null, settings = {} }) {
  const cfg = { ...DEFAULT_SETTINGS, ...settings };
  const analyzedAt = Date.now();
  const stage = snapshot ? 'page' : 'navigation';
  const u = parseUrl(url);

  if (!u) {
    return { url, hostname: '', registrable: '', verdict: 'unsupported', score: 0, signals: [], chain: [], stage, analyzedAt };
  }

  const parts = splitHost(u.hostname);
  const base = { url, hostname: parts.host, registrable: parts.registrable, chain: normalizeChain(chain, url), stage, analyzedAt };

  if (isPrivateHost(u.hostname)) {
    return { ...base, verdict: 'safe', score: 0, signals: [], note: 'Local or private address — not analysed.' };
  }
  if (cfg.allowlist.includes(parts.registrable)) {
    return { ...base, verdict: 'trusted', score: 0, signals: [], note: 'You marked this site as trusted.' };
  }

  const brands = [...BRANDS, ...protectedDomainsToBrands(cfg.protectedDomains)];
  const signals = [
    ...detectLookalikes(u.hostname, brands),
    ...analyzeUrlHeuristics(u, brands),
    ...analyzeRedirects(base.chain, brands),
  ];
  if (snapshot && cfg.pageAnalysis) signals.push(...analyzePage({ ...snapshot, url }, brands));

  const { score, verdict, signals: unique } = scoreSignals(signals, cfg.sensitivity);
  return { ...base, verdict, score, signals: unique };
}

function normalizeChain(chain, finalUrl) {
  const out = [];
  for (const hop of chain) {
    if (!hop?.url) continue;
    if (out.length && out[out.length - 1].url === hop.url) continue; // collapse reloads
    out.push({ url: hop.url, type: hop.type ?? 'server', ...(hop.status ? { status: hop.status } : {}) });
  }
  if (!out.length || out[out.length - 1].url !== finalUrl) {
    // chain ended at a different URL (e.g. #fragment change) – keep the final URL last
    if (!out.length) out.push({ url: finalUrl, type: 'start' });
  }
  return out.slice(-15);
}
