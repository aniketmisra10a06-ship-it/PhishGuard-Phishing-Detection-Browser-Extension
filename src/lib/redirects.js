import { BRANDS } from './brands.js';
import { parseUrl, getRegistrableDomain, splitHost } from './domain.js';
import { detectLookalikes, findBrandByDomain } from './lookalike.js';
import { isKnownRedirector, isShortener } from './url-heuristics.js';
import { makeSignal } from './signals.js';

const SUSPICIOUS_HOP_TLDS = new Set(['tk', 'ml', 'ga', 'cf', 'gq', 'top', 'xyz', 'click', 'icu', 'cyou', 'buzz']);

/**
 * Analyse the chain of URLs a navigation passed through.
 *
 * @param {{url:string, type?:'start'|'server'|'client'|'meta', status?:number}[]} chain
 *        Ordered hops; the last entry is the page that was finally loaded.
 * @returns {import('./signals.js').Signal[]}
 */
export function analyzeRedirects(chain, brands = BRANDS) {
  const hops = chain.map((h) => ({ ...h, u: parseUrl(h.url) })).filter((h) => h.u);
  if (hops.length < 2) return [];

  const signals = [];
  const first = hops[0].u;
  const redirectCount = hops.length - 1;
  const registrables = hops.map((h) => getRegistrableDomain(h.u.hostname));
  const distinct = [...new Set(registrables)];

  if (redirectCount >= 5) {
    signals.push(makeSignal('redirect-long-chain', 'redirect', 22,
      `Passed through ${redirectCount} redirects`,
      'Long redirect chains are used to shake off security scanners and hide the real destination.'));
  } else if (redirectCount >= 3) {
    signals.push(makeSignal('redirect-chain', 'redirect', 10,
      `Passed through ${redirectCount} redirects`,
      'More redirects than a normal page visit.'));
  }

  if (distinct.length >= 3) {
    signals.push(makeSignal('redirect-multi-domain', 'redirect', 15,
      `Bounced across ${distinct.length} different domains`,
      distinct.join(' → ')));
  }

  const firstDomain = registrables[0];
  const lastDomain = registrables[registrables.length - 1];
  const firstBrand = findBrandByDomain(firstDomain, brands);
  const lastBrand = findBrandByDomain(lastDomain, brands);

  // A trusted site (or its link wrapper) forwarding to an unrelated destination.
  if (firstBrand && firstBrand !== lastBrand && firstDomain !== lastDomain && !isKnownRedirector(first) && !isShortener(first.hostname)) {
    signals.push(makeSignal('redirect-from-brand', 'redirect', 35,
      `Started on ${firstBrand.name} but ended somewhere else`,
      `${firstDomain} redirected to ${lastDomain}. This is how attackers borrow a trusted brand's reputation (open redirect).`));
  }

  // Security downgrade
  const downgrade = hops.some((h, i) => i > 0 && hops[i - 1].u.protocol === 'https:' && h.u.protocol === 'http:');
  if (downgrade) {
    signals.push(makeSignal('redirect-https-downgrade', 'redirect', 15,
      'Redirected from HTTPS to HTTP',
      'A secure connection was dropped partway through the redirect chain.'));
  }

  // Intermediate hops that are themselves suspicious
  const middle = hops.slice(0, -1);
  const badHop = middle.find((h) => {
    const s = splitHost(h.u.hostname);
    return s.isIp || SUSPICIOUS_HOP_TLDS.has(s.suffix) || detectLookalikes(h.u.hostname, brands).some((x) => x.weight >= 40);
  });
  if (badHop) {
    signals.push(makeSignal('redirect-via-suspicious-hop', 'redirect', 20,
      'Redirected through a suspicious site',
      `The chain included ${badHop.u.hostname}, which looks untrustworthy or imitates a brand.`));
  }

  // Cross-domain client-side redirects (JS / meta refresh) are rarer than 30x and more evasive.
  const clientHops = hops.filter((h, i) => i > 0 && (h.type === 'client' || h.type === 'meta') && registrables[i] !== registrables[i - 1]);
  if (clientHops.length) {
    signals.push(makeSignal('redirect-client-side', 'redirect', 12,
      'Page redirected you with JavaScript/meta refresh',
      'Client-side cross-domain redirects can hide the origin from link scanners.'));
  }

  return signals;
}
