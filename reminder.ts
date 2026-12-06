/* reminder.ts — the daily reminder without a server (pure, no DOM): when to
   show it and what it says. The setting lives on this device (LW_KEYS.reminder),
   like the permission to show notifications. App checks every minute while
   Lexicon is open, also in a background tab; a closed app gets no reminder
   (that needs push from a server, BACKLOG F7). */

import { lwLocalDate } from './progress.ts';
import type { LocalDate, Ms } from './types.ts';

/** LW_KEYS.reminder */
export interface ReminderSettings {
  on: boolean;
  /** local time of day, 'HH:MM' */
  time: string;
  /** the day the reminder was last shown (or skipped), so it comes at most once a day */
  lastShown: LocalDate | '';
}

const LW_REMINDER_DEFAULTS: ReminderSettings = { on: false, time: '19:00', lastShown: '' };

/* a stored setting, or the defaults for whatever is missing or broken */
function lwNormReminder(raw: unknown): ReminderSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<ReminderSettings>;
  return {
    on: r.on === true,
    time: typeof r.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(r.time) ? r.time : LW_REMINDER_DEFAULTS.time,
    lastShown: typeof r.lastShown === 'string' ? r.lastShown : '',
  };
}

/* minutes since local midnight */
const lwMinuteOfDay = (now: Ms): number => { const d = new Date(now); return d.getHours() * 60 + d.getMinutes(); };
const lwTimeMinutes = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/* Turning the reminder on or moving its time after today's time has passed
   starts it tomorrow: it shouldn't pop up the moment it is set. */
function lwReminderFrom(settings: ReminderSettings, now: Ms): ReminderSettings {
  const passed = lwMinuteOfDay(now) >= lwTimeMinutes(settings.time);
  return { ...settings, lastShown: settings.on && passed ? lwLocalDate(now) : '' };
}

/** what the check needs to know about the moment */
export interface ReminderState {
  /** answers today and the daily goal, of the current language */
  todayAnswers: number;
  goal: number;
  /** the user is looking at Lexicon: no notification is needed then */
  visible: boolean;
}

/* Show it now? It is on, today's time has come, it wasn't shown today, the
   daily goal isn't met, and the user isn't looking at the app (if they are, it
   comes once they switch away, the same day). */
function lwReminderDue(settings: ReminderSettings, state: ReminderState, now: Ms): boolean {
  return settings.on
    && settings.lastShown !== lwLocalDate(now)
    && lwMinuteOfDay(now) >= lwTimeMinutes(settings.time)
    && state.todayAnswers < state.goal
    && !state.visible;
}

/* the notification: words due and the goal */
function lwReminderText(dueCount: number, todayAnswers: number, goal: number): { title: string; body: string } {
  const due = dueCount > 0 ? dueCount + (dueCount === 1 ? ' word is due' : ' words are due') : 'Time for a few words';
  return { title: 'Lexicon', body: due + ' · goal ' + todayAnswers + '/' + goal };
}

export { LW_REMINDER_DEFAULTS, lwNormReminder, lwReminderFrom, lwReminderDue, lwReminderText };
