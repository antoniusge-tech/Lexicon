/* components/speech.jsx — speaking (lwSpeak), the voice picker, one phrase from the microphone
   (lwListenOnce) and the pronunciation check */

import React from 'react';
import { lwLangInfo } from '../lang.js';
import {
  lwLangVoices, lwOnVoicesChanged, lwSaveVoiceSettings, lwUtterance, lwVoiceAccent,
  lwVoiceScore, lwVoiceSettings,
} from '../speech.js';
import { lwMatchSpoken, lwSpeechTokens } from '../reading.ts';
import { Ic } from './icons.jsx';

/* ---------------- Speech synthesis helper ---------------- */
function lwSpeak(text) {
  if (!text || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(lwUtterance(text)); // the voice and speed chosen in Profile
}

/* ---------------- Voice picker (Profile) ---------------- */
/* voices of the language being studied; Profile remounts it (key) when that changes */
function VoicePicker() {
  const [voices, setVoices] = React.useState(() => lwLangVoices());
  const [cfg, setCfg] = React.useState(() => lwVoiceSettings());
  React.useEffect(() => lwOnVoicesChanged(() => setVoices(lwLangVoices())), []);
  const langInfo = lwLangInfo();
  const set = (fields) => { lwSaveVoiceSettings(fields); setCfg(lwVoiceSettings()); };
  const best = voices[0];
  const label = (v) => v.name + (lwVoiceAccent(v) ? ' · ' + lwVoiceAccent(v) : '') + (lwVoiceScore(v) >= 30 ? ' ★' : '');
  const chosen = cfg.voiceURI && voices.some((v) => v.voiceURI === cfg.voiceURI) ? cfg.voiceURI : '';
  return (
    <>
      <div className="setting-row setting-row-wrap">
        <span className="setting-label"><Ic.Speaker /> Voice</span>
        <div className="voice-pick">
          <select className="input input-sm" value={chosen} aria-label="Voice" onChange={(e) => set({ voiceURI: e.target.value })}>
            <option value="">{best ? 'Auto (' + best.name + ')' : 'Auto'}</option>
            {voices.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{label(v)}</option>)}
          </select>
          <button type="button" className="btn btn-soft sm" onClick={() => lwSpeak(langInfo.sample)}><Ic.Play width="14" height="14" /> Test</button>
        </div>
      </div>
      <div className="setting-row">
        <span className="setting-label"><Ic.Clock /> Speech speed</span>
        <div className="seg">
          <button type="button" className={'seg-btn' + (cfg.rate === 0.8 ? ' on' : '')} onClick={() => set({ rate: 0.8 })}>Slow</button>
          <button type="button" className={'seg-btn' + (cfg.rate !== 0.8 ? ' on' : '')} onClick={() => set({ rate: 1 })}>Normal</button>
        </div>
      </div>
      <p className="voice-hint">★ — the best voices on this device. For more natural voices, download “Enhanced” or “Premium” {langInfo.name} voices in your phone or computer speech settings.</p>
      {!voices.length && <p className="voice-hint">No {langInfo.name} voice found on this device — install one in your system speech settings.</p>}
    </>
  );
}

/* ---------------- Pronunciation check (Web Speech API) ----------------
   The user says a word or reads a passage; the browser's speech recognition
   transcribes it and we mark which target words were heard (longest common
   subsequence, so one slip doesn't shift everything after it). Hidden where
   SpeechRecognition is missing (Firefox). Chrome sends the audio to Google. */
const lwRecognitionClass = () => window.SpeechRecognition || window.webkitSpeechRecognition || null;
const lwCanRecognize = () => !!lwRecognitionClass();
const lwSpeechError = (code) => (code === 'not-allowed' || code === 'service-not-allowed' ? 'Allow microphone access to check your pronunciation.'
  : code === 'no-speech' ? "Didn't hear anything — try again a bit louder."
  : code === 'network' ? 'Speech recognition needs an internet connection.'
  : 'Speech recognition failed (' + code + ').');

/* One phrase from the microphone in the current language. onEnd(alternatives)
   gets up to 3 transcripts (empty if nothing was heard); onError(message).
   Returns the recogniser so the caller can stop() or abort() it. */
function lwListenOnce({ onEnd, onError }) {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  const Recognition = lwRecognitionClass();
  const rec = new Recognition();
  rec.lang = lwLangInfo().speech;
  rec.interimResults = false;
  rec.maxAlternatives = 3;
  let alts = [];
  let failed = false;
  rec.onresult = (e) => {
    const r = e.results[0];
    alts = [];
    for (let k = 0; r && k < r.length; k++) alts.push(r[k].transcript);
  };
  rec.onerror = (e) => { failed = true; onError(lwSpeechError(e.error)); };
  rec.onend = () => { if (!failed) onEnd(alts); };
  rec.start();
  return rec;
}

function PronunciationCheck({ target, label = 'Say it', passage = false }) {
  const [state, setState] = React.useState('idle'); // idle | listening | done | error
  const [heard, setHeard] = React.useState('');
  const [error, setError] = React.useState('');
  const recRef = React.useRef(null);
  const textRef = React.useRef('');

  React.useEffect(() => () => { if (recRef.current) recRef.current.abort(); }, []);
  if (!lwCanRecognize()) return null;

  const start = () => {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    const Recognition = lwRecognitionClass();
    const rec = new Recognition();
    rec.lang = lwLangInfo().speech;
    rec.interimResults = false;
    rec.maxAlternatives = passage ? 1 : 3;
    rec.continuous = passage; // a passage can take several breaths; a word is one shot
    textRef.current = '';
    rec.onresult = (e) => {
      const parts = [];
      for (let i = 0; i < e.results.length; i++) {
        const alts = [];
        for (let k = 0; k < e.results[i].length; k++) alts.push(e.results[i][k].transcript);
        /* for a single word, prefer the alternative that matches the target */
        parts.push(passage ? alts[0] : (alts.find((t) => lwMatchSpoken(target, t).score === 100) || alts[0]));
      }
      textRef.current = parts.join(' ');
    };
    rec.onerror = (e) => {
      setError(lwSpeechError(e.error));
      setState('error');
    };
    rec.onend = () => {
      recRef.current = null;
      setState((s) => {
        if (s === 'error') return s;
        if (!textRef.current) { setError("Didn't hear anything — try again a bit louder."); return 'error'; }
        setHeard(textRef.current);
        return 'done';
      });
    };
    recRef.current = rec;
    setError('');
    setHeard('');
    setState('listening');
    rec.start();
  };
  const stop = () => { if (recRef.current) recRef.current.stop(); };

  const result = state === 'done' ? lwMatchSpoken(target, heard) : null;
  const words = String(target).split(/(\s+)/);
  let k = -1;
  return (
    <div className={'pron' + (passage ? ' pron-passage' : '')}>
      <button type="button" className={'pron-btn' + (state === 'listening' ? ' on' : '')}
        onClick={state === 'listening' ? stop : start}>
        <Ic.Mic width="16" height="16" /> {state === 'listening' ? (passage ? 'Stop' : 'Listening…') : state === 'done' || state === 'error' ? 'Try again' : label}
      </button>
      {result && (
        <div className="pron-result">
          <span className={'pron-score' + (result.score >= 85 ? ' good' : result.score >= 50 ? ' ok' : ' low')}>{result.score}%</span>
          {passage ? (
            <p className="pron-text">
              {words.map((w, i) => {
                if (/^\s+$/.test(w) || !lwSpeechTokens(w).length) return w;
                k += lwSpeechTokens(w).length;
                return <span key={i} className={result.ok[k] ? 'pron-ok' : 'pron-miss'}>{w}</span>;
              })}
            </p>
          ) : (
            <span className="pron-heard">{result.score === 100 ? 'Sounds right!' : 'Heard: “' + heard + '”'}</span>
          )}
        </div>
      )}
      {state === 'error' && <span className="pron-error">{error}</span>}
    </div>
  );
}

export { lwSpeak, VoicePicker, lwCanRecognize, lwListenOnce, PronunciationCheck };

/* Console API: scripts/*.mjs and books run in the browser console and call these as window.lwX. */
Object.assign(window, {
  VoicePicker,
  lwCanRecognize,
  lwListenOnce,
  PronunciationCheck,
});
