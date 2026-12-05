import { afterEach, describe, expect, it } from 'vitest';
import { lwSetCurrentLang } from '../lang.js';
import {
  lwBlankSentence, lwLeafGroups, lwParseImportLine, lwWordForms, lwWordKey, lwWordOfTheDay,
} from '../words.ts';

afterEach(() => lwSetCurrentLang('en'));

describe('Import lines', () => {
  it('reads all seven columns', () => {
    expect(lwParseImportLine('a lucra | a lu.kra | работать | Eu lucrez aici. | Я работаю здесь. | verb | lucrez, lucrează, lucreze, lucrat', 'ro')).toEqual({
      word: 'a lucra', ipa: 'a lu.kra', tr: 'работать', example: 'Eu lucrez aici.', exampleTr: 'Я работаю здесь.', pos: 'verb',
      forms: { pres1: 'lucrez', pres3: 'lucrează', subj3: 'lucreze', part: 'lucrat' },
    });
  });

  it('reads noun forms in slot order (gender, plural)', () => {
    expect(lwParseImportLine('casă | | дом | O casă mare. | Большой дом. | noun | f, case', 'ro')!.forms)
      .toEqual({ gender: 'f', pl: 'case' });
  });

  it('takes the language from the current one by default', () => {
    lwSetCurrentLang('ro');
    expect(lwParseImportLine('tren | | поезд | Un tren. | Поезд. | noun | n, trenuri')!.forms).toEqual({ gender: 'n', pl: 'trenuri' });
  });

  it('English has no form slots, so the 7th column is dropped', () => {
    expect(lwParseImportLine('go | ɡoʊ | идти | I go. | Я иду. | verb | went, gone', 'en')!.forms).toBeUndefined();
  });

  it('five or six columns: pos is optional and normalised', () => {
    expect(lwParseImportLine('cat | kæt | кот | The cat sleeps. | Кот спит.', 'en')).toEqual({
      word: 'cat', ipa: 'kæt', tr: 'кот', example: 'The cat sleeps.', exampleTr: 'Кот спит.', pos: '', forms: undefined,
    });
    expect(lwParseImportLine('cat | | кот | | | Noun ', 'en')!.pos).toBe('noun');
    expect(lwParseImportLine('cat | | кот | | | animal', 'en')!.pos).toBe('');
  });

  it('two to four columns fill the first fields', () => {
    expect(lwParseImportLine('cat | кот')).toEqual({ word: 'cat', ipa: '', tr: 'кот', example: '', exampleTr: '' });
    expect(lwParseImportLine('cat|kæt|кот')).toEqual({ word: 'cat', ipa: 'kæt', tr: 'кот', example: '', exampleTr: '' });
    expect(lwParseImportLine('  cat  |  kæt |  кот | The cat. ')).toEqual({ word: 'cat', ipa: 'kæt', tr: 'кот', example: 'The cat.', exampleTr: '' });
  });

  it('keeps empty fields empty', () => {
    expect(lwParseImportLine('cat | | кот | | ', 'en')).toEqual({
      word: 'cat', ipa: '', tr: 'кот', example: '', exampleTr: '', pos: '', forms: undefined,
    });
  });

  it('ignores columns after the 7th', () => {
    const row = lwParseImportLine('casă | | дом | | | noun | f, case | Home | extra', 'ro')!;
    expect(row.word).toBe('casă');
    expect(row.forms).toEqual({ gender: 'f', pl: 'case' });
    expect(Object.keys(row).sort()).toEqual(['example', 'exampleTr', 'forms', 'ipa', 'pos', 'tr', 'word']);
  });

  it('a line without | is not a word', () => {
    expect(lwParseImportLine('cat')).toBeNull();
    expect(lwParseImportLine('')).toBeNull();
  });
});

describe('duplicate key', () => {
  it('ignores case, spacing, apostrophes, cedillas and edge punctuation', () => {
    expect(lwWordKey('  Look   UP! ')).toBe('look up');
    expect(lwWordKey('don’t')).toBe("don't");
    expect(lwWordKey('don`t')).toBe("don't");
    expect(lwWordKey('şcoală')).toBe(lwWordKey('școală'));
    expect(lwWordKey('«Bună ziua»')).toBe('bună ziua');
    expect(lwWordKey(null)).toBe('');
  });
});

describe('leaf groups', () => {
  it('keeps only groups without subgroups', () => {
    const groups = [{ id: 'a' }, { id: 'b', parentId: 'a' }, { id: 'c', parentId: 'a' }, { id: 'd', parentId: null }];
    expect(lwLeafGroups(groups).map((g) => g.id)).toEqual(['b', 'c', 'd']);
    expect(lwLeafGroups([])).toEqual([]);
  });
});

describe('Fill blank', () => {
  it('lists the English inflections of a word', () => {
    expect(lwWordForms('Study')).toEqual(expect.arrayContaining(['study', 'studies', 'studied', 'studying']));
    expect(lwWordForms('decide')).toEqual(expect.arrayContaining(['decided', 'deciding', 'decides']));
    expect(lwWordForms('  ')).toEqual([]);
  });

  it('splits the sentence at the first form of the word', () => {
    expect(lwBlankSentence('She studies hard, and studies more.', 'study'))
      .toEqual({ before: 'She ', matched: 'studies', after: ' hard, and studies more.' });
    expect(lwBlankSentence('We decided to stay.', 'decide'))
      .toEqual({ before: 'We ', matched: 'decided', after: ' to stay.' });
  });

  it('matches whole words only', () => {
    expect(lwBlankSentence('The category is wide.', 'cat')).toBeNull();
  });

  it('returns null without a sentence or a word', () => {
    expect(lwBlankSentence('', 'cat')).toBeNull();
    expect(lwBlankSentence('A cat.', '')).toBeNull();
  });

  it('Romanian matches by stem', () => {
    expect(lwBlankSentence('Am văzut casele noastre.', 'casă')).toBeNull();
    lwSetCurrentLang('ro');
    expect(lwBlankSentence('Am văzut casele noastre.', 'casă'))
      .toEqual({ before: 'Am văzut ', matched: 'casele', after: ' noastre.' });
  });
});

describe('word of the day', () => {
  const now = Date.UTC(2026, 11, 5, 12);
  const day = 86400000;
  const words = [{ id: 'c' }, { id: 'a' }, { id: 'b' }, { id: 'd' }];
  const progress = {
    a: { stability: 5, difficulty: 5, due: now - day, lastReview: now - 6 * day, reps: 2 }, // due
    b: { stability: 40, difficulty: 3, due: now + 30 * day, lastReview: now - 10 * day, reps: 6 }, // mastered
  };

  it('is the same all day and needs no storage', () => {
    expect(lwWordOfTheDay(words, progress, '2026-12-05', now)).toBe(lwWordOfTheDay(words, progress, '2026-12-05', now + 3600000));
  });

  it('prefers due or learning words', () => {
    for (const date of ['2026-12-05', '2026-12-06', '2026-12-07']) {
      expect(lwWordOfTheDay(words, progress, date, now)!.id).toBe('a');
    }
  });

  it('then new words, then any word', () => {
    expect(['a', 'c', 'd']).toContain(lwWordOfTheDay(words, { b: progress.b }, '2026-12-05', now)!.id);
    expect(lwWordOfTheDay([{ id: 'b' }], progress, '2026-12-05', now)!.id).toBe('b');
  });

  it('is null without words', () => {
    expect(lwWordOfTheDay([], progress, '2026-12-05', now)).toBeNull();
  });
});
