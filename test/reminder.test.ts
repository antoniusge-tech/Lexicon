import { describe, expect, it } from 'vitest';
import { LW_REMINDER_DEFAULTS, lwNormReminder, lwReminderDue, lwReminderFrom, lwReminderText } from '../reminder.ts';

/* the suite runs in UTC (test/setup.ts), so local time = UTC here */
const at = (hh: number, mm = 0, day = 6) => Date.UTC(2026, 11, day, hh, mm);
const on = { on: true, time: '19:00', lastShown: '' };
const behind = { todayAnswers: 5, goal: 20, visible: false };

describe('reminder settings', () => {
  it('fills in defaults for missing or broken values', () => {
    expect(lwNormReminder(null)).toEqual(LW_REMINDER_DEFAULTS);
    expect(lwNormReminder({ on: 'yes', time: '25:00', lastShown: 3 })).toEqual(LW_REMINDER_DEFAULTS);
    expect(lwNormReminder({ on: true, time: '07:30', lastShown: '2026-12-05' })).toEqual({ on: true, time: '07:30', lastShown: '2026-12-05' });
  });

  it('set after today\'s time, it starts tomorrow', () => {
    expect(lwReminderFrom(on, at(20)).lastShown).toBe('2026-12-06');
    expect(lwReminderFrom(on, at(18)).lastShown).toBe('');
    expect(lwReminderFrom({ ...on, on: false }, at(20)).lastShown).toBe('');
  });
});

describe('when the reminder shows', () => {
  it('at its time, when the goal is not met and the app is not in view', () => {
    expect(lwReminderDue(on, behind, at(18, 59))).toBe(false);
    expect(lwReminderDue(on, behind, at(19))).toBe(true);
    expect(lwReminderDue(on, behind, at(23, 30))).toBe(true);
  });

  it('not when it is off, already shown today, the goal is met, or the app is in view', () => {
    expect(lwReminderDue({ ...on, on: false }, behind, at(19))).toBe(false);
    expect(lwReminderDue({ ...on, lastShown: '2026-12-06' }, behind, at(19))).toBe(false);
    expect(lwReminderDue(on, { ...behind, todayAnswers: 20 }, at(19))).toBe(false);
    expect(lwReminderDue(on, { ...behind, visible: true }, at(19))).toBe(false);
  });

  it('comes again the next day', () => {
    expect(lwReminderDue({ ...on, lastShown: '2026-12-06' }, behind, at(19, 0, 7))).toBe(true);
  });
});

describe('reminder text', () => {
  it('says how many words are due and where the goal stands', () => {
    expect(lwReminderText(12, 5, 20)).toEqual({ title: 'Lexicon', body: '12 words are due · goal 5/20' });
    expect(lwReminderText(1, 0, 20).body).toBe('1 word is due · goal 0/20');
    expect(lwReminderText(0, 3, 20).body).toBe('Time for a few words · goal 3/20');
  });
});
