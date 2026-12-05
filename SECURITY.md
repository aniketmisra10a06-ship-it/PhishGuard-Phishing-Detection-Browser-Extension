# Security Policy

## Supported versions

Only the latest release receives security fixes.

| Version | Supported |
|---|---|
| latest `0.x` | ✅ |
| older | ❌ |

## Reporting a vulnerability

**Please do not open a public issue for security problems.**

Use GitHub's private reporting: **Security → Advisories → "Report a vulnerability"** on this repository.
(Maintainers: replace this paragraph with a security contact email if you prefer.)

Please include:

- A description of the issue and its impact
- Steps to reproduce / a proof of concept
- Affected browser(s) and extension version

You can expect an acknowledgement within **3 business days** and a status update within **10 business days**. We will credit reporters in the release notes unless you prefer to stay anonymous.

## What counts as a vulnerability here

- A web page can execute script in extension context, read extension storage, or spoof/suppress PhishGuard's warning UI
- A crafted URL or page can crash or hang the extension (regex/CPU denial of service)
- Data leaving the device (the extension must make **no** network requests)
- Permissions broader than documented

## What is *not* a vulnerability

- A phishing page that evades detection — please open a regular **false-negative** issue (these are expected for a heuristic tool; see *Limitations* in the README)
- False positives

## Design notes for researchers

- All page-derived strings are rendered with `textContent`.
- Extension pages use `script-src 'self'; object-src 'self'`.
- The content script only reads the DOM and exchanges JSON with the background script; the background validates `sender.frameId`/`sender.tab` for page snapshots.
