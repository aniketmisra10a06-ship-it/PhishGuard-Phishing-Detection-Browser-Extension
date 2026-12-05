/** Score thresholds per sensitivity setting. */
export const THRESHOLDS = {
  relaxed: { suspicious: 40, dangerous: 75 },
  balanced: { suspicious: 30, dangerous: 60 },
  strict: { suspicious: 20, dangerous: 45 },
};

/**
 * Combine signals into a 0-100 score and a verdict.
 * Signals with the same id are de-duplicated (highest weight wins) before summing.
 *
 * @param {import('./signals.js').Signal[]} signals
 * @param {'relaxed'|'balanced'|'strict'} [sensitivity]
 */
export function scoreSignals(signals, sensitivity = 'balanced') {
  const byId = new Map();
  for (const s of signals) {
    const prev = byId.get(s.id);
    if (!prev || s.weight > prev.weight) byId.set(s.id, s);
  }
  const unique = [...byId.values()].sort((a, b) => b.weight - a.weight);
  const score = Math.min(100, unique.reduce((sum, s) => sum + s.weight, 0));
  const t = THRESHOLDS[sensitivity] ?? THRESHOLDS.balanced;
  const verdict = score >= t.dangerous ? 'dangerous' : score >= t.suspicious ? 'suspicious' : 'safe';
  return { score, verdict, signals: unique, thresholds: t };
}
