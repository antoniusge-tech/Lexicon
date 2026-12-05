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

/* ---------------- Actions menu (overflow "...") ---------------- */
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

  React.useEffect(() => {
    if (!open) return;
    const h = (e) => {
      if (btnRef.current?.contains(e.target) || popRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', h);
    window.addEventListener('resize', () => setOpen(false));
    window.addEventListener('scroll', () => setOpen(false), true);
    return () => {
      document.removeEventListener('mousedown', h);
      window.removeEventListener('resize', () => setOpen(false));
      window.removeEventListener('scroll', () => setOpen(false), true);
    };
  }, [open]);

  return (
    <div className="actions-menu">
      <button ref={btnRef} className="icon-btn sm" onClick={toggle} aria-label="More actions" aria-expanded={open}>
        <Ic.MoreVertical />
      </button>
      {open && pos && createPortal(
        <div ref={popRef} className="actions-menu-pop" style={{ top: pos.top, right: pos.right }} onClick={() => setOpen(false)}>
          {items.map((it, i) => (
            <button key={i} className={'actions-menu-item' + (it.danger ? ' danger' : '')} onClick={it.onClick}>
              {it.icon}<span>{it.label}</span>
            </button>
          ))}
        </div>,
        document.body
      )}
    </div>
  );
}

/* ---------------- Modal shell ---------------- */
/* sheet: on phones the modal docks to the bottom edge (bottom sheet) */
function Modal({ title, onClose, children, footer, sheet }) {
  React.useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className={'modal-scrim' + (sheet ? ' modal-sheet' : '')} onMouseDown={onClose}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Ic.Close /></button>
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

export { GroupChip, ActionsMenu, Modal, WeekChart };

/* Console API: scripts/*.mjs and books run in the browser console and call these as window.lwX. */
Object.assign(window, {
  GroupChip,
  ActionsMenu,
  Modal,
  WeekChart,
});
