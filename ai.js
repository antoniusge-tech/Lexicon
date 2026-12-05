/* ai.js — Gemini helpers: the personal key, lwGeminiJson and every lwAi* call (word fills, forms, tags, lookups, collocations, lessons, reading texts) */

import { LW_FORMS_AI_HINT, LW_FORMS_AI_SCHEMA, lwNormForms } from './forms.ts';
import { lwAiError, lwGeminiCall } from './gemini.ts';
import { LW_CEFR_LEVELS, LW_POS, lwCurrentLang, lwLangInfo, lwNormPos } from './lang.js';
import { LW_KEYS, lwLoad, lwSave, lwUid } from './storage.js';

/* Сколько текстов-карточек генерировать за один прогон в разделе Reading.
   Держим небольшим (3 запроса к Gemini за раз), чтобы не выедать дневную квоту
   бесплатного тира. Когда пользователь прочитал все тексты пачки, он сам
   запрашивает новую генерацию (автодогрузки нет). */
const LW_READING_BATCH = 3;

/* ---------------- AI: заполнение карточки через Gemini ----------------
   Каждый пользователь вводит СВОЙ бесплатный ключ Gemini; он хранится только
   в его браузере (localStorage) и тратит только его лимиты. Вызов идёт напрямую
   из браузера — безопасно, потому что ключ принадлежит самому пользователю. */

function lwGetGeminiKey() {
  return (lwLoad(LW_KEYS.geminiKey, '') || '').trim();
}
function lwSetGeminiKey(key) {
  const k = (key || '').trim();
  if (k) lwSave(LW_KEYS.geminiKey, k);
  else localStorage.removeItem(LW_KEYS.geminiKey);
}
function lwHasGeminiKey() {
  return !!lwGetGeminiKey();
}

/* Заполнить карточку слова: перевод, транскрипция, пример. Бросает Error с
   .code = 'no-key' | 'bad-key' | 'quota' | 'refusal' | 'network' для UI. */
async function lwAiFillWord(word) {
  const term = (word || '').trim().slice(0, 100);
  if (!term) { const e = new Error('Empty word.'); e.code = 'empty'; throw e; }

  const parsed = await lwGeminiJson(
    'Ты — лексикограф для приложения изучения ' + lwLangInfo().ruGen + ' языка. '
      + 'Для заданного ' + lwLangInfo().ruGen + ' слова верни: '
      + 'ipa — транскрипцию IPA (без косых черт); '
      + 'tr — краткий перевод на русский (1–3 варианта через запятую, как в Cambridge Dictionary); '
      + 'example — запоминающееся простое предложение-пример с этим словом на ' + lwLangInfo().ruPrep + '; '
      + 'exampleTr — перевод примера на русский; '
      + 'pos — часть речи по-английски, одно из: ' + LW_POS.join(', ') + '.'
      + lwFormsHint(),
    'Слово: ' + term,
    {
      type: 'OBJECT',
      properties: {
        ipa: { type: 'STRING' },
        tr: { type: 'STRING' },
        example: { type: 'STRING' },
        exampleTr: { type: 'STRING' },
        pos: { type: 'STRING', enum: LW_POS },
        ...lwFormsSchemaProp(),
      },
      required: ['ipa', 'tr', 'example', 'exampleTr', 'pos'],
    },
  );

  const pos = lwNormPos(parsed.pos);
  return {
    ipa: String(parsed.ipa || '').trim(),
    tr: String(parsed.tr || '').trim(),
    example: String(parsed.example || '').trim(),
    exampleTr: String(parsed.exampleTr || '').trim(),
    pos,
    forms: lwNormForms(parsed.forms, lwCurrentLang(), pos),
  };
}

/* the forms part of a fill prompt and schema, for languages that keep forms (forms.ts) */
const lwFormsHint = () => (LW_FORMS_AI_HINT[lwCurrentLang()] ? ' ' + LW_FORMS_AI_HINT[lwCurrentLang()] : '');
const lwFormsSchemaProp = () => (LW_FORMS_AI_HINT[lwCurrentLang()] ? { forms: LW_FORMS_AI_SCHEMA } : {});

/* Пакетное заполнение: на входе массив английских слов, на выходе массив
   объектов { word, ipa, tr, example, exampleTr } в том же порядке. Слово в
   ответе позволяет сопоставить строки, даже если модель что-то пропустит.
   Бросает Error с теми же .code, что и lwAiFillWord. */
async function lwAiFillWords(words) {
  const list = (words || [])
    .map((w) => String(w || '').trim().slice(0, 100))
    .filter(Boolean)
    .slice(0, 100); // разумный потолок на один запрос
  if (!list.length) { const e = new Error('No words to process.'); e.code = 'empty'; throw e; }

  const parsed = await lwGeminiJson(
    'Ты — лексикограф для приложения изучения ' + lwLangInfo().ruGen + ' языка. '
      + 'Тебе дают список ' + lwLangInfo().ruGenPl + ' слов. Для КАЖДОГО слова верни объект: '
      + 'word — само слово (как в запросе). '
      + 'ВАЖНО: слово пиши строчными буквами (нижний регистр), '
      + 'заглавную первую букву оставляй ТОЛЬКО у имён собственных — '
      + 'названий городов, стран, имён людей и т.п.; '
      + 'ipa — транскрипцию IPA (без косых черт); '
      + 'tr — краткий перевод на русский (1–3 варианта через запятую, как в Cambridge Dictionary); '
      + 'example — запоминающееся простое предложение-пример с этим словом на ' + lwLangInfo().ruPrep + '; '
      + 'exampleTr — перевод примера на русский; '
      + 'pos — часть речи по-английски, одно из: ' + LW_POS.join(', ') + '.'
      + lwFormsHint() + ' '
      + 'Верни объекты в том же порядке и количестве, что и входной список.',
    'Слова:\n' + list.join('\n'),
    {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          word: { type: 'STRING' },
          ipa: { type: 'STRING' },
          tr: { type: 'STRING' },
          example: { type: 'STRING' },
          exampleTr: { type: 'STRING' },
          pos: { type: 'STRING', enum: LW_POS },
          ...lwFormsSchemaProp(),
        },
        required: ['word', 'ipa', 'tr', 'example', 'exampleTr', 'pos'],
      },
    },
  );
  if (!Array.isArray(parsed)) { const e = new Error('AI returned an invalid response.'); e.code = 'refusal'; throw e; }

  // Множество входных слов, которые пользователь ввёл строчными, — они точно не
  // имена собственные, и капитализировать их ответ модели нельзя.
  const lowerInputs = new Set(
    list.filter((w) => w && w[0] === w[0].toLowerCase()).map((w) => w.toLowerCase())
  );
  return parsed.map((p, i) => {
    let word = String((p && p.word) || list[i] || '').trim();
    // Модель порой капитализирует обычные слова. Если это же слово во входе было
    // строчным (по индексу или по совпадению без учёта регистра) — понижаем
    // первую букву. Слова, которые пользователь сам ввёл с заглавной (имена,
    // города), не трогаем.
    const src = String(list[i] || '').trim();
    const srcLower = !src || src[0] === src[0].toLowerCase();
    if (word && (srcLower || lowerInputs.has(word.toLowerCase()))) {
      word = word[0].toLowerCase() + word.slice(1);
    }
    const pos = lwNormPos(p && p.pos);
    return {
      word,
      ipa: String((p && p.ipa) || '').trim(),
      tr: String((p && p.tr) || '').trim(),
      example: String((p && p.example) || '').trim(),
      exampleTr: String((p && p.exampleTr) || '').trim(),
      pos,
      forms: lwNormForms(p && p.forms, lwCurrentLang(), pos),
    };
  }).filter((r) => r.word);
}

/* One structured-output Gemini call with the user's key: system prompt + user
   text -> parsed JSON matching `schema` (gemini.ts: key in a header, timeout,
   one retry when the model is overloaded). `opts`: { config, timeoutMs }.
   Throws Error with .code 'no-key' | 'bad-key' | 'quota' | 'overload' |
   'refusal' | 'network'. */
function lwGeminiJson(systemText, userText, schema, opts = {}) {
  return lwGeminiCall({ key: lwGetGeminiKey(), system: systemText, user: userText, schema, ...opts });
}

/* Fill only the principal forms of existing words (Library → "Fill forms with AI").
   items: up to 50 [{ word, pos }] with a verb / noun / adjective pos; returns
   [{ word, forms }] in the same order (forms undefined when the model gave none). */
async function lwAiFillForms(items) {
  const list = (items || []).map((it) => ({ word: String((it && it.word) || '').trim().slice(0, 100), pos: (it && it.pos) || '' }))
    .filter((it) => it.word).slice(0, 50);
  if (!list.length) { const e = new Error('No words to process.'); e.code = 'empty'; throw e; }
  if (!LW_FORMS_AI_HINT[lwCurrentLang()]) { const e = new Error('No forms for this language.'); e.code = 'empty'; throw e; }
  const parsed = await lwGeminiJson(
    'Ты — грамматист ' + lwLangInfo().ruGen + ' языка. Тебе дают слова с частью речи (слово | часть речи). '
      + 'Для КАЖДОГО верни { word, forms }: word — слово как в запросе; ' + LW_FORMS_AI_HINT[lwCurrentLang()]
      + ' Сохрани порядок и количество.',
    list.map((it) => it.word + ' | ' + it.pos).join('\n'),
    { type: 'ARRAY', items: { type: 'OBJECT', properties: { word: { type: 'STRING' }, forms: LW_FORMS_AI_SCHEMA }, required: ['word', 'forms'] } },
  );
  if (!Array.isArray(parsed)) { const e = new Error('AI returned an invalid response.'); e.code = 'refusal'; throw e; }
  return list.map((it, i) => {
    const p = parsed.find((x) => x && String(x.word || '').trim().toLowerCase() === it.word.toLowerCase()) || parsed[i];
    return { word: it.word, forms: lwNormForms(p && p.forms, lwCurrentLang(), it.pos) };
  });
}

/* Tag existing words with a part of speech only (cheaper than a full fill).
   words: up to 50 English words; returns [{ word, pos }] in the same order. */
async function lwAiTagPos(words) {
  const list = (words || []).map((w) => String(w || '').trim().slice(0, 100)).filter(Boolean).slice(0, 50);
  if (!list.length) { const e = new Error('No words to process.'); e.code = 'empty'; throw e; }
  const parsed = await lwGeminiJson(
    'You tag ' + lwLangInfo().name + ' vocabulary with its most common part of speech. '
      + 'For EVERY input word or phrase return { word, pos }, where word is the input as given and pos is one of: '
      + LW_POS.join(', ') + '. Keep the input order and count.',
    list.join('\n'),
    {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { word: { type: 'STRING' }, pos: { type: 'STRING', enum: LW_POS } },
        required: ['word', 'pos'],
      },
    }
  );
  if (!Array.isArray(parsed)) { const e = new Error('AI returned an invalid response.'); e.code = 'refusal'; throw e; }
  return parsed.map((p, i) => ({ word: String((p && p.word) || list[i] || '').trim(), pos: lwNormPos(p && p.pos) }))
    .filter((r) => r.word && r.pos);
}

/* A word tapped while reading: its dictionary form and the meaning it has in
   this sentence, plus the sentence's translation (it becomes the card's example). */
async function lwAiLookupWord(word, sentence) {
  const term = String(word || '').trim().slice(0, 60);
  if (!term) { const e = new Error('Empty word.'); e.code = 'empty'; throw e; }
  const p = await lwGeminiJson(
    'Ты — словарь для читателя ' + lwLangInfo().ruGenPl + ' книг. Тебе дают слово и предложение, где оно встретилось. Верни: '
      + (lwCurrentLang() === 'en'
        ? 'lemma — словарную форму слова (was → be, children → child; фразовый глагол, если он есть в предложении, например "give up"); '
        : 'lemma — словарную форму слова (для существительного — неопределённая форма единственного числа, для глагола — инфинитив без частицы); ')
      + 'ipa — транскрипцию IPA словарной формы без косых черт; '
      + 'pos — часть речи по-английски, одно из: ' + LW_POS.join(', ') + '; '
      + 'tr — перевод на русский именно в ЭТОМ значении (1–3 варианта через запятую); '
      + 'sentenceTr — перевод всего предложения на русский.',
    'Слово: ' + term + '\nПредложение: ' + String(sentence || '').slice(0, 600),
    {
      type: 'OBJECT',
      properties: {
        lemma: { type: 'STRING' }, ipa: { type: 'STRING' }, pos: { type: 'STRING', enum: LW_POS },
        tr: { type: 'STRING' }, sentenceTr: { type: 'STRING' },
      },
      required: ['lemma', 'ipa', 'pos', 'tr', 'sentenceTr'],
    }
  );
  return {
    lemma: String(p.lemma || term).trim(),
    ipa: String(p.ipa || '').trim(),
    pos: lwNormPos(p.pos),
    tr: String(p.tr || '').trim(),
    sentenceTr: String(p.sentenceTr || '').trim(),
  };
}

/* Translate a paragraph sentence by sentence: returns one Russian line per input sentence. */
async function lwAiTranslateSentences(sentences) {
  const list = (sentences || []).map((x) => String(x || '').trim()).filter(Boolean).slice(0, 60);
  if (!list.length) return [];
  const p = await lwGeminiJson(
    'Переведи на русский каждое предложение на ' + lwLangInfo().ruPrep + ' — литературно, но близко к тексту. '
      + 'Верни массив переводов той же длины и в том же порядке, по одному на предложение.',
    list.map((x, i) => (i + 1) + '. ' + x).join('\n'),
    { type: 'ARRAY', items: { type: 'STRING' } }
  );
  if (!Array.isArray(p)) { const e = new Error('AI returned an invalid response.'); e.code = 'refusal'; throw e; }
  return list.map((_, i) => String(p[i] || '').trim());
}

/* Collocations for one word: new phrases (not in `existing`) plus wrong partners
   that learners typically use, with the right combination. Phrases become
   ordinary word cards once the user ticks them. */
async function lwAiSuggestCollocations(word, existing) {
  const term = String(word || '').trim().slice(0, 60);
  if (!term) { const e = new Error('Empty word.'); e.code = 'empty'; throw e; }
  const have = (existing || []).map((x) => String(x || '').trim()).filter(Boolean).slice(0, 30);
  const p = await lwGeminiJson(
    'Ты — преподаватель ' + lwLangInfo().ruGen + ' языка, составляешь упражнение на коллокации (устойчивые сочетания слов). '
      + 'Все сочетания, партнёры и примеры — на ' + lwLangInfo().ruPrep + '. '
      + 'Для данного ' + lwLangInfo().ruGen + ' слова верни: '
      + 'pos — часть речи слова, одно из: ' + LW_POS.join(', ') + '; '
      + 'pattern — схему сочетаний, например "heavy + noun" или "make + noun" (названия частей речи — по-английски); '
      + 'phrases — 6 самых частотных нейтральных сочетаний с этим словом (кроме уже имеющихся), для каждого: '
      + 'phrase — сочетание в словарной форме ("make a decision", "heavy rain"); '
      + 'partner — часть сочетания без самого слова и без артиклей ("decision", "rain"); '
      + 'tr — перевод сочетания на русский; ipa — транскрипция IPA всего сочетания без косых черт; '
      + 'example — короткое естественное предложение с сочетанием; exampleTr — его перевод на русский; '
      + 'wrong — 3 ОДНОЗНАЧНО НЕВЕРНЫХ партнёра, с которыми ученики ошибочно сочетают это слово '
      + '(например, в английском для "make": "homework", потому что правильно "do homework"), для каждого: partner и fix — правильное сочетание. '
      + 'Неверный партнёр не должен образовывать с этим словом допустимое сочетание ни в каком значении.',
    'Слово: ' + term + (have.length ? '\nУже есть: ' + have.join('; ') : ''),
    {
      type: 'OBJECT',
      properties: {
        pos: { type: 'STRING', enum: LW_POS },
        pattern: { type: 'STRING' },
        phrases: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              phrase: { type: 'STRING' }, partner: { type: 'STRING' }, tr: { type: 'STRING' },
              ipa: { type: 'STRING' }, example: { type: 'STRING' }, exampleTr: { type: 'STRING' },
            },
            required: ['phrase', 'partner', 'tr', 'ipa', 'example', 'exampleTr'],
          },
        },
        wrong: {
          type: 'ARRAY',
          items: { type: 'OBJECT', properties: { partner: { type: 'STRING' }, fix: { type: 'STRING' } }, required: ['partner', 'fix'] },
        },
      },
      required: ['pos', 'pattern', 'phrases', 'wrong'],
    }
  );
  const clean = (x, n = 200) => String(x || '').trim().slice(0, n);
  const haveSet = new Set(have.map((x) => x.toLowerCase()));
  const seen = new Set();
  const phrases = (Array.isArray(p.phrases) ? p.phrases : []).map((x) => ({
    phrase: clean(x.phrase, 80), partner: clean(x.partner, 40), tr: clean(x.tr),
    ipa: clean(x.ipa, 80).replace(/^\/|\/$/g, ''), example: clean(x.example, 300), exampleTr: clean(x.exampleTr, 300),
  })).filter((x) => {
    const k = x.phrase.toLowerCase();
    if (!x.phrase || !x.partner || !x.tr || haveSet.has(k) || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const wrong = (Array.isArray(p.wrong) ? p.wrong : []).map((x) => ({ partner: clean(x.partner, 40), fix: clean(x.fix, 80) }))
    .filter((x) => x.partner && x.fix);
  return { pos: lwNormPos(p.pos), pattern: clean(p.pattern, 60), phrases, wrong };
}

/* ---------------- Grammar lessons (AI) ---------------- */

const lwLessonSystem = () => 'Ты — методист, пишешь урок грамматики ' + lwLangInfo().ruGen + ' языка для русскоязычных учеников. '
  + 'Объяснения, переводы и пояснения — на русском; примеры, формулы и задания теста — на ' + lwLangInfo().ruPrep + '. '
  + 'Ключевые слова в тексте выделяй двойными квадратными скобками, например по-английски: "I [[have lost]] my keys". ';

const LW_TASK_SCHEMA = {
  type: 'OBJECT',
  properties: {
    type: { type: 'STRING', enum: ['choice', 'fill'] },
    q: { type: 'STRING' },
    options: { type: 'ARRAY', items: { type: 'STRING' } },
    answer: { type: 'INTEGER' },
    answers: { type: 'ARRAY', items: { type: 'STRING' } },
    why: { type: 'STRING' },
  },
  required: ['type', 'q', 'why'],
};
const LW_TASK_RULES = 'Задание теста: type "choice" — q с пропуском "___", ровно 4 варианта в options, answer — индекс верного (0–3); '
  + 'type "fill" — q с пропуском "___" и подсказкой в скобках (начальная форма слова), например по-английски "She ___ (finish) it yet.", answers — все допустимые варианты '
  + '(полная и краткая форма). why — короткое пояснение на русском, почему ответ верный. Ответ должен быть однозначным.';

const lwStr = (x, n = 600) => String(x == null ? '' : x).trim().slice(0, n);

/* a valid test task or null */
function lwNormTask(t) {
  if (!t || !lwStr(t.q)) return null;
  const base = { q: lwStr(t.q, 300), why: lwStr(t.why, 400) };
  if (t.type === 'fill') {
    const answers = (Array.isArray(t.answers) ? t.answers : []).map((x) => lwStr(x, 80)).filter(Boolean);
    return answers.length ? { type: 'fill', ...base, answers } : null;
  }
  const options = (Array.isArray(t.options) ? t.options : []).map((x) => lwStr(x, 80)).filter(Boolean).slice(0, 4);
  const answer = Number(t.answer);
  if (options.length !== 4 || !Number.isInteger(answer) || answer < 0 || answer > 3) return null;
  return { type: 'choice', ...base, options, answer };
}

/* A whole lesson: focus, formulas, comparison table, worked examples and a
   10-task test. Tasks that come back malformed are dropped — the editor then
   asks the admin to fill or regenerate the missing ones. */
async function lwAiGenerateLesson({ title, topic, level, compare }) {
  const subject = lwStr(title, 120) || lwStr(topic, 60);
  if (!subject) { const e = new Error('Enter a title or topic.'); e.code = 'empty'; throw e; }
  const p = await lwGeminiJson(
    lwLessonSystem() + 'Верни урок: title — название по-английски; focus — ключевая идея в 1–2 предложениях; '
      + 'minutes — время на изучение; formulas — 3 строки (kind: affirmative, negative, question; pattern — схема вроде "have/has + V3"; '
      + 'example — пример с выделением; tr — перевод); '
      + 'compareTable — rows: по одной строке на эту тему и на тему сравнения (title, tag — короткая метка на русском, '
      + 'markers — слова-маркеры, pattern, example), tip — главное правило различия; если сравнивать не с чем — сравни с самой частой ошибкой; '
      + 'examples — 3 разобранных предложения (sentence с выделением, tr, notes — пояснения к выделенным частям: part и text); '
      + 'quiz — ровно 10 заданий, 6 choice и 4 fill, вперемешку. ' + LW_TASK_RULES,
    'Тема урока: ' + subject + (topic ? '\nРаздел: ' + lwStr(topic, 60) : '') + '\nУровень: ' + (level || 'B1')
      + (compare ? '\nСравнить с: ' + lwStr(compare, 60) : ''),
    {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING' }, focus: { type: 'STRING' }, minutes: { type: 'INTEGER' },
        formulas: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
          kind: { type: 'STRING', enum: ['affirmative', 'negative', 'question'] }, pattern: { type: 'STRING' },
          example: { type: 'STRING' }, tr: { type: 'STRING' } }, required: ['kind', 'pattern', 'example', 'tr'] } },
        compareTable: { type: 'OBJECT', properties: {
          rows: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
            title: { type: 'STRING' }, tag: { type: 'STRING' }, markers: { type: 'STRING' }, pattern: { type: 'STRING' }, example: { type: 'STRING' } },
            required: ['title', 'markers', 'pattern', 'example'] } },
          tip: { type: 'STRING' } }, required: ['rows', 'tip'] },
        examples: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
          sentence: { type: 'STRING' }, tr: { type: 'STRING' },
          notes: { type: 'ARRAY', items: { type: 'OBJECT', properties: { part: { type: 'STRING' }, text: { type: 'STRING' } }, required: ['part', 'text'] } } },
          required: ['sentence', 'tr', 'notes'] } },
        quiz: { type: 'ARRAY', items: LW_TASK_SCHEMA },
      },
      required: ['title', 'focus', 'minutes', 'formulas', 'compareTable', 'examples', 'quiz'],
    }
  );
  const arr = (x) => (Array.isArray(x) ? x : []);
  return {
    title: lwStr(p.title, 120) || subject,
    focus: lwStr(p.focus),
    minutes: Math.min(60, Math.max(3, Number(p.minutes) || 10)),
    formulas: arr(p.formulas).map((f) => ({
      kind: ['affirmative', 'negative', 'question', 'rule'].includes(f.kind) ? f.kind : 'affirmative',
      pattern: lwStr(f.pattern, 80), example: lwStr(f.example, 200), tr: lwStr(f.tr, 300),
    })).filter((f) => f.pattern && f.example),
    compareTable: {
      rows: arr(p.compareTable && p.compareTable.rows).slice(0, 3).map((r) => ({
        title: lwStr(r.title, 60), tag: lwStr(r.tag, 40), markers: lwStr(r.markers, 200), pattern: lwStr(r.pattern, 80), example: lwStr(r.example, 200),
      })).filter((r) => r.title),
      tip: lwStr(p.compareTable && p.compareTable.tip, 300),
    },
    examples: arr(p.examples).map((x) => ({
      sentence: lwStr(x.sentence, 200), tr: lwStr(x.tr, 300),
      notes: arr(x.notes).map((n) => ({ part: lwStr(n.part, 60), text: lwStr(n.text, 200) })).filter((n) => n.part && n.text),
    })).filter((x) => x.sentence),
    quiz: arr(p.quiz).map(lwNormTask).filter(Boolean).slice(0, 10),
  };
}

/* one new test task for a lesson, different from the tasks it already has */
async function lwAiRegenerateTask(lesson, type) {
  const have = (lesson.quiz || []).map((t) => t && t.q).filter(Boolean);
  const p = await lwGeminiJson(
    lwLessonSystem() + 'Составь ОДНО новое задание теста к уроку, не похожее на уже имеющиеся. ' + LW_TASK_RULES,
    'Урок: ' + lwStr(lesson.title, 120) + '\nУровень: ' + (lesson.level || 'B1') + '\nТип задания: ' + (type === 'fill' ? 'fill' : 'choice')
      + (have.length ? '\nУже есть:\n' + have.join('\n') : ''),
    LW_TASK_SCHEMA
  );
  const t = lwNormTask({ ...p, type: type === 'fill' ? 'fill' : (p.type || 'choice') });
  if (!t) { const e = new Error('AI returned an invalid task.'); e.code = 'refusal'; throw e; }
  return t;
}

/* ---------------- AI: генерация обучающего текста через Gemini ----------------
   На вход — список слов из категории, уровень CEFR (A2…C2), тема и желаемая
   длина. На выходе — короткий текст на английском, где эти слова использованы
   естественно, плюс его перевод на русский. Тот же клиентский путь и коды
   ошибок, что и у lwAiFillWord. */

/* Темы для генерируемого текста. id — стабильный ключ, prompt — как описать
   тему модели. Первая тема считается темой по умолчанию. */
const LW_TEXT_TOPICS = [
  { id: 'daily-life', name: 'Everyday life', prompt: 'an everyday slice-of-life situation' },
  { id: 'business', name: 'Business & work', prompt: 'a workplace / business setting (emails, meetings, projects)' },
  { id: 'travel', name: 'Travel', prompt: 'a travel story (airports, hotels, sightseeing)' },
  { id: 'sci-fi', name: 'Sci-fi', prompt: 'a short science-fiction scene' },
  { id: 'detective', name: 'Detective', prompt: 'a short detective mystery scene (a crime, clues and an investigator)' },
  { id: 'cooking', name: 'Cooking', prompt: 'a cooking / food scene (recipes, kitchen, a restaurant)' },
  { id: 'sport', name: 'Sport', prompt: 'a sports scene (a match, training or a competition)' },
];

/* Желаемая длина текста: id для UI + примерное число слов для модели. */
const LW_TEXT_LENGTHS = [
  { id: 'short', name: 'Short', words: 80 },
  { id: 'medium', name: 'Medium', words: 150 },
  { id: 'long', name: 'Long', words: 250 },
];

/* Сгенерировать текст. Аргументы:
     words   — массив английских слов, которые надо задействовать;
     level   — строка из LW_CEFR_LEVELS;
     topic   — строка prompt из LW_TEXT_TOPICS (описание темы для модели);
     length  — примерное число слов (из LW_TEXT_LENGTHS[].words).
   Возвращает { title, text, textRu, used } — used — слова, реально
   использованные в тексте. Бросает Error с теми же .code, что lwAiFillWord. */
async function lwAiGenerateText(words, level, topic, length, count) {
  const list = (words || [])
    .map((w) => String(w || '').trim().slice(0, 100))
    .filter(Boolean)
    .slice(0, 60); // разумный потолок слов на один текст
  if (!list.length) { const e = new Error('No words for the text.'); e.code = 'empty'; throw e; }

  const lvl = LW_CEFR_LEVELS.includes(level) ? level : 'B1';
  const topicText = (topic || '').trim() || LW_TEXT_TOPICS[0].prompt;
  const wordCount = Number(length) > 0 ? Math.round(Number(length)) : 150;
  const nTexts = Number(count) > 0 ? Math.round(Number(count)) : 1; // сколько текстов вернуть за один запрос

  const parsed = await lwGeminiJson(
    'Ты — преподаватель ' + lwLangInfo().ruGen + ' языка, который пишет короткие обучающие тексты. '
      + 'Тебе дают: список ' + lwLangInfo().ruGenPl + ' слов, уровень CEFR ученика и тему. '
      + 'Напиши связный, естественный текст на ' + lwLangInfo().ruPrep + ' примерно на заданное число слов, '
      + 'который по возможности РАСКРЫВАЕТ заданную тему. '
      + 'Тема — это желательный ориентир для сеттинга и настроения, а не жёсткая рамка: '
      + 'старайся выдержать её, но естественность и связность текста важнее. Если какое-то слово '
      + 'из списка органично не вписывается в тему, не притягивай его за уши и не ломай тему ради него — '
      + 'выбери естественный вариант (мягко отойди от темы либо оставь такое слово в стороне). '
      + 'Слова из списка — это ЖЕЛАТЕЛЬНАЯ лексика, а не жёсткое требование: '
      + 'старайся вплести в текст КАК МОЖНО БОЛЬШЕ слов из списка (в любой форме — '
      + 'спряжение, число, время допустимы), но не жертвуй связностью и естественностью ради '
      + 'того, чтобы впихнуть все слова. Лучше складный текст с частью слов, чем неестественный со всеми. '
      + 'Число слов в списке — это НЕ требуемое количество: используй столько, сколько органично ложится в текст. '
      + 'Не выдумывай перевод слов, просто вплети их в текст. '
      + 'Язык и грамматика должны строго соответствовать уровню CEFR: для A2 — очень простые предложения, '
      + 'для C1–C2 — богатая лексика и сложные конструкции. '
      + 'Напиши РОВНО ' + nTexts + ' независимых текст(а/ов) по этим правилам. Тексты должны заметно '
      + 'отличаться друг от друга по сюжету/ракурсу (даже при одной теме) и не повторять друг друга. '
      + 'Верни поле texts — массив из ' + nTexts + ' объект(а/ов), где каждый объект это один текст со следующими полями: '
      + 'title — короткий заголовок на ' + lwLangInfo().ruPrep + '; '
      + 'sentences — массив предложений текста ПО ПОРЯДКУ, где каждый элемент это объект '
      + '{ en, ru }: en — одно предложение на ' + lwLangInfo().ruPrep + ' (поле называется en для любого языка), ru — его точный перевод на русский. '
      + 'Разбивай текст на естественные предложения; вместе они образуют связный текст. '
      + 'used — массив слов из списка, которые ты реально использовал в этом тексте.',
    'Уровень CEFR: ' + lvl + '\n'
      + 'Тема (желательный ориентир, естественность важнее): ' + topicText + '\n'
      + 'Примерная длина каждого текста: ' + wordCount + ' слов\n'
      + 'Сколько текстов вернуть: ' + nTexts + '\n'
      + 'Слова для использования:\n' + list.join('\n'),
    {
      type: 'OBJECT',
      properties: {
        texts: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              title: { type: 'STRING' },
              sentences: {
                type: 'ARRAY',
                items: {
                  type: 'OBJECT',
                  properties: {
                    en: { type: 'STRING' },
                    ru: { type: 'STRING' },
                  },
                  required: ['en', 'ru'],
                },
              },
              used: { type: 'ARRAY', items: { type: 'STRING' } },
            },
            required: ['title', 'sentences', 'used'],
          },
        },
      },
      required: ['texts'],
    },
    {
      config: { thinkingConfig: { thinkingBudget: 0 } }, // без «рассуждений» — заметно быстрее для B1-текстов
      timeoutMs: 180 * 1000, // несколько длинных текстов за один запрос
    },
  );

  /* Собираем одну карточку из объекта { title, sentences, used }. Возвращает null,
     если у текста нет ни одного валидного предложения. */
  const buildCard = (t) => {
    const sentences = Array.isArray(t && t.sentences)
      ? t.sentences
          .map((s) => ({ en: String((s && s.en) || '').trim(), ru: String((s && s.ru) || '').trim() }))
          .filter((s) => s.en)
      : [];
    if (!sentences.length) return null;
    return {
      title: String((t && t.title) || '').trim(),
      sentences,
      /* производные для совместимости / полного показа */
      text: sentences.map((s) => s.en).join(' '),
      textRu: sentences.map((s) => s.ru).filter(Boolean).join(' '),
      used: Array.isArray(t && t.used) ? t.used.map((w) => String(w || '').trim()).filter(Boolean) : [],
    };
  };

  const cards = (Array.isArray(parsed && parsed.texts) ? parsed.texts : [])
    .map(buildCard)
    .filter(Boolean);
  if (!cards.length) { const e = new Error('AI returned an empty text.'); e.code = 'refusal'; throw e; }

  return cards; // всегда массив (длиной 1..nTexts)
}

/* Fisher–Yates shuffle (не мутирует вход) — свой случайный срез слов на каждый текст. */
function lwShuffle(arr) {
  const a = (arr || []).slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* Сгенерировать пачку из `count` текстов одним прогоном. Аргументы:
     words         — весь пул английских слов категории (перетасуем сами);
     levels        — массив выбранных уровней CEFR (для каждого текста берём случайный);
     topicPrompts  — массив prompt-описаний тем (для каждого текста берём случайную);
     length        — примерная длина каждого текста в словах;
     count         — сколько текстов сгенерировать (по умолчанию LW_READING_BATCH).
   Делает ОДИН запрос к Gemini, который возвращает `count` текстов сразу (общий уровень
   и тема на все тексты — выбираются случайно из выбранных). Возвращает массив карточек
   { title, sentences, text, textRu, used, source, level, id }. Ошибку (с её .code)
   пробрасывает наверх, чтобы UI показал причину. */
async function lwAiGenerateBatch(words, levels, topicPrompts, length, count) {
  const pool = (words || []).map((w) => String(w || '').trim()).filter(Boolean);
  if (!pool.length) { const e = new Error('No words for the text.'); e.code = 'empty'; throw e; }
  if (!lwGetGeminiKey()) throw lwAiError('no-key', 'No Gemini key set.');

  const lvls = (levels && levels.length) ? levels : ['B1'];
  const topics = (topicPrompts && topicPrompts.length) ? topicPrompts : [LW_TEXT_TOPICS[0].prompt];
  const n = Number(count) > 0 ? Math.round(Number(count)) : LW_READING_BATCH;
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  const level = pick(lvls);
  const topic = pick(topics);
  const picked = lwShuffle(pool); // lwAiGenerateText сам возьмёт первые 60

  const texts = await lwAiGenerateText(picked, level, topic, length, n); // один HTTP-запрос → массив текстов
  return texts.map((r) => ({
    ...r,
    source: picked,
    level,
    id: 'rd_' + Date.now().toString(36) + '_' + lwUid(),
  }));
}

export { LW_READING_BATCH, lwGetGeminiKey, lwSetGeminiKey, lwHasGeminiKey, lwAiFillWord, lwAiFillWords, lwAiFillForms, lwAiTagPos, lwAiLookupWord, lwAiTranslateSentences, lwAiSuggestCollocations, lwNormTask, lwAiGenerateLesson, lwAiRegenerateTask, LW_TEXT_TOPICS, LW_TEXT_LENGTHS, lwAiGenerateText, lwShuffle, lwAiGenerateBatch };

/* Console API: scripts/*.mjs and books run in the browser console and call these as window.lwX. */
Object.assign(window, {
  LW_READING_BATCH,
  lwGetGeminiKey,
  lwSetGeminiKey,
  lwHasGeminiKey,
  lwAiFillWord,
  lwAiFillWords,
  lwAiTagPos,
  lwAiLookupWord,
  lwAiTranslateSentences,
  lwAiSuggestCollocations,
  lwNormTask,
  lwAiGenerateLesson,
  lwAiRegenerateTask,
  LW_TEXT_TOPICS,
  LW_TEXT_LENGTHS,
  lwAiGenerateText,
  lwShuffle,
  lwAiGenerateBatch,
});
