/* words.ts — pure helpers for word cards (no React, no Firestore): word forms
   for the Fill blank, leaf groups, Import lines and the duplicate key. */

import { lwCurrentLang, lwNormPos } from './lang.js';
import { lwWordStatus } from './progress.ts';
import { LW_LETTERS, lwNormLetters, readingTokensMatch } from './reading.ts';
import { LW_FORMS_SUFFIX, lwFormsToText, lwParseFormsText } from './forms.ts';
import type { Activity, Group, Ms, PartOfSpeech, Progress, Word, WordForms } from './types.ts';

/** a word parsed from one Import line (pos and forms only from 5+ columns) */
export interface ImportRow {
  word: string;
  ipa: string;
  tr: string;
  example: string;
  exampleTr: string;
  pos?: PartOfSpeech | '';
  forms?: WordForms;
}

/** the sentence split around the blank (lwBlankSentence) */
export interface BlankSplit { before: string; matched: string; after: string }

/* ---------------- Fill-the-blank helpers ----------------
   Given a word and its example sentence, replace the (first) occurrence of the
   word — in any of its inflected forms — with a blank. Reuses the same set of
   word forms that Reading highlights with. Returns the sentence split around the
   blank ({ before, after, matched }) or null if no form was found. */
function lwWordForms(word: unknown): string[] {
  const w = lwNormLetters(String(word || '').toLowerCase().trim());
  if (!w) return [];
  const forms = new Set([w]);
  forms.add(w + 's');
  forms.add(w + 'es');
  forms.add(w + 'ed');
  forms.add(w + 'ing');
  if (w.endsWith('e')) { forms.add(w.slice(0, -1) + 'ing'); forms.add(w + 'd'); }
  if (w.endsWith('y')) { forms.add(w.slice(0, -1) + 'ies'); forms.add(w.slice(0, -1) + 'ied'); }
  return [...forms];
}

/* Split `sentence` at the first token that matches a form of `word`. Returns
   { before, matched, after } or null when no whole-word match is found.
   Romanian matching by stem follows the current language (readingTokensMatch). */
function lwBlankSentence(sentence: unknown, word: unknown): BlankSplit | null {
  const text = String(sentence || '');
  if (!text.trim()) return null;
  const forms = new Set(lwWordForms(word));
  if (!forms.size) return null;
  /* split keeping delimiters (non-letters) so we can re-join verbatim */
  const parts = text.split(new RegExp('([' + LW_LETTERS + '’\']+)'));
  /* Romanian words change their ending a lot (casa, casei, casele): match by stem */
  const ro = lwCurrentLang() === 'ro' && !/\s/.test(String(word).trim());
  let idx = -1;
  for (let i = 1; i < parts.length; i += 2) {
    if (forms.has(lwNormLetters(parts[i].toLowerCase())) || (ro && readingTokensMatch(parts[i], word))) { idx = i; break; }
  }
  if (idx === -1) return null;
  return {
    before: parts.slice(0, idx).join(''),
    matched: parts[idx],
    after: parts.slice(idx + 1).join(''),
  };
}

/* groups that may hold words: groups with no subgroups */
function lwLeafGroups<G extends { id: string; parentId?: string | null }>(groups: G[]): G[] {
  return groups.filter((g) => !groups.some((other) => other.parentId === g.id));
}

/* One Import line: word | ipa | tr | example | exampleTr | pos | forms.
   2–4 columns fill the first fields; 5+ also read pos and forms (the 7th
   column, comma-separated in slot order, forms.ts). null for one column. */
function lwParseImportLine(line: string, lang: string = lwCurrentLang()): ImportRow | null {
  const parts = line.split('|').map((p) => p.trim());
  /* a trailing '|' adds no column: 'cat | кот |' is word | translation, not
     word | ipa | (empty). Only three columns are ambiguous: with four or more an
     empty last field lands in the right place anyway. */
  if (parts.length === 3 && parts[2] === '') parts.pop();
  if (parts.length >= 5) {
    const pos = lwNormPos(parts[5]) as PartOfSpeech | '';
    return {
      word: parts[0], ipa: parts[1], tr: parts[2], example: parts[3], exampleTr: parts[4], pos,
      forms: lwParseFormsText(parts[6], lang, pos),
    };
  }
  if (parts.length === 4) {
    return { word: parts[0], ipa: parts[1], tr: parts[2], example: parts[3], exampleTr: '' };
  }
  if (parts.length === 3) {
    return { word: parts[0], ipa: parts[1], tr: parts[2], example: '', exampleTr: '' };
  }
  if (parts.length === 2) {
    return { word: parts[0], ipa: '', tr: parts[1], example: '', exampleTr: '' };
  }
  return null;
}

/* Key for spotting the same word/phrase twice: case, spacing, apostrophes,
   ş/ţ vs ș/ț and punctuation at the edges don't count. */
function lwWordKey(word: unknown): string {
  return lwNormLetters(String(word || '').toLowerCase())
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/^[\s.,!?;:"«»“”()-]+|[\s.,!?;:"«»“”()-]+$/g, '');
}

/* Word of the day: the same word all day, a different one tomorrow. Picks from
   the most useful pool that has words — due/learning first, then new, then
   mastered — using a hash of the date, so it needs no storage. */
function lwWordOfTheDay<W extends { id: string }>(words: W[], progress: Record<string, Partial<Progress> | undefined>,
  date: string, now: Ms): W | null {
  if (!words.length) return null;
  const status = (w: W) => lwWordStatus(progress[w.id], now);
  const pools = [
    words.filter((w) => ['review', 'learning'].includes(status(w))),
    words.filter((w) => status(w) === 'new'),
    words,
  ];
  const pool = pools.find((p) => p.length)!.slice().sort((a, b) => (a.id < b.id ? -1 : 1));
  let h = 0;
  for (const ch of date) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return pool[h % pool.length];
}

/* ---------------- Export (Profile → Your data) ----------------
   The words file is Import lines plus the group: word | ipa | tr | example |
   exampleTr | pos | forms | group. Import reads the first seven columns and
   skips the eighth, so the file pastes back into Import as it is. */

/** which words to export: the user's own, or own plus every word they have studied */
export type ExportScope = 'own' | 'studied';

/* a cell can't hold the column separator or a line break */
const lwExportCell = (v: unknown): string => String(v == null ? '' : v).replace(/\|/g, '/').replace(/\s*[\r\n]+\s*/g, ' ').trim();

/* "Parent / Child" for a subgroup, the name for a top group */
function lwExportGroupLabel(groups: Pick<Group, 'id' | 'name' | 'parentId'>[], groupId: string): string {
  const g = groups.find((x) => x.id === groupId);
  if (!g) return '';
  const parent = g.parentId ? groups.find((x) => x.id === g.parentId) : null;
  return parent ? parent.name + ' / ' + g.name : g.name;
}

/* the words of one scope: own ones, plus (studied) any word with its own progress doc */
function lwExportWords<W extends Pick<Word, 'id' | 'userId'>>(words: W[], progress: Record<string, unknown>,
  uid: string, scope: ExportScope): W[] {
  return words.filter((w) => w.userId === uid || (scope === 'studied' && !!progress[w.id]));
}

/* one word as an Import line with its group label in the 8th column */
function lwExportLine(w: Partial<Word>, groupLabel: string, lang: string): string {
  return [w.word, w.ipa, w.tr, w.example, w.exampleTr, w.pos, lwFormsToText(w.forms, lang, w.pos), groupLabel]
    .map(lwExportCell).join(' | ');
}

/* the words file: one line per word, by group label, then by word */
function lwExportWordsText(words: Partial<Word>[], groups: Pick<Group, 'id' | 'name' | 'parentId'>[], lang: string): string {
  return words
    .map((w) => ({ w, label: lwExportGroupLabel(groups, w.groupId || '') }))
    .sort((a, b) => a.label.localeCompare(b.label) || String(a.w.word || '').localeCompare(String(b.w.word || '')))
    .map(({ w, label }) => lwExportLine(w, label, lang))
    .join('\n') + '\n';
}

/* Firestore timestamps (anything with toMillis) become ms, so the backup is plain JSON */
function lwPlainData(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(lwPlainData);
  if (v && typeof v === 'object') {
    const t = v as { toMillis?: () => number };
    if (typeof t.toMillis === 'function') return t.toMillis();
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, lwPlainData(x)]));
  }
  return v;
}

/** what App holds for the current language, as the JSON backup takes it */
export interface BackupInput {
  uid: string;
  lang: string;
  scope: ExportScope;
  groups: Group[];
  words: Word[];
  /** by word id; a word's forms have `<id>~forms` */
  progress: Record<string, Progress>;
  /** this language's days */
  activity: Activity[];
  /** by lesson id, every language */
  lessonProgress: Record<string, unknown>;
  /** by text id, every language */
  readingProgress: Record<string, unknown>;
  /** ids of this language's lessons and texts, to keep only their progress */
  lessonIds: string[];
  textIds: string[];
}

/* The JSON backup of one language: the words of the scope, their groups (and
   the parents of those), their progress (forms too), the daily activity and the
   lesson and reading progress of this language. Built from what App already
   holds, so it costs no Firestore reads. There is no restore yet. */
function lwBackupData(input: BackupInput, now: Ms) {
  const words = lwExportWords(input.words, input.progress, input.uid, input.scope);
  const groupIds = new Set(words.map((w) => w.groupId));
  input.groups.forEach((g) => { if (groupIds.has(g.id) && g.parentId) groupIds.add(g.parentId); });
  const wordIds = new Set(words.map((w) => w.id));
  const pick = (obj: Record<string, unknown>, keep: (id: string) => boolean) =>
    Object.fromEntries(Object.entries(obj).filter(([id]) => keep(id)));
  const lessonIds = new Set(input.lessonIds);
  const textIds = new Set(input.textIds);
  return lwPlainData({
    app: 'lexicon',
    version: 1,
    exportedAt: new Date(now).toISOString(),
    lang: input.lang,
    scope: input.scope,
    groups: input.groups.filter((g) => groupIds.has(g.id)),
    words,
    progress: pick(input.progress, (id) => wordIds.has(id.endsWith(LW_FORMS_SUFFIX) ? id.slice(0, -LW_FORMS_SUFFIX.length) : id)),
    activity: input.activity.slice().sort((a, b) => (a.date < b.date ? -1 : 1)),
    lessonProgress: pick(input.lessonProgress, (id) => lessonIds.has(id)),
    readingProgress: pick(input.readingProgress, (id) => textIds.has(id)),
  });
}

export {
  lwWordForms, lwBlankSentence, lwLeafGroups, lwParseImportLine, lwWordKey, lwWordOfTheDay,
  lwExportWords, lwExportLine, lwExportWordsText, lwExportGroupLabel, lwBackupData,
};

/* Console API: scripts/*.mjs and books run in the browser console and call these as window.lwX. */
Object.assign(window, {
  lwLeafGroups,
  lwParseImportLine,
  lwWordKey,
  lwBlankSentence,
  lwWordOfTheDay,
});
