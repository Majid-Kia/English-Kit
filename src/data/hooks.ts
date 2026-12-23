import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { today, type ISODate } from '../lib/dates';
import { dueItems } from '../lib/scheduler';
import { useUI } from '../state/ui';
import { db } from './db';
import { DEFAULT_SETTINGS, type CorrectionRow, type DayRow, type ProgressRow, type SettingsRow } from './types';

/** Today's local calendar date; refreshes when the tab wakes up or the test date changes. */
export function useToday(): ISODate {
  const tick = useUI((s) => s.dateTick);
  const [d, setD] = useState<ISODate>(() => today());
  useEffect(() => {
    const check = () => setD(today());
    check();
    const t = setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, [tick]);
  return d;
}

export function useDays(): DayRow[] | undefined {
  return useLiveQuery(() => db.days.orderBy('order').toArray(), []);
}

export function useDay(dayId: string | undefined): DayRow | null | undefined {
  return useLiveQuery(async () => (dayId ? ((await db.days.get(dayId)) ?? null) : null), [dayId]);
}

export function useProgressMap(): Map<string, ProgressRow> | undefined {
  return useLiveQuery(async () => new Map((await db.progress.toArray()).map((p) => [p.dayId, p])), []);
}

export function useProgress(dayId: string | undefined): ProgressRow | null | undefined {
  return useLiveQuery(async () => (dayId ? ((await db.progress.get(dayId)) ?? null) : null), [dayId]);
}

export function useSettings(): SettingsRow {
  return useLiveQuery(async () => (await db.settings.get('app')) ?? DEFAULT_SETTINGS, []) ?? DEFAULT_SETTINGS;
}

export function useCorrections(): CorrectionRow[] | undefined {
  return useLiveQuery(() => db.corrections.toArray(), []);
}

export interface RecallQueue {
  /** Items to practise now, already limited by what is left of today's cap. */
  queue: CorrectionRow[];
  /** Everything that is due today, before the cap. */
  dueTotal: number;
  /** Distinct items already reviewed today. */
  reviewedToday: number;
  ready: boolean;
}

/** The daily recall queue: due items, capped per day (three by default) across the whole app. */
export function useRecallQueue(): RecallQueue {
  const on = useToday();
  const settings = useSettings();
  const corrections = useCorrections();
  const reviewedToday = useLiveQuery(
    async () => new Set((await db.reviews.where('on').equals(on).toArray()).map((r) => r.correctionId)).size,
    [on],
  );
  if (!corrections || reviewedToday === undefined) return { queue: [], dueTotal: 0, reviewedToday: 0, ready: false };
  const due = dueItems(corrections, on);
  const left = Math.max(0, settings.dailyCap - reviewedToday);
  return { queue: due.slice(0, left), dueTotal: due.length, reviewedToday, ready: true };
}

/** The day to work on: the first imported day that is not finished. */
export function currentDay(days: readonly DayRow[], progress: ReadonlyMap<string, ProgressRow>): DayRow | null {
  return days.find((d) => !progress.get(d.id)?.completedOn) ?? null;
}
