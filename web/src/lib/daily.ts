// Daily puzzle numbering. Every player gets the same puzzle on the same calendar date in Brussels
// (Europe/Brussels: CET, UTC+1, in winter and CEST, UTC+2, in summer), so a new puzzle starts at
// midnight Brussels time all year, wherever the player is.

export const DAILY_TIME_ZONE = 'Europe/Brussels';

function fixedOffsetKey(d: Date): string {
  // Fallback when the browser has no time-zone data: CET without summer time.
  const t = new Date(d.getTime() + 3600000);
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}

let fmt: Intl.DateTimeFormat | null | undefined;

/** The calendar date (YYYY-MM-DD) in Brussels at instant d. */
export function dailyDateKey(d = new Date()): string {
  if (fmt === undefined) {
    try {
      fmt = new Intl.DateTimeFormat('en-CA', { timeZone: DAILY_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
    } catch {
      fmt = null;
    }
  }
  if (!fmt) return fixedOffsetKey(d);
  const p = Object.fromEntries(fmt.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

function dayNumber(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}

/** Puzzle 1 is on the epoch date. Earlier dates give puzzle 1 too. */
export function puzzleNumber(epoch: string, today = dailyDateKey()): number {
  return Math.max(1, dayNumber(today) - dayNumber(epoch) + 1);
}
