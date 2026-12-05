/* admin.jsx — Admin: users and roles, all data. */

import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  LW_COLLECTIONS, lwAdminFetchAllData, lwAdminFetchUsers, lwAdminSetMembers, lwAdminSetRole, lwDeleteDoc,
  lwDeleteWordsByGroup, lwSetDoc,
} from '../firebase.js';
import { lwDocLang, lwLangInfo } from '../data.js';
import { Ic } from '../components/icons.jsx';
import { Modal } from '../components/ui.jsx';
import { WordForm } from '../components/word-form.jsx';
import { LW_ROLE_LABEL } from './shared.jsx';
import { GroupForm } from './shell.jsx';

/* ---------------- Admin view ---------------- */
const LW_ROLES = ['user', 'premium', 'admin'];

function AdminView({ currentUid, lang }) {
  const [tab, setTab] = useState('users'); // 'users' | 'data'
  const [users, setUsers] = useState(null); // null = loading
  const [allData, setAllData] = useState(null); // null = loading, {groups, words}
  const [error, setError] = useState('');
  const [savingId, setSavingId] = useState(null);

  const loadUsers = useCallback(() => {
    setError('');
    lwAdminFetchUsers()
      .then(setUsers)
      .catch(() => setError('Could not load users.'));
  }, []);

  const loadAllData = useCallback(() => {
    setError('');
    lwAdminFetchAllData()
      .then(setAllData)
      .catch(() => setError('Could not load words and groups.'));
  }, []);

  /* only the language being studied now (docs without lang are English, like elsewhere) */
  const langData = useMemo(() => allData && {
    groups: allData.groups.filter((g) => lwDocLang(g) === lang),
    words: allData.words.filter((w) => lwDocLang(w) === lang),
  }, [allData, lang]);

  useEffect(() => { loadUsers(); }, [loadUsers]);
  useEffect(() => { if (tab === 'data' && !allData) loadAllData(); }, [tab, allData, loadAllData]);

  const changeRole = async (uid, role) => {
    setSavingId(uid);
    try {
      await lwAdminSetRole(uid, role);
      setUsers((list) => list.map((u) => (u.id === uid ? { ...u, role } : u)));
    } catch (e) {
      setError('Could not change the role.');
    } finally {
      setSavingId(null);
    }
  };

  /* a local patch after changing who sees docs ([{collection, id, sharedWith, shared?}]):
     no need to read everything again */
  const patchMembers = useCallback((changes) => {
    const byId = new Map(changes.map((c) => [c.collection + '/' + c.id, c]));
    const patch = (collection) => (d) => {
      const c = byId.get(collection + '/' + d.id);
      return c ? { ...d, sharedWith: c.sharedWith, ...(c.shared !== undefined ? { shared: c.shared } : {}) } : d;
    };
    setAllData((data) => data && {
      groups: data.groups.map(patch(LW_COLLECTIONS.groups)),
      words: data.words.map(patch(LW_COLLECTIONS.words)),
    });
  }, []);

  const reload = tab === 'users' ? loadUsers : loadAllData;

  return (
    <div className="library">
      <div className="lib-head">
        <div>
          <h1 className="lib-title">Admin</h1>
          <p className="lib-sub">{tab === 'users' ? 'Users and roles' : `All ${lwLangInfo(lang).name} words and groups`}</p>
        </div>
        <div className="lib-head-actions">
          <div className="seg">
            <button className={'seg-btn' + (tab === 'users' ? ' on' : '')} onClick={() => setTab('users')} type="button">Users</button>
            <button className={'seg-btn' + (tab === 'data' ? ' on' : '')} onClick={() => setTab('data')} type="button">All words and groups</button>
          </div>
          <button className="btn btn-soft" onClick={reload} type="button"><Ic.Shuffle /> Refresh</button>
        </div>
      </div>
      {error && <p className="field-hint" style={{ color: 'var(--error)' }}>{error}</p>}
      {tab === 'users' ? (
        users === null ? (
          <p className="row-empty">Loading…</p>
        ) : (
          <div className="groups-list">
            {users.map((u) => (
              <section className="grp" key={u.id}>
                <header className="grp-head">
                  <div className="grp-toggle" style={{ flex: 1 }}>
                    <span className="grp-name">{u.username || u.id}</span>
                    <span className="grp-count">{u.wordCount} words · {u.groupCount} groups</span>
                  </div>
                  <div className="grp-tools">
                    <select className="input sm" value={u.role || 'user'} disabled={u.id === currentUid || savingId === u.id}
                      onChange={(e) => changeRole(u.id, e.target.value)}
                      style={{ width: 'auto', padding: '7px 10px' }}>
                      {LW_ROLES.map((r) => (
                        <option key={r} value={r}>{LW_ROLE_LABEL[r] || r}</option>
                      ))}
                    </select>
                  </div>
                </header>
              </section>
            ))}
            {users.length === 0 && <p className="row-empty">No users yet.</p>}
          </div>
        )
      ) : (
        <AdminAllDataView data={langData} users={users || []} onChanged={loadAllData} onMembers={patchMembers} />
      )}
    </div>
  );
}

/* The users a group or word is given to (sharedWith): pick them from the list. */
function AdminMembersModal({ kind, item, users, onSave, onClose }) {
  const [mode, setMode] = useState(item.shared ? 'everyone' : 'users'); // 'everyone' | 'users'
  const [picked, setPicked] = useState(item.sharedWith || []);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const toggle = (uid) => setPicked((p) => p.includes(uid) ? p.filter((x) => x !== uid) : [...p, uid]);
  const label = kind === 'group' ? item.name : item.word;
  const needle = q.trim().toLowerCase();
  /* the owner sees it anyway */
  const list = users
    .filter((u) => u.id !== item.userId)
    .filter((u) => !needle || (u.username || u.id).toLowerCase().includes(needle))
    .sort((a, b) => (a.username || a.id).localeCompare(b.username || b.id));
  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await onSave(mode === 'everyone' ? [] : picked, mode === 'everyone');
    } catch (e) {
      console.error('give to users failed', e);
      setError('Could not save: ' + (e && (e.code || e.message) || e));
      setBusy(false);
    }
  };
  return (
    <Modal title={'Who sees “' + label + '”'} onClose={onClose}
      footer={<>
        <button className="btn btn-ghost" onClick={onClose} type="button">Cancel</button>
        <button className="btn btn-primary" onClick={save} disabled={busy} type="button">{busy ? 'Saving…' : 'Save'}</button>
      </>}>
      <div className="form">
        <div className="seg">
          <button className={'seg-btn' + (mode === 'everyone' ? ' on' : '')} onClick={() => setMode('everyone')} type="button">Everyone</button>
          <button className={'seg-btn' + (mode === 'users' ? ' on' : '')} onClick={() => setMode('users')} type="button">Only chosen users</button>
        </div>
        <p className="field-hint">
          {mode === 'everyone'
            ? (kind === 'group'
              ? 'Every user will see the group, its subgroups and all their words.'
              : 'Every user will see the word (and the groups it is in).')
            : (kind === 'group'
              ? 'Only the owner (' + (item.username || '—') + ') and the users you pick will see the group, its subgroups and all their words. Pick no one to keep it to the owner.'
              : 'Only the owner (' + (item.username || '—') + ') and the users you pick will see the word; its group is given to them too, so they can open it.')
              + (item.shared ? ' Everyone else stops seeing it (their progress on these words stays, hidden).' : '')}
        </p>
        {mode === 'users' && <>
        <input className="input" value={q} placeholder="Search users" onChange={(e) => setQ(e.target.value)} />
        <div className="chips">
          {list.map((u) => (
            <button key={u.id} type="button" className={'chip' + (picked.includes(u.id) ? ' chip-on' : '')} onClick={() => toggle(u.id)}>
              {picked.includes(u.id) && <Ic.Check className="chip-check" />}{u.username || u.id}
            </button>
          ))}
          {list.length === 0 && <p className="row-empty">{users.length ? 'No users found.' : 'Loading users…'}</p>}
        </div>
        </>}
        {error && <p className="field-hint" style={{ color: 'var(--error)' }}>{error}</p>}
      </div>
    </Modal>
  );
}

const lwUniq = (list) => [...new Set(list)];
const lwSameList = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

function AdminAllDataView({ data, users, onChanged, onMembers }) {
  const [wordModal, setWordModal] = useState(null); // {initial}
  const [groupModal, setGroupModal] = useState(null); // {initial}
  const [membersModal, setMembersModal] = useState(null); // {kind: 'group'|'word', item}
  const [confirm, setConfirm] = useState(null); // {kind, id, label}
  const [openGroups, setOpenGroups] = useState([]);
  const [viewer, setViewer] = useState(''); // '' = everything, else a uid: only what that user sees

  const toggleOpen = (id) => setOpenGroups((o) => o.includes(id) ? o.filter((x) => x !== id) : [...o, id]);

  const words = data ? data.words : [];
  const wordsByGroup = useMemo(() => {
    const m = {};
    words.forEach((w) => { (m[w.groupId] = m[w.groupId] || []).push(w); });
    return m;
  }, [words]);

  const nameOf = useMemo(() => Object.fromEntries(users.map((u) => [u.id, u.username || u.id])), [users]);
  if (!data) return <p className="row-empty">Loading…</p>;
  const { groups } = data;
  const ownerLabel = (item) => item.username || item.userId || '—';
  /* who sees a doc: its owner, everyone (shared) or the users it is given to */
  const sees = (uid, item) => item.userId === uid || !!item.shared || (item.sharedWith || []).includes(uid);
  const access = (item) => (
    <div className="adm-access">
      <span className="adm-pill">Owner: {ownerLabel(item)}</span>
      {item.shared
        ? <span className="adm-pill on">Everyone</span>
        : (item.sharedWith || []).length
          ? item.sharedWith.map((uid) => (
            <span key={uid} className={'adm-pill user' + (uid === viewer ? ' on' : '')}><Ic.Person /> {nameOf[uid] || uid}</span>
          ))
          : <span className="adm-pill muted">Only owner</span>}
    </div>
  );
  /* parents in name order, each followed by its subgroups (also orphans whose parent is gone) */
  const ordered = (() => {
    const byName = (a, b) => (a.name || '').localeCompare(b.name || '');
    const ids = new Set(groups.map((g) => g.id));
    const tops = groups.filter((g) => !g.parentId || !ids.has(g.parentId)).sort(byName);
    return tops.flatMap((t) => [t, ...groups.filter((sg) => sg.parentId === t.id).sort(byName)]);
  })();
  const shownGroups = viewer ? ordered.filter((g) => sees(viewer, g)) : ordered;
  const shownWords = (gid) => (wordsByGroup[gid] || []).filter((w) => !viewer || sees(viewer, w));
  const viewerUsers = [...users].sort((a, b) => (a.username || a.id).localeCompare(b.username || b.id));

  /* Give a group or a word to users (sharedWith). A group takes its subgroups and
     their words along: users added get them, users removed lose them. Users added
     to a subgroup or a word also get the groups above it, or they couldn't open it
     (removing never takes a parent group away: it may hold other things for them). */
  /* Everyone: the doc is shared (sharedWith cleared); a group takes its subgroups
     and their words along, a word or subgroup also shares the groups above it.
     Only chosen users: the doc is not shared, `next` see it besides the owner; a
     group takes its subgroups and words along (users added get them, users removed
     lose them), and users added to a subgroup or a word also get the groups above
     it, or they couldn't open it (removing never takes a parent group away: it may
     hold other things for them). */
  const saveMembers = async (next, everyone) => {
    const { kind, item } = membersModal;
    const prev = item.sharedWith || [];
    const added = next.filter((u) => !prev.includes(u));
    const removed = prev.filter((u) => !next.includes(u));
    const changes = [];
    const set = (collection, doc, list, shared) => {
      const sameShared = shared === undefined || !!doc.shared === shared;
      if (lwSameList(doc.sharedWith || [], list) && sameShared) return;
      changes.push({ collection, id: doc.id, sharedWith: list,
        ...(sameShared ? {} : { shared }), ...(collection === LW_COLLECTIONS.words ? { groupId: doc.groupId } : {}) });
    };
    const carry = (list) => (everyone ? [] : lwUniq([...list.filter((u) => !removed.includes(u)), ...added]));
    const shared = everyone;
    const addUp = (groupId) => {
      const g = groups.find((x) => x.id === groupId);
      if (!g || g.shared) return;
      if (everyone) set(LW_COLLECTIONS.groups, g, [], true);
      else if (added.length) set(LW_COLLECTIONS.groups, g, lwUniq([...(g.sharedWith || []), ...added]));
      else return;
      if (g.parentId) addUp(g.parentId);
    };
    if (kind === 'group') {
      set(LW_COLLECTIONS.groups, item, next, shared);
      const subs = groups.filter((sg) => sg.parentId === item.id);
      subs.forEach((sg) => set(LW_COLLECTIONS.groups, sg, carry(sg.sharedWith || []), shared));
      [item.id, ...subs.map((sg) => sg.id)].forEach((gid) => (wordsByGroup[gid] || [])
        .forEach((w) => set(LW_COLLECTIONS.words, w, carry(w.sharedWith || []), shared)));
      if (item.parentId) addUp(item.parentId);
    } else {
      set(LW_COLLECTIONS.words, item, next, shared);
      addUp(item.groupId);
    }
    if (changes.length) {
      await lwAdminSetMembers(changes);
      onMembers(changes);
    }
    setMembersModal(null);
  };

  const saveWord = (w) => {
    lwSetDoc(LW_COLLECTIONS.words, { ...w, userId: wordModal.initial.userId, username: wordModal.initial.username, shared: wordModal.initial.shared,
      lang: lwDocLang(groups.find((g) => g.id === w.groupId) || wordModal.initial) });
    setWordModal(null);
    onChanged();
  };
  const saveGroup = (g) => {
    const { sharedWith } = groupModal.initial; // GroupForm returns only its own fields
    lwSetDoc(LW_COLLECTIONS.groups, { ...g, ...(sharedWith ? { sharedWith } : {}), userId: groupModal.initial.userId, username: groupModal.initial.username, shared: groupModal.initial.shared,
      lang: lwDocLang(groups.find((x) => x.id === (g.parentId || g.id)) || groupModal.initial) });
    setGroupModal(null);
    onChanged();
  };
  const doDelete = () => {
    if (!confirm) return;
    if (confirm.kind === 'word') lwDeleteDoc(LW_COLLECTIONS.words, confirm.id);
    if (confirm.kind === 'group') {
      const subGroupIds = groups.filter((sg) => sg.parentId === confirm.id).map((sg) => sg.id);
      [confirm.id, ...subGroupIds].forEach((id) => {
        lwDeleteDoc(LW_COLLECTIONS.groups, id);
        lwDeleteWordsByGroup(id);
      });
    }
    setConfirm(null);
    onChanged();
  };

  /* writes keep each doc's own language (legacy docs: English) */
  const makeWordShared = (w) => {
    lwSetDoc(LW_COLLECTIONS.words, { ...w, shared: true, lang: lwDocLang(w) });
    onChanged();
  };
  const makeGroupShared = (g) => {
    const subGroupIds = groups.filter((sg) => sg.parentId === g.id).map((sg) => sg.id);
    [g, ...groups.filter((sg) => subGroupIds.includes(sg.id))].forEach((grp) => {
      lwSetDoc(LW_COLLECTIONS.groups, { ...grp, shared: true, lang: lwDocLang(grp) });
    });
    [g.id, ...subGroupIds].forEach((groupId) => {
      (wordsByGroup[groupId] || []).forEach((w) => {
        lwSetDoc(LW_COLLECTIONS.words, { ...w, shared: true, lang: lwDocLang(w) });
      });
    });
    onChanged();
  };

  if (groups.length === 0) return <p className="row-empty">No groups yet.</p>;

  return (
    <div className="groups-list">
      <div className="adm-viewer">
        <label className="field-hint" htmlFor="adm-viewer">Visible to</label>
        <select id="adm-viewer" className="input input-sm" value={viewer} onChange={(e) => setViewer(e.target.value)}
          style={{ width: 'auto' }}>
          <option value="">Everything (all users)</option>
          {viewerUsers.map((u) => <option key={u.id} value={u.id}>{u.username || u.id}</option>)}
        </select>
        {viewer && <span className="grp-count">{shownGroups.length} of {groups.length} groups</span>}
      </div>
      {viewer && shownGroups.length === 0 && <p className="row-empty">This user sees no groups in this language.</p>}
      {shownGroups.map((g) => {
        const open = openGroups.includes(g.id);
        const all = (wordsByGroup[g.id] || []).length;
        const list = shownWords(g.id);
        const sub = !!g.parentId && groups.some((x) => x.id === g.parentId);
        return (
        <section className={'grp' + (sub ? ' adm-sub' : '')} key={g.id}>
          <header className="grp-head">
            <button className="grp-toggle" onClick={() => toggleOpen(g.id)}>
              <Ic.Chevron style={{ transform: open ? 'none' : 'rotate(-90deg)', transition: 'transform .2s' }} />
              <div className="adm-grp-text">
                <div>
                  <span className="grp-name">{g.name}</span>{' '}
                  <span className="grp-count">{viewer && list.length !== all ? list.length + ' of ' + all : all} words{sub ? ' · subgroup' : ''}</span>
                </div>
                {access(g)}
              </div>
            </button>
            <div className="grp-tools">
              <button className="btn btn-soft sm" onClick={() => setMembersModal({ kind: 'group', item: g })} type="button"><Ic.Person /> Access</button>
              {!g.shared && <button className="btn btn-soft sm" onClick={() => makeGroupShared(g)} type="button">Make shared</button>}
              <button className="icon-btn sm" onClick={() => setGroupModal({ initial: g })} aria-label="Edit"><Ic.Edit /></button>
              <button className="icon-btn sm danger" onClick={() => setConfirm({ kind: 'group', id: g.id, label: g.name })} aria-label="Delete"><Ic.Trash /></button>
            </div>
          </header>
          {open && (
          <div className="word-rows">
            {list.length === 0 && <p className="row-empty">No words{viewer ? ' this user sees' : ''}.</p>}
            {list.map((w) => (
              <div className="wrow" key={w.id}>
                <div className="wrow-main">
                  <div className="wrow-top">
                    <span className="wrow-word">{w.word}</span>
                    {w.tr && <span className="wrow-tr">{w.tr}</span>}
                  </div>
                  {access(w)}
                </div>
                <div className="wrow-tools">
                  <button className="icon-btn sm" onClick={() => setMembersModal({ kind: 'word', item: w })} aria-label="Access" title="Who sees it"><Ic.Person /></button>
                  {!w.shared && <button className="btn btn-soft sm" onClick={() => makeWordShared(w)} type="button">Make shared</button>}
                  <button className="icon-btn sm" onClick={() => setWordModal({ initial: w })} aria-label="Edit"><Ic.Edit /></button>
                  <button className="icon-btn sm danger" onClick={() => setConfirm({ kind: 'word', id: w.id, label: w.word })} aria-label="Delete"><Ic.Trash /></button>
                </div>
              </div>
            ))}
          </div>
          )}
        </section>
        );
      })}

      {membersModal && (
        <AdminMembersModal kind={membersModal.kind} item={membersModal.item} users={users}
          onSave={saveMembers} onClose={() => setMembersModal(null)} />
      )}
      {wordModal && (
        <Modal title="Edit word" onClose={() => setWordModal(null)}>
          <WordForm initial={wordModal.initial} groups={groups} onSave={saveWord} onCancel={() => setWordModal(null)} />
        </Modal>
      )}
      {groupModal && (
        <Modal title="Edit group" onClose={() => setGroupModal(null)}>
          <GroupForm initial={groupModal.initial} onSave={saveGroup} onCancel={() => setGroupModal(null)} />
        </Modal>
      )}
      {confirm && (
        <Modal title={'Delete ' + confirm.kind} onClose={() => setConfirm(null)}
          footer={<>
            <button className="btn btn-ghost" onClick={() => setConfirm(null)}>Cancel</button>
            <button className="btn btn-danger" onClick={doDelete}>Delete</button>
          </>}>
          <p className="confirm-text">
            Delete <strong>{confirm.label}</strong>{confirm.kind === 'group' ? ' and all its words' : ''}? This can't be undone.
          </p>
        </Modal>
      )}
    </div>
  );
}

export {
  AdminView,
};
