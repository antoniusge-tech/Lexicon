/* storage.js — device-local storage: the LW_KEYS localStorage keys, lwLoad/lwSave and lwUid */

const LW_KEYS = {
  theme: 'lw_theme_v1',
  selected: 'lw_selected_groups_v1',
  direction: 'lw_study_direction_v1',
  studySession: 'lw_study_session_v1',
  listenSession: 'lw_listen_session_v1',
  geminiKey: 'lw_gemini_key_v1', // личный API-ключ Gemini пользователя (только его устройство)
  nav: 'lw_nav_v1', // {tab, learnMode} — last screen and Learn sub-mode
  library: 'lw_library_v1', // {view, status, groupId, sort} — Library filters
  wotd: 'lw_word_of_day_v1', // {date, wordId} — keeps the word of the day stable all day
  readerGroup: 'lw_reader_group_v1', // group that "+ Add to cards" in the reader puts words into
  trCache: 'lw_reader_tr_v1', // {key: [ru sentences]} — paragraph translations, newest last
  grammar: 'lw_grammar_v1', // {level, saved} — Grammar list filters
  videoMode: 'lw_video_mode_v1', // 'flip' | 'type' — how Learn → Video asks
  voice: 'lw_voice_v1', // {voiceURI, rate} — speech voice for this device ('' = auto)
  reviewScope: 'lw_review_scope_v1', // 'focus' | 'all' — which due words Learn → Review plays
  reading: 'lw_reading_cards_v1', // последняя пачка сгенерированных текстов-карточек
  reminder: 'lw_reminder_v1', // {on, time: 'HH:MM', lastShown} — the daily reminder on this device (reminder.ts)
};

const lwUid = () => Math.random().toString(36).slice(2, 9);

function lwLoad(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw == null) return fallback;
    return JSON.parse(raw);
  } catch (e) {
    return fallback;
  }
}

function lwSave(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    /* ignore quota errors in prototype */
  }
}

export { LW_KEYS, lwUid, lwLoad, lwSave };

/* Console API: scripts/*.mjs and books run in the browser console and call these as window.lwX. */
Object.assign(window, {
  LW_KEYS,
  lwUid,
  lwLoad,
  lwSave,
});
