/* components/lesson-body.jsx — grammar lesson content (Marked, LessonBody), shared by the
   lesson screen and the editor preview */

import { SpeakButton } from './cards.jsx';
import { Ic } from './icons.jsx';

/* ---------------- Grammar lessons: body (shared by lesson screen and preview) and editor ---------------- */

/* text with [[highlighted]] parts */
function Marked({ text }) {
  const parts = String(text || '').split(/\[\[(.+?)\]\]/);
  return <>{parts.map((p, i) => (i % 2 ? <mark className="mk" key={i}>{p}</mark> : p))}</>;
}
const lwUnmark = (t) => String(t || '').replace(/\[\[|\]\]/g, '');

const LW_FORMULA_KINDS = [
  { id: 'affirmative', label: 'Affirmative', sign: '+' },
  { id: 'negative', label: 'Negative', sign: '−' },
  { id: 'question', label: 'Question', sign: '?' },
  { id: 'rule', label: 'Rule', sign: '•' },
];

function LessonBody({ lesson }) {
  const formulas = lesson.formulas || [];
  const table = lesson.compareTable || {};
  const rows = table.rows || [];
  const examples = lesson.examples || [];
  return (
    <div className="ls-body">
      {lesson.focus && (
        <section className="ls-focus">
          <Ic.Bulb width="20" height="20" />
          <p><span className="ls-focus-label">Key idea: </span><Marked text={lesson.focus} /></p>
        </section>
      )}

      {formulas.length > 0 && (
        <section className="ls-sec">
          <div className="ls-sec-head"><h3>Formulas</h3><span>{formulas.length} sentence {formulas.length === 1 ? 'type' : 'types'}</span></div>
          {formulas.map((f, i) => {
            const k = LW_FORMULA_KINDS.find((x) => x.id === f.kind) || LW_FORMULA_KINDS[0];
            return (
              <div className="ls-card ls-formula" key={i}>
                <div className="ls-formula-top">
                  <span className={'ls-kind ls-kind-' + k.id}>{k.sign}</span>
                  <span className="ls-kind-label">{k.label}</span>
                  <code className="ls-pattern">{f.pattern}</code>
                </div>
                <div className="ls-ex-row"><p className="ls-ex"><Marked text={f.example} /></p><SpeakButton word={lwUnmark(f.example)} /></div>
                {f.tr && <p className="ls-tr">{f.tr}</p>}
              </div>
            );
          })}
        </section>
      )}

      {rows.length > 0 && (
        <section className="ls-sec">
          <div className="ls-sec-head"><h3>{lesson.compare ? 'How it differs from ' + lesson.compare : 'Key differences'}</h3></div>
          <div className="ls-card ls-compare">
            {rows.map((r, i) => (
              <div className={'ls-crow' + (i === 0 ? ' first' : '')} key={i}>
                <div className="ls-crow-top"><span className="ls-crow-title">{r.title}</span>{r.tag && <span className="ls-crow-tag">{r.tag}</span>}</div>
                {r.markers && <p className="ls-markers"><span>Markers: </span>{r.markers}</p>}
                <div className="ls-crow-foot"><code className="ls-pattern">{r.pattern}</code><span className="ls-crow-ex">«{lwUnmark(r.example)}»</span></div>
              </div>
            ))}
            {table.tip && <p className="ls-tip"><Ic.Bulb width="16" height="16" /><span>{table.tip}</span></p>}
          </div>
        </section>
      )}

      {examples.length > 0 && (
        <section className="ls-sec">
          <div className="ls-sec-head"><h3>Worked examples</h3></div>
          {examples.map((x, i) => (
            <div className="ls-card ls-example" key={i}>
              <div className="ls-ex-row"><p className="ls-ex ls-ex-big">“<Marked text={x.sentence} />”</p><SpeakButton word={lwUnmark(x.sentence)} /></div>
              {x.tr && <p className="ls-tr">{x.tr}</p>}
              {(x.notes || []).length > 0 && (
                <div className="ls-notes">
                  {x.notes.map((n, j) => <span className="ls-note" key={j}><strong>{n.part}</strong> = {n.text}</span>)}
                </div>
              )}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

export { Marked, lwUnmark, LW_FORMULA_KINDS, LessonBody };

/* Console API: scripts/*.mjs and books run in the browser console and call these as window.lwX. */
Object.assign(window, {
  Marked,
  lwUnmark,
  LessonBody,
});
