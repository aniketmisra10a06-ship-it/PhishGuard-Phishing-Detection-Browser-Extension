import { BRANDS } from './brands.js';
import { parseUrl, getRegistrableDomain } from './domain.js';
import { findBrandByDomain } from './lookalike.js';
import { makeSignal } from './signals.js';

/**
 * A PageSnapshot is the plain-data summary produced by content/content.js.
 *
 * @typedef {Object} PageSnapshot
 * @property {string} url
 * @property {string} [title]
 * @property {string[]} [headings]
 * @property {{action:string, method?:string, hasPassword?:boolean, hasCard?:boolean}[]} [forms]
 * @property {number} [passwordFieldCount]
 * @property {{src:string, hidden:boolean}[]} [iframes]
 * @property {{text:string, href:string}[]} [links]
 * @property {number} [linkCount]
 * @property {number} [emptyLinkCount]
 * @property {{url:string, delay:number}|null} [metaRefresh]
 * @property {boolean} [contextMenuBlocked]
 * @property {{eval:number, atob:number, unescape:number, fromCharCode:number}} [scriptStats]
 * @property {string} [textSample]  lower-cased visible text (truncated)
 */

const FILE_EXTENSIONS = new Set(['js', 'ts', 'json', 'md', 'py', 'txt', 'html', 'htm', 'css', 'png', 'jpg', 'jpeg', 'gif', 'svg', 'pdf', 'exe', 'doc', 'docx', 'xls', 'xlsx', 'java', 'rb', 'php', 'sh', 'yml', 'yaml', 'xml', 'csv']);

const URGENT_PHRASES = [
  /verify your (account|identity|information)/,
  /(account|card|access) (has been |is |was )?(suspended|locked|limited|restricted|disabled)/,
  /unusual (sign-?in|activity|login)/,
  /confirm your (password|identity|payment|billing|details)/,
  /security (alert|warning|notice)/,
  /update your (payment|billing|account|security) (information|details|method)/,
  /(password|account|session) (will )?(expire|expires|has expired)/,
  /within (24|48) hours/,
  /failure to (verify|comply|respond)/,
];

function textLooksLikeDomain(text) {
  const t = text.trim().toLowerCase();
  if (t.length > 100 || /\s/.test(t)) return '';
  const m = t.match(/^(?:https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z]{2,})(?:[/?#:]|$)/);
  if (!m) return '';
  const tld = m[1].split('.').pop();
  return FILE_EXTENSIONS.has(tld) ? '' : m[1];
}

/**
 * Look for phishing behaviour in the loaded page.
 * @param {PageSnapshot} snap
 * @returns {import('./signals.js').Signal[]}
 */
export function analyzePage(snap, brands = BRANDS) {
  const signals = [];
  const pageUrl = parseUrl(snap.url);
  if (!pageUrl) return signals;
  const pageDomain = getRegistrableDomain(pageUrl.hostname);
  const pageBrand = findBrandByDomain(pageDomain, brands);

  const forms = snap.forms ?? [];
  const sensitiveForms = forms.filter((f) => f.hasPassword || f.hasCard);
  const hasSensitive = sensitiveForms.length > 0 || (snap.passwordFieldCount ?? 0) > 0;

  // 1. Credentials sent to a different site / over plain HTTP
  for (const form of sensitiveForms) {
    const action = parseUrl(form.action);
    if (!action) {
      if (/^javascript:/i.test(form.action || '')) {
        signals.push(makeSignal('page-js-form-action', 'page', 10,
          'Login form is handled by script',
          'The form posts via JavaScript, which can hide where your data is sent.'));
      }
      continue;
    }
    const actionDomain = getRegistrableDomain(action.hostname);
    if (actionDomain !== pageDomain) {
      const trustedTarget = findBrandByDomain(actionDomain, brands);
      if (form.hasPassword) {
        signals.push(trustedTarget
          ? makeSignal('page-sso-form', 'page', 10, 'Login form posts to another trusted domain', `${pageDomain} → ${actionDomain}`)
          : makeSignal('page-cross-domain-password', 'page', 38,
            'Password is sent to a different website',
            `This page (${pageDomain}) submits your password to ${actionDomain}.`));
      } else if (!trustedTarget) {
        signals.push(makeSignal('page-cross-domain-card', 'page', 30,
          'Payment details are sent to a different website',
          `Card fields on ${pageDomain} submit to ${actionDomain}.`));
      }
    } else if (action.protocol === 'http:' && pageUrl.protocol === 'https:') {
      signals.push(makeSignal('page-insecure-form', 'page', 20,
        'Sensitive form submits over HTTP',
        'Your password or card number would be sent without encryption.'));
    }
  }
  if (hasSensitive && pageUrl.protocol === 'http:') {
    signals.push(makeSignal('page-http-sensitive', 'page', 20,
      'Asks for a password or card on an unencrypted page',
      'Never enter sensitive data on a page loaded over HTTP.'));
  }

  // 2. Brand impersonation by content
  if (hasSensitive && !pageBrand) {
    const haystack = [snap.title ?? '', ...(snap.headings ?? [])].join(' \n ').toLowerCase();
    const impersonated = brands.find((b) => {
      const names = [b.name.toLowerCase(), ...b.labels].filter((n) => n.length >= 4);
      return names.some((n) => new RegExp(`(^|[^a-z0-9])${escapeRegExp(n)}([^a-z0-9]|$)`).test(haystack));
    });
    if (impersonated) {
      signals.push(makeSignal('page-brand-impersonation', 'page', 32,
        `Page poses as ${impersonated.name} but is not on its domain`,
        `The title mentions ${impersonated.name} and asks for credentials, yet the site is ${pageDomain}.`,
        impersonated.name));
    }
  }

  // 3. Links whose visible text names one domain but go to another
  const mismatches = (snap.links ?? []).filter((l) => {
    const shown = textLooksLikeDomain(l.text || '');
    const dest = parseUrl(l.href);
    return shown && dest && getRegistrableDomain(shown) !== getRegistrableDomain(dest.hostname);
  });
  if (mismatches.length) {
    const m = mismatches[0];
    signals.push(makeSignal('page-link-mismatch', 'page', mismatches.length >= 3 ? 25 : 18,
      'Link text does not match its destination',
      `A link reads "${m.text.trim().slice(0, 60)}" but leads to ${parseUrl(m.href).hostname}.`));
  }

  // 4. Hidden cross-origin iframes
  const hiddenFrames = (snap.iframes ?? []).filter((f) => {
    const src = parseUrl(f.src);
    return f.hidden && src && getRegistrableDomain(src.hostname) !== pageDomain;
  });
  if (hiddenFrames.length) {
    signals.push(makeSignal('page-hidden-iframe', 'page', hiddenFrames.length >= 3 ? 22 : 15,
      'Invisible frame loads another site',
      `A hidden frame from ${parseUrl(hiddenFrames[0].src).hostname} is embedded in the page.`));
  }

  // 5. Meta-refresh to a different domain
  if (snap.metaRefresh?.url) {
    const target = parseUrl(new URL(snap.metaRefresh.url, snap.url).href);
    if (target && getRegistrableDomain(target.hostname) !== pageDomain) {
      signals.push(makeSignal('page-meta-refresh', 'page', 12,
        'Page auto-forwards to another site',
        `A <meta refresh> sends you to ${target.hostname}.`));
    }
  }

  // 6. Urgency / account-threat language next to a credential form
  const text = snap.textSample ?? '';
  const urgent = URGENT_PHRASES.filter((re) => re.test(text)).length;
  if (urgent >= 2) {
    signals.push(makeSignal('page-urgent-language', 'page', hasSensitive && !pageBrand ? 20 : 8,
      'Pressure and threat wording',
      'The page uses urgent language ("verify now", "account suspended") to rush you.'));
  }

  // 7. "ClickFix": fake CAPTCHA telling the user to paste a command into Run / Terminal
  const clickFix =
    /(win(dows)?\s*(key)?\s*\+\s*r|press (the )?windows key|open (the )?(run|terminal|powershell))/.test(text) &&
    /(ctrl\s*\+\s*v|paste)/.test(text) &&
    /(verify|captcha|human|robot|fix|not a robot)/.test(text);
  if (clickFix) {
    signals.push(makeSignal('page-clickfix', 'page', 60,
      'Asks you to paste a command to "verify" yourself',
      'Fake CAPTCHAs that instruct you to press Win+R / paste a command install malware. Do NOT follow the instructions.'));
  }

  // 8. Evasion / obfuscation
  const s = snap.scriptStats ?? {};
  const obf = (s.eval ?? 0) + (s.atob ?? 0) + (s.unescape ?? 0) + (s.fromCharCode ?? 0);
  if (obf >= 4 && hasSensitive) {
    signals.push(makeSignal('page-obfuscated-script', 'page', 12,
      'Obfuscated scripts on a login page',
      'Heavy use of eval/atob/unescape is typical of kits that hide their behaviour.'));
  }
  if (snap.contextMenuBlocked && hasSensitive) {
    signals.push(makeSignal('page-contextmenu-blocked', 'page', 6,
      'Right-click disabled',
      'Phishing kits often block right-click / inspect to hinder analysis.'));
  }

  // 9. Login page with almost no real content
  if (hasSensitive && !pageBrand && (snap.linkCount ?? 0) <= 3 && (snap.emptyLinkCount ?? 0) >= 1) {
    signals.push(makeSignal('page-thin-login', 'page', 8,
      'Login page with almost no navigation',
      'Real services have many working links; clones usually have placeholders ("#").'));
  }

  return signals;
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
