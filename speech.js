/* speech.js — speech voice (device-local): voices of the current language ranked by quality, the chosen voice and speed, lwUtterance */

import { lwCurrentLang, lwLangInfo } from './lang.js';
import { LW_KEYS, lwLoad, lwSave } from './storage.js';

/* ---------------- Speech voice (device-local) ----------------
   Browsers default to a plain voice even when far better ones are installed.
   Voices of the current language are ranked by quality; 'Auto' takes the top one. */
const LW_VOICE_GOOD = /natural|neural|online|premium|enhanced|siri/i;
const LW_VOICE_KNOWN = /^(google (us|uk) english|samantha|daniel|karen|moira|tessa|serena|alex|ava|allison|susan|tom|evan|nathan|zoe|aria|jenny|guy|libby|ryan|sonia)\b/i;
const LW_VOICE_NOVELTY = /albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|jester|junior|organ|pipe organ|ralph|superstar|trinoids|whisper|wobble|zarvox|fred|kathy|grandma|grandpa|eddy|flo|reed|rocko|sandy|shelley/i;
const LW_ACCENTS = { US: 'US', GB: 'UK', AU: 'Australia', IE: 'Ireland', IN: 'India', ZA: 'South Africa', NZ: 'New Zealand', CA: 'Canada', SG: 'Singapore', RO: 'Romania', MD: 'Moldova' };

function lwVoiceScore(v) {
  let s = 0;
  if (LW_VOICE_GOOD.test(v.name)) s += 50;
  if (LW_VOICE_KNOWN.test(v.name)) s += 30;
  if (LW_VOICE_NOVELTY.test(v.name)) s -= 100;
  const region = (v.lang || '').split(/[-_]/)[1] || '';
  if (region.toUpperCase() === 'US') s += 8;
  else if (region.toUpperCase() === 'GB') s += 6;
  if (v.localService === false) s += 3; // network voices (Chrome's Google voices) usually sound better
  return s;
}
const lwVoiceAccent = (v) => LW_ACCENTS[((v.lang || '').split(/[-_]/)[1] || '').toUpperCase()] || '';

/* voices of this device for the current language, best first ([] until the browser loads them) */
function lwLangVoices() {
  if (!('speechSynthesis' in window)) return [];
  const re = new RegExp('^' + lwCurrentLang() + '([-_]|$)', 'i');
  return window.speechSynthesis.getVoices()
    .filter((v) => re.test(v.lang || ''))
    .sort((a, b) => lwVoiceScore(b) - lwVoiceScore(a) || a.name.localeCompare(b.name));
}
/* The chosen voice is per language (English keeps the original voiceURI field),
   the speed is shared. */
function lwVoiceSettings() {
  const s = lwLoad(LW_KEYS.voice, null) || {};
  const key = lwCurrentLang() === 'en' ? 'voiceURI' : 'voiceURI_' + lwCurrentLang();
  return { voiceURI: s[key] || '', rate: s.rate === 0.8 ? 0.8 : 1 };
}
function lwSaveVoiceSettings(fields) {
  const s = lwLoad(LW_KEYS.voice, null) || {};
  const out = { ...s };
  if ('rate' in fields) out.rate = fields.rate;
  if ('voiceURI' in fields) out[lwCurrentLang() === 'en' ? 'voiceURI' : 'voiceURI_' + lwCurrentLang()] = fields.voiceURI;
  lwSave(LW_KEYS.voice, out);
}
/* the chosen voice, or the best one when it's 'auto' or no longer installed */
function lwPickVoice() {
  const voices = lwLangVoices();
  const { voiceURI } = lwVoiceSettings();
  return (voiceURI && voices.find((v) => v.voiceURI === voiceURI)) || voices[0] || null;
}
/* voices load asynchronously in Chrome; returns an unsubscribe function */
function lwOnVoicesChanged(cb) {
  if (!('speechSynthesis' in window)) return () => {};
  window.speechSynthesis.addEventListener('voiceschanged', cb);
  return () => window.speechSynthesis.removeEventListener('voiceschanged', cb);
}
/* an utterance in the chosen voice and speed; rateMul slows it further (reader: 0.9) */
function lwUtterance(text, rateMul = 1) {
  const u = new SpeechSynthesisUtterance(text);
  const v = lwPickVoice();
  if (v) { u.voice = v; u.lang = v.lang; } else u.lang = lwLangInfo().speech;
  /* the device has voices, but none for this language: the browser will read it
     with its default (usually English) voice — App tells the user why */
  if (!v && window.speechSynthesis.getVoices().length) {
    window.dispatchEvent(new CustomEvent('lw-missing-voice', { detail: lwCurrentLang() }));
  }
  u.rate = lwVoiceSettings().rate * rateMul;
  return u;
}
if ('speechSynthesis' in window) window.speechSynthesis.getVoices(); // starts loading the list early

export { lwVoiceScore, lwVoiceAccent, lwLangVoices, lwVoiceSettings, lwSaveVoiceSettings, lwPickVoice, lwOnVoicesChanged, lwUtterance };

/* Console API: scripts/*.mjs and books run in the browser console and call these as window.lwX. */
Object.assign(window, {
  lwVoiceScore,
  lwVoiceAccent,
  lwLangVoices,
  lwVoiceSettings,
  lwSaveVoiceSettings,
  lwPickVoice,
  lwOnVoicesChanged,
  lwUtterance,
});
