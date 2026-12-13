/* components/cards.jsx — the flashcard, the fill-the-blank card and their small parts (photo
   placeholder, forms, speak button, example bulb) */

import React from 'react';
import { lwCurrentLang } from '../lang.js';
import { lwNormLetters } from '../reading.ts';
import { lwFormsLabel } from '../forms.ts';
import { Ic } from './icons.jsx';
import { lwSpeak } from './speech.jsx';

/* ---------------- Photo placeholder ---------------- */
function PhotoFill({ word, hue }) {
  return (
    <div className="photo-ph" style={{ '--ph-hue': hue || '#005da7' }}>
      <Ic.Image className="photo-ph-icon" />
      <span className="photo-ph-label">{word}</span>
    </div>
  );
}

/* ---------------- Flashcard ----------------
   listening (Learn → Listening): the front has a big speaker instead of the word,
   whatever the direction, and the lightbulb says the example instead of showing it.
   flyRef: gets a function (dir) => void that answers 'known' / 'unknown' with the same
   fly-off as a swipe, for the Again / Know buttons and keys. onSwipe runs when the card
   is gone; answers given while it flies are ignored. */
const SWIPE_THRESHOLD = 100;

const LW_FLY_SWIPE_MS = 220;

const LW_FLY_BUTTON_MS = 300; // a little longer: the card starts from rest, and the stamp must be seen

function Flashcard({ entry, group, flipped, onFlip, onSwipe, onShuffle, onGroupClick, flyRef, direction = 'en-ru', listening = false }) {
  const [drag, setDrag] = React.useState(null); // {startX, startY, dx, dy} or null
  const [flyDir, setFlyDir] = React.useState(null); // 'known' | 'unknown' | null
  const [showExample, setShowExample] = React.useState(false);
  const dragRef = React.useRef(null);
  dragRef.current = drag;
  const flyingRef = React.useRef(false); // set at once, unlike flyDir, so a double tap answers once
  const flyMsRef = React.useRef(LW_FLY_SWIPE_MS);

  const fly = (dir, ms) => {
    if (flyingRef.current) return;
    flyingRef.current = true;
    flyMsRef.current = ms;
    setFlyDir(dir);
    setDrag(null);
    setTimeout(() => onSwipe(dir), ms);
  };
  React.useImperativeHandle(flyRef, () => (dir) => fly(dir, LW_FLY_BUTTON_MS));

  React.useEffect(() => {
    flyingRef.current = false;
    setFlyDir(null);
    setDrag(null);
    setShowExample(false);
  }, [entry && entry.id]);

  /* the next card (or leaving the screen) cuts off the previous one's sound */
  React.useEffect(() => {
    if (!listening || !('speechSynthesis' in window)) return undefined;
    return () => window.speechSynthesis.cancel();
  }, [listening, entry && entry.id]);

  if (!entry) return null;
  const hue = group ? group.color : '#005da7';

  const bulb = (
    <ExampleBulb example={entry.example} spoken={listening}
      onShow={() => (listening ? lwSpeak(entry.example) : setShowExample(true))} />
  );

  const groupTag = group ? (
    onGroupClick ? (
      <button type="button" className="card-tag card-tag-btn"
        onClick={(e) => { e.stopPropagation(); onGroupClick(group); }}
        onPointerDown={(e) => e.stopPropagation()}
        title="Choose study groups">
        <span className="dot" style={{ background: hue }} />{group.name}
      </button>
    ) : (
      <div className="card-tag"><span className="dot" style={{ background: hue }} />{group.name}</div>
    )
  ) : null;

  const onPointerDown = (e) => {
    if (flyDir) return;
    setDrag({ startX: e.clientX, startY: e.clientY, dx: 0, dy: 0, moved: false });
  };
  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    const moved = d.moved || Math.abs(dx) > 4 || Math.abs(dy) > 4;
    setDrag({ ...d, dx, dy, moved });
  };
  const endDrag = () => {
    const d = dragRef.current;
    if (!d) return;
    if (d.dy > SWIPE_THRESHOLD && d.dy > Math.abs(d.dx)) {
      flyingRef.current = true;
      setFlyDir('shuffle');
      setDrag(null);
      setTimeout(() => {
        onShuffle();
        flyingRef.current = false; // the same card may stay (Library → Practice)
        setFlyDir(null);
      }, 560);
    } else if (-d.dy > SWIPE_THRESHOLD && -d.dy > Math.abs(d.dx)) {
      fly('skip', LW_FLY_SWIPE_MS);
    } else if (Math.abs(d.dx) > SWIPE_THRESHOLD) {
      fly(d.dx > 0 ? 'known' : 'unknown', LW_FLY_SWIPE_MS);
    } else {
      setDrag(null);
    }
  };
  const onPointerUp = () => endDrag();
  const onPointerLeave = () => { if (dragRef.current && !flyDir) endDrag(); };
  const onClick = () => {
    if (drag && drag.moved) return;
    if (showExample) { setShowExample(false); return; }
    onFlip();
  };

  const flyTransition = `transform ${flyMsRef.current}ms ease-in, opacity ${flyMsRef.current}ms ease-in`;
  let style = {};
  let swipeClass = '';
  if (flyDir === 'shuffle') {
    style = { transition: 'none' };
    swipeClass = ' swipe-shuffle';
  } else if (flyDir === 'skip') {
    style = { transform: 'translateY(-600px) rotate(0deg)', opacity: 0, transition: flyTransition };
    swipeClass = ' swipe-skip';
  } else if (flyDir) {
    const sign = flyDir === 'known' ? 1 : -1;
    style = { transform: `translateX(${sign * 600}px) rotate(${sign * 24}deg)`, opacity: 0, transition: flyTransition };
    swipeClass = flyDir === 'known' ? ' swipe-known' : ' swipe-unknown';
  } else if (drag) {
    if (Math.abs(drag.dy) > Math.abs(drag.dx)) {
      style = { transform: `translateY(${drag.dy}px)`, transition: 'none' };
      if (drag.dy > 24) swipeClass = ' swipe-shuffle-hint';
      else if (drag.dy < -24) swipeClass = ' swipe-skip-hint';
    } else {
      const rotate = drag.dx / 18;
      style = { transform: `translateX(${drag.dx}px) rotate(${rotate}deg)`, transition: 'none' };
      if (drag.dx > 24) swipeClass = ' swipe-known';
      else if (drag.dx < -24) swipeClass = ' swipe-unknown';
    }
  }
  const swipeStrength = drag
    ? Math.min(Math.max(Math.abs(drag.dx), Math.abs(drag.dy)) / SWIPE_THRESHOLD, 1)
    : (flyDir && flyDir !== 'shuffle' ? 1 : 0);

  return (
    <div className={'card-scene' + (flipped ? ' is-flipped' : '') + (showExample ? ' is-example' : '') + swipeClass} style={style}
      onClick={onClick} role="button" tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onFlip(); /* not from a button on the card */ }}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove}
      onPointerUp={onPointerUp} onPointerCancel={onPointerLeave} onPointerLeave={onPointerLeave}>
      {swipeClass === ' swipe-known' && <div className="swipe-stamp" style={{ opacity: swipeStrength }}>Know</div>}
      {swipeClass === ' swipe-unknown' && <div className="swipe-stamp" style={{ opacity: swipeStrength }}>Don't know</div>}
      {swipeClass === ' swipe-shuffle-hint' && <div className="swipe-stamp swipe-stamp-shuffle" style={{ opacity: swipeStrength }}><Ic.Shuffle width="14" height="14" /> Shuffle</div>}
      {(swipeClass === ' swipe-skip-hint' || swipeClass === ' swipe-skip') && <div className="swipe-stamp swipe-stamp-skip" style={{ opacity: swipeStrength }}>Skip</div>}
      {flyDir === 'shuffle' && (
        <div className="shuffle-fx" aria-hidden="true">
          <span className="shuffle-card sc-1" />
          <span className="shuffle-card sc-2" />
          <span className="shuffle-card sc-3" />
          <Ic.Shuffle className="shuffle-icon" width="28" height="28" />
        </div>
      )}
      <div className="card-inner">
        {direction === 'ru-en' && !listening ? (
          <>
            {/* FRONT: translation */}
            <div className="card-face card-front">
              {entry.photo && (
                <div className="card-photo">
                  <img className="card-photo-img" src={entry.photo} alt="" />
                </div>
              )}
              <div className="card-body">
                <div className="card-word">{entry.tr}</div>
              </div>
              {groupTag}
              {bulb}
            </div>
            {/* BACK: English word */}
            <div className="card-face card-back" style={{ '--hue': hue }}>
              <div className="back-label">word</div>
              <div className="card-tr">
                {entry.word}
              </div>
              <div className="back-word">
                {entry.ipa}
              </div>
              <CardForms entry={entry} />
              {groupTag}
              <SpeakButton word={entry.word} />
              {bulb}
            </div>
          </>
        ) : (
          <>
            {/* FRONT: English word */}
            <div className="card-face card-front">
              {entry.photo && (
                <div className="card-photo">
                  <img className="card-photo-img" src={entry.photo} alt="" />
                </div>
              )}
              <div className="card-body">
                {listening ? <ListenButton word={entry.word} /> : (
                  <>
                    <div className="card-word">{entry.word}</div>
                    <div className="card-ipa">{entry.ipa}</div>
                  </>
                )}
              </div>
              {groupTag}
              {!listening && <SpeakButton word={entry.word} />}
              {bulb}
            </div>
            {/* BACK: translation */}
            <div className="card-face card-back" style={{ '--hue': hue }}>
              <div className="back-label">translation</div>
              <div className="card-tr">
                {entry.tr}
              </div>
              <div className="back-word">{entry.word} <span className="back-ipa">{entry.ipa}</span></div>
              <CardForms entry={entry} />
              {groupTag}
              {listening && <SpeakButton word={entry.word} />}
              {bulb}
            </div>
          </>
        )}
        {/* EXAMPLE */}
        <div className="card-face card-example">
          <div className="example-text">{entry.example}</div>
          {entry.exampleTr && entry.exampleTr.trim() && (
            <>
              <hr className="example-divider" />
              <div className="example-text-tr">{entry.exampleTr}</div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* the word's principal forms on the back of a card (forms.ts) */
function CardForms({ entry }) {
  const label = lwFormsLabel(entry, lwCurrentLang());
  return label ? <div className="back-forms">{label}</div> : null;
}

/* ---------------- Pronunciation button ---------------- */
function SpeakButton({ word }) {
  return (
    <button type="button" className="card-speak" aria-label="Pronounce word"
      onClick={(e) => { e.stopPropagation(); lwSpeak(word); }}
      onPointerDown={(e) => e.stopPropagation()}>
      <Ic.Speaker />
    </button>
  );
}

/* the big speaker of a Listening card. It sits where swipes start, so a drag
   passes through to the card and only a tap plays the word. */
function ListenButton({ word }) {
  const downRef = React.useRef(null);
  return (
    <button type="button" className="card-listen" aria-label="Play the word"
      onPointerDown={(e) => { downRef.current = { x: e.clientX, y: e.clientY }; }}
      onClick={(e) => {
        e.stopPropagation();
        const d = downRef.current;
        downRef.current = null; // a keyboard click has no pointerdown
        if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) return;
        lwSpeak(word);
      }}>
      <Ic.Speaker width="64" height="64" />
    </button>
  );
}

/* ---------------- Example "lightbulb" toggle ---------------- */
function ExampleBulb({ example, onShow, spoken }) {
  const has = !!(example && example.trim());
  return (
    <button type="button" className={'card-bulb' + (has ? ' card-bulb-on' : '')}
      disabled={!has} aria-label={spoken ? 'Play example sentence' : 'Show example sentence'}
      onClick={(e) => { e.stopPropagation(); if (has) onShow(); }}
      onPointerDown={(e) => e.stopPropagation()}>
      <Ic.Bulb />
    </button>
  );
}

/* ---------------- Fill-the-blank card ----------------
   The example sentence with an input in place of the word. Typing the word as
   it stands in the sentence answers Know (the card flies right). "Show answer"
   reveals it; typing it after that answers Again (the sentence comes back).
   The lightbulb in the corner flips the card to the sentence translation and back.
   Swipe up = skip, swipe down = shuffle (via onAnswer('skip') / onShuffle). */
const lwFillNorm = (s) => lwNormLetters(String(s || '').toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ').trim());

const LW_FILL_EASY_MS = 12000;

function FillCard({ entry, group, blank, caption, onAnswer, onShuffle, onGroupClick }) {
  const [drag, setDrag] = React.useState(null);   // {startX, startY, dx, dy, moved} | null
  const [flyDir, setFlyDir] = React.useState(null); // 'known' | 'unknown' | 'shuffle' | 'skip' | null
  const [typed, setTyped] = React.useState('');
  const [revealed, setRevealed] = React.useState(false);
  const [wrong, setWrong] = React.useState(null); // null | 'wrong' | 'form' (base word, not the form used here)
  const [done, setDone] = React.useState(false);
  const [showTr, setShowTr] = React.useState(false);
  const dragRef = React.useRef(null);
  dragRef.current = drag;
  const inputRef = React.useRef(null);
  /* Easy (FSRS grade 4): typed right within LW_FILL_EASY_MS of the card showing,
     with no wrong Enter and no look at the translation */
  const easyRef = React.useRef({ shownAt: 0, slip: false });

  React.useEffect(() => {
    setDrag(null);
    setFlyDir(null);
    setTyped('');
    setRevealed(false);
    setWrong(null);
    setDone(false);
    setShowTr(false);
    easyRef.current = { shownAt: Date.now(), slip: false };
    if (inputRef.current) inputRef.current.focus({ preventScroll: true });
  }, [entry && entry.id]);

  if (!entry) return null;
  const hue = group ? group.color : '#005da7';
  const hasTr = !!(entry.exampleTr && entry.exampleTr.trim());
  const target = blank ? blank.matched : entry.word;

  const makeGroupTag = (baseClass) => {
    if (!group) return null;
    if (!onGroupClick) {
      return <div className={baseClass}><span className="dot" style={{ background: hue }} />{group.name}</div>;
    }
    return (
      <button type="button" className={baseClass + ' ' + baseClass + '-btn'}
        onClick={(e) => { e.stopPropagation(); onGroupClick(group); }}
        onPointerDown={(e) => e.stopPropagation()}
        title="Choose study groups">
        <span className="dot" style={{ background: hue }} />{group.name}
      </button>
    );
  };

  const onType = (v) => {
    if (done) return;
    setTyped(v);
    setWrong(null);
    if (lwFillNorm(v) !== lwFillNorm(target)) return;
    const dir = revealed ? 'unknown' : 'known';
    const easy = !revealed && !easyRef.current.slip && Date.now() - easyRef.current.shownAt <= LW_FILL_EASY_MS;
    setDone(true);
    setTimeout(() => setFlyDir(dir), 350);
    setTimeout(() => onAnswer(dir, { easy }), 570);
  };
  const onEnter = () => {
    if (done || !typed.trim()) return;
    const formHint = lwFillNorm(typed) === lwFillNorm(entry.word) && lwFillNorm(entry.word) !== lwFillNorm(target);
    setWrong(formHint ? 'form' : 'wrong');
    easyRef.current.slip = true;
  };
  const reveal = (e) => {
    e.stopPropagation();
    setRevealed(true);
    if (inputRef.current) inputRef.current.focus({ preventScroll: true });
  };

  const onPointerDown = (e) => {
    if (flyDir || done) return;
    setDrag({ startX: e.clientX, startY: e.clientY, dx: 0, dy: 0, moved: false });
  };
  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    const moved = d.moved || Math.abs(dx) > 4 || Math.abs(dy) > 4;
    setDrag({ ...d, dx, dy, moved });
  };
  const endDrag = () => {
    const d = dragRef.current;
    if (!d) return;
    if (d.dy > SWIPE_THRESHOLD && d.dy > Math.abs(d.dx)) {
      setFlyDir('shuffle');
      setDrag(null);
      setTimeout(() => onShuffle && onShuffle(), 560);
    } else if (-d.dy > SWIPE_THRESHOLD && -d.dy > Math.abs(d.dx)) {
      setFlyDir('skip');
      setDrag(null);
      setTimeout(() => onAnswer('skip'), 220);
    } else {
      setDrag(null);
    }
  };
  const onPointerUp = () => endDrag();
  const onPointerLeave = () => { if (dragRef.current && !flyDir) endDrag(); };
  const flip = (e) => {
    e.stopPropagation();
    const input = inputRef.current;
    if (showTr) setTimeout(() => input && input.focus({ preventScroll: true }), 320); // after the turn
    else if (input) input.blur(); // no typing into the hidden side
    easyRef.current.slip = true;
    setShowTr(!showTr);
  };
  const onClick = (e) => {
    if (drag && drag.moved) return;
    if (showTr) { flip(e); return; } // tapping the back turns it over again
    if (inputRef.current) inputRef.current.focus({ preventScroll: true });
  };
  const stop = (e) => e.stopPropagation();

  let style = {};
  let swipeClass = '';
  if (flyDir === 'shuffle') {
    style = { transition: 'none' };
    swipeClass = ' swipe-shuffle';
  } else if (flyDir === 'skip') {
    style = { transform: 'translateY(-600px) rotate(0deg)', opacity: 0, transition: 'transform .22s ease-in, opacity .22s ease-in' };
    swipeClass = ' swipe-skip';
  } else if (flyDir) {
    const sign = flyDir === 'known' ? 1 : -1;
    style = { transform: `translateX(${sign * 600}px) rotate(${sign * 24}deg)`, opacity: 0, transition: 'transform .22s ease-in, opacity .22s ease-in' };
    swipeClass = flyDir === 'known' ? ' swipe-known' : ' swipe-unknown';
  } else if (drag && Math.abs(drag.dy) > Math.abs(drag.dx)) {
    style = { transform: `translateY(${drag.dy}px)`, transition: 'none' };
    if (drag.dy > 24) swipeClass = ' swipe-shuffle-hint';
    else if (drag.dy < -24) swipeClass = ' swipe-skip-hint';
  }
  const swipeStrength = drag
    ? Math.min(Math.abs(drag.dy) / SWIPE_THRESHOLD, 1)
    : (flyDir && flyDir !== 'shuffle' ? 1 : 0);

  const input = (
    <input ref={inputRef} className={'fill-input' + (done ? ' right' : wrong ? ' wrong' : '')}
      style={{ width: Math.max(target.length + 1, 4) + 'ch' }}
      value={typed} disabled={done} aria-label="Missing word"
      autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck="false"
      onChange={(e) => onType(e.target.value)}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onEnter(); } }}
      onPointerDown={stop} onClick={stop} />
  );

  return (
    <div className={'fill-scene' + (showTr ? ' is-flipped' : '') + swipeClass} style={style}
      onClick={onClick}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove}
      onPointerUp={onPointerUp} onPointerCancel={onPointerLeave} onPointerLeave={onPointerLeave}>
      {swipeClass === ' swipe-known' && <div className="swipe-stamp" style={{ opacity: swipeStrength }}>Know</div>}
      {swipeClass === ' swipe-unknown' && <div className="swipe-stamp" style={{ opacity: swipeStrength }}>Again</div>}
      {swipeClass === ' swipe-shuffle-hint' && <div className="swipe-stamp swipe-stamp-shuffle" style={{ opacity: swipeStrength }}><Ic.Shuffle width="14" height="14" /> Shuffle</div>}
      {(swipeClass === ' swipe-skip-hint' || swipeClass === ' swipe-skip') && <div className="swipe-stamp swipe-stamp-skip" style={{ opacity: swipeStrength }}>Skip</div>}
      {flyDir === 'shuffle' && (
        <div className="shuffle-fx" aria-hidden="true">
          <span className="shuffle-card sc-1" />
          <span className="shuffle-card sc-2" />
          <span className="shuffle-card sc-3" />
          <Ic.Shuffle className="shuffle-icon" width="28" height="28" />
        </div>
      )}
      <div className="fill-inner">
        <div className="fill-face fill-front">
          {makeGroupTag('choice-tag')}
          {caption && <div className="fill-caption">{caption}</div>}
          <p className="fill-sentence">
            {blank ? <>{blank.before}{input}{blank.after}</> : <>{entry.example} {input}</>}
          </p>
          <button type="button" className={'card-bulb' + (hasTr ? ' card-bulb-on' : '')}
            disabled={!hasTr} aria-label="Show translation" onClick={flip} onPointerDown={stop}>
            <Ic.Bulb />
          </button>
          <div className="fill-status" aria-live="polite">
            {done ? (
              <span className="fill-ok"><Ic.Check width="16" height="16" /> {revealed ? 'Now you know it' : 'Correct!'}</span>
            ) : revealed ? (
              <span className="fill-answer" onPointerDown={stop} onClick={stop}>
                <strong>{target}</strong>{entry.ipa && <span className="fill-ipa">{entry.ipa}</span>}
                <SpeakButton word={target} />
                <span className="fill-note">Type it to continue</span>
              </span>
            ) : wrong ? (
              <span className="fill-bad">{wrong === 'form' ? 'Right word — type the form used in this sentence' : 'Not quite, try again'}</span>
            ) : null}
          </div>
          {!done && !revealed && (
            <button type="button" className="fill-reveal" onPointerDown={stop} onClick={reveal}>Show answer</button>
          )}
        </div>
        {/* BACK: the sentence translation */}
        <div className="fill-face fill-back" style={{ '--hue': hue }}>
          {makeGroupTag('choice-tag')}
          <div className="back-label">translation</div>
          {hasTr && <p className="fill-sentence fill-sentence-back">{entry.exampleTr}</p>}
          <button type="button" className="card-bulb card-bulb-on" aria-label="Back to the sentence" onClick={flip} onPointerDown={stop}>
            <Ic.Bulb />
          </button>
        </div>
      </div>
    </div>
  );
}

export { PhotoFill, Flashcard, SpeakButton, FillCard };

/* Console API: scripts/*.mjs and books run in the browser console and call these as window.lwX. */
Object.assign(window, {
  PhotoFill,
  Flashcard,
  SpeakButton,
  FillCard,
});
