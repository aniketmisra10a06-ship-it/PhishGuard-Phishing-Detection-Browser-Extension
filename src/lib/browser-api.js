// Chrome exposes `chrome.*`, Firefox exposes `browser.*` (and `chrome.*` as an alias).
// Both return Promises for the APIs this extension uses under Manifest V3.
export const api = globalThis.browser ?? globalThis.chrome;
