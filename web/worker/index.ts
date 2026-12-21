// Game of Countries Worker: serves the static site, a small anonymous counter of daily results, and
// feedback notes (/api/feedback: free text, time, game and mode, kept for up to 12 months).
// The Worker adds no IP address, cookie or player ID. Each finished daily round adds 1 to
// the count for (game, puzzle, guesses needed). Anyone can send a result, so the totals are indicative.
// Tips opened are not counted.
//
// The hosted release supplies an answer lookup. Local builds serve only static assets.
//
// POSTs are rate-limited per IP address with Cloudflare's rate limiting binding. The address is only
// the counter's key inside Cloudflare; this Worker does not store it. The counters are approximate and
// kept per Cloudflare location (Cloudflare docs), which is enough to stop a script flooding the counts.
//
// GET /api/daily is kept in this Worker instance's memory for CACHE_MS, so a traffic spike reads D1 about
// once a minute per instance instead of once per player (the free plan allows 5 million rows read a day).
// A result posted to the same instance is added to its copy at once, so a player sees their own result.
import { puzzleNumber } from '../src/lib/daily';

interface D1Result<T> {
  results: T[];
}
interface D1Stmt {
  bind(...v: unknown[]): D1Stmt;
  run(): Promise<unknown>;
  all<T>(): Promise<D1Result<T>>;
}
interface D1 {
  prepare(sql: string): D1Stmt;
  batch(s: D1Stmt[]): Promise<unknown>;
}
interface RateLimit {
  limit(o: { key: string }): Promise<{ success: boolean }>;
}
interface Env {
  ASSETS: { fetch(r: Request): Promise<Response> };
  DB?: D1;
  RL_RESULTS?: RateLimit;
  RL_FEEDBACK?: RateLimit;
}

export function createWorker(provider?: { epoch: string; answer(game: string, puzzle: number): string }) {
  const EPOCH = provider?.epoch ?? '';
  const GAMES = ['exports', 'power'];
  const MAX_GUESSES = 6;
  // Today and yesterday: all the site shows. Statistics has everyone's results for those two dailies, and a round is
  // only ever played on today's answer. Older counts stay in the database.
  const DAYS = 2;
  const SCHEMA =
    'CREATE TABLE IF NOT EXISTS daily_results (game TEXT NOT NULL, puzzle INTEGER NOT NULL, result INTEGER NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (game, puzzle, result))';

  const FEEDBACK_SCHEMA =
    'CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL, game TEXT, mode TEXT, text TEXT NOT NULL)';
  const FEEDBACK_MAX = 2000;
  // Allow for a missed Sunday and D1's longest recovery window within the 12-month promise.
  // 320 days + two weeks + 30 days = 364 days. UTC ISO timestamps sort chronologically.
  const FEEDBACK_KEEP_MS = 320 * 24 * 3600 * 1000;
  const CACHE_MS = 60_000;

  /** {puzzle: [not solved, solved in 1, ..., solved in 6]} */
  type Days = Record<number, number[]>;
  /** Everyone's results per game, as last read from D1 by this instance. */
  const cache = new Map<string, { at: number; today: number; days: Days }>();
  let schemaReady = false;

  const json = (body: unknown, status = 200, cache = 'no-store') =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json', 'cache-control': cache, 'x-content-type-options': 'nosniff' },
    });

  async function post(req: Request, db: D1): Promise<Response> {
    const text = await req.text();
    if (text.length > 200) return json({ error: 'too large' }, 413);
    let b: { game?: unknown; puzzle?: unknown; result?: unknown };
    try {
      b = JSON.parse(text);
    } catch {
      return json({ error: 'bad json' }, 400);
    }
    const today = puzzleNumber(EPOCH);
    const { game, puzzle, result } = b;
    // Only today's puzzle, or yesterday's for a round finished just after midnight.
    if (typeof game !== 'string' || !GAMES.includes(game)) return json({ error: 'game' }, 400);
    if (typeof puzzle !== 'number' || !Number.isInteger(puzzle) || puzzle < Math.max(1, today - 1) || puzzle > today) return json({ error: 'puzzle' }, 400);
    if (typeof result !== 'number' || !Number.isInteger(result) || result < 0 || result > MAX_GUESSES) return json({ error: 'result' }, 400);
    await db.batch([
      db.prepare(SCHEMA),
      db
        .prepare('INSERT INTO daily_results (game, puzzle, result, n) VALUES (?, ?, ?, 1) ON CONFLICT (game, puzzle, result) DO UPDATE SET n = n + 1')
        .bind(game, puzzle, result),
    ]);
    schemaReady = true;
    const c = cache.get(game);
    if (c) (c.days[puzzle] = c.days[puzzle] || Array(MAX_GUESSES + 1).fill(0))[result] += 1;
    return json({ ok: true });
  }

  async function feedback(req: Request, db: D1): Promise<Response> {
    const raw = await req.text();
    if (raw.length > FEEDBACK_MAX * 2 + 200) return json({ error: 'too large' }, 413);
    let b: { text?: unknown; game?: unknown; mode?: unknown };
    try {
      b = JSON.parse(raw);
    } catch {
      return json({ error: 'bad json' }, 400);
    }
    const text = typeof b.text === 'string' ? b.text.trim() : '';
    if (!text || text.length > FEEDBACK_MAX) return json({ error: 'text' }, 400);
    const game = typeof b.game === 'string' && GAMES.includes(b.game) ? b.game : null;
    const mode = b.mode === 'daily' || b.mode === 'free' ? b.mode : null;
    await db.batch([
      db.prepare(FEEDBACK_SCHEMA),
      db.prepare('INSERT INTO feedback (ts, game, mode, text) VALUES (?, ?, ?, ?)').bind(new Date().toISOString(), game, mode, text),
    ]);
    return json({ ok: true });
  }

  async function get(url: URL, db: D1, now = Date.now()): Promise<Response> {
    const game = url.searchParams.get('game') ?? '';
    if (!GAMES.includes(game)) return json({ error: 'game' }, 400);
    const today = puzzleNumber(EPOCH);
    const hit = cache.get(game);
    if (hit && hit.today === today && now - hit.at < CACHE_MS) return json({ today, days: hit.days }, 200, 'public, max-age=60');
    if (!schemaReady) {
      await db.prepare(SCHEMA).run();
      schemaReady = true;
    }
    const rows = await db
      .prepare('SELECT puzzle, result, n FROM daily_results WHERE game = ? AND puzzle > ? ORDER BY puzzle DESC')
      .bind(game, today - DAYS)
      .all<{ puzzle: number; result: number; n: number }>();
    const days: Days = {};
    for (const r of rows.results) {
      const d = (days[r.puzzle] = days[r.puzzle] || Array(MAX_GUESSES + 1).fill(0));
      d[r.result] += r.n;
    }
    cache.set(game, { at: now, today, days });
    return json({ today, days }, 200, 'public, max-age=60');
  }

  /** Return at most today and yesterday. */
  function answers(url: URL): Response {
    const today = puzzleNumber(EPOCH);
    const asked = Number(url.searchParams.get('n'));
    const last = Number.isInteger(asked) && asked >= 1 ? Math.min(asked, today) : today;
    const out: Record<string, Record<number, string>> = { exports: {}, power: {} };
    for (const g of GAMES) {
      if (!provider) return json({ error: 'not configured' }, 503);
      for (let p = Math.max(1, last - DAYS + 1); p <= last; p++) out[g][p] = provider.answer(g, p);
    }
    return json({ today, epoch: EPOCH, ...out }, 200, 'public, max-age=60');
  }

  /** false when this address went over its limit; true when there is no limiter (local dev). */
  async function allowed(req: Request, rl: RateLimit | undefined): Promise<boolean> {
    if (!rl) return true;
    const ip = req.headers.get('cf-connecting-ip') ?? 'unknown';
    try {
      return (await rl.limit({ key: ip })).success;
    } catch {
      return true;
    }
  }

  return {
    async scheduled({ scheduledTime }: { scheduledTime: number }, env: Env): Promise<void> {
      if (!env.DB) throw new Error('Feedback cleanup needs the D1 binding');
      const db = env.DB;
      const cutoff = new Date(scheduledTime - FEEDBACK_KEEP_MS).toISOString();
      // Safe on a new database or a retry. Surface failures in Cloudflare's trigger history.
      await db.batch([
        db.prepare(FEEDBACK_SCHEMA),
        db.prepare('CREATE INDEX IF NOT EXISTS feedback_ts ON feedback(ts)'),
        db.prepare('DELETE FROM feedback WHERE ts <= ?').bind(cutoff),
      ]);
    },

    async fetch(req: Request, env: Env): Promise<Response> {
      const url = new URL(req.url);
      if (!provider && url.pathname.startsWith('/api/')) return json({ error: 'not configured' }, 503);
      if (url.pathname === '/api/answers') {
        if (req.method !== 'GET') return json({ error: 'method' }, 405);
        return answers(url);
      }
      if (url.pathname === '/api/daily') {
        if (!env.DB) return json({ error: 'not configured' }, 503);
        try {
          if (req.method === 'POST') {
            if (!(await allowed(req, env.RL_RESULTS))) return json({ error: 'too many requests' }, 429);
            return await post(req, env.DB);
          }
          if (req.method === 'GET') return await get(url, env.DB);
          return json({ error: 'method' }, 405);
        } catch {
          return json({ error: 'unavailable' }, 503);
        }
      }
      if (url.pathname === '/api/feedback') {
        if (!env.DB) return json({ error: 'not configured' }, 503);
        if (req.method !== 'POST') return json({ error: 'method' }, 405);
        if (!(await allowed(req, env.RL_FEEDBACK))) return json({ error: 'too many requests' }, 429);
        try {
          return await feedback(req, env.DB);
        } catch {
          return json({ error: 'unavailable' }, 503);
        }
      }
      return env.ASSETS.fetch(req);
    },
  };
}

export default createWorker();
