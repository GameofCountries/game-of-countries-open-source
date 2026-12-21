import type { Comparison } from './types';

export interface CompareProgress {
  played: number;
  correct: number;
  id: string;
  pick: number | null;
  puzzle: number;
  streak: number;
  best: number;
  // The immediately preceding Daily, only when played on consecutive days.
  previous?: { id: string; pick: number };
  // Free play only. Older saves used the original option order.
  answered?: string[];
  remaining?: string[];
  flipped?: boolean;
}

export const emptyCompare: CompareProgress = {
  played: 0, correct: 0, id: '', pick: null, puzzle: 0, streak: 0, best: 0,
};

export function accuracy({ played, correct }: CompareProgress) {
  return played ? Math.round(100 * correct / played) + '%' : '–';
}

// The older six-question format saved the unused IDs, but not a list of past picks.
// Recover only known questions. Never credit repeated attempts as additional questions.
const legacyIds = ['Q009', 'Q011', 'Q521', 'Q010', 'Q039', 'Q441'];
export function answeredQuestions(s: CompareProgress): string[] {
  if (s.answered) return s.answered;
  if (!s.played) return [];
  if (legacyIds.includes(s.id)) {
    if (s.played >= legacyIds.length) return legacyIds;
    const remaining = s.remaining;
    if (remaining) {
      const known = legacyIds.filter((id) => !remaining.includes(id) && (id !== s.id || s.pick !== null));
      if (known.length <= s.played) return known;
    }
  }
  return s.pick !== null ? [s.id] : [];
}

export function choose(s: CompareProgress, q: Comparison, pick: number): CompareProgress {
  if (!q.options[pick] || s.pick !== null || s.id !== q.id) return s;
  const won = q.options[pick].iso3 === q.answer;
  const streak = won ? s.streak + 1 : 0;
  const ids = answeredQuestions(s);
  return {
    ...s, pick, played: s.played + 1, correct: s.correct + Number(won),
    streak, best: Math.max(s.best, streak),
    answered: ids.includes(q.id) ? ids : [...ids, q.id],
    remaining: s.answered ? s.remaining : undefined,
  };
}

// The first pass is the unanswered set. Only later passes need their own queue.
export function nextComparison(pool: Comparison[], s: CompareProgress): CompareProgress {
  const answered = new Set(answeredQuestions(s));
  const unseen = pool.filter((q) => !answered.has(q.id));
  const remaining = new Set(s.remaining);
  const rest = pool.filter((q) => remaining.has(q.id));
  const draw = unseen.length ? unseen : rest.length ? rest : pool;
  const previous = pool.find((q) => q.id === s.id);
  const choices = draw.length > 1 ? draw.filter((q) => q.id !== s.id) : draw;
  // Prefer a new pair of countries and a different prompt when the pass allows.
  const fresh = previous ? choices.filter((q) => q.question !== previous.question &&
    q.options.every((o) => previous.options.every((p) => p.iso3 !== o.iso3))) : choices;
  const candidates = fresh.length ? fresh : choices;
  const { id } = candidates[Math.floor(Math.random() * candidates.length)];
  return {
    ...s, id, pick: null, answered: [...answered], flipped: Math.random() < 0.5,
    remaining: unseen.length ? undefined : draw.filter((item) => item.id !== id).map((item) => item.id),
  };
}

export function practiceQuestion(pool: Comparison[], progress: CompareProgress) {
  const q = pool.find((item) => item.id === progress.id);
  return q && progress.flipped ? { ...q, options: [...q.options].reverse() } : q;
}
