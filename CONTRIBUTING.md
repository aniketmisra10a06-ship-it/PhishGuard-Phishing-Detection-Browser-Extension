# Contributing to PhishGuard

Thanks for helping make phishing harder! This guide gets you from clone to pull request.

## Setup

```bash
git clone https://github.com/YOUR-USERNAME/phishguard.git
cd phishguard
npm install
npm run check      # lint + tests + build — must pass before you open a PR
```

Load `src/` (Chrome) or `dist/firefox/manifest.json` (Firefox) as described in the [README](README.md#install-development).

## Where things live

- **Detection logic** → `src/lib/` (pure functions, no `chrome.*`). Almost every change belongs here, with a test.
- **Browser glue** → `src/background/`, `src/content/`
- **UI** → `src/popup/`, `src/warning/`, `src/options/`

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/DETECTION.md](docs/DETECTION.md) first.

## Ground rules

1. **No network calls, ever.** The privacy promise ("nothing leaves your device") is the product. PRs adding telemetry or remote lookups by default will be declined; opt-in features are discussed in an issue first.
2. **Untrusted input.** Anything derived from a page (titles, link text, URLs) must be inserted with `textContent`/`createElement`, never `innerHTML`.
3. **No new runtime dependencies** unless there is a strong reason. The extension ships zero third-party code.
4. **Explainable signals.** Every signal needs a stable `id`, a weight, a human-readable `title` and `detail`. If a user can't understand why they were warned, the signal is not ready.
5. **Test it.** Add a positive test (it detects the bad thing) **and** a negative test (a real legitimate site is not flagged).

## Adding a brand

Edit `src/lib/brands.js`:

```js
{ name: 'Acme Bank', labels: ['acmebank'], domains: ['acmebank.com', 'acmebank.co.uk'] },
```

- `labels` are the second-level names (≥ 4 characters) used for look-alike matching.
- `domains` must list **every** legitimate registrable domain, otherwise real pages will be flagged.
- Set `common: true` if the name is an ordinary word (e.g. "apple", "slack").
- If a real unrelated site is falsely flagged, add it to `KNOWN_SAFE_LOOKALIKES`.

## Adding or tuning a signal

1. Implement it in the appropriate module under `src/lib/`, returning `makeSignal(...)`.
2. Add tests in `tests/`.
3. Document it in the table in `docs/DETECTION.md` (id, weight, rationale).
4. Check that the legitimate-site tests in `tests/analyzer.test.js` still pass.

## Commit & PR conventions

- Small, focused PRs. Conventional-style titles are appreciated (`feat:`, `fix:`, `docs:`, `test:`, `chore:`).
- Update `CHANGELOG.md` under **Unreleased**.
- Fill in the PR template; link the issue.
- CI (lint, tests, build for both browsers) must be green.

## Reporting false positives / false negatives

Use the issue templates. Include the URL (redact anything sensitive), the verdict, the score, and the signals listed in the popup. For vulnerabilities, **do not** open a public issue — see [SECURITY.md](SECURITY.md).

## Code style

- ES modules, 2-space indent, single quotes, semicolons (see `.editorconfig`, `eslint.config.js`).
- Content scripts must stay self-contained (no `import`).

By contributing you agree your work is licensed under the [MIT License](LICENSE) and that you will follow the [Code of Conduct](CODE_OF_CONDUCT.md).
