import { describe, expect, it } from 'vitest';
import {
  LW_HARD_GROUP, LW_SRS_DEFAULTS, lwInSelection, lwIsHardWord, lwRelearnGap, lwReviewQueue, lwSessionAnswer,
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
