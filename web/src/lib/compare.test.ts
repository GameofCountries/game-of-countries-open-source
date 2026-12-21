import { describe, expect, it, vi } from 'vitest';
import { accuracy, answeredQuestions, choose, emptyCompare, nextComparison, practiceQuestion } from './compare';
import type { Comparison } from './types';

const question: Comparison = {
  id: 'Q001', period: '2024', question: 'Which country?', answer: 'AAA',
  options: [{ iso3: 'AAA', display: '2' }, { iso3: 'BBB', display: '1' }], sources: [['Measure', 'Test (2024).']], notes: [], explanation: 'Test',
};

describe('one-pick Compare', () => {
  it('requires a new Free play round before a second pick', () => {
    const pool = [question, { ...question, id: 'Q002' }];
    const start = { ...emptyCompare, id: question.id };
    const miss = choose(start, question, 1);
    expect(choose(miss, question, 0)).toBe(miss);
    expect(nextComparison(pool, miss)).toMatchObject({ id: 'Q002', pick: null, played: 1 });
  });

  it('starts a new Free play win streak after a miss and keeps the longest run', () => {
    const play = (s: typeof emptyCompare, pick: number) =>
      choose({ ...s, id: question.id, pick: null }, question, pick);
    const two = play(play(emptyCompare, 0), 0);
    expect(choose(two, question, 0)).toBe(two);
    const miss = play(two, 1);
    expect(miss).toMatchObject({ streak: 0, best: 2 });
    const restart = play(miss, 0);
    expect(restart).toMatchObject({ streak: 1, best: 2 });
    expect(play(play(restart, 0), 0)).toMatchObject({ played: 6, correct: 5, streak: 3, best: 3 });
  });

  it('draws each practice question once, shuffles sides separately and remembers a pick', () => {
    const pool = [question, { ...question, id: 'Q002' }, { ...question, id: 'Q003' }];
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.9);
    try {
      random.mockReturnValueOnce(0.4).mockReturnValueOnce(0.1);
      const first = nextComparison(pool, emptyCompare);
      expect(first).toMatchObject({ id: 'Q002', flipped: true });
      const displayed = practiceQuestion(pool, first)!;
      expect(displayed.options[1].iso3).toBe(question.answer);
      expect(question.options[0].iso3).toBe(question.answer);
      const answered = choose(first, displayed, 1);
      expect(answered).toMatchObject({ correct: 1, pick: 1, streak: 1, best: 1 });
      expect(practiceQuestion(pool, answered)).toEqual(displayed);
      const second = nextComparison(pool, answered);
      expect(second).toMatchObject({ id: 'Q003', flipped: false });
      const third = nextComparison(pool, choose(second, pool[2], 0));
      expect(third.id).toBe('Q001');
      random.mockReturnValue(0);
      const next = nextComparison(pool, choose(third, question, 0));
      expect(next.id).not.toBe(third.id);
      expect(next.remaining).toContain(third.id);
      const replay = choose(next, practiceQuestion(pool, next)!, 0);
      expect(next).toMatchObject({ streak: 3, best: 3 });
      expect(replay).toMatchObject({ played: 4, correct: 3, streak: 0, best: 3 });
      expect(replay.answered).toHaveLength(3);
      expect(accuracy(replay)).toBe('75%');
    } finally {
      random.mockRestore();
    }
  });

  it('uses the entire expanded bank and keeps progress from the older six-question format', () => {
    const old = { ...emptyCompare, id: 'Q011', played: 1, remaining: ['Q521', 'Q010', 'Q039', 'Q441'] };
    expect(answeredQuestions(old)).toEqual(['Q009']);
    const picked = choose(old, { ...question, id: old.id }, 1);
    expect(picked.answered).toEqual(['Q009', 'Q011']);
    expect(answeredQuestions({ ...old, played: 27 })).toHaveLength(6);
    const pool = Array.from({ length: 542 }, (_, i) => ({ ...question, id: 'Q' + String(i + 1).padStart(3, '0') }));
    let progress = picked;
    for (let i = 2; i < pool.length; i++) {
      const next = nextComparison(pool, progress);
      progress = choose(next, practiceQuestion(pool, next)!, 0);
    }
    expect(new Set(progress.answered).size).toBe(pool.length);
    expect(progress.played).toBe(pool.length);
  });

  it('prefers a different prompt and two fresh countries when available', () => {
    const fresh = { ...question, id: 'Q002', answer: 'CCC', question: 'Where?',
      options: [{ iso3: 'CCC', display: '2' }, { iso3: 'DDD', display: '1' }] };
    const pool = [question, { ...question, id: 'Q003', question: 'Where?' }, { ...fresh, id: 'Q004', question: question.question }, fresh];
    const last = choose({ ...emptyCompare, id: question.id }, question, 0);
    expect(nextComparison(pool, last).id).toBe(fresh.id);
  });
});
