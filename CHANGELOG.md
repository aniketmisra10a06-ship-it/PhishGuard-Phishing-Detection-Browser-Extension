# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0] - 2026-12-05

### Added
- Manifest V3 extension for Chrome/Chromium and Firefox (built from one source tree).
- Lookalike-domain detection: IDN homographs, visual substitutions, typosquats, combosquats, brand-in-subdomain, TLD swaps, brands on free hosting, mixed-script labels.
- URL heuristics: `@`-credentials, IP hosts, punycode, HTTP, abused TLDs, shorteners, excessive subdomains, odd ports, open-redirect parameters.
- Redirect-chain analysis for server (30x) and client-side (JS / meta refresh) redirects, including brand → unrelated-site open-redirect abuse and HTTPS downgrades.
- Page-behaviour analysis: cross-domain password/card posts, brand impersonation, hidden iframes, link-text mismatch, urgency language, obfuscated scripts, ClickFix-style fake CAPTCHAs.
- Risk scoring with relaxed / balanced / strict sensitivity.
- Full-page warning with "continue anyway", in-page banner, toolbar badge, popup with reasons + redirect chain, options page (allow-list, protected domains).
- Unit tests (`node:test`), ESLint, build/package scripts, GitHub Actions CI and release workflows.

[Unreleased]: https://github.com/YOUR-USERNAME/phishguard/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/YOUR-USERNAME/phishguard/releases/tag/v0.1.0
