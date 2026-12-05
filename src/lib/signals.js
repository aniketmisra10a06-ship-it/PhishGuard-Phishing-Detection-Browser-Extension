/**
 * A "signal" is one piece of evidence that a page may be phishing.
 * Every detector returns an array of signals; scoring.js sums them.
 *
 * @typedef {Object} Signal
 * @property {string} id        Stable machine-readable id (used for de-duplication and tests)
 * @property {'lookalike'|'redirect'|'url'|'page'} category
 * @property {number} weight    0-100 contribution to the risk score
 * @property {'low'|'medium'|'high'|'critical'} severity
 * @property {string} title     Short human-readable headline
 * @property {string} detail    One-sentence explanation shown to the user
 * @property {string} [evidence] Optional extra context (e.g. the matched brand)
 */

export function severityFor(weight) {
  if (weight >= 60) return 'critical';
  if (weight >= 40) return 'high';
  if (weight >= 20) return 'medium';
  return 'low';
}

/** @returns {Signal} */
export function makeSignal(id, category, weight, title, detail, evidence) {
  const signal = { id, category, weight, severity: severityFor(weight), title, detail };
  if (evidence) signal.evidence = evidence;
  return signal;
}
