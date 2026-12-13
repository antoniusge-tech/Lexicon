import { describe, expect, it } from 'vitest';
import {
  LW_HARD_GROUP, LW_SRS_DEFAULTS, lwActiveHardIds, lwInSelection, lwIsHardWord, lwMergeSession, lwRelearnGap, lwReviewQueue, lwSessionAnswer,
} from '../progress.ts';
import { lwFormsDeck } from '../forms.ts';

describe('lwSessionAnswer (in-session relearning)', () => {
  const q = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

  it('drops a word answered right the first time', () => {
    expect(lwSessionAnswer(q, {}, 'x', true)).toEqual({ queue: q, need: {}, done: true });
  });

  it('brings a missed word back after 3–5 cards', () => {
    expect(lwSessionAnswer(q, {}, 'x', false, 0).queue.indexOf('x')).toBe(3);
    expect(lwSessionAnswer(q, {}, 'x', false, 0.5).queue.indexOf('x')).toBe(4);
    expect(lwSessionAnswer(q, {}, 'x', false, 0.999).queue.indexOf('x')).toBe(5);
    expect(lwSessionAnswer(q, {}, 'x', false, 0).need).toEqual({ x: 2 });
  });

  it('needs two right answers in a row, and a miss starts the count again', () => {
    let r = lwSessionAnswer(q, {}, 'x', false, 0);
    r = lwSessionAnswer(r.queue, r.need, 'x', true, 0);
    expect(r.done).toBe(false);
    expect(r.need).toEqual({ x: 1 });
    expect(r.queue.filter((id) => id === 'x')).toHaveLength(1);
    r = lwSessionAnswer(r.queue, r.need, 'x', false, 0);
    expect(r.need).toEqual({ x: 2 });
    r = lwSessionAnswer(r.queue, r.need, 'x', true, 0);
    r = lwSessionAnswer(r.queue, r.need, 'x', true, 0);
    expect(r.done).toBe(true);
    expect(r.need).toEqual({});
    expect(r.queue).not.toContain('x');
  });

  it('puts the word at the end of a short queue (or alone in an empty one)', () => {
    expect(lwSessionAnswer(['a'], {}, 'x', false, 0).queue).toEqual(['a', 'x']);
    expect(lwSessionAnswer([], {}, 'x', false, 0).queue).toEqual(['x']);
  });

  it('gap stays within 3..5', () => {
    for (let i = 0; i <= 10; i++) expect([3, 4, 5]).toContain(lwRelearnGap(i / 10));
  });
});

describe('Difficult words', () => {
  it('a word is difficult after more than 4 lapses', () => {
    expect(lwIsHardWord(null)).toBe(false);
    expect(lwIsHardWord({ lapses: 4 })).toBe(false);
    expect(lwIsHardWord({ lapses: 5 })).toBe(true);
  });

  it('a mastered word is not difficult until it is forgotten again', () => {
    expect(lwIsHardWord({ lapses: 9, stability: 30 })).toBe(false);
    expect(lwIsHardWord({ lapses: 9, stability: 29 })).toBe(true);
    const ids = ['a', 'b', 'c'];
    expect([...lwActiveHardIds(ids, { a: { stability: 40 }, b: { stability: 2 } })]).toEqual(['b', 'c']);
    expect(lwActiveHardIds(undefined, {}).size).toBe(0);
  });

  it('LW_HARD_GROUP selects the listed words from any group', () => {
    const hard = new Set(['w2']);
    const w1 = { id: 'w1', groupId: 'g1' };
    const w2 = { id: 'w2', groupId: 'g2' };
    expect(lwInSelection(w1, ['g1'], hard)).toBe(true);
    expect(lwInSelection(w2, ['g1'], hard)).toBe(false);
    expect(lwInSelection(w2, ['g1', LW_HARD_GROUP], hard)).toBe(true);
    expect(lwInSelection(w2, [LW_HARD_GROUP], null)).toBe(false);
  });

  it('Review focus and the Forms deck include Difficult words', () => {
    const now = 1e12;
    const words = [{ id: 'w1', groupId: 'g1' }, { id: 'w2', groupId: 'g2' }];
    const progress = {
      w1: { due: now - 1, stability: 1, difficulty: 5, lastReview: now - 864e5 },
      w2: { due: now - 1, stability: 1, difficulty: 5, lastReview: now - 864e5 },
    };
    const base = { words, progress, now, scope: 'focus' as const, isPaused: () => false, srs: { ...LW_SRS_DEFAULTS, background: 0 } };
    expect(lwReviewQueue({ ...base, focus: ['g1'] }).focusDue).toBe(1);
    expect(lwReviewQueue({ ...base, focus: ['g1', LW_HARD_GROUP], hardIds: new Set(['w2']) }).focusDue).toBe(2);
    const fw = [{ id: 'w2', groupId: 'g2', word: 'casă', pos: 'noun' as const, forms: { gender: 'f', pl: 'case' } }];
    expect(lwFormsDeck(fw, [LW_HARD_GROUP], { w2: { due: now } }, 'ro', now, new Set(['w2'])).ready).toHaveLength(1);
    expect(lwFormsDeck(fw, [LW_HARD_GROUP], { w2: { due: now } }, 'ro', now).ready).toHaveLength(0);
  });
});

describe('lwMergeSession (the words of a Cards session changed)', () => {
  const s = {
    queue: ['c', 'b', 'd'], current: 'a',
    progress: { k: 'known' as const, b: 'unknown' as const }, need: { b: 2 },
  };

  it('keeps the card, order and answers, and mixes new words in', () => {
    const r = lwMergeSession(s, ['a', 'b', 'c', 'd', 'k', 'n'], true, () => 0);
    expect(r).toEqual({ ...s, queue: ['n', 'c', 'b', 'd'] });
  });

  it('drops words that are gone with their answers', () => {
    expect(lwMergeSession(s, ['a', 'c'], true)).toEqual({ queue: ['c'], current: 'a', progress: {}, need: {} });
  });

  it('keeps the card on screen when its word only left the pool, not when it was deleted', () => {
    expect(lwMergeSession(s, ['b', 'c', 'd', 'k'], true).current).toBe('a');
    const r = lwMergeSession(s, ['b', 'c', 'd', 'k'], false);
    expect(r.current).toBe('c');
    expect(r.queue).toEqual(['b', 'd']);
  });

  it('a finished session stays finished, and goes on when a word is added', () => {
    const end = { queue: [], current: null, progress: { a: 'known' as const }, need: {} };
    expect(lwMergeSession(end, ['a'], false)).toEqual(end);
    expect(lwMergeSession(end, ['a', 'n'], false).current).toBe('n');
  });
});
