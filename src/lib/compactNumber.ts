/**
 * Compact counter format used by seat gift counters and broadcast prizes:
 * 0, 6, 24, 999, 1.4K, 21.3K, 999.9K, 1.2M
 */
export function formatCompact(value: number): string {
  const n = Math.max(0, Math.floor(value));
  if (n < 1000) return String(n);
  if (n < 1_000_000) {
    const k = n / 1000;
    return `${k < 100 ? k.toFixed(1).replace(/\.0$/, '') : Math.round(k)}K`;
  }
  const m = n / 1_000_000;
  return `${m < 100 ? m.toFixed(1).replace(/\.0$/, '') : Math.round(m)}M`;
}
