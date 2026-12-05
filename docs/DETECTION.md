# Detection catalogue

Every detector returns **signals**: `{ id, category, weight, severity, title, detail }`.
`scoring.js` de-duplicates by `id` (highest weight wins), sums the weights and caps the result at 100.

| Sensitivity | Suspicious ≥ | Dangerous ≥ |
|---|---|---|
| relaxed | 40 | 75 |
| **balanced** (default) | **30** | **60** |
| strict | 20 | 45 |

Severity labels (`low` < 20 ≤ `medium` < 40 ≤ `high` < 60 ≤ `critical`) are derived from weight and only affect display.

Brands flagged `common: true` (apple, slack, chase, steam…) are everyday words, so their fuzzy-match weights are scaled down (×0.6, visual ×0.8) to avoid flagging real sites such as `apply.com`.

## Lookalike domains — `src/lib/lookalike.js`

Run against the registrable domain. Domains that legitimately belong to a brand (see `brands.js`) are never flagged.

| id | Weight | Triggers on | Example |
|---|---|---|---|
| `lookalike-homograph` | 75 | Non-ASCII label that maps to a brand (Cyrillic/Greek look-alikes) | `xn--pple-43d.com` → "аpple" |
| `lookalike-visual` | 65 | ASCII swaps that look the same: `1/l/i`, `0/o`, `rn/m`, `vv/w`, `cl/d` … | `paypa1.com`, `rnicrosoft.com` |
| `lookalike-brand-subdomain` | 60 | Brand label appears only in a subdomain | `paypal.com.account-verify.tk` |
| `lookalike-typosquat` | 60 (dist 1) / 40 (dist 2, brand ≥ 8 chars) | Optimal-string-alignment distance from brand label (insert, delete, substitute, transpose) | `paypall.com`, `microsfot.com` |
| `lookalike-combosquat` | 46 | Hyphen-separated token equals brand | `paypal-secure-login.com` |
| `lookalike-brand-on-hosting` | 45 | Brand label used as a subdomain on a free host | `paypal.github.io` |
| `lookalike-contains-brand` | 36 | Label starts/ends with a brand (≥ 6 chars) | `securepaypal.net` |
| `lookalike-mixed-script` | 35 | One label mixes alphabets (Latin + Cyrillic …) | `gооgle` (Cyrillic о) |
| `lookalike-tld-swap` | 22 | Same label, different (non-official) domain | `paypal.net` |

Only the top two brand matches per domain are reported. Labels shorter than 4 characters are never matched.

## URL heuristics — `src/lib/url-heuristics.js`

| id | Weight | Triggers on |
|---|---|---|
| `url-userinfo` | 35 | `https://paypal.com@evil.tld/` |
| `url-ip-host` | 35 | Raw IP instead of a domain |
| `url-brand-open-redirect` | 30 | Brand domain carrying `?url=https://elsewhere` (known wrappers like `google.com/url`, `t.co` are exempt) |
| `url-brand-in-path` | 20 | Brand name in the path of an unrelated domain |
| `url-host-keywords` | 14 | ≥ 2 of login/verify/secure/account/update… in the hostname |
| `url-open-redirect-param` | 12 | `?next=`/`?redirect=` pointing to another domain |
| `url-punycode` | 12 | Any `xn--` label |
| `url-no-https` | 10 | `http:` |
| `url-suspicious-tld` | 10 | `.tk .ml .ga .cf .gq .top .xyz .click …` |
| `url-many-subdomains` | 10 | ≥ 4 subdomain labels |
| `url-shortener` | 8 | bit.ly, tinyurl, … |
| `url-long-host` | 8 | Host > 45 chars or ≥ 4 hyphens |
| `url-odd-port` | 8 | Port other than 80/443 |
| `url-free-hosting` | 6 | github.io, pages.dev, vercel.app, … |
| `url-very-long` | 5 | URL > 200 chars |

## Redirects — `src/lib/redirects.js`

Input is the ordered list of URLs the navigation passed through (`webRequest.onBeforeRedirect` for 30x hops, `webNavigation.onCommitted` + `client_redirect` qualifier for JS / meta-refresh hops).

| id | Weight | Triggers on |
|---|---|---|
| `redirect-from-brand` | 35 | Chain starts on a brand domain and ends on an unrelated one |
| `redirect-long-chain` | 22 | ≥ 5 redirects |
| `redirect-via-suspicious-hop` | 20 | An intermediate hop is an IP, an abused TLD, or a strong lookalike |
| `redirect-multi-domain` | 15 | ≥ 3 distinct registrable domains |
| `redirect-https-downgrade` | 15 | HTTPS hop followed by HTTP hop |
| `redirect-client-side` | 12 | Cross-domain JS / meta-refresh redirect |
| `redirect-chain` | 10 | 3–4 redirects |

Known benign wrappers (`t.co`, `l.facebook.com`, `google.com/url`, `youtu.be`, `lnkd.in` …) are listed in `KNOWN_REDIRECTORS` and are not treated as brand open-redirect abuse.

## Page behaviour — `src/lib/page-analysis.js`

Input is the *page snapshot* collected by `content/content.js`.

| id | Weight | Triggers on |
|---|---|---|
| `page-clickfix` | 60 | Text tells the user to press Win+R / open Terminal and paste, framed as "verify you are human" |
| `page-cross-domain-password` | 38 | Password form `action` is on a different registrable domain (not a known brand SSO) |
| `page-brand-impersonation` | 32 | Credential form + title/heading names a brand, but domain isn't the brand's |
| `page-cross-domain-card` | 30 | Card-number fields posting to another domain |
| `page-link-mismatch` | 18 / 25 | Link text looks like `bank.com`, href goes elsewhere (≥ 3 → 25) |
| `page-urgent-language` | 20 (with creds) / 8 | ≥ 2 urgency phrases ("account suspended", "verify within 24 hours") |
| `page-insecure-form` | 20 | HTTPS page whose credential form posts to HTTP |
| `page-http-sensitive` | 20 | Password/card fields on an HTTP page |
| `page-hidden-iframe` | 15 / 22 | Invisible cross-origin iframe(s) (≥ 3 → 22) |
| `page-meta-refresh` | 12 | `<meta refresh>` to another domain |
| `page-obfuscated-script` | 12 | ≥ 4 uses of eval/atob/unescape/fromCharCode on a login page |
| `page-sso-form` | 10 | Credential form posts to another *known* brand domain |
| `page-js-form-action` | 10 | `javascript:` form action with password field |
| `page-thin-login` | 8 | Login page with ≤ 3 links and placeholder `#` links |
| `page-contextmenu-blocked` | 6 | Right-click disabled on a login page |

## Limitations

- The **brand list** is small and hand-curated. Anything not on it is only caught by generic signals.
- **Public suffix handling** is simplified (see `domain.js`). Replace with the full PSL if you need exactness.
- Skeleton matching is a pragmatic subset of Unicode's confusables table, not the full UTS #39 data.
- Weights were chosen by hand against a small set of real-world examples; tune them against your own corpus.
- The analysis is stateless between navigations; it does not remember domains you have visited before.
