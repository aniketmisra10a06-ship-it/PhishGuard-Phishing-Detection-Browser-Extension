# Architecture

PhishGuard is a Manifest V3 extension built from one source tree (`src/`). `scripts/build.js` emits two packages that differ only in `manifest.json`:

| | Chrome / Edge / Brave | Firefox |
|---|---|---|
| Background | `background.service_worker` (ES module) | `background.scripts` (ES module event page) |
| Extras | `minimum_chrome_version` | `browser_specific_settings.gecko` (id, min version, `data_collection_permissions: none`) |

JavaScript uses `api = globalThis.browser ?? globalThis.chrome` (`src/lib/browser-api.js`). Both browsers return Promises from the APIs used here.

## Components

```
┌────────────────────┐   pageSnapshot    ┌──────────────────────────────┐
│ content/content.js │ ────────────────► │ background/background.js     │
│  (isolated world,  │ ◄──────────────── │  - webNavigation / webRequest │
│   reads DOM only)  │  verdict + banner │  - tab-state (session storage)│
└────────────────────┘                   │  - blocks via tabs.update()   │
                                         └───────────────┬──────────────┘
                                                         │ analyze()
                                         ┌───────────────▼──────────────┐
                                         │ lib/ (pure, unit-tested)     │
                                         │ lookalike · url-heuristics · │
                                         │ redirects · page-analysis ·  │
                                         │ scoring · analyzer           │
                                         └──────────────────────────────┘
 popup/   warning/   options/  ── talk to background via runtime.sendMessage
```

### Design decisions

- **Pure core.** `lib/` has no `chrome.*` access (only `settings.js` and `browser-api.js` do). `analyze({url, chain, snapshot, settings})` is a deterministic function → easy to test and reason about.
- **Dumb content script.** It only gathers facts. Content scripts can't use ES modules, and keeping logic out avoids duplicating it and keeps the page-facing surface small.
- **Non-blocking webRequest.** `onBeforeRedirect` is observe-only (works in MV3 on both browsers without `webRequestBlocking`). To stop a page, we navigate the tab to `warning/warning.html` with `tabs.update`.
- **Explainable output.** A report is `{url, hostname, registrable, verdict, score, signals[], chain[]}`; the UI only renders signals' `title`/`detail`.

## Navigation timeline

1. `webNavigation.onBeforeNavigate` (frame 0): reset in-flight redirect hops → analyse the bare URL → block if dangerous (nothing fetched yet).
2. `webRequest.onBeforeRedirect` (main_frame): append `{from → to}` to the in-flight chain → analyse the new target with the chain so far → block if dangerous.
3. `webNavigation.onCommitted`: if the navigation carries the `client_redirect` qualifier, stitch the previous page's chain in front (JS / meta-refresh redirect). Store the report, set the badge, block if dangerous.
4. Content script (`document_idle`): sends the snapshot; background re-analyses with page evidence and replies with a small result used for the banner. Re-sent (max 3×) when a password field appears later.

## State

Service workers are ephemeral, so per-tab data is mirrored into `storage.session` (RAM only; not exposed to content scripts):

- `report:<tabId>` latest report (chain included, so client-redirect stitching survives worker restarts)
- `bypass:<tabId>` registrable domains the user chose to continue to
- User settings live in `storage.local` under `settings`.

## Warning page and history

When the bad page had already committed, the tab history is `previous → bad → warning`, so **Take me to safety** calls `history.go(-2)` (`back=2` query param). When blocked before commit, it is `previous → warning` (`back=1`). If there is nothing to go back to the tab navigates to `about:blank`.

## Testing

- `tests/*.test.js` – `node --test`, covers the pure library (domains, punycode, confusables, lookalikes, URL heuristics, redirects, page analysis, scoring, end-to-end analyzer).
- Manual / E2E: load `dist/chrome` in Chromium with `--host-resolver-rules="MAP * 127.0.0.1"` and a local server to exercise lookalike hostnames without real DNS (Playwright works well for this).
