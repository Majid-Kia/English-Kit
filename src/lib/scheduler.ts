import { addDays, diffDays, type ISODate } from './dates';

/** Days after acquisition at which a successful retrieval is scheduled. */
export const OFFSETS = [1, 3, 7, 14, 30] as const;

export interface Schedule {
  /** Acquisition date, or the date of the last failed recall (the schedule restarts there). */
  anchorOn: ISODate;
  /** Index into OFFSETS of the review that is currently pending. */
  stage: number;
  nextDue: ISODate | null;
  status: 'active' | 'archived';
}

export type ReviewResult = 'success' | 'fail';

export function initialSchedule(acquiredOn: ISODate): Schedule {
  return { anchorOn: acquiredOn, stage: 0, nextDue: addDays(acquiredOn, OFFSETS[0]), status: 'active' };
}

/**
 * - success: move to the next offset that is still in the future relative to `on`
 *   (a missed item is shown once and skips the offsets that have already passed);
 *   after the final offset, or when no future offset is left, archive.
 * - fail: restart the schedule from `on`, with a retry tomorrow.
 */
export function applyReview(s: Schedule, result: ReviewResult, on: ISODate): Schedule {
  if (result === 'fail') {
    return { anchorOn: on, stage: 0, nextDue: addDays(on, OFFSETS[0]), status: 'active' };
  }
  for (let i = s.stage + 1; i < OFFSETS.length; i++) {
    const due = addDays(s.anchorOn, OFFSETS[i]!);
    if (diffDays(on, due) > 0) return { anchorOn: s.anchorOn, stage: i, nextDue: due, status: 'active' };
  }
  return { anchorOn: s.anchorOn, stage: OFFSETS.length - 1, nextDue: null, status: 'archived' };
}

export interface Schedulable {
  id: string;
  status: 'active' | 'archived';
  nextDue: ISODate | null;
  occurrences: number;
}

export function isDue(item: Schedulable, on: ISODate): boolean {
  return item.status === 'active' && item.nextDue !== null && diffDays(item.nextDue, on) >= 0;
}

/** Everything due on `on`, oldest due date first, then the most frequent correction. */
export function dueItems<T extends Schedulable>(items: readonly T[], on: ISODate): T[] {
  return items
    .filter((i) => isDue(i, on))
    .sort(
      (a, b) =>
        diffDays(b.nextDue!, a.nextDue!) || b.occurrences - a.occurrences || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
}

/** The daily queue: due items capped (three by default). */
export function dueQueue<T extends Schedulable>(items: readonly T[], on: ISODate, cap = 3): T[] {
  return dueItems(items, on).slice(0, Math.max(0, cap));
}

/** How many days late an item is on `on` (0 when due today or not yet due). */
export function daysOverdue(item: Schedulable, on: ISODate): number {
  if (!item.nextDue) return 0;
  return Math.max(0, diffDays(item.nextDue, on));
}
