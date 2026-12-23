import { describe, expect, it } from 'vitest';
import { addDays, diffDays, isValidISO, toISO } from '../src/lib/dates';
import { applyReview, dueQueue, initialSchedule, isDue, OFFSETS, type Schedulable } from '../src/lib/scheduler';

describe('local calendar dates', () => {
  it('adds days across months, years and leap days', () => {
    expect(addDays('2026-12-23', 1)).toBe('2026-12-24');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('counts whole calendar days regardless of daylight saving', () => {
    expect(diffDays('2026-03-07', '2026-03-10')).toBe(3);
    expect(diffDays('2026-10-24', '2026-10-26')).toBe(2);
    expect(diffDays('2027-01-02', '2026-12-23')).toBe(-10);
  });
  it('uses local getters for today', () => {
    expect(toISO(new Date(2026, 11, 23, 23, 59))).toBe('2026-12-23');
    expect(toISO(new Date(2026, 11, 24, 0, 1))).toBe('2026-12-24');
  });
  it('validates dates', () => {
    expect(isValidISO('2026-02-30')).toBe(false);
    expect(isValidISO('2026-12-23')).toBe(true);
    expect(isValidISO('23/12/2026')).toBe(false);
  });
});

describe('spaced practice schedule', () => {
  const start = '2026-12-23';

  it('schedules successful retrieval at 1, 3, 7, 14 and 30 days from acquisition, then archives', () => {
    let s = initialSchedule(start);
    const due: string[] = [s.nextDue!];
    for (let i = 0; i < OFFSETS.length - 1; i++) {
      s = applyReview(s, 'success', s.nextDue!);
      due.push(s.nextDue!);
    }
    expect(due).toEqual(OFFSETS.map((o) => addDays(start, o)));
    s = applyReview(s, 'success', s.nextDue!);
    expect(s.status).toBe('archived');
    expect(s.nextDue).toBeNull();
  });

  it('after a missed review, a success moves to the next offset that is still in the future', () => {
    const s = initialSchedule(start); // due day 1
    const late = applyReview(s, 'success', addDays(start, 8)); // days 3 and 7 already passed
    expect(late.nextDue).toBe(addDays(start, 14));
    expect(late.stage).toBe(3);
    expect(late.status).toBe('active');
  });

  it('a success exactly on a later offset date skips to the following one', () => {
    const late = applyReview(initialSchedule(start), 'success', addDays(start, 7));
    expect(late.nextDue).toBe(addDays(start, 14));
  });

  it('archives when a success arrives after every offset has passed', () => {
    const s = applyReview(initialSchedule(start), 'success', addDays(start, 45));
    expect(s.status).toBe('archived');
  });

  it('a failed recall restarts the schedule from that day with a retry tomorrow', () => {
    let s = initialSchedule(start);
    s = applyReview(s, 'success', addDays(start, 1));
    s = applyReview(s, 'success', addDays(start, 3));
    const failDay = addDays(start, 7);
    s = applyReview(s, 'fail', failDay);
    expect(s).toMatchObject({ anchorOn: failDay, stage: 0, nextDue: addDays(failDay, 1), status: 'active' });
    s = applyReview(s, 'success', addDays(failDay, 1));
    expect(s.nextDue).toBe(addDays(failDay, 3));
  });

  const item = (id: string, nextDue: string | null, occurrences = 1, status: 'active' | 'archived' = 'active'): Schedulable => ({
    id,
    nextDue,
    occurrences,
    status,
  });

  it('shows a missed item once, caps the daily queue at three and orders by due date then frequency', () => {
    const on = '2027-01-10';
    const items = [
      item('a', '2027-01-10'),
      item('b', '2027-01-02'),
      item('c', '2027-01-10', 4),
      item('d', '2027-01-11'),
      item('e', '2027-01-09'),
      item('f', null, 1, 'archived'),
    ];
    expect(dueQueue(items, on).map((i) => i.id)).toEqual(['b', 'e', 'c']);
    expect(dueQueue(items, on, 10).map((i) => i.id)).toEqual(['b', 'e', 'c', 'a']);
    expect(isDue(items[3]!, on)).toBe(false);
    expect(dueQueue(items, on, 10).filter((i) => i.id === 'b')).toHaveLength(1);
  });
});
