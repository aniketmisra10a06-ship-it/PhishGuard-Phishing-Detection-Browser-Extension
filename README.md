# 🛡️ PhishGuard

<img width="128" height="128" alt="image" src="https://github.com/user-attachments/assets/f2e999de-2f94-498f-aa71-aa5c287511c2" />


[![CI](https://github.com/YOUR-USERNAME/phishguard/actions/workflows/ci.yml/badge.svg)](https://github.com/YOUR-USERNAME/phishguard/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-green)
![Browsers](https://img.shields.io/badge/Chrome%20%7C%20Edge%20%7C%20Brave%20%7C%20Firefox-supported-informational)

**A privacy-first phishing detection extension for Chrome and Firefox.**
PhishGuard analyses every page as it loads — the URL, the redirect chain and the page's own behaviour — and
stops you with a full-page warning *before* you can type a password into a fake site.

- 🔍 **Lookalike domains** – homograph (`аpple.com` with a Cyrillic "а"), visual swaps (`paypa1.com`, `rnicrosoft.com`), typosquats, combosquats, brand-in-subdomain tricks
- 🔀 **Redirect analysis** – long chains, cross-domain hops, HTTPS→HTTP downgrades, open-redirect abuse of trusted brands, JS/meta-refresh redirects
- 🧪 **Page behaviour** – passwords posted to a different site, fake brand login pages, hidden iframes, link text ≠ link target, fake-CAPTCHA "ClickFix" lures
- 🚫 **Blocks before you interact** – dangerous verdicts replace the page with a clear explanation
- 🔒 **100 % local** – no network requests, no telemetry, no accounts. Nothing about your browsing leaves your device

> ⚠️ PhishGuard is a heuristic defence-in-depth layer, **not** a replacement for your browser's built-in Safe Browsing / SmartScreen, a password manager, or MFA/passkeys. See [Limitations](#limitations).

---

## Table of contents

- [How it works](#how-it-works)
- [Install (development)](#install-development)
- [Usage](#usage)
- [Detection signals](#detection-signals)
- [Configuration](#configuration)
- [Project layout](#project-layout)
- [Development](#development)
- [Privacy & security](#privacy--security)
- [Limitations](#limitations)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)

## How it works

```
 user clicks link
        │
        ▼
 webNavigation.onBeforeNavigate ──► analyse URL (lookalike + URL heuristics) ─┐
        │                                                                      │
        ▼                                                                      │
 webRequest.onBeforeRedirect  ───► analyse each redirect hop + chain ─────────┤  score ≥ threshold?
        │                                                                      │        │
        ▼                                                                      │        ▼
 webNavigation.onCommitted    ───► full chain + client-side redirects ────────┤   ┌───────────────┐
        │                                                                      │   │ full-page     │
        ▼                                                                      │   │ warning       │
 content script (DOM facts)   ───► forms, links, iframes, text ───► analyse ──┘   │ (warning.html)│
                                                                                   └───────────────┘
```

1. **Before the request** the URL alone is scored. Obvious lookalikes are blocked without a single byte being fetched.
2. **During redirects** every hop is scored as it happens, so a chain that ends on a phishing page is stopped mid-flight.
3. **After load** a tiny content script summarises the page (forms, links, frames, visible text) and sends it to the background script, which scores it again with the extra evidence.
4. All signals are summed into a **0–100 risk score** → `safe` / `suspicious` / `dangerous`. *Suspicious* pages get an in-page banner and a toolbar badge; *dangerous* pages are blocked.

All detection code lives in [`src/lib`](src/lib) as pure functions with no browser dependencies, so it is fully unit-tested in Node. Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/DETECTION.md](docs/DETECTION.md).

## Install (development)

Requirements: Node.js ≥ 20.

```bash
git clone https://github.com/YOUR-USERNAME/phishguard.git
cd phishguard
npm install
npm run build        # outputs dist/chrome and dist/firefox
```

### Chrome / Edge / Brave

1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select **`dist/chrome`** (or `src/` for live development).

### Firefox (115+)

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…** and choose **`dist/firefox/manifest.json`**.
3. Firefox treats MV3 host permissions as optional: open `about:addons` → PhishGuard → **Permissions** and allow *Access your data for all websites*. Without it the extension cannot see navigations.

### Packaged builds

`npm run package` creates `dist/phishguard-chrome-vX.Y.Z.zip` and `dist/phishguard-firefox-vX.Y.Z.zip` (requires the `zip` command). Tagged releases publish these automatically via GitHub Actions.

## Usage

| What you see | Meaning |
|---|---|
| No badge | No threats detected |
| Orange **?** badge + yellow banner | Suspicious: don't enter passwords or payment details |
| Red **!** badge + full-page warning | Dangerous: the page was blocked |

Click the toolbar icon to see the risk score, **why** the page was flagged, and the redirect chain. From there you can **trust a site** (adds it to your allow-list). On the warning page choose **Take me to safety** or, if you're sure, **Continue anyway**.

## Detection signals

| Category | Examples | Typical weight |
|---|---|---|
| **Lookalike** | IDN homograph of a known brand · `paypa1.com` · `gooogle.com` · `paypal-secure-login.com` · `paypal.com.evil.tk` · `paypal.github.io` | 22 – 75 |
| **URL** | `user@host` trick · raw IP host · punycode · no HTTPS · abused TLD (`.tk`, `.top`…) · URL shortener · many subdomains · odd port | 5 – 35 |
| **Redirect** | ≥ 3 / ≥ 5 hops · ≥ 3 domains · trusted brand → unrelated site · HTTPS→HTTP · suspicious intermediate hop · open-redirect parameter | 10 – 35 |
| **Page** | password posted to another domain · brand-impersonating login · hidden cross-origin iframe · link text ≠ href · urgent language · obfuscated scripts · fake-CAPTCHA "ClickFix" | 6 – 60 |

Scores are added (identical signals de-duplicated) and capped at 100. Default thresholds: **≥ 30 suspicious**, **≥ 60 dangerous** (configurable: relaxed 40/75 · strict 20/45). The full catalogue with weights is in [docs/DETECTION.md](docs/DETECTION.md).

## Configuration

Open the extension's **Settings** page:

- **Protection enabled** – master switch
- **Block dangerous pages** – full-page warning vs. badge only
- **Analyse page contents** – the DOM-based checks
- **Sensitivity** – relaxed / balanced / strict
- **Protected domains** – add your bank or employer; PhishGuard flags look-alikes of *them* too
- **Trusted sites** – domains that are never analysed

## Project layout

```
src/
├── manifest.json          Chrome MV3 manifest (Firefox variant generated at build time)
├── background/            service worker: navigation hooks, state, blocking
├── content/content.js     collects page facts (no logic, no imports)
├── lib/                   pure detection engine (unit-tested)
│   ├── analyzer.js        orchestrates everything → report
│   ├── lookalike.js       homograph / typosquat / combosquat detection
│   ├── url-heuristics.js  structural URL red flags
│   ├── redirects.js       redirect-chain analysis
│   ├── page-analysis.js   DOM-snapshot analysis
│   ├── scoring.js         signals → score → verdict
│   └── brands.js, domain.js, punycode.js, confusables.js …
├── popup/  warning/  options/   UI pages
└── icons/
scripts/                   build + icon generation
tests/                     node:test unit tests
docs/                      architecture, detection catalogue, privacy
.github/                   CI, release workflow, issue/PR templates
```

## Development

```bash
npm test          # unit tests (node:test, no dependencies)
npm run lint      # ESLint
npm run build     # build dist/chrome + dist/firefox
npm run check     # lint + test + build (what CI runs)
```

Useful tips:

- Load `src/` directly as an unpacked Chrome extension and click the reload icon after edits.
- Service-worker console: `chrome://extensions` → PhishGuard → **service worker**.
- Adding a brand? Edit [`src/lib/brands.js`](src/lib/brands.js) and add a test in `tests/lookalike.test.js`.
- Tuning a weight? Update the table in [docs/DETECTION.md](docs/DETECTION.md) and the tests together.

## Privacy & security

- No remote requests of any kind: all analysis happens in the browser. There is no server component.
- Permissions: `webNavigation`, `webRequest` (observe-only, not blocking), `storage`, and host access to `http(s)://*/*` so pages can be inspected.
- Page-controlled strings are rendered with `textContent` only; the extension-page CSP forbids inline/remote script.
- The content script runs in an isolated world and only *reads* the DOM.
- Per-tab verdicts are kept in `storage.session` (memory, cleared when the browser closes). Only your settings are persisted.

Report vulnerabilities privately — see [SECURITY.md](SECURITY.md). More in [docs/PRIVACY.md](docs/PRIVACY.md).

## Limitations

PhishGuard is intentionally small and explainable. Know what it **can't** do:

- **Heuristics, not a threat feed.** A phishing page on an unrelated, "clean" domain with no suspicious behaviour will not be flagged. Pair it with Safe Browsing.
- **Fixed brand list** (~65 brands + your protected domains). Impersonation of other brands is only caught via generic signals.
- **Simplified public-suffix handling.** A compact suffix list is bundled instead of the full Public Suffix List. Obscure suffixes may be mis-split.
- **False positives happen**, especially on typosquat-like real domains (add them to the allow-list, or [open a false-positive report](.github/ISSUE_TEMPLATE/false_positive.md)).
- **Single-page apps**: only the initial load (plus late-appearing password fields) is analysed, not later `pushState` navigations.
- **Evasion**: determined attackers can cloak content from extensions. Treat the verdict as a warning light, not a guarantee.
- Firefox's `webRequest` hooks cannot cancel requests in this non-blocking design; blocking is done by redirecting the tab to the warning page.

## Roadmap

- [ ] Optional, opt-in feed of known-bad domains (local file / user-supplied URL)
- [ ] Full Public Suffix List
- [ ] Analyse SPA route changes (`history.pushState`)
- [ ] Detect clipboard-write abuse via a MAIN-world hook (ClickFix)
- [ ] QR-code / punycode-in-email-link helpers
- [ ] Localisation (`_locales`)
- [ ] Store listings (Chrome Web Store, AMO)

## Contributing

Contributions are very welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md). Good first issues: new brands, new test cases for real-world phishing patterns, translations.

## License

[MIT](LICENSE) © PhishGuard contributors
