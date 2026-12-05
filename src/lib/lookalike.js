import { BRANDS, KNOWN_SAFE_LOOKALIKES } from './brands.js';
import { splitHost, isFreeHostingSuffix } from './domain.js';
import { toUnicodeLabel } from './punycode.js';
import { toAsciiConfusable, hasNonAscii, skeleton, detectScripts } from './confusables.js';
import { makeSignal } from './signals.js';

/** Optimal-string-alignment distance (Levenshtein + adjacent transpositions). */
export function osaDistance(a, b) {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  const d = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) d[i][0] = i;
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[m][n];
}

/** Find the brand that legitimately owns a registrable domain, if any. */
export function findBrandByDomain(registrable, brands = BRANDS) {
  const reg = registrable.toLowerCase();
  return brands.find((b) => b.domains.includes(reg)) ?? null;
}

/** True when the hostname (or any parent) is a domain the brand legitimately owns. */
export function isLegitBrandHost(hostname, brands = BRANDS) {
  const { registrable } = splitHost(hostname);
  return findBrandByDomain(registrable, brands) !== null;
}

/** Turn user-protected domains (["mybank.com"]) into brand entries. */
export function protectedDomainsToBrands(domains = []) {
  return domains
    .map((d) => String(d).trim().toLowerCase())
    .filter(Boolean)
    .map((d) => {
      const { sld, registrable } = splitHost(d);
      return { name: registrable, labels: [sld], domains: [registrable], custom: true };
    });
}

/**
 * Detect lookalike / impersonating domains.
 *
 * Techniques covered:
 *  - IDN homographs        аpple.com (Cyrillic "а")
 *  - Visual substitution   paypa1.com, rnicrosoft.com, g00gle.com
 *  - Typosquatting         gooogle.com, microsfot.com (insert/delete/swap/replace)
 *  - Combosquatting        paypal-secure-login.com, securepaypal.net
 *  - Brand in subdomain    paypal.com.account-verify.tk
 *  - TLD swap / free host  paypal.net, paypal.github.io
 *
 * @param {string} hostname ASCII hostname as given by URL#hostname (punycode form)
 * @param {Array} [brands]
 * @returns {import('./signals.js').Signal[]}
 */
export function detectLookalikes(hostname, brands = BRANDS) {
  const parts = splitHost(hostname);
  if (parts.isIp || !parts.suffix) return [];
  if (findBrandByDomain(parts.registrable, brands)) return []; // genuinely the brand
  if (KNOWN_SAFE_LOOKALIKES.has(parts.registrable)) return [];

  const sldUnicode = toUnicodeLabel(parts.sld).toLowerCase();
  const sld = toAsciiConfusable(sldUnicode);
  const nonAscii = hasNonAscii(sldUnicode);
  const sldSkeleton = skeleton(sld);
  const tokens = sld.split('-');

  /** @type {Map<string, import('./signals.js').Signal>} */
  const best = new Map();
  const add = (brand, signal) => {
    const prev = best.get(brand.name);
    if (!prev || signal.weight > prev.weight) best.set(brand.name, signal);
  };

  // Mixed-script labels are suspicious on their own (e.g. Latin + Cyrillic).
  const scripts = detectScripts(sldUnicode);
  const mixedScript = scripts.size > 1;

  for (const brand of brands) {
    const w = brand.common ? 0.6 : 1; // everyday-word brands: be gentler with fuzzy matches
    for (const label of brand.labels) {
      if (label.length < 4) continue;
      const evidence = `${brand.name} (${brand.domains[0]})`;

      // --- the label itself imitates the brand ---------------------------------
      if (sldUnicode === label) {
        if (isFreeHostingSuffix(parts.suffix)) {
          add(brand, makeSignal('lookalike-brand-on-hosting', 'lookalike', 45,
            `Uses "${brand.name}" on a free hosting service`,
            `${parts.host} is a subdomain on ${parts.suffix}, not an official ${brand.name} site.`, evidence));
        } else {
          add(brand, makeSignal('lookalike-tld-swap', 'lookalike', 22,
            `"${label}" on an unusual domain ending`,
            `The name matches ${brand.name} but the domain (${parts.registrable}) is not one of its official domains.`, evidence));
        }
        continue;
      }

      if (nonAscii && (sld === label || sldSkeleton === skeleton(label))) {
        add(brand, makeSignal('lookalike-homograph', 'lookalike', 75,
          `Look-alike characters imitate ${brand.name}`,
          `The domain uses non-Latin characters that look like "${label}" (displayed as ${sldUnicode}.${parts.suffix}).`, evidence));
        continue;
      }

      if (sldSkeleton === skeleton(label)) {
        add(brand, makeSignal('lookalike-visual', 'lookalike', Math.round(65 * (brand.common ? 0.8 : 1)),
          `Domain visually imitates ${brand.name}`,
          `"${parts.sld}" swaps look-alike characters for the real name "${label}".`, evidence));
        continue;
      }

      if (label.length >= 5 && Math.abs(sld.length - label.length) <= 2) {
        const dist = osaDistance(sld, label);
        if (dist === 1) {
          add(brand, makeSignal('lookalike-typosquat', 'lookalike', Math.round(60 * w),
            `Misspelling of ${brand.name}`,
            `"${parts.sld}" is one keystroke away from "${label}".`, evidence));
          continue;
        }
        if (dist === 2 && label.length >= 8) {
          add(brand, makeSignal('lookalike-typosquat', 'lookalike', Math.round(40 * w),
            `Possible misspelling of ${brand.name}`,
            `"${parts.sld}" is two keystrokes away from "${label}".`, evidence));
          continue;
        }
      }

      if (tokens.length > 1 && tokens.includes(label)) {
        add(brand, makeSignal('lookalike-combosquat', 'lookalike', Math.round(46 * w),
          `Domain pairs "${brand.name}" with extra words`,
          `"${parts.sld}" bundles "${label}" with other words, a common phishing pattern.`, evidence));
        continue;
      }
      if (label.length >= 6 && (sld.startsWith(label) || sld.endsWith(label))) {
        add(brand, makeSignal('lookalike-contains-brand', 'lookalike', Math.round(36 * w),
          `Domain embeds the name "${brand.name}"`,
          `"${parts.sld}" contains "${label}" but is not an official ${brand.name} domain.`, evidence));
      }
    }

    // --- brand in a subdomain: paypal.com.evil.tk -------------------------------
    if (parts.subdomains.length) {
      const subTokens = parts.subdomains.flatMap((l) => toAsciiConfusable(toUnicodeLabel(l)).split('-'));
      for (const label of brand.labels) {
        if (label.length >= 4 && subTokens.includes(label) && !best.get(brand.name)) {
          add(brand, makeSignal('lookalike-brand-subdomain', 'lookalike', Math.round(60 * w),
            `"${brand.name}" appears in the subdomain only`,
            `The real domain is ${parts.registrable}; "${label}" is just a prefix designed to fool you.`,
            `${brand.name} (${brand.domains[0]})`));
        }
      }
    }
  }

  const signals = [...best.values()].sort((a, b) => b.weight - a.weight).slice(0, 2);

  if (mixedScript && nonAscii) {
    signals.push(makeSignal('lookalike-mixed-script', 'lookalike', 35,
      'Domain mixes alphabets',
      `The name combines ${[...scripts].join(' + ')} characters, which is almost never legitimate.`));
  }
  return signals;
}
