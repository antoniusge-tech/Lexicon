/* import.jsx — Import: paste or upload word lines, preview, AI fill and save;
   Send to admin (a user asks an admin to add words with the admin's AI) and,
   for admins, the Requests list. Loaded on demand (lazy) from App. */

import React from 'react';
import { lwUid } from '../storage.js';
import { lwCurrentLang, lwLangInfo } from '../lang.js';
import { lwHasGeminiKey } from '../ai.js';
import {
  LW_COLLECTIONS, lwDeleteWordRequest, lwSendWordRequest, lwSetDoc, lwUpdateWordRequest, lwWatchWordRequests,
} from '../firebase.ts';
import { Ic } from '../components/icons.jsx';
import { GeminiKeyModal } from '../components/word-form.jsx';
import { lwLeafGroups, lwParseImportLine, lwWordKey } from '../words.ts';

/* how the forms column is written, per language (forms.ts, lwParseFormsText) */
const LW_FORMS_IMPORT_HINT = {
  ro: <>verb <code>lucrez, lucrează, lucreze, lucrat</code> (eu, el, el să, participle) · noun <code>f, case</code> (gender m/f/n, plural) · adjective <code>frumoasă, frumoși, frumoase</code></>,
};

/* Full-page import view. Draft text + chosen group + AI status live in App
   (importState) so a typed/generated list survives leaving the tab; the AI
   fill runs at the App level (startAiFill) and reports back via toast. */
function ImportView({ groups, words, uid, importState, setImportState, startAiFill, onImport, goLibrary,
  isAdmin, username, lang, requests, pushToast }) {
  const { text, groupId, status, error, requestId } = importState;
  const mode = importState.mode === 'send' && !isAdmin ? 'send'
    : importState.mode === 'requests' && isAdmin ? 'requests' : 'import';
  const setMode = (m) => setImportState((s) => ({ ...s, mode: m }));
  const request = requestId ? (requests || []).find((r) => r.id === requestId) || null : null;
  const pendingCount = (requests || []).filter((r) => r.status === 'pending').length;
  /* an admin also gets other users' private groups: those go last, by owner */
  const foreign = (g) => uid && g.userId !== uid && !g.shared;
  const leafGroups = React.useMemo(() => {
    const leaves = lwLeafGroups(groups);
    return [...leaves.filter((g) => !foreign(g)),
      ...leaves.filter(foreign).sort((a, b) => (a.username || '').localeCompare(b.username || ''))];
  }, [groups, uid]);
  const group = leafGroups.find((g) => g.id === groupId) || null;
  const fileInputRef = React.useRef(null);
  const [keyModal, setKeyModal] = React.useState(false);

  const setText = (t) => setImportState((s) => ({ ...s, text: t }));
  const setGroupId = (id) => setImportState((s) => ({ ...s, groupId: id }));

  /* default to the first available category once groups load (and again after
     a language switch, when the chosen group belongs to the other language) */
  React.useEffect(() => {
    if ((!groupId || !leafGroups.some((g) => g.id === groupId)) && leafGroups.length) setGroupId(leafGroups[0].id);
    // eslint-disable-next-line
  }, [leafGroups, groupId]);

  const handleFile = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setText(String(reader.result || ''));
    reader.readAsText(file);
    e.target.value = '';
  };

  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const rows = lines.map((l) => lwParseImportLine(l)); // not point-free: map would pass the index as `lang`

  // Дубли: слово уже есть в текущем языке (в любой группе) или повторяется в списке.
  // Считаются слова, которые видит владелец выбранной группы: его собственные и общие.
  const ownerId = group ? group.userId : uid;
  const existingKeys = React.useMemo(() => new Set((words || [])
    .filter((w) => !ownerId || w.userId === ownerId || w.shared)
    .map((w) => lwWordKey(w.word))), [words, ownerId]);
  const seen = new Set();
  const dupWords = [];
  const freshRows = rows.filter(Boolean).filter((r) => {
    const k = lwWordKey(r.word);
    if (!k || existingKeys.has(k) || seen.has(k)) { dupWords.push(r.word); return false; }
    seen.add(k);
    return true;
  });

  const validCount = freshRows.length;
  const invalidCount = rows.filter((r) => !r).length;
  const loading = status === 'loading';
  const canImport = validCount > 0 && groupId && !loading;

  // «Сырые» строки — те, где нет ни транскрипции, ни перевода (обычно просто
  // одно слово). Их AI может обогатить. Кнопку AI показываем, только пока
  // такие строки есть, — после успешного ответа она сама исчезнет, и повторное
  // нажатие невозможно.
  const rawWords = lines
    .filter((l) => {
      // Голое слово без разделителей (парсер вернёт null) — тоже «сырое».
      if (l.indexOf('|') === -1) return true;
      const p = lwParseImportLine(l);
      return p && !p.ipa && !p.tr;
    })
    .map((l) => l.split('|')[0].trim())
    .filter(Boolean)
    // уже существующие слова и повторы AI не заполняет
    .filter((w, i, a) => !existingKeys.has(lwWordKey(w)) && a.findIndex((x) => lwWordKey(x) === lwWordKey(w)) === i);
  const showAi = rawWords.length > 0;

  const fillWithAi = () => {
    if (!rawWords.length || loading) return;
    if (!lwHasGeminiKey()) { setKeyModal(true); return; }
    startAiFill(rawWords);
  };

  const submit = () => {
    if (!canImport) return;
    const t = Date.now();
    const items = freshRows.map((r, i) => ({
      id: lwUid(),
      groupId,
      word: r.word,
      ipa: r.ipa,
      tr: r.tr,
      example: r.example || '',
      exampleTr: r.exampleTr || '',
      pos: r.pos || '',
      forms: r.forms, // undefined fields are dropped by lwSetDoc
      createdAt: t + i, // keeps the list's order in Library's "Recent" sort
    }));
    // Импортируем и очищаем черновик — иначе текст «не пропадает» до импорта.
    onImport(items, group);
    // the list came from a user's request: it is done now
    if (requestId) {
      lwUpdateWordRequest(requestId, { status: 'done', added: items.length })
        .catch((e) => console.error('word request update failed', e));
      if (pushToast) pushToast({ kind: 'success', title: 'Request done', msg: `${items.length} words added for ${request ? request.username : 'the user'}.` });
    }
    setImportState((s) => ({ ...s, text: '', status: 'idle', error: null, requestId: null }));
  };

  const clearText = () => setImportState((s) => ({ ...s, text: '', status: 'idle', error: null, requestId: null }));

  /* admin: load a request into the Import form */
  const openRequest = (r) => setImportState((s) => ({
    ...s, mode: 'import', text: r.text, groupId: r.groupId, requestId: r.id, status: 'idle', error: null,
  }));

  const tabs = (
    <div className="seg import-tabs">
      <button type="button" className={'seg-btn' + (mode === 'import' ? ' on' : '')} onClick={() => setMode('import')}>Import</button>
      {isAdmin ? (
        <button type="button" className={'seg-btn' + (mode === 'requests' ? ' on' : '')} onClick={() => setMode('requests')}>
          Requests{pendingCount ? ` (${pendingCount})` : ''}
        </button>
      ) : (
        <button type="button" className={'seg-btn' + (mode === 'send' ? ' on' : '')} onClick={() => setMode('send')}>Send to admin</button>
      )}
    </div>
  );

  if (mode !== 'import') {
    return (
      <div className="library import-view">
        <div className="lib-head">
          <div>
            <h1 className="lib-title">{mode === 'send' ? 'Send to admin' : 'Word requests'}</h1>
            <p className="lib-sub">{mode === 'send'
              ? 'Send a list of words and pick a group. An admin fills them in with AI and adds them for you.'
              : 'Lists users asked you to add. Open one in Import, fill it with AI and import.'}</p>
          </div>
          <div className="lib-head-actions">
            <button className="btn btn-soft" onClick={goLibrary}><Ic.Library /> Library</button>
          </div>
        </div>
        {tabs}
        {mode === 'send' ? (
          <SendToAdmin groups={groups} uid={uid} username={username} importState={importState}
            setImportState={setImportState} pushToast={pushToast} />
        ) : (
          <WordRequests requests={requests || []} groups={groups} leafGroups={leafGroups} lang={lang}
            activeId={requestId} onOpen={openRequest} />
        )}
      </div>
    );
  }

  return (
    <div className="library import-view">
      <div className="lib-head">
        <div>
          <h1 className="lib-title">Import words</h1>
          <p className="lib-sub">Paste a list, pick a group and import.</p>
        </div>
        <div className="lib-head-actions">
          <button className="btn btn-soft" onClick={goLibrary} disabled={loading}><Ic.Library /> Library</button>
        </div>
      </div>
      {tabs}

      <div className="form">
      {requestId && (
        <div className="req-banner">
          <span>Request from <b>{request ? request.username : '…'}</b>{request && request.note ? ` — “${request.note}”` : ''}. Importing marks it done.</span>
          <button type="button" className="btn btn-ghost sm" disabled={loading}
            onClick={() => setImportState((s) => ({ ...s, requestId: null }))}>Detach</button>
        </div>
      )}
      <p className="field-hint">
        One line per word. Format: <code>word | transcription | translation | example | example translation | part of speech{LW_FORMS_IMPORT_HINT[lwCurrentLang()] ? ' | forms' : ''}</code>
        {' '}(everything after the translation is optional), or <code>word || translation</code> (no transcription), or <code>word | translation</code>.
      </p>
      {LW_FORMS_IMPORT_HINT[lwCurrentLang()] && <p className="field-hint">Forms, comma-separated: {LW_FORMS_IMPORT_HINT[lwCurrentLang()]}</p>}
      <label className="field">
        <div className="field-label-row">
          <span className="field-label">Words to import</span>
          {showAi && (
            <button type="button" className="btn btn-soft sm" disabled={loading} onClick={fillWithAi}>
              {loading ? <span className="spinner" aria-hidden="true" /> : <Ic.Bulb width="15" height="15" />}
              {loading ? 'AI is filling in…' : `Fill with AI (${rawWords.length})`}
            </button>
          )}
          <button type="button" className="btn btn-soft sm" disabled={loading}
            onClick={() => fileInputRef.current && fileInputRef.current.click()}>
            <Ic.Plus width="15" height="15" /> Load file
          </button>
          {text.trim() && (
            <button type="button" className="btn btn-ghost sm" disabled={loading} onClick={clearText}>
              <Ic.Trash width="15" height="15" /> Clear
            </button>
          )}
          <input ref={fileInputRef} type="file" accept=".txt,text/plain" style={{ display: 'none' }} onChange={handleFile} />
        </div>
        <textarea className="input mono" rows={10} value={text} autoFocus disabled={loading}
          placeholder={lwLangInfo().ex.import}
          onChange={(e) => setText(e.target.value)} />
        {error === 'bad-key' ? (
          <p className="field-hint">Your Gemini key is invalid.{' '}
            <button type="button" className="btn btn-ghost sm" onClick={() => setKeyModal(true)}>Change key</button>
          </p>
        ) : error === 'quota' ? (
          <p className="field-hint">Daily Gemini limit reached. Try again later.</p>
        ) : error === 'overload' ? (
          <p className="field-hint">Gemini is overloaded right now. Try again in a minute.</p>
        ) : error === 'refusal' ? (
          <p className="field-hint">The model could not process the list. Try fewer words.</p>
        ) : error ? (
          <p className="field-hint">AI service error. Try again later.</p>
        ) : null}
      </label>

      <div className="field">
        <span className="field-label">Group</span>
        <div className="group-pick">
          {leafGroups.map((g) => (
            <button key={g.id} type="button" disabled={loading}
              className={'gp-opt' + (g.id === groupId ? ' gp-on' : '')}
              onClick={() => setGroupId(g.id)}>
              <span className="chip-dot" style={{ background: g.color }} />
              {g.parentId ? (groups.find((p) => p.id === g.parentId) || {}).name + ' / ' + g.name : g.name}
              {uid && g.userId !== uid && g.username && <small className="gp-owner">({g.username})</small>}
            </button>
          ))}
        </div>
        {leafGroups.length === 0 && (
          <p className="field-hint">Create a group in the Library first.</p>
        )}
      </div>

      {rows.length > 0 && (
        <p className="field-hint">
          Ready to import: {validCount}{invalidCount > 0 ? `, skipped lines: ${invalidCount}` : ''}
          {dupWords.length > 0 && `, duplicates skipped: ${dupWords.length} (${dupWords.slice(0, 5).join(', ')}${dupWords.length > 5 ? '…' : ''})`}
        </p>
      )}

      {keyModal && (
        <GeminiKeyModal
          onClose={() => setKeyModal(false)}
          onSaved={(ok) => { if (ok && rawWords.length) startAiFill(rawWords); }}
        />
      )}

      <div className="form-foot">
        <button className="btn btn-primary" disabled={!canImport} onClick={submit}>
          Import {validCount > 0 ? `(${validCount})` : ''}
        </button>
      </div>
      </div>
    </div>
  );
}

/* the group's label with its parent: "Parent / Child" */
const lwGroupLabel = (groups, g) => (g.parentId
  ? ((groups.find((p) => p.id === g.parentId) || {}).name || '?') + ' / ' + g.name
  : g.name);

const LW_NEW_GROUP = '__new__';
const LW_GROUP_PALETTE = ['#005da7', '#2F9E8F', '#5B6CE8', '#C9913B', '#B7409B', '#3E8ED0', '#5BA02E', '#D6453E'];

const lwRequestDate = (t) => (t && t.toDate ? t.toDate().toLocaleDateString() : '');

/* Send to admin: a list of words (any format, bare words are fine) plus the
   user's own group (or a new one, created now) go to word_requests. */
function SendToAdmin({ groups, uid, username, importState, setImportState, pushToast }) {
  const text = importState.sendText || '';
  const note = importState.sendNote || '';
  const set = (field, v) => setImportState((s) => ({ ...s, [field]: v }));
  const ownLeaves = React.useMemo(() => lwLeafGroups(groups).filter((g) => g.userId === uid && !g.shared), [groups, uid]);
  const groupId = importState.sendGroupId && (importState.sendGroupId === LW_NEW_GROUP || ownLeaves.some((g) => g.id === importState.sendGroupId))
    ? importState.sendGroupId : (ownLeaves[0] ? ownLeaves[0].id : LW_NEW_GROUP);
  const [newName, setNewName] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const [mine, setMine] = React.useState(null);

  React.useEffect(() => lwWatchWordRequests({ uid, isAdmin: false }, setMine), [uid]);

  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const isNew = groupId === LW_NEW_GROUP;
  const canSend = lines.length > 0 && !sending && (!isNew || newName.trim()) && text.length <= 20000;

  const send = async () => {
    if (!canSend) return;
    setSending(true);
    try {
      let gid = groupId;
      let label;
      if (isNew) {
        gid = lwUid() + lwUid();
        label = newName.trim();
        await lwSetDoc(LW_COLLECTIONS.groups, {
          id: gid, name: label, color: LW_GROUP_PALETTE[Math.floor(Math.random() * LW_GROUP_PALETTE.length)],
          userId: uid, username, shared: false,
        });
      } else {
        label = lwGroupLabel(groups, ownLeaves.find((g) => g.id === gid));
      }
      await lwSendWordRequest({
        userId: uid, username: username || '', groupId: gid, groupName: label,
        text: lines.join('\n'), note: note.trim(), count: lines.length,
      });
      setImportState((s) => ({ ...s, sendText: '', sendNote: '', sendGroupId: gid }));
      setNewName('');
      if (pushToast) pushToast({ kind: 'success', title: 'Sent to admin', msg: `${lines.length} words for “${label}”. They will appear in the group once added.` });
    } catch (e) {
      console.error('send word request failed', e);
      alert('Could not send the request: ' + (e && e.message || e));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="form">
      <p className="field-hint">One word or phrase per line. A translation or a note after <code>|</code> is optional — the admin fills in the rest.</p>
      <label className="field">
        <span className="field-label">Words</span>
        <textarea className="input mono" rows={10} value={text} disabled={sending}
          placeholder={'house\nto look forward to\nbreakfast | сніданок'}
          onChange={(e) => set('sendText', e.target.value)} />
      </label>

      <div className="field">
        <span className="field-label">Add them to</span>
        <div className="group-pick">
          {ownLeaves.map((g) => (
            <button key={g.id} type="button" disabled={sending}
              className={'gp-opt' + (g.id === groupId ? ' gp-on' : '')}
              onClick={() => set('sendGroupId', g.id)}>
              <span className="chip-dot" style={{ background: g.color }} />
              {lwGroupLabel(groups, g)}
            </button>
          ))}
          <button type="button" disabled={sending}
            className={'gp-opt' + (isNew ? ' gp-on' : '')}
            onClick={() => set('sendGroupId', LW_NEW_GROUP)}>
            <Ic.Plus width="14" height="14" /> New group
          </button>
        </div>
        {isNew && (
          <input className="input" value={newName} maxLength={60} placeholder="Group name" disabled={sending}
            onChange={(e) => setNewName(e.target.value)} style={{ marginTop: 8 }} />
        )}
      </div>

      <label className="field">
        <span className="field-label">Note for the admin (optional)</span>
        <input className="input" value={note} maxLength={1000} disabled={sending}
          placeholder="e.g. examples about travel, please"
          onChange={(e) => set('sendNote', e.target.value)} />
      </label>

      <div className="form-foot">
        <button className="btn btn-primary" disabled={!canSend} onClick={send}>
          {sending ? <span className="spinner" aria-hidden="true" /> : null}
          Send to admin {lines.length > 0 ? `(${lines.length})` : ''}
        </button>
      </div>

      {mine && mine.length > 0 && (
        <div className="field">
          <span className="field-label">Your requests</span>
          <div className="req-list">
            {mine.map((r) => (
              <div key={r.id} className="req-item">
                <div className="req-main">
                  <div className="req-title">{r.groupName || 'Group'} · {r.count || 0} words
                    {r.lang && r.lang !== lwCurrentLang() && <small className="gp-owner"> ({lwLangInfo(r.lang).name})</small>}
                  </div>
                  <div className="req-sub">
                    {lwRequestDate(r.createdAt)}{' · '}
                    {r.status === 'done' ? <span className="req-done">Added{r.added != null ? ` ${r.added}` : ''}</span>
                      : r.status === 'rejected' ? <span className="req-rejected">Declined{r.reply ? `: ${r.reply}` : ''}</span>
                      : <span className="req-pending">Waiting for the admin</span>}
                  </div>
                </div>
                <button type="button" className="btn btn-ghost sm"
                  onClick={() => lwDeleteWordRequest(r.id).catch((e) => alert('Could not remove: ' + (e && e.message || e)))}>
                  {r.status === 'pending' ? 'Withdraw' : 'Remove'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* Admin: every request, pending ones first. "Open in Import" loads the list into
   the Import form with the user's group chosen (admins see every group while
   Import is open). Processed requests (done or declined) stay below until the
   admin deletes them. */
function WordRequests({ requests, groups, leafGroups, lang, activeId, onOpen }) {
  const [busy, setBusy] = React.useState(null);
  const finish = async (r, status) => {
    let reply = '';
    if (status === 'rejected') {
      const answer = window.prompt('Reason for the user (optional):', '');
      if (answer === null) return;
      reply = answer.trim();
    }
    setBusy(r.id);
    try {
      await lwUpdateWordRequest(r.id, { status, ...(reply ? { reply } : {}) });
    } catch (e) {
      alert('Could not update the request: ' + (e && e.message || e));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (ids) => {
    setBusy(ids.length === 1 ? ids[0] : 'all');
    try {
      await Promise.all(ids.map((id) => lwDeleteWordRequest(id)));
    } catch (e) {
      alert('Could not delete: ' + (e && e.message || e));
    } finally {
      setBusy(null);
    }
  };
  const processed = requests.filter((r) => r.status !== 'pending');
  const pending = requests.filter((r) => r.status === 'pending');

  if (!requests.length) return <p className="field-hint">No requests right now.</p>;
  return (
    <div className="req-list">
      {!pending.length && <p className="field-hint">No new requests.</p>}
      {pending.map((r) => {
        const otherLang = (r.lang || 'en') !== lang;
        const group = leafGroups.find((g) => g.id === r.groupId);
        const preview = r.text.split('\n').slice(0, 6).join(', ');
        return (
          <div key={r.id} className={'req-item' + (r.id === activeId ? ' req-active' : '')}>
            <div className="req-main">
              <div className="req-title">
                <b>{r.username || 'user'}</b> → {group ? lwGroupLabel(groups, group) : (r.groupName || 'group')} · {r.count || 0} words
                {otherLang && <small className="gp-owner"> ({lwLangInfo(r.lang).name})</small>}
              </div>
              <div className="req-sub">{lwRequestDate(r.createdAt)}{r.note ? ` · “${r.note}”` : ''}</div>
              <div className="req-preview">{preview}{r.text.split('\n').length > 6 ? '…' : ''}</div>
              {otherLang ? <p className="field-hint">Switch to this language to import it.</p>
                : !group && <p className="field-hint">The group no longer exists.</p>}
            </div>
            <div className="req-actions">
              <button type="button" className="btn btn-primary sm" disabled={otherLang || !group || busy === r.id}
                onClick={() => onOpen(r)}>Open in Import</button>
              <button type="button" className="btn btn-soft sm" disabled={busy === r.id}
                onClick={() => finish(r, 'done')}>Mark done</button>
              <button type="button" className="btn btn-ghost sm" disabled={busy === r.id}
                onClick={() => finish(r, 'rejected')}>Decline</button>
            </div>
          </div>
        );
      })}
      {processed.length > 0 && (
        <div className="req-section">
          <span className="field-label">Processed ({processed.length})</span>
          <button type="button" className="btn btn-ghost sm" disabled={busy === 'all'}
            onClick={() => { if (window.confirm(`Delete all ${processed.length} processed requests? The words already added stay.`)) remove(processed.map((r) => r.id)); }}>
            <Ic.Trash width="15" height="15" /> Delete all
          </button>
        </div>
      )}
      {processed.map((r) => (
        <div key={r.id} className="req-item req-processed">
          <div className="req-main">
            <div className="req-title">
              <b>{r.username || 'user'}</b> → {r.groupName || 'group'} · {r.count || 0} words
              {(r.lang || 'en') !== lang && <small className="gp-owner"> ({lwLangInfo(r.lang).name})</small>}
            </div>
            <div className="req-sub">
              {lwRequestDate(r.createdAt)}{' · '}
              {r.status === 'done' ? <span className="req-done">Added{r.added != null ? ` ${r.added}` : ''}</span>
                : <span className="req-rejected">Declined{r.reply ? `: ${r.reply}` : ''}</span>}
            </div>
          </div>
          <div className="req-actions">
            <button type="button" className="btn btn-ghost sm" disabled={busy === r.id || busy === 'all'}
              onClick={() => remove([r.id])}><Ic.Trash width="15" height="15" /> Delete</button>
          </div>
        </div>
      ))}
    </div>
  );
}

export { ImportView };
