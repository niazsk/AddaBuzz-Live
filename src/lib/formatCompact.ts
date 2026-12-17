const compactFormatter = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 2,
});

/**
 * UI-only display helper for balances: 1000 -> 1K, 1500 -> 1.5K,
 * 280000 -> 280K, 1250000 -> 1.25M, 1e9 -> 1B.
 * Never use for storage or math — always keep the full number there.
 */
export function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return compactFormatter.format(value);
}
