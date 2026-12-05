import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/lib/analyzer.js';
import { analyzeRedirects } from '../src/lib/redirects.js';
import { analyzePage } from '../src/lib/page-analysis.js';
import { analyzeUrlHeuristics } from '../src/lib/url-heuristics.js';
import { scoreSignals } from '../src/lib/scoring.js';

const sigIds = (signals) => signals.map((s) => s.id);

test('legitimate sites are safe', () => {
  for (const url of ['https://www.paypal.com/signin', 'https://github.com/login', 'https://en.wikipedia.org/wiki/Phishing', 'https://www.google.com/search?q=hello']) {
    const r = analyze({ url });
    assert.equal(r.verdict, 'safe', `${url}: ${JSON.stringify(sigIds(r.signals))}`);
  }
});

test('localhost and private addresses are not analysed', () => {
  assert.equal(analyze({ url: 'http://localhost:3000/login' }).verdict, 'safe');
  assert.equal(analyze({ url: 'http://192.168.0.1/admin' }).verdict, 'safe');
});

test('non-http URLs are unsupported', () => {
  assert.equal(analyze({ url: 'chrome://extensions' }).verdict, 'unsupported');
});

test('classic phishing URLs are dangerous', () => {
  const urls = [
    'https://paypa1.com/signin',
    'https://xn--pple-43d.com/login',
    'http://paypal.com.account-verify.tk/login',
    'https://microsfot.com/verify',
    'http://203.0.113.9/paypal/login',
  ];
  for (const url of urls) {
    const r = analyze({ url });
    assert.equal(r.verdict, 'dangerous', `${url} => ${r.verdict} ${r.score} ${JSON.stringify(sigIds(r.signals))}`);
  }
});

test('userinfo trick is flagged', () => {
  const ids = sigIds(analyzeUrlHeuristics(new URL('https://www.paypal.com@evil-site.xyz/login')));
  assert.ok(ids.includes('url-userinfo'));
});

test('user allowlist wins', () => {
  const r = analyze({ url: 'https://paypa1.com', settings: { allowlist: ['paypa1.com'] } });
  assert.equal(r.verdict, 'trusted');
});

test('sensitivity changes thresholds', () => {
  const url = 'https://paypal.net/login'; // tld-swap only (22)
  assert.equal(analyze({ url, settings: { sensitivity: 'balanced' } }).verdict, 'safe');
  assert.equal(analyze({ url, settings: { sensitivity: 'strict' } }).verdict, 'suspicious');
});

test('scoring de-duplicates by id and caps at 100', () => {
  const s = { id: 'a', category: 'url', weight: 60, severity: 'critical', title: '', detail: '' };
  const r = scoreSignals([s, { ...s, weight: 40 }, { ...s, id: 'b', weight: 90 }]);
  assert.equal(r.signals.length, 2);
  assert.equal(r.score, 100);
});

// ---- redirects --------------------------------------------------------------
const chain = (...urls) => urls.map((url, i) => ({ url, type: i ? 'server' : 'start' }));

test('plain same-site redirect is fine', () => {
  assert.deepEqual(analyzeRedirects(chain('http://example.com/', 'https://example.com/', 'https://www.example.com/')).map((s) => s.id), []);
});

test('long cross-domain chain', () => {
  const ids = sigIds(analyzeRedirects(chain('https://a-one.com', 'https://b-two.net', 'https://c-three.org', 'https://d-four.io', 'https://e-five.co', 'https://f-six.dev')));
  assert.ok(ids.includes('redirect-long-chain'));
  assert.ok(ids.includes('redirect-multi-domain'));
});

test('trusted brand forwarding to unrelated site (open redirect)', () => {
  const ids = sigIds(analyzeRedirects(chain('https://accounts.google.com/redirect?x=1', 'https://totally-other-site.xyz/login')));
  assert.ok(ids.includes('redirect-from-brand'));
});

test('known link wrappers are not penalised', () => {
  const ids = sigIds(analyzeRedirects(chain('https://t.co/abc', 'https://example.org/article')));
  assert.ok(!ids.includes('redirect-from-brand'));
});

test('https to http downgrade and suspicious hop', () => {
  const ids = sigIds(analyzeRedirects(chain('https://example.com/a', 'https://track.evil.tk/x', 'http://landing.example.net/')));
  assert.ok(ids.includes('redirect-https-downgrade'));
  assert.ok(ids.includes('redirect-via-suspicious-hop'));
});

test('open-redirect parameter on a brand domain', () => {
  const ids = sigIds(analyzeUrlHeuristics(new URL('https://www.paypal.com/r?url=https://evil-site.xyz/login')));
  assert.ok(ids.includes('url-brand-open-redirect'));
  const ids2 = sigIds(analyzeUrlHeuristics(new URL('https://www.google.com/url?q=https://example.org')));
  assert.ok(!ids2.includes('url-brand-open-redirect'));
});

// ---- page analysis ------------------------------------------------------------
test('password form posting to another domain', () => {
  const ids = sigIds(analyzePage({
    url: 'https://secure-portal.example-host.com/login',
    title: 'PayPal - Log in',
    forms: [{ action: 'https://collector.evil.xyz/post.php', hasPassword: true }],
    passwordFieldCount: 1,
  }));
  assert.ok(ids.includes('page-cross-domain-password'));
  assert.ok(ids.includes('page-brand-impersonation'));
});

test('real login page on its own domain has no page signals', () => {
  const ids = sigIds(analyzePage({
    url: 'https://github.com/login',
    title: 'Sign in to GitHub',
    forms: [{ action: 'https://github.com/session', hasPassword: true }],
    passwordFieldCount: 1,
    linkCount: 30,
  }));
  assert.deepEqual(ids, []);
});

test('link text / href mismatch, hidden iframe, clickfix', () => {
  const ids = sigIds(analyzePage({
    url: 'https://news.example.com/',
    links: [{ text: 'www.mybank.com', href: 'https://evil-site.xyz/' }, { text: 'index.js', href: 'https://example.com/index.js' }],
    iframes: [{ src: 'https://tracker.evil.xyz/f', hidden: true }],
    textSample: 'to verify you are human press windows key + r, then press ctrl+v and enter',
  }));
  assert.ok(ids.includes('page-link-mismatch'));
  assert.ok(ids.includes('page-hidden-iframe'));
  assert.ok(ids.includes('page-clickfix'));
});

test('http page with password field', () => {
  const ids = sigIds(analyzePage({ url: 'http://shop.example.com/login', passwordFieldCount: 1, forms: [{ action: 'http://shop.example.com/login', hasPassword: true }] }));
  assert.ok(ids.includes('page-http-sensitive'));
});

test('end-to-end: lookalike + cross-domain form = dangerous', () => {
  const r = analyze({
    url: 'https://secure-account-update.example-host.com/',
    chain: chain('https://bit.ly/3xyz', 'https://secure-account-update.example-host.com/'),
    snapshot: {
      url: 'https://secure-account-update.example-host.com/',
      title: 'Microsoft account sign in',
      forms: [{ action: 'https://drop.evil.xyz/p', hasPassword: true }],
      passwordFieldCount: 1,
    },
  });
  assert.equal(r.verdict, 'dangerous');
  assert.equal(r.stage, 'page');
});
