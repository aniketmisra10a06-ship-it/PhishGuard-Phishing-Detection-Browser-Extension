// Domain utilities. We deliberately avoid shipping the full Public Suffix List
// (~200 KB) and instead use a compact list of the multi-part suffixes that
// matter most. See docs/DETECTION.md#limitations.

/** Multi-label public suffixes (country-code second levels). */
const MULTI_PART_SUFFIXES = [
  'co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'me.uk', 'ltd.uk', 'plc.uk',
  'com.au', 'net.au', 'org.au', 'edu.au', 'gov.au',
  'co.nz', 'org.nz', 'net.nz',
  'co.in', 'net.in', 'org.in', 'gov.in', 'ac.in', 'nic.in', 'res.in', 'edu.in',
  'co.jp', 'ne.jp', 'or.jp', 'ac.jp', 'go.jp',
  'co.kr', 'or.kr', 'co.id', 'co.il', 'co.th', 'co.za', 'co.ke',
  'com.br', 'com.mx', 'com.ar', 'com.co', 'com.pe', 'com.ve', 'com.tr',
  'com.cn', 'net.cn', 'org.cn', 'com.hk', 'com.tw', 'com.sg', 'com.my', 'com.ph',
  'com.pk', 'com.bd', 'com.ng', 'com.sa', 'com.eg', 'com.ua', 'com.vn', 'com.ru',
];

/**
 * Shared hosting / free-subdomain providers. Anyone can register a subdomain here,
 * so each subdomain is its own "registrable domain" and is also a popular place
 * to host phishing pages.
 */
const HOSTING_SUFFIXES = [
  'github.io', 'gitlab.io', 'pages.dev', 'workers.dev', 'vercel.app', 'netlify.app',
  'web.app', 'firebaseapp.com', 'herokuapp.com', 'blogspot.com', 'weebly.com',
  'wixsite.com', 'glitch.me', 'repl.co', 'replit.app', 'onrender.com', 'azurewebsites.net',
  'cloudfront.net', 'appspot.com', 'webflow.io', 'framer.app', 'carrd.co', 'godaddysites.com',
  'myshopify.com', 'surge.sh', 'ngrok.io', 'ngrok-free.app', 'trycloudflare.com',
  'duckdns.org', 'no-ip.org', 'ddns.net', 'r2.dev', 'storage.googleapis.com',
];

const PUBLIC_SUFFIXES = new Set([...MULTI_PART_SUFFIXES, ...HOSTING_SUFFIXES]);
const HOSTING_SET = new Set(HOSTING_SUFFIXES);

export function normalizeHost(hostname) {
  return String(hostname).toLowerCase().replace(/\.$/, '');
}

/** Parse an http(s) URL. Returns a URL object or null for anything else. */
export function parseUrl(input) {
  try {
    const u = new URL(input);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u : null;
  } catch {
    return null;
  }
}

export function isIpAddress(host) {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[') || host.includes(':');
}

/** localhost, intranet names and private/reserved IP ranges are never analysed. */
export function isPrivateHost(hostname) {
  const host = normalizeHost(hostname);
  if (host === 'localhost' || /\.(local|localhost|internal|lan|home|test)$/.test(host)) return true;
  if (host === '[::1]' || /^\[(fc|fd|fe80)/i.test(host)) return true;
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    return (
      a === 10 || a === 127 || a === 0 ||
      (a === 192 && b === 168) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 169 && b === 254)
    );
  }
  return !host.includes('.') && !isIpAddress(host); // single-label intranet host
}

/**
 * Break a hostname into its parts.
 * @returns {{host:string, registrable:string, sld:string, suffix:string, subdomains:string[], isIp:boolean}}
 */
export function splitHost(hostname) {
  const host = normalizeHost(hostname);
  if (isIpAddress(host)) {
    return { host, registrable: host, sld: host, suffix: '', subdomains: [], isIp: true };
  }
  const labels = host.split('.');
  const lastTwo = labels.slice(-2).join('.');
  const suffixLen = PUBLIC_SUFFIXES.has(lastTwo) ? 2 : 1;
  if (labels.length <= suffixLen) {
    return { host, registrable: host, sld: labels[0], suffix: '', subdomains: [], isIp: false };
  }
  const sldIndex = labels.length - suffixLen - 1;
  return {
    host,
    registrable: labels.slice(sldIndex).join('.'),
    sld: labels[sldIndex],
    suffix: labels.slice(sldIndex + 1).join('.'),
    subdomains: labels.slice(0, sldIndex),
    isIp: false,
  };
}

export function getRegistrableDomain(hostname) {
  return splitHost(hostname).registrable;
}

export function isFreeHostingSuffix(suffix) {
  return HOSTING_SET.has(suffix);
}

/** Returns the registrable domain of an arbitrary URL string, or '' if it is not http(s). */
export function registrableOfUrl(urlString) {
  const u = parseUrl(urlString);
  return u ? getRegistrableDomain(u.hostname) : '';
}
