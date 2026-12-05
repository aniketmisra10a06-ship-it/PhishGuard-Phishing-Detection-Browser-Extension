# Privacy

**PhishGuard does not collect, transmit or sell any data.** There is no server, no analytics, no crash reporting and no remote configuration.

## What the extension reads

| Data | Why | Where it goes |
|---|---|---|
| URL of each top-level navigation + redirect hops | Lookalike / redirect analysis | Processed in memory; latest per-tab verdict kept in `storage.session` (RAM, cleared when the browser closes) |
| Page summary: form actions, field types (password/card), link texts + targets (first 300), iframe sources, headings, first ~4 000 characters of visible text, inline-script pattern counts | Page-behaviour analysis | Sent from the content script to the extension's own background script, analysed, **not stored** |
| Your settings (sensitivity, allow-list, protected domains) | Configuration | `storage.local` on your device |

Form **values** (what you type) are never read — only the *presence and type* of fields and where the form submits to.

## Permissions

- `webNavigation`, `webRequest` – observe navigations and redirects (no blocking, no request modification)
- `storage` – settings and per-tab session state
- Host access `http://*/*`, `https://*/*` – required to run the content script and see redirect targets

## Verifying

The extension makes no `fetch`/`XMLHttpRequest`/`WebSocket` calls. You can confirm with:

```bash
grep -rnE "fetch\(|XMLHttpRequest|WebSocket|sendBeacon" src/ || echo "no network code"
```

Contributions that add network access will not be accepted by default (see [CONTRIBUTING.md](../CONTRIBUTING.md)).
