import { afterEach, describe, expect, it } from 'vitest';
import { lwSetCurrentLang } from '../lang.js';
import {
  lwBackupData, lwBlankSentence, lwExportGroupLabel, lwExportLine, lwExportWords, lwExportWordsText,
  lwLeafGroups, lwParseImportLine, lwWordForms, lwWordKey, lwWordOfTheDay,
} from '../words.ts';
import type { Activity, Group, Progress, Word } from '../types.ts';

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

  it('a trailing | adds no column', () => {
    expect(lwParseImportLine('cat | кот |')).toEqual({ word: 'cat', ipa: '', tr: 'кот', example: '', exampleTr: '' });
    expect(lwParseImportLine('cat | kæt | кот |')).toEqual({ word: 'cat', ipa: 'kæt', tr: 'кот', example: '', exampleTr: '' });
    expect(lwParseImportLine('house |')).toEqual({ word: 'house', ipa: '', tr: '', example: '', exampleTr: '' });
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

describe('export', () => {
  const groups = [
    { id: 'g1', name: 'Verbs', userId: 'me', shared: false },
    { id: 'g2', name: 'Home', userId: 'me', shared: false, parentId: 'g3' },
    { id: 'g3', name: 'Nouns', userId: 'me', shared: false },
    { id: 'g4', name: 'Shared', userId: 'admin', shared: true },
  ] as Group[];
  const lucra = {
    id: 'w1', userId: 'me', shared: false, groupId: 'g1', lang: 'ro', word: 'a lucra', ipa: 'a lukra', tr: 'работать',
    example: 'Eu lucrez aici.', exampleTr: 'Я работаю здесь.', pos: 'verb',
    forms: { pres1: 'lucrez', pres3: 'lucrează', subj3: 'lucreze', part: 'lucrat' },
  } as Word;
  const casa = { id: 'w2', userId: 'me', shared: false, groupId: 'g2', lang: 'ro', word: 'casă', tr: 'дом', pos: 'noun', forms: { gender: 'f', pl: 'case' } } as Word;
  const tren = { id: 'w3', userId: 'admin', shared: true, groupId: 'g4', lang: 'ro', word: 'tren', tr: 'поезд' } as Word;
  const masa = { id: 'w4', userId: 'admin', shared: true, groupId: 'g4', lang: 'ro', word: 'masă', tr: 'стол' } as Word;
  const day = 86400000;
  const p = (wordId: string) => ({ wordId, due: day, reps: 1, lapses: 0, stability: 2, difficulty: 5 }) as Progress;
  const progress = { w1: p('w1'), 'w1~forms': p('w1~forms'), w3: p('w3') };

  it('labels a subgroup with its parent', () => {
    expect(lwExportGroupLabel(groups, 'g2')).toBe('Nouns / Home');
    expect(lwExportGroupLabel(groups, 'g1')).toBe('Verbs');
    expect(lwExportGroupLabel(groups, 'nope')).toBe('');
  });

  it('a line reads back in Import as the same word', () => {
    for (const w of [lucra, casa, tren]) {
      const back = lwParseImportLine(lwExportLine(w, 'Group', 'ro'), 'ro')!;
      expect(back.word).toBe(w.word);
      expect(back.ipa).toBe(w.ipa || '');
      expect(back.tr).toBe(w.tr || '');
      expect(back.example).toBe(w.example || '');
      expect(back.exampleTr).toBe(w.exampleTr || '');
      expect(back.pos).toBe(w.pos || '');
      expect(back.forms).toEqual(w.forms);
    }
  });

  it('keeps the group in the 8th column, which Import skips', () => {
    const line = lwExportLine(casa, 'Nouns / Home', 'ro');
    expect(line).toBe('casă |  | дом |  |  | noun | f, case | Nouns / Home');
    expect(line.split('|')).toHaveLength(8);
  });

  it('keeps separators and line breaks out of the cells', () => {
    const w = { ...tren, tr: 'поезд | состав', example: 'Trenul\nvine.' } as Word;
    const back = lwParseImportLine(lwExportLine(w, 'A|B', 'ro'), 'ro')!;
    expect(back.tr).toBe('поезд / состав');
    expect(back.example).toBe('Trenul vine.');
    expect(lwExportLine(w, 'A|B', 'ro').split('|')).toHaveLength(8);
  });

  it('My words are your own; Everything I study adds studied shared words', () => {
    const all = [lucra, casa, tren, masa];
    expect(lwExportWords(all, progress, 'me', 'own').map((w) => w.id)).toEqual(['w1', 'w2']);
    expect(lwExportWords(all, progress, 'me', 'studied').map((w) => w.id)).toEqual(['w1', 'w2', 'w3']);
  });

  it('the file has one line per word, sorted by group, then word', () => {
    const text = lwExportWordsText([tren, casa, lucra], groups, 'ro');
    expect(text.trim().split('\n').map((l) => l.split(' | ')[0])).toEqual(['casă', 'tren', 'a lucra']);
    expect(text.endsWith('\n')).toBe(true);
  });

  it('the backup holds the scope, its groups with parents, progress and this language only', () => {
    const ts = { toMillis: () => 1234 };
    const data = lwBackupData({
      uid: 'me', lang: 'ro', scope: 'studied', groups,
      words: [lucra, casa, tren, { ...masa, createdAt: ts as unknown as number }],
      progress,
      activity: [{ date: '2026-12-02', answers: 3 }, { date: '2026-12-01', answers: 5, updatedAt: ts }] as unknown as Activity[],
      lessonProgress: { l1: { best: 10 }, l2: { best: 4 } },
      readingProgress: { t1: { pct: 50 }, t2: { pct: 10 } },
      lessonIds: ['l1'], textIds: ['t2'],
    }, Date.UTC(2026, 11, 6)) as Record<string, any>;
    expect(data.lang).toBe('ro');
    expect(data.exportedAt).toBe('2026-12-06T00:00:00.000Z');
    expect(data.words.map((w: Word) => w.id)).toEqual(['w1', 'w2', 'w3']);
    expect(data.groups.map((g: Group) => g.id).sort()).toEqual(['g1', 'g2', 'g3', 'g4']);
    expect(Object.keys(data.progress).sort()).toEqual(['w1', 'w1~forms', 'w3']);
    expect(data.activity.map((a: Activity) => a.date)).toEqual(['2026-12-01', '2026-12-02']);
    expect(data.activity[0].updatedAt).toBe(1234); // timestamps become ms
    expect(Object.keys(data.lessonProgress)).toEqual(['l1']);
    expect(Object.keys(data.readingProgress)).toEqual(['t2']);
    expect(JSON.parse(JSON.stringify(data))).toEqual(data);
  });

  it('My words leaves out shared words and their groups', () => {
    const data = lwBackupData({
      uid: 'me', lang: 'ro', scope: 'own', groups, words: [lucra, casa, tren], progress, activity: [],
      lessonProgress: {}, readingProgress: {}, lessonIds: [], textIds: [],
    }, 0) as Record<string, any>;
    expect(data.words.map((w: Word) => w.id)).toEqual(['w1', 'w2']);
    expect(data.groups.map((g: Group) => g.id).sort()).toEqual(['g1', 'g2', 'g3']);
    expect(Object.keys(data.progress).sort()).toEqual(['w1', 'w1~forms']);
  });
});
