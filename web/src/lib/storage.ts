// Local statistics and round progress, kept in this browser only. Every access is guarded: storage
// can be missing or throw (private mode, sandboxed frames), and the game must work without it.
import { emptyCompare, type CompareProgress } from './compare';
import { MAX_GUESSES } from './config';
import type { GameId, Mode, Round } from './types';

const PREFIX = 'cg1:';

function get<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function set(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* storage unavailable: progress is kept for this visit only */
  }
}

export interface Stats {
  played: number;
  won: number;
  /** dist[i] = rounds solved in i + 1 guesses */
  dist: number[];
  streak: number;
  maxStreak: number;
  lastPuzzle: number;
}

const emptyStats = (): Stats => ({ played: 0, won: 0, dist: [0, 0, 0, 0, 0, 0], streak: 0, maxStreak: 0, lastPuzzle: 0 });

export function loadStats(game: GameId, mode: Mode): Stats {
  // hinted: a count of rounds with tips, no longer kept; dropped from older saves.
  const { hinted: _old, ...s } = { ...emptyStats(), ...(get<Stats & { hinted?: number }>(`stats:${game}:${mode}`) ?? {}) };
  // Older saves counted wins. Recover consecutive finishes where dated history exists.
  if (mode === 'daily' && s.lastPuzzle && s.played > s.won && s.streak < s.played) {
    const history = loadHistory(game);
    let run = 1;
    while (run < s.played && Object.hasOwn(history, s.lastPuzzle - run)) run++;
    s.streak = Math.max(s.streak, run);
    s.maxStreak = Math.max(s.maxStreak, s.streak);
  }
  return s;
}

/** Records a finished round once. Streaks count consecutive daily puzzles finished. */
export function recordRound(r: Round): Stats {
  const s = loadStats(r.game, r.mode);
  if (r.mode === 'daily' && s.lastPuzzle >= r.puzzle) return s;
  s.played += 1;
  if (r.won) {
    s.won += 1;
    const n = Math.min(r.guesses.length + 1, s.dist.length);
    s.dist[n - 1] += 1;
  }
  if (r.mode === 'daily') {
    s.streak = s.lastPuzzle === r.puzzle - 1 ? s.streak + 1 : 1;
    s.maxStreak = Math.max(s.maxStreak, s.streak);
    s.lastPuzzle = r.puzzle;
    // Older saves may lack individual puzzle results.
    set(`hist:${r.game}`, { ...loadHistory(r.game), [r.puzzle]: r.won ? Math.min(r.guesses.length + 1, s.dist.length) : 0 });
  }
  set(`stats:${r.game}:${r.mode}`, s);
  if (r.mode === 'free' && r.won) {
    const solved = loadSolved(r.game);
    if (!solved.includes(r.answer)) set(`solved:${r.game}`, [...solved, r.answer]);
  }
  return s;
}

/** Daily results per puzzle number: guesses used (1..6), 0 = not solved. Rounds before this was kept are missing. */
export function loadHistory(game: GameId): Record<string, number> {
  const v = get<unknown>(`hist:${game}`);
  return validHistory(v) ? (v as Record<string, number>) : {};
}

/** The result of a daily, if the round saved in this browser is that puzzle's and has ended: guesses used (1..6),
 *  0 = not solved, null = not finished. */
export function dailyResult(game: GameId, puzzle: number): number | null {
  const r = loadDaily(game, puzzle);
  return r?.ended ? (r.won ? Math.min(r.guesses.length + 1, MAX_GUESSES) : 0) : null;
}

/** The player's own result for a past daily (Everyone yesterday): from the per-puzzle history, or from the saved
 *  round while today's has not started. 0 = not solved is a result, so `??`, not `||`. */
export function ownDailyResult(game: GameId, puzzle: number): number | null {
  return loadHistory(game)[puzzle] ?? dailyResult(game, puzzle);
}

// Compare has no country round, guess distribution or solved-country list.
// Keep its last pick and totals together so a partial write cannot count a pick twice.
const temporary: Partial<Record<Mode, CompareProgress>> = {};

export function isCompareTemporary(mode: Mode): boolean {
  return !!temporary[mode];
}

export function loadCompare(mode: Mode): CompareProgress {
  const saved = temporary[mode] ?? get<CompareProgress>('compare:' + mode);
  if (!saved || !validCompare(saved, mode)) return emptyCompare;
  // A legacy miss proves the last day was played. Earlier dates weren't stored.
  if (mode === 'daily' && !saved.streak) return { ...saved, streak: 1, best: Math.max(1, saved.best) };
  return saved;
}

export function saveCompare(mode: Mode, progress: CompareProgress) {
  try {
    window.localStorage.setItem(PREFIX + 'compare:' + mode, JSON.stringify(progress));
    delete temporary[mode];
  } catch {
    temporary[mode] = progress;
  }
}

/** All rounds finished in this browser, across challenges and modes. */
export function countRounds(): number {
  return loadCompare('daily').played + loadCompare('free').played +
    GAMES.reduce((n, g) => n + MODES.reduce((m, md) => m + loadStats(g as GameId, md as Mode).played, 0), 0);
}

/** Free play: the countries solved at least once in a challenge, for progress through all of them. */
export function loadSolved(game: GameId): string[] {
  const v = get<unknown>(`solved:${game}`);
  return validSolved(v) ? (v as string[]) : [];
}

/** The daily streak still alive today: finished up to yesterday's or today's puzzle, otherwise 0. */
export function currentStreak(game: GameId, today: number): number {
  const s = loadStats(game, 'daily');
  return s.lastPuzzle >= today - 1 ? s.streak : 0;
}

/** The daily round in progress (or finished) for a puzzle, so a reload keeps it. */
export function loadDaily(game: GameId, puzzle: number): Round | null {
  const r = get<Round>(`daily:${game}`);
  return r && r.mode === 'daily' && r.puzzle === puzzle ? r : null;
}

/** The free-play round in progress (or just finished), so a reload or a trip back keeps the same country. */
export function loadFree(game: GameId): Round | null {
  const r = get<Round>(`free:${game}`);
  return r && r.mode === 'free' && validRound(r, game, 'free') ? r : null;
}

/** Saves the current round of either mode after every change. */
export function saveRound(round: Round): void {
  // hint and tip2: tips opened, no longer kept; dropped from rounds saved before.
  const { hint: _h, tip2: _t, ...r } = round as Round & { hint?: boolean; tip2?: boolean };
  set(`${r.mode}:${r.game}`, r);
}

export function loadPref<T>(key: string, fallback: T): T {
  return get<T>(`pref:${key}`) ?? fallback;
}

export function savePref(key: string, value: unknown): void {
  set(`pref:${key}`, value);
}

// Export and import of everything this app keeps in the browser, as one JSON file, so a player can
// move their statistics to another browser or device. There is no account and no server copy.

const FILE_APP = 'country-game';
const FILE_FORMAT = 1;

export interface SaveFile {
  app: typeof FILE_APP;
  format: number;
  exported: string;
  data: Record<string, unknown>;
}

const GAMES = ['exports', 'power'];
const MODES = ['daily', 'free'];
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 1e7;

const questionId = (id: unknown) => typeof id === 'string' && /^Q[0-9]{3}$/.test(id);

function validCompare(value: unknown, mode: Mode): boolean {
  if (!value || typeof value !== 'object') return false;
  const s = value as CompareProgress;
  if (Object.keys(s).some((k) => !Object.hasOwn(emptyCompare, k) &&
        !(mode === 'daily' && k === 'previous') &&
        !(mode === 'free' && (k === 'remaining' || k === 'answered' || k === 'flipped'))) ||
      !questionId(s.id) ||
      ![s.played, s.correct, s.puzzle, s.streak, s.best].every(isCount) ||
      s.correct > s.played || s.streak > s.best || s.best > s.played) return false;
  const picked = s.pick === 0 || s.pick === 1;
  if (mode === 'daily') {
    const prev = s.previous;
    if (prev !== undefined && (!prev || s.played < 2 || !questionId(prev.id) ||
        (prev.pick !== 0 && prev.pick !== 1) || Object.keys(prev).length !== 2)) return false;
    return picked && s.played > 0 && s.puzzle >= s.played;
  }
  if (s.flipped !== undefined && typeof s.flipped !== 'boolean') return false;
  for (const list of [s.remaining, s.answered]) {
    if (list !== undefined && (!Array.isArray(list) || !list.every(questionId) || new Set(list).size !== list.length)) return false;
  }
  if (s.remaining?.includes(s.id) || (s.answered && (s.answered.length > s.played || (picked && !s.answered.includes(s.id))))) return false;
  return (s.pick === null || (picked && s.played > 0)) && s.puzzle === 0 && s.best <= s.correct;
}

function validStats(v: unknown): boolean {
  if (!v || typeof v !== 'object') return false;
  const s = v as Record<string, unknown>;
  return (
    ['played', 'won', 'streak', 'maxStreak', 'lastPuzzle'].every((k) => isCount(s[k])) &&
    Array.isArray(s.dist) &&
    s.dist.length === emptyStats().dist.length &&
    s.dist.every(isCount) &&
    (s.won as number) <= (s.played as number)
  );
}

function validRound(v: unknown, game: string, mode: string): boolean {
  if (!v || typeof v !== 'object') return false;
  const r = v as Record<string, unknown>;
  return (
    r.game === game &&
    r.mode === mode &&
    isCount(r.puzzle) &&
    typeof r.answer === 'string' &&
    Array.isArray(r.guesses) &&
    r.guesses.length <= MAX_GUESSES &&
    r.guesses.every((g) => typeof g === 'string') &&
    ['ended', 'won'].every((k) => typeof r[k] === 'boolean')
  );
}

function validHistory(v: unknown): boolean {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const e = Object.entries(v as Record<string, unknown>);
  return e.length <= 5000 && e.every(([k, n]) => /^[1-9][0-9]{0,5}$/.test(k) && typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 6);
}

function validSolved(v: unknown): boolean {
  return Array.isArray(v) && v.length <= 1000 && v.every((id) => typeof id === 'string' && /^[A-Za-z0-9_-]{1,12}$/.test(id));
}

/** Checks one saved entry. Unknown keys and malformed values are refused. */
export function validEntry(key: string, value: unknown): boolean {
  const [kind, a, b] = key.split(':');
  if (key === 'compare:daily' || key === 'compare:free') return validCompare(value, a as Mode);
  if (kind === 'stats') return key.split(':').length === 3 && GAMES.includes(a) && MODES.includes(b) && validStats(value);
  if (kind === 'daily' || kind === 'free') return GAMES.includes(a) && b === undefined && validRound(value, a, kind);
  if (kind === 'solved') return GAMES.includes(a) && b === undefined && validSolved(value);
  if (kind === 'hist') return GAMES.includes(a) && b === undefined && validHistory(value);
  if (key === 'pref:missTips') return isCount(value);
  if (kind === 'pref') return /^[a-z]{1,20}$/.test(a ?? '') && b === undefined && ['string', 'number', 'boolean'].includes(typeof value);
  return false;
}

function savedKeys(strict = false): string[] {
  try {
    const out: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k?.startsWith(PREFIX)) out.push(k.slice(PREFIX.length));
    }
    return out;
  } catch (error) {
    if (strict) throw error;
    return [];
  }
}

function snapshot(now: Date, strict: boolean): SaveFile {
  const data: Record<string, unknown> = {};
  for (const key of savedKeys(strict)) {
    if (key.startsWith('sent:')) continue;
    const value = get<unknown>(key);
    if (validEntry(key, value)) data[key] = value;
    else if (strict) throw new Error('Unreadable progress');
  }
  // A failed write may have left an older pick on disk, or no entry at all.
  // Export and Undo must preserve the same progress that Statistics displays.
  for (const mode of ['daily', 'free'] as const) {
    if (temporary[mode]) data['compare:' + mode] = temporary[mode];
  }
  return { app: FILE_APP, format: FILE_FORMAT, exported: now.toISOString(), data };
}

export function exportSave(now = new Date()): SaveFile {
  return snapshot(now, false);
}

export type ParseResult = { ok: true; file: SaveFile; rounds: number } | { ok: false; error: string };

/** Count completed rounds in a validated backup, including Compare picks. */
export function savedRounds(data: SaveFile['data']): number {
  return Object.entries(data)
    .filter(([k]) => k.startsWith('stats:') || k.startsWith('compare:'))
    .reduce((n, [, v]) => n + (v as Stats | CompareProgress).played, 0);
}

/** Parses and checks a save file without writing anything. */
export function parseSave(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'This file is not valid JSON.' };
  }
  const f = raw as Partial<SaveFile> | null;
  if (!f || typeof f !== 'object' || f.app !== FILE_APP || !f.data || typeof f.data !== 'object' || Array.isArray(f.data))
    return { ok: false, error: 'This is not a Game of Countries statistics file.' };
  if (f.format !== FILE_FORMAT) return { ok: false, error: 'This file comes from a newer version of the game.' };
  const data: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(f.data)) {
    if (!validEntry(k, v)) return { ok: false, error: `The file has an entry that does not check out (${k.slice(0, 40)}).` };
    data[k] = v;
  }
  const rounds = savedRounds(data);
  return { ok: true, file: { app: FILE_APP, format: FILE_FORMAT, exported: String(f.exported ?? ''), data }, rounds };
}

/** Capture every replaceable entry before importing. A partial backup is unsafe. */
export function recoverySave(): SaveFile {
  return snapshot(new Date(), true);
}

/** Write replacements before deleting obsolete entries. Undo successful writes on a storage error. */
export function applySave(file: SaveFile): 'saved' | 'unchanged' | 'incomplete' {
  const undo: Array<[string, string | null]> = [];
  try {
    const store = window.localStorage;
    // Keep sent markers so restoring a finished Daily never submits it again.
    const obsolete = savedKeys(true).filter((k) => !k.startsWith('sent:') && !Object.hasOwn(file.data, k));
    for (const [k, value] of Object.entries(file.data)) {
      const key = PREFIX + k;
      const previous = store.getItem(key);
      store.setItem(key, JSON.stringify(value));
      undo.push([key, previous]);
    }
    for (const k of obsolete) {
      const key = PREFIX + k;
      const previous = store.getItem(key);
      store.removeItem(key);
      undo.push([key, previous]);
    }
    delete temporary.daily;
    delete temporary.free;
    return 'saved';
  } catch {
    let complete = true;
    // Roll back in reverse order. A browser can also revoke storage access mid-import.
    for (const [key, previous] of undo.reverse()) {
      try {
        if (previous === null) window.localStorage.removeItem(key);
        else window.localStorage.setItem(key, previous);
      } catch {
        complete = false;
      }
    }
    return complete ? 'unchanged' : 'incomplete';
  }
}
