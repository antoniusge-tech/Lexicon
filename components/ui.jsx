/* components/ui.jsx — modal shell, overflow menu, group chip, week chart */

import React from 'react';
import { createPortal } from 'react-dom';
import { Ic } from './icons.jsx';

/* ---------------- Group chip (study selector) ---------------- */
function GroupChip({ group, groups, count, active, onToggle }) {
  const parent = group.parentId && groups ? groups.find((p) => p.id === group.parentId) : null;
  const label = parent ? parent.name + ' / ' + group.name : group.name;
  return (
    <button className={'chip' + (active ? ' chip-on' : '')} onClick={onToggle} type="button">
      <span className="chip-dot" style={{ background: group.color }} />
      <span className="chip-name">{label}</span>
      <span className="chip-count">{count}</span>
      {active && <Ic.Check className="chip-check" />}
    </button>
  );
}

/* ---------------- Actions menu (overflow "...") ----------------
   Keyboard: opening moves focus to the first item, ↑/↓ move between items,
   Esc or Tab closes the menu and focus goes back to the "..." button. */
function ActionsMenu({ items }) {
  const [open, setOpen] = React.useState(false);
  const [pos, setPos] = React.useState(null);
  const btnRef = React.useRef(null);
  const popRef = React.useRef(null);

  const toggle = () => {
    if (!open && btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      setPos({ top: r.bottom + 6, right: window.innerWidth - r.right });
    }
    setOpen((o) => !o);
  };
  const closeToButton = () => {
    setOpen(false);
    if (btnRef.current) btnRef.current.focus({ preventScroll: true });
  };

  React.useEffect(() => {
    if (!open) return undefined;
    const h = (e) => {
      if (btnRef.current?.contains(e.target) || popRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const close = () => setOpen(false);
    document.addEventListener('mousedown', h);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      document.removeEventListener('mousedown', h);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [open]);

  /* the first item takes focus once the menu is on screen */
  React.useEffect(() => {
    if (!open || !pos || !popRef.current) return;
    const first = popRef.current.querySelector('button');
    if (first) first.focus({ preventScroll: true });
  }, [open, pos]);

  const onMenuKey = (e) => {
    const els = [...popRef.current.querySelectorAll('button')];
    const i = els.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeToButton(); }
    else if (e.key === 'Tab') { e.preventDefault(); closeToButton(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); els[(i + 1) % els.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); els[(i - 1 + els.length) % els.length].focus(); }
    else if (e.key === 'Home') { e.preventDefault(); els[0].focus(); }
    else if (e.key === 'End') { e.preventDefault(); els[els.length - 1].focus(); }
  };

  return (
    <div className="actions-menu">
      <button ref={btnRef} type="button" className="icon-btn sm" onClick={toggle} aria-label="More actions"
        aria-haspopup="menu" aria-expanded={open}>
        <Ic.MoreVertical />
      </button>
      {open && pos && createPortal(
        <div ref={popRef} className="actions-menu-pop" role="menu" style={{ top: pos.top, right: pos.right }}
          onKeyDown={onMenuKey} onClick={() => setOpen(false)}>
          {items.map((it, i) => (
            <button key={i} type="button" role="menuitem" className={'actions-menu-item' + (it.danger ? ' danger' : '')}
              onClick={() => {
                /* focus the "..." button first: a modal the item opens returns focus there */
                if (btnRef.current) btnRef.current.focus({ preventScroll: true });
                it.onClick();
              }}>
              {it.icon}<span>{it.label}</span>
            </button>
          ))}
        </div>,
        document.body
      )}
    </div>
  );
}

/* ---------------- Dialog focus ----------------
   lwUseDialog(ref, onClose, active): while active, the element in ref behaves
   as a modal dialog for the keyboard. Focus moves into it (an autoFocus field
   keeps it, else the first control of .modal-body, else the first control),
   Tab and Shift+Tab stay inside, Esc calls onClose, and on close focus goes back
   to the element that had it when the dialog opened. Dialogs stack: only the
   top one (the last opened) handles Tab and Esc, so Esc closes one at a time. */
const LW_FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), '
  + 'select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';
const lwFocusables = (root) => [...root.querySelectorAll(LW_FOCUSABLE)]
  .filter((el) => el.getClientRects().length > 0 && !el.closest('[inert]'));
const lwDialogStack = [];

function lwUseDialog(ref, onClose, active = true) {
  const closeRef = React.useRef(onClose);
  closeRef.current = onClose;
  /* the element focused before the dialog opened, caught while rendering:
     an autoFocus field inside the dialog takes focus before effects run */
  const openerRef = React.useRef(null);
  const wasActive = React.useRef(false);
  if (active && !wasActive.current) openerRef.current = document.activeElement;
  wasActive.current = active;

  React.useEffect(() => {
    const node = ref.current;
    if (!active || !node) return undefined;
    lwDialogStack.push(node);
    if (!node.contains(document.activeElement)) {
      const body = node.querySelector('.modal-body');
      const first = (body && lwFocusables(body)[0]) || lwFocusables(node)[0];
      (first || node).focus({ preventScroll: true });
    }
    const onKey = (e) => {
      if (lwDialogStack[lwDialogStack.length - 1] !== node) return;
      if (e.key === 'Escape') { e.stopPropagation(); closeRef.current(); return; }
      if (e.key !== 'Tab') return;
      const els = lwFocusables(node);
      if (!els.length) { e.preventDefault(); node.focus({ preventScroll: true }); return; }
      const first = els[0];
      const last = els[els.length - 1];
      const at = document.activeElement;
      if (e.shiftKey && (at === first || !node.contains(at))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (at === last || !node.contains(at))) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      const i = lwDialogStack.lastIndexOf(node);
      if (i >= 0) lwDialogStack.splice(i, 1);
      /* back to the opener, unless the user has already moved on elsewhere */
      const opener = openerRef.current;
      const at = document.activeElement;
      if (opener && opener.isConnected && opener.focus && (!at || at === document.body || node.contains(at))) {
        opener.focus({ preventScroll: true });
      }
    };
  }, [active, ref]);
}

/* Enter and Space activate an element with role="button" that isn't a <button> */
function lwOnActivate(fn) {
  return (e) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(e); }
  };
}

/* ---------------- Modal shell ---------------- */
/* sheet: on phones the modal docks to the bottom edge (bottom sheet) */
function Modal({ title, onClose, children, footer, sheet }) {
  const ref = React.useRef(null);
  const titleId = React.useId();
  lwUseDialog(ref, onClose);
  return (
    <div className={'modal-scrim' + (sheet ? ' modal-sheet' : '')} onMouseDown={onClose}>
      <div ref={ref} className="modal" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
        onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3 id={titleId}>{title}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><Ic.Close /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

/* ---------------- Week chart (answers per day, last 7 days) ----------------
   One series, so no legend: the card title names it. Bars <= 24px with a 4px
   rounded top, a solid hairline for the daily goal, only today's value is
   labelled; every bar carries its own hover/focus tooltip. */
const LW_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function WeekChart({ days, goal }) {
  const [hover, setHover] = React.useState(null);
  const max = Math.max(goal, ...days.map((d) => d.answers), 1);
  const goalPct = (goal / max) * 100;
  return (
    <div className="week-chart">
      <div className="week-plot">
        <div className="week-goal" style={{ bottom: goalPct + '%' }}><span className="week-goal-label">Goal</span></div>
        {days.map((d, i) => {
          const today = i === days.length - 1;
          const pct = (d.answers / max) * 100;
          const label = LW_WEEKDAYS[d.weekday] + (today ? ' (today)' : '') + ': ' + d.answers + ' answers' + (d.goalMet ? ', goal met' : '');
          return (
            <div key={d.date} className={'week-col' + (today ? ' today' : '') + (hover === i ? ' hover' : '')}
              tabIndex={0} aria-label={label}
              onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}
              onFocus={() => setHover(i)} onBlur={() => setHover(null)}>
              {today && d.answers > 0 && hover !== i && <span className="week-val" style={{ bottom: pct + '%' }}>{d.answers}</span>}
              <div className="week-bar" style={{ height: pct + '%' }} />
              {hover === i && <div className="week-tip" style={{ bottom: 'calc(' + pct + '% + 8px)' }}>{label}</div>}
            </div>
          );
        })}
      </div>
      <div className="week-labels" aria-hidden="true">
        {days.map((d, i) => <span key={d.date} className={i === days.length - 1 ? 'today' : ''}>{LW_WEEKDAYS[d.weekday].slice(0, 2)}</span>)}
      </div>
    </div>
  );
}

export { GroupChip, ActionsMenu, Modal, WeekChart, lwUseDialog, lwOnActivate };

/* Console API: scripts/*.mjs and books run in the browser console and call these as window.lwX. */
Object.assign(window, {
  GroupChip,
  ActionsMenu,
  Modal,
  WeekChart,
});
