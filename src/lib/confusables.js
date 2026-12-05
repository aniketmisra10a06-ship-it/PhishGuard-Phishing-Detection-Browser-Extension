// Homoglyph handling. Two separate ideas live here:
//
// 1. toAsciiConfusable(): map non-Latin look-alike characters (Cyrillic "а",
//    Greek "ο" ...) onto the Latin letter they imitate. Used to catch IDN
//    homograph attacks such as "аpple.com" (Cyrillic а).
// 2. skeleton(): collapse characters that look alike *within ASCII* ("rn"/"m",
//    "1"/"l", "0"/"o") so "paypa1" and "rnicrosoft" reduce to the brand name.

const CONFUSABLE_MAP = {
  // Cyrillic
  а: 'a', в: 'b', с: 'c', ԁ: 'd', е: 'e', һ: 'h', і: 'i', ј: 'j', к: 'k', ӏ: 'l', м: 'm',
  н: 'h', о: 'o', р: 'p', ԛ: 'q', г: 'r', ѕ: 's', т: 't', ц: 'u', ѵ: 'v', ԝ: 'w', х: 'x', у: 'y',
  // Greek
  α: 'a', β: 'b', ε: 'e', ι: 'i', κ: 'k', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x', γ: 'y', ω: 'w',
  // Latin extended / IPA look-alikes
  ɑ: 'a', ɡ: 'g', ı: 'i', ɩ: 'l', ł: 'l', ɴ: 'n', ɵ: 'o', ƅ: 'b', ǀ: 'l', ⅼ: 'l', ⅰ: 'i', ꭰ: 'd',
  ø: 'o', đ: 'd', ħ: 'h', ŧ: 't',
  // Armenian / misc digits
  օ: 'o', ս: 'u', ո: 'n', ց: 'g', ɢ: 'g',
};

export function hasNonAscii(str) {
  return /[^ -~]/.test(str);
}

/** Map look-alike non-ASCII characters (and accented letters) to plain ASCII. */
export function toAsciiConfusable(str) {
  let out = '';
  for (const ch of str.normalize('NFKD')) {
    if (/\p{M}/u.test(ch)) continue; // drop combining accents
    out += CONFUSABLE_MAP[ch] ?? ch;
  }
  return out.toLowerCase();
}

const SCRIPTS = ['Latin', 'Cyrillic', 'Greek', 'Armenian', 'Hebrew', 'Arabic', 'Han', 'Hiragana', 'Katakana', 'Hangul', 'Thai', 'Devanagari'];

/** Which Unicode scripts are used in this string? (letters only) */
export function detectScripts(str) {
  const found = new Set();
  for (const script of SCRIPTS) {
    if (new RegExp(`\\p{Script=${script}}`, 'u').test(str)) found.add(script);
  }
  return found;
}

/**
 * Visual skeleton for ASCII strings: strings that a human would read the same
 * produce the same skeleton.  skeleton("paypa1") === skeleton("paypal").
 */
export function skeleton(str) {
  return toAsciiConfusable(str)
    .replace(/rn/g, 'm')
    .replace(/vv/g, 'w')
    .replace(/cl/g, 'd')
    .replace(/[il1|!]/g, 'l')
    .replace(/0/g, 'o')
    .replace(/5/g, 's')
    .replace(/\$/g, 's')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/8/g, 'b')
    .replace(/7/g, 't');
}
