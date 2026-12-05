import { BRANDS, URL_SHORTENERS, KNOWN_REDIRECTORS } from './brands.js';
import { splitHost, isIpAddress, isFreeHostingSuffix, getRegistrableDomain, parseUrl } from './domain.js';
import { isPunycodeHost } from './punycode.js';
import { findBrandByDomain } from './lookalike.js';
import { makeSignal } from './signals.js';

const SUSPICIOUS_TLDS = new Set([
  'tk', 'ml', 'ga', 'cf', 'gq', 'top', 'xyz', 'click', 'country', 'work', 'support', 'rest', 'zip', 'mov',
  'icu', 'cyou', 'buzz', 'monster', 'sbs', 'cfd', 'quest', 'bond', 'lol', 'fit', 'loan', 'men', 'review',
]);

const KEYWORDS = ['login', 'signin', 'sign-in', 'verify', 'verification', 'secure', 'security', 'account', 'update', 'confirm', 'wallet', 'banking', 'password', 'billing', 'unlock', 'suspended', 'recover', 'support', 'helpdesk'];

const REDIRECT_PARAMS = ['url', 'redirect', 'redirect_uri', 'redirecturl', 'redir', 'next', 'continue', 'return', 'returnurl', 'return_to', 'dest', 'destination', 'target', 'goto', 'link', 'u', 'r', 'forward'];

/** Is this URL one of the well-known link wrappers (t.co, google.com/url ...)? */
export function isKnownRedirector(urlObj) {
  const host = urlObj.hostname.toLowerCase();
  const hostPath = host + urlObj.pathname.replace(/\/$/, '');
  return KNOWN_REDIRECTORS.some((r) => (r.includes('/') ? hostPath === r : host === r));
}

export function isShortener(hostname) {
  return URL_SHORTENERS.has(hostname.toLowerCase());
}

/**
 * Structural red flags in the URL itself.
 * @param {URL} url
 * @returns {import('./signals.js').Signal[]}
 */
export function analyzeUrlHeuristics(url, brands = BRANDS) {
  const signals = [];
  const parts = splitHost(url.hostname);
  const host = parts.host;
  const legitBrand = findBrandByDomain(parts.registrable, brands);

  if (url.username || url.password) {
    signals.push(makeSignal('url-userinfo', 'url', 35,
      'Web address contains "@" or credentials',
      `Everything before the "@" is ignored by the browser — the site you actually reach is ${host}.`));
  }

  if (parts.isIp) {
    signals.push(makeSignal('url-ip-host', 'url', 35,
      'Site is addressed by IP number',
      'Legitimate services almost always use a domain name, not a raw IP address.'));
  }

  if (isPunycodeHost(host)) {
    signals.push(makeSignal('url-punycode', 'url', 12,
      'Internationalised domain name',
      'The domain uses non-ASCII characters (xn--). Check that it is really the site you expect.'));
  }

  if (url.protocol === 'http:') {
    signals.push(makeSignal('url-no-https', 'url', 10,
      'Connection is not encrypted',
      'The page is loaded over HTTP, so anything you type can be read or altered in transit.'));
  }

  if (!parts.isIp && SUSPICIOUS_TLDS.has(parts.suffix)) {
    signals.push(makeSignal('url-suspicious-tld', 'url', 10,
      `Domain ending ".${parts.suffix}" is often abused`,
      'Cheap or free domain endings are over-represented in phishing campaigns.'));
  }

  if (isFreeHostingSuffix(parts.suffix)) {
    signals.push(makeSignal('url-free-hosting', 'url', 6,
      'Hosted on a free hosting platform',
      `Anyone can publish a page on ${parts.suffix}; it is not an official company site.`));
  }

  if (isShortener(host)) {
    signals.push(makeSignal('url-shortener', 'url', 8,
      'Link shortener hides the destination',
      'Shortened links are used to conceal where you end up.'));
  }

  if (parts.subdomains.length >= 4) {
    signals.push(makeSignal('url-many-subdomains', 'url', 10,
      'Unusually many subdomains',
      `${host} stacks ${parts.subdomains.length} subdomains, a trick to push the real domain out of view.`));
  }

  if (host.length > 45 || (host.match(/-/g) || []).length >= 4) {
    signals.push(makeSignal('url-long-host', 'url', 8,
      'Long, hyphen-heavy domain name',
      'Very long or hyphenated domains are typical of auto-generated phishing hosts.'));
  }

  if (url.port && !['80', '443', ''].includes(url.port)) {
    signals.push(makeSignal('url-odd-port', 'url', 8,
      `Non-standard port :${url.port}`,
      'Legitimate websites rarely run on unusual ports.'));
  }

  if (!legitBrand) {
    const hostKeywords = KEYWORDS.filter((k) => host.includes(k));
    if (hostKeywords.length >= 2) {
      signals.push(makeSignal('url-host-keywords', 'url', 14,
        'Domain name uses account/security wording',
        `Words like "${hostKeywords.slice(0, 3).join('", "')}" in the domain are used to build false trust.`));
    }

    const path = decodeURIComponentSafe(url.pathname).toLowerCase();
    for (const brand of brands) {
      const label = brand.labels.find((l) => l.length >= 5 && path.includes(l));
      if (label) {
        signals.push(makeSignal('url-brand-in-path', 'url', 20,
          `"${brand.name}" appears in the path, not the domain`,
          `${parts.registrable} is not ${brand.name}; the brand name was put in the path to look official.`));
        break;
      }
    }
  }

  if (url.href.length > 200) {
    signals.push(makeSignal('url-very-long', 'url', 5,
      'Extremely long web address',
      'Long URLs can hide the real destination or carry tracking/exfiltration data.'));
  }

  signals.push(...detectOpenRedirectParams(url, legitBrand));
  return signals;
}

function decodeURIComponentSafe(s) {
  try { return decodeURIComponent(s); } catch { return s; }
}

/** A query parameter such as ?url=https://other.site that forwards the visitor elsewhere. */
export function detectOpenRedirectParams(url, legitBrand) {
  if (isKnownRedirector(url)) return [];
  const here = getRegistrableDomain(url.hostname);
  for (const [name, rawValue] of url.searchParams) {
    if (!REDIRECT_PARAMS.includes(name.toLowerCase())) continue;
    const target = parseUrl(rawValue) ?? parseUrl(decodeURIComponentSafe(rawValue));
    if (!target) continue;
    const there = getRegistrableDomain(target.hostname);
    if (there === here) continue;
    if (legitBrand) {
      return [makeSignal('url-brand-open-redirect', 'redirect', 30,
        `${legitBrand.name} link forwards you to another site`,
        `This ${legitBrand.name} address contains "${name}=" pointing at ${there}. Attackers abuse real sites' redirect features.`)];
    }
    return [makeSignal('url-open-redirect-param', 'redirect', 12,
      'Address contains a forwarding target',
      `The "${name}" parameter sends you to ${there}.`)];
  }
  return [];
}

export { isIpAddress };
