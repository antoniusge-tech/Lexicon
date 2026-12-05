/* lang.js — languages: LW_LANGUAGES, the language studied now (lwSetCurrentLang/lwCurrentLang), per-language profile fields, CEFR levels and parts of speech */

/* Languages a user can learn. Every content doc (group, word, collocation,
   text, lesson) carries `lang`; docs without it predate languages and are English.
   ru* are the Russian forms used in Gemini prompts; speech is the BCP-47 tag for
   speech synthesis/recognition; wiki is the Wikipedia edition for photo lookup. */
const LW_LANGUAGES = [
  { code: 'en', name: 'English', native: 'English', flag: '🇬🇧', speech: 'en-US', wiki: 'en',
    ru: 'английский', ruGen: 'английского', ruGenPl: 'английских', ruPrep: 'английском',
    sample: 'Hello! This is how your English words will sound.',
    ex: { word: 'journey', example: 'We went on a long journey.',
      import: 'journey | /ˈdʒɜː.ni/ | путешествие | We went on a long journey. | Мы отправились в долгое путешествие.\nbook || книга' } },
  { code: 'ro', name: 'Romanian', native: 'Română', flag: '🇷🇴', speech: 'ro-RO', wiki: 'ro',
    ru: 'румынский', ruGen: 'румынского', ruGenPl: 'румынских', ruPrep: 'румынском',
    sample: 'Bună ziua! Așa vor suna cuvintele tale în română.',
    ex: { word: 'călătorie', example: 'Am făcut o călătorie lungă.',
      import: 'călătorie | /kə.lə.toˈri.e/ | путешествие | Am făcut o călătorie lungă. | Мы совершили долгое путешествие.\ncarte || книга' } },
];
const LW_LANG_CODES = LW_LANGUAGES.map((l) => l.code);

/* the language of a content doc (legacy docs have none: English) */
const lwDocLang = (d) => (d && d.lang) || 'en';

/* the languages a user learns, from their profile: `langs` (newer accounts) or
   the single legacy `lang`; unsupported codes are dropped */
function lwUserLangs(user) {
  const list = user && Array.isArray(user.langs) ? user.langs : (user && user.lang ? [user.lang] : []);
  return LW_LANG_CODES.filter((c) => list.includes(c));
}

/* The language currently studied. App sets it from the profile before rendering,
   so AI prompts, speech and new docs (lwSetDoc) follow it without passing it around. */
let lwLangCode = 'en';
function lwSetCurrentLang(code) { lwLangCode = LW_LANG_CODES.includes(code) ? code : 'en'; }
function lwCurrentLang() { return lwLangCode; }
function lwLangInfo(code) { return LW_LANGUAGES.find((l) => l.code === (code || lwLangCode)) || LW_LANGUAGES[0]; }

/* Profile fields that are per language (CEFR level and target, daily goal, earned
   badges): English keeps the original field, others use <field>_<code>. */
const lwLangField = (base, lang) => base + (!lang || lang === 'en' ? '' : '_' + lang);
const lwCefrField = (lang, target) => lwLangField(target ? 'cefrTarget' : 'cefr', lang);

/* Parts of speech a word can be tagged with (words[].pos). */
const LW_POS = ['noun', 'verb', 'adjective', 'adverb', 'phrasal verb', 'phrase', 'idiom', 'other'];
function lwNormPos(v) {
  const p = String(v || '').trim().toLowerCase();
  return LW_POS.includes(p) ? p : '';
}

const LW_CEFR_LEVELS = ['A2', 'B1', 'B2', 'C1', 'C2'];

export { LW_LANGUAGES, LW_LANG_CODES, lwDocLang, lwUserLangs, lwSetCurrentLang, lwCurrentLang, lwLangInfo, lwLangField, lwCefrField, LW_POS, lwNormPos, LW_CEFR_LEVELS };

/* Console API: scripts/*.mjs and books run in the browser console and call these as window.lwX. */
Object.assign(window, {
  LW_LANGUAGES,
  LW_LANG_CODES,
  lwDocLang,
  lwUserLangs,
  lwSetCurrentLang,
  lwCurrentLang,
  lwLangInfo,
  lwLangField,
  lwCefrField,
  LW_POS,
  lwNormPos,
  LW_CEFR_LEVELS,
});
