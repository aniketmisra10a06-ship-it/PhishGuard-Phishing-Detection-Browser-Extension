import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitHost, getRegistrableDomain, isPrivateHost, parseUrl } from '../src/lib/domain.js';
import { decodePunycode, toUnicodeHost } from '../src/lib/punycode.js';
import { skeleton, toAsciiConfusable } from '../src/lib/confusables.js';

test('registrable domain handles multi-part suffixes', () => {
  assert.equal(getRegistrableDomain('www.example.com'), 'example.com');
  assert.equal(getRegistrableDomain('a.b.example.co.uk'), 'example.co.uk');
  assert.equal(getRegistrableDomain('paypal-login.pages.dev'), 'paypal-login.pages.dev');
  assert.equal(getRegistrableDomain('login.paypal.com.evil.tk'), 'evil.tk');
});

test('splitHost returns subdomains and suffix', () => {
  const p = splitHost('paypal.com.secure.evil.tk');
  assert.equal(p.sld, 'evil');
  assert.equal(p.suffix, 'tk');
  assert.deepEqual(p.subdomains, ['paypal', 'com', 'secure']);
});

test('IP addresses and private hosts', () => {
  assert.equal(splitHost('203.0.113.9').isIp, true);
  assert.equal(isPrivateHost('localhost'), true);
  assert.equal(isPrivateHost('192.168.1.5'), true);
  assert.equal(isPrivateHost('intranet'), true);
  assert.equal(isPrivateHost('example.com'), false);
  assert.equal(isPrivateHost('8.8.8.8'), false);
});

test('parseUrl rejects non-http schemes', () => {
  assert.equal(parseUrl('javascript:alert(1)'), null);
  assert.equal(parseUrl('chrome://settings'), null);
  assert.ok(parseUrl('https://example.com'));
});

test('punycode decoding', () => {
  assert.equal(decodePunycode('pple-43d'), 'аpple'); // Cyrillic а
  assert.equal(toUnicodeHost('xn--pple-43d.com'), 'аpple.com');
  assert.equal(toUnicodeHost('xn--nope!!.com'), 'xn--nope!!.com'); // malformed: unchanged
  assert.equal(decodePunycode('mnchen-3ya'), 'münchen');
});

test('confusables and skeleton', () => {
  assert.equal(toAsciiConfusable('аpple'), 'apple');
  assert.equal(skeleton('paypa1'), skeleton('paypal'));
  assert.equal(skeleton('rnicrosoft'), skeleton('microsoft'));
  assert.equal(skeleton('g00gle'), skeleton('google'));
  assert.notEqual(skeleton('example'), skeleton('paypal'));
});
