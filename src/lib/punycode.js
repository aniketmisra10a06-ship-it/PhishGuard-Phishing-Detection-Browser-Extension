// Minimal RFC 3492 Punycode decoder (decode only). Browsers hand us hostnames in
// their ASCII form (e.g. "xn--pple-43d.com"); we decode them to see what the
// user would actually see in an address bar.

const BASE = 36;
const T_MIN = 1;
const T_MAX = 26;
const SKEW = 38;
const DAMP = 700;
const INITIAL_BIAS = 72;
const INITIAL_N = 128;

function adapt(delta, numPoints, firstTime) {
  let d = firstTime ? Math.floor(delta / DAMP) : delta >> 1;
  d += Math.floor(d / numPoints);
  let k = 0;
  while (d > (((BASE - T_MIN) * T_MAX) >> 1)) {
    d = Math.floor(d / (BASE - T_MIN));
    k += BASE;
  }
  return k + Math.floor(((BASE - T_MIN + 1) * d) / (d + SKEW));
}

function digitValue(cp) {
  if (cp >= 0x30 && cp <= 0x39) return cp - 0x30 + 26; // 0-9
  if (cp >= 0x41 && cp <= 0x5a) return cp - 0x41; // A-Z
  if (cp >= 0x61 && cp <= 0x7a) return cp - 0x61; // a-z
  return BASE;
}

/** Decode a single punycode string (without the "xn--" prefix). Throws on invalid input. */
export function decodePunycode(input) {
  const output = [];
  const basicEnd = input.lastIndexOf('-');
  for (let j = 0; j < Math.max(basicEnd, 0); j++) {
    if (input.charCodeAt(j) >= 0x80) throw new RangeError('Invalid punycode: non-basic code point');
    output.push(input.charCodeAt(j));
  }

  let n = INITIAL_N;
  let i = 0;
  let bias = INITIAL_BIAS;

  for (let index = basicEnd > 0 ? basicEnd + 1 : 0; index < input.length; ) {
    const oldi = i;
    for (let w = 1, k = BASE; ; k += BASE) {
      if (index >= input.length) throw new RangeError('Invalid punycode: truncated');
      const digit = digitValue(input.charCodeAt(index++));
      if (digit >= BASE) throw new RangeError('Invalid punycode: bad digit');
      i += digit * w;
      const t = k <= bias ? T_MIN : k >= bias + T_MAX ? T_MAX : k - bias;
      if (digit < t) break;
      w *= BASE - t;
    }
    const outLen = output.length + 1;
    bias = adapt(i - oldi, outLen, oldi === 0);
    n += Math.floor(i / outLen);
    i %= outLen;
    output.splice(i++, 0, n);
  }
  return String.fromCodePoint(...output);
}

/** Decode one DNS label. Labels that are not punycode (or are malformed) are returned unchanged. */
export function toUnicodeLabel(label) {
  if (!/^xn--/i.test(label)) return label;
  try {
    return decodePunycode(label.slice(4).toLowerCase());
  } catch {
    return label;
  }
}

/** Decode every label of a hostname. */
export function toUnicodeHost(hostname) {
  return hostname.split('.').map(toUnicodeLabel).join('.');
}

export function isPunycodeHost(hostname) {
  return hostname.split('.').some((l) => /^xn--/i.test(l));
}
