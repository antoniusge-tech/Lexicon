/* components/word-form.jsx — create/edit a word (WordForm) and the personal Gemini key
   (GeminiKeyModal) */

import React from 'react';
import { lwUid } from '../storage.js';
import { LW_POS, lwCurrentLang, lwLangInfo } from '../lang.js';
import { lwAiFillWord, lwGetGeminiKey, lwHasGeminiKey, lwSetGeminiKey } from '../ai.js';
import { lwAutoFindPhoto, lwFileToPhoto } from '../photo.js';
import { LW_GENDER_LABEL, lwFormSlots, lwNormForms } from '../forms.ts';
import { lwLeafGroups } from '../words.ts';
import { Ic } from './icons.jsx';
import { Modal } from './ui.jsx';

/* ---------------- Word form (create/edit) ---------------- */
/* Ввод / смена / удаление личного ключа Gemini. onSaved() вызывается после
   успешного сохранения — используется, чтобы сразу запустить отложенное действие. */
function GeminiKeyModal({ onClose, onSaved }) {
  const [key, setKey] = React.useState(() => lwGetGeminiKey());
  const had = lwHasGeminiKey();

  const save = () => {
    lwSetGeminiKey(key);
    if (onSaved) onSaved(!!key.trim());
    onClose();
  };
  const clear = () => {
    lwSetGeminiKey('');
    setKey('');
    if (onSaved) onSaved(false);
    onClose();
  };

  return (
    <Modal title="Gemini key for AI"
      onClose={onClose}
      footer={
        <React.Fragment>
          {had && <button className="btn btn-ghost" onClick={clear}>Remove key</button>}
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={!key.trim()} onClick={save}>Save</button>
        </React.Fragment>
      }>
      <div className="form">
        <p className="field-hint" style={{ marginTop: 0 }}>
          AI features use your own Google Gemini key. The key is free,
          is stored only in this browser and uses only your own quota.
        </p>
        <label className="field">
          <span className="field-label">Gemini API key</span>
          <input className="input mono" type="password" value={key} autoFocus
            placeholder="AIza…" onChange={(e) => setKey(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && key.trim()) save(); }} />
        </label>
        <p className="field-hint" style={{ marginBottom: 0 }}>
          Where to get one: open{' '}
          <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer"
            style={{ color: 'var(--primary)' }}>aistudio.google.com/apikey</a>{' '}
          → “Create API key”. It's free, no card needed.
        </p>
      </div>
    </Modal>
  );
}

function WordForm({ initial, groups, defaultGroupId, onSave, onCancel }) {
  const [word, setWord] = React.useState(initial ? initial.word : '');
  const [ipa, setIpa] = React.useState(initial ? initial.ipa : '');
  const [tr, setTr] = React.useState(initial ? initial.tr : '');
  const [example, setExample] = React.useState(initial ? (initial.example || '') : '');
  const [exampleTr, setExampleTr] = React.useState(initial ? (initial.exampleTr || '') : '');
  const [photo, setPhoto] = React.useState(initial ? (initial.photo || '') : '');
  const [pos, setPos] = React.useState(initial ? (initial.pos || '') : '');
  const [forms, setForms] = React.useState(initial ? (initial.forms || {}) : {});
  const formSlots = lwFormSlots(lwCurrentLang(), pos);
  const [autoState, setAutoState] = React.useState('idle'); // 'idle' | 'loading' | 'notfound' | 'error'
  const [aiState, setAiState] = React.useState('idle'); // 'idle' | 'loading' | error-code string
  const [keyModal, setKeyModal] = React.useState(false);
  const leafGroups = lwLeafGroups(groups);
  const [groupId, setGroupId] = React.useState(initial ? initial.groupId : (defaultGroupId || (leafGroups[0] && leafGroups[0].id)));
  const fileInputRef = React.useRef(null);

  const canSave = word.trim() && tr.trim();
  const submit = () => {
    if (!canSave) return;
    /* start from the stored doc: lwSetDoc replaces the whole document, so
       fields this form doesn't edit (createdAt, …) must be carried over */
    onSave({
      ...(initial || {}),
      id: initial ? initial.id : lwUid(),
      groupId,
      word: word.trim(),
      ipa: ipa.trim(),
      tr: tr.trim(),
      example: example.trim(),
      exampleTr: exampleTr.trim(),
      pos,
      /* none: dropped, or {} when the word was already checked (Library's AI fill) */
      forms: lwNormForms(forms, lwCurrentLang(), pos) || (initial && initial.forms ? {} : undefined),
      photo,
      createdAt: (initial && initial.createdAt) || Date.now(),
    });
  };

  const handleFile = (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    lwFileToPhoto(file).then(setPhoto).catch(() => {});
  };

  const findPhoto = () => {
    if (!word.trim()) return;
    setAutoState('loading');
    lwAutoFindPhoto(word.trim())
      .then((dataUrl) => {
        if (dataUrl) { setPhoto(dataUrl); setAutoState('idle'); }
        else setAutoState('notfound');
      })
      .catch(() => setAutoState('error'));
  };

  const runAiFill = () => {
    setAiState('loading');
    lwAiFillWord(word.trim())
      .then((r) => {
        // Не затираем поля, которые пользователь уже заполнил.
        if (r.ipa && !ipa.trim()) setIpa(r.ipa);
        if (r.tr && !tr.trim()) setTr(r.tr);
        if (r.example && !example.trim()) setExample(r.example);
        if (r.exampleTr && !exampleTr.trim()) setExampleTr(r.exampleTr);
        if (r.pos && !pos) setPos(r.pos);
        /* forms of the part of speech the word ends up with; filled ones are kept */
        if (r.forms && (!pos || pos === r.pos)) setForms((f) => ({ ...r.forms, ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)) }));
        setAiState('idle');
      })
      .catch((e) => setAiState((e && e.code) || 'error'));
  };

  const fillWithAi = () => {
    if (!word.trim()) return;
    if (!lwHasGeminiKey()) { setKeyModal(true); return; } // спросим ключ только сейчас
    runAiFill();
  };

  return (
    <div className="form">
      <div className="form-grid">
        <label className="field">
          <span className="field-label">{lwLangInfo().name} word</span>
          <input className="input" value={word} autoFocus placeholder={'e.g. ' + lwLangInfo().ex.word}
            onChange={(e) => setWord(e.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">Transcription</span>
          <input className="input mono" value={ipa} placeholder="/ˈdʒɜː.ni/"
            onChange={(e) => setIpa(e.target.value)} />
        </label>
      </div>
      <div className="form-grid form-grid-tr">
        <label className="field">
          <span className="field-label">Translation</span>
          <input className="input" value={tr} placeholder="translation"
            onChange={(e) => setTr(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} />
        </label>
        <label className="field">
          <span className="field-label">Part of speech</span>
          <select className="input" value={pos} onChange={(e) => setPos(e.target.value)}>
            <option value="">—</option>
            {LW_POS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
      </div>
      {formSlots.length > 0 && (
        <div className="field">
          <span className="field-label">Forms</span>
          <div className="forms-grid">
            {formSlots.map((sl) => (
              <label className="forms-cell" key={sl.key}>
                <span className="forms-cell-label">{sl.cue ? sl.cue + ' …' : sl.label}</span>
                {sl.options ? (
                  <select className="input input-sm" value={forms[sl.key] || ''} aria-label={sl.label}
                    onChange={(e) => setForms((f) => ({ ...f, [sl.key]: e.target.value }))}>
                    <option value="">—</option>
                    {sl.options.map((o) => <option key={o} value={o}>{LW_GENDER_LABEL[o] || o}</option>)}
                  </select>
                ) : (
                  <input className="input input-sm" value={forms[sl.key] || ''} aria-label={sl.label} placeholder={sl.label}
                    autoComplete="off" autoCapitalize="off" spellCheck="false"
                    onChange={(e) => setForms((f) => ({ ...f, [sl.key]: e.target.value }))} />
                )}
              </label>
            ))}
          </div>
        </div>
      )}
      <label className="field">
        <span className="field-label">Example sentence</span>
        <input className="input" value={example} placeholder={'e.g. ' + lwLangInfo().ex.example}
          onChange={(e) => setExample(e.target.value)} />
      </label>
      <label className="field">
        <span className="field-label">Example translation</span>
        <input className="input" value={exampleTr} placeholder="example translation"
          onChange={(e) => setExampleTr(e.target.value)} />
      </label>

      <div className="field">
        <button type="button" className="btn btn-soft sm" disabled={!word.trim() || aiState === 'loading'}
          onClick={fillWithAi}>
          {aiState === 'loading' ? <span className="spinner" aria-hidden="true" /> : <Ic.Bulb width="15" height="15" />}
          {aiState === 'loading' ? 'Filling in…' : 'Fill with AI'}
        </button>
        {aiState === 'quota' && <p className="field-hint">Daily Gemini limit reached. Try again later.</p>}
        {aiState === 'bad-key' && (
          <p className="field-hint">Your Gemini key is invalid.{' '}
            <button type="button" className="btn btn-ghost sm" onClick={() => setKeyModal(true)}>Change key</button>
          </p>
        )}
        {aiState === 'refusal' && <p className="field-hint">The model could not process this word.</p>}
        {aiState === 'overload' && <p className="field-hint">Gemini is overloaded right now. Try again in a minute.</p>}
        {aiState !== 'idle' && aiState !== 'loading'
          && !['quota', 'bad-key', 'refusal', 'overload'].includes(aiState)
          && <p className="field-hint">AI service error. Try again later.</p>}
      </div>

      {keyModal && (
        <GeminiKeyModal
          onClose={() => setKeyModal(false)}
          onSaved={(ok) => { if (ok && word.trim()) runAiFill(); }}
        />
      )}

      <div className="field">
        <span className="field-label">Photo</span>
        <div className="photo-edit">
          {photo ? (
            <div className="photo-edit-preview">
              <img src={photo} alt="" />
            </div>
          ) : (
            <div className="photo-edit-preview photo-edit-empty">
              <Ic.Image width="24" height="24" />
            </div>
          )}
          <div className="photo-edit-actions">
            <input ref={fileInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleFile} />
            <button type="button" className="btn btn-soft sm" onClick={() => fileInputRef.current && fileInputRef.current.click()}>
              Upload photo
            </button>
            {initial && (
              <button type="button" className="btn btn-soft sm" disabled={autoState === 'loading'} onClick={findPhoto}>
                {autoState === 'loading' ? 'Searching…' : 'Find photo automatically'}
              </button>
            )}
            {photo && (
              <button type="button" className="btn btn-ghost sm" onClick={() => setPhoto('')}>
                Remove
              </button>
            )}
          </div>
          {autoState === 'notfound' && <p className="field-hint">No matching photo found.</p>}
          {autoState === 'error' && <p className="field-hint">Photo search failed. Try again later.</p>}
        </div>
      </div>

      <div className="field">
        <span className="field-label">Group</span>
        <div className="group-pick">
          {leafGroups.map((g) => (
            <button key={g.id} type="button"
              className={'gp-opt' + (g.id === groupId ? ' gp-on' : '')}
              onClick={() => setGroupId(g.id)}>
              <span className="chip-dot" style={{ background: g.color }} />
              {g.parentId ? (groups.find((p) => p.id === g.parentId) || {}).name + ' / ' + g.name : g.name}
            </button>
          ))}
        </div>
      </div>

      <div className="form-foot">
        <button className="btn btn-ghost" onClick={onCancel}>Cancel</button>
        <button className="btn btn-primary" disabled={!canSave} onClick={submit}>
          {initial ? 'Save changes' : 'Add word'}
        </button>
      </div>
    </div>
  );
}

export { GeminiKeyModal, WordForm };

/* Console API: scripts/*.mjs and books run in the browser console and call these as window.lwX. */
Object.assign(window, {
  GeminiKeyModal,
  WordForm,
});
