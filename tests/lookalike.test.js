import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectLookalikes, osaDistance, protectedDomainsToBrands } from '../src/lib/lookalike.js';
import { BRANDS } from '../src/lib/brands.js';

const ids = (host, brands = BRANDS) => detectLookalikes(new URL(`https://${host}`).hostname, brands).map((s) => s.id);

test('osaDistance', () => {
  assert.equal(osaDistance('paypal', 'paypal'), 0);
  assert.equal(osaDistance('paypal', 'paypall'), 1);
  assert.equal(osaDistance('paypal', 'paypla'), 1); // transposition
  assert.equal(osaDistance('google', 'goggle'), 1);
});

test('genuine brand domains are never flagged', () => {
  for (const h of ['www.paypal.com', 'accounts.google.com', 'www.amazon.co.uk', 'login.microsoftonline.com', 'youtu.be', 'sbi.co.in']) {
    assert.deepEqual(ids(h), [], h);
  }
});

test('unrelated domains are not flagged', () => {
  for (const h of ['example.com', 'wikipedia.org', 'mozilla.org', 'news.ycombinator.com', 'apply.com', 'stackoverflow.com']) {
    assert.deepEqual(ids(h), [], h);
  }
});

test('IDN homograph (Cyrillic а in apple)', () => {
  assert.ok(ids('аpple.com').includes('lookalike-homograph'));
  assert.ok(ids('xn--pple-43d.com').includes('lookalike-homograph'));
});

test('visual substitution', () => {
  assert.ok(ids('paypa1.com').includes('lookalike-visual'));
  assert.ok(ids('rnicrosoft.com').includes('lookalike-visual'));
  assert.ok(ids('g00gle.com').includes('lookalike-visual'));
});

test('typosquatting', () => {
  assert.ok(ids('paypall.com').includes('lookalike-typosquat'));
  assert.ok(ids('microsfot.com').includes('lookalike-typosquat'));
  assert.ok(ids('netflixx.com').includes('lookalike-typosquat'));
});

test('combosquatting', () => {
  assert.ok(ids('paypal-secure-login.com').includes('lookalike-combosquat'));
  assert.ok(ids('securepaypal.net').includes('lookalike-contains-brand'));
});

test('brand placed in subdomain', () => {
  assert.ok(ids('paypal.com.account-verify.tk').includes('lookalike-brand-subdomain'));
  assert.ok(ids('microsoft.secure.example-host.com').includes('lookalike-brand-subdomain'));
});

test('TLD swap and free hosting', () => {
  assert.ok(ids('paypal.net').includes('lookalike-tld-swap'));
  assert.ok(ids('paypal.github.io').includes('lookalike-brand-on-hosting'));
});

test('custom protected domains', () => {
  const brands = [...BRANDS, ...protectedDomainsToBrands(['acmebank.com'])];
  assert.ok(ids('acmebamk.com', brands).includes('lookalike-typosquat'));
  assert.deepEqual(ids('acmebank.com', brands), []);
});
