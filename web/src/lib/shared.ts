// Everyone's daily results: anonymous counts kept by the site's Worker (worker/index.ts). Each browser
// sends one result per daily puzzle; nothing identifies the player. Without the Worker (local dev, a
// plain static host) the requests fail and the game hides the section.
import { MAX_GUESSES } from './config';
import type { Challenge, GameId, Round } from './types';

/** [not solved, solved in 1, ..., solved in 6] */
export type DayCounts = number[];
export interface SharedDaily {
  today: number;
  days: Record<string, DayCounts>;
}

const sentKey = (game: GameId, puzzle: number) => `cg1:sent:${game}:${puzzle}`;

/** The daily result being sent, if any: everyone's results wait for it, so they include the player's own. */
let sending: Promise<unknown> | null = null;
/** When this page last sent a daily result. The browser may keep a GET of everyone's results for 60 seconds
 *  (the Worker's Cache-Control), so a copy read just before the result was sent would leave it out. */
let sentAt = 0;
/** Resolves once no result is on its way (at most `max` ms). */
export function afterSend(max = 2000): Promise<void> {
  const p = sending;
  if (!p) return Promise.resolve();
  return Promise.race([p.then(() => undefined, () => undefined), new Promise<void>((r) => window.setTimeout(r, max))]);
}

/** Sends a finished daily round once per browser. Fails silently. */
export function sendDaily(r: Round): void {
  if (r.mode !== 'daily' || !r.ended) return;
  try {
    if (window.localStorage.getItem(sentKey(r.game, r.puzzle))) return;
    window.localStorage.setItem(sentKey(r.game, r.puzzle), '1');
  } catch {
    return; // without storage there is no way to send only once
  }
  const result = r.won ? Math.min(r.guesses.length + 1, MAX_GUESSES) : 0;
  const p = fetch('/api/daily', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ game: r.game, puzzle: r.puzzle, result }),
    keepalive: true,
  })
    .then(() => {
      sentAt = Date.now();
    })
    .catch(() => {})
    .finally(() => {
      if (sending === p) sending = null;
    });
  sending = p;
}

/** Daily answers from the Worker: today's and past puzzles only, never a future one. */
export interface DailyAnswers {
  today: number;
  exports: Record<string, string>;
  power: Record<string, string>;
}

const answersCache = new Map<number, Promise<DailyAnswers | null>>();

/** Answers up to puzzle n (the server's today if that is earlier). A failed request is not cached. */
export function fetchAnswers(n: number): Promise<DailyAnswers | null> {
  const hit = answersCache.get(n);
  if (hit) return hit;
  const p = fetch(`/api/answers?n=${n}`)
    .then((res) => (res.ok ? res.json() : null))
    .then((j: DailyAnswers | null) => (j && typeof j.today === 'number' && j.exports && j.power ? j : null))
    .catch(() => null)
    .then((j) => {
      // Not kept when it failed, or when the server is not at puzzle n yet (a device clock a little ahead just
      // before midnight), so the next request asks again.
      if (!j || j.today < n || !j.exports[n] || !j.power[n]) answersCache.delete(n);
      return j;
    });
  answersCache.set(n, p);
  return p;
}

export async function fetchDaily(game: GameId): Promise<SharedDaily | null> {
  try {
    // Just after a result was sent, ask the server again instead of the browser's copy, so it includes it.
    const fresh = sentAt > 0 && Date.now() - sentAt < 61_000;
    const res = await fetch(`/api/daily?game=${game}`, fresh ? { cache: 'no-cache' } : undefined);
    if (!res.ok) return null;
    const j = (await res.json()) as SharedDaily;
    return j && typeof j.today === 'number' && j.days && typeof j.days === 'object' ? j : null;
  } catch {
    return null;
  }
}

export interface DaySummary {
  puzzle: number;
  players: number;
  solved: number;
  /** share of solvers per guess count, 1..6 */
  dist: number[];
  /** mean guesses among solvers */
  mean: number | null;
}

export function summarise(puzzle: number, d: DayCounts | undefined): DaySummary {
  const c = d ?? [];
  const dist = Array.from({ length: MAX_GUESSES }, (_, i) => c[i + 1] ?? 0);
  const solved = dist.reduce((a, b) => a + b, 0);
  const players = solved + (c[0] ?? 0);
  const mean = solved ? dist.reduce((a, n, i) => a + n * (i + 1), 0) / solved : null;
  return { puzzle, players, solved, dist, mean };
}

/** How a feedback note fared: stored, no connection, too many notes from this connection, or a server error. */
export type FeedbackResult = 'sent' | 'offline' | 'busy' | 'server';

/** Sends an anonymous feedback note. */
export async function sendFeedback(text: string, game: Challenge, mode: string): Promise<FeedbackResult> {
  try {
    const res = await fetch('/api/feedback', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, game, mode }) });
    return res.ok ? 'sent' : res.status === 429 ? 'busy' : 'server';
  } catch {
    return 'offline';
  }
}
