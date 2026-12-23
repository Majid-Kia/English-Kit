import type { CorrectionRow } from '../data/types';
import { diffDays, type ISODate } from './dates';
import type { PromptTarget } from './prompts';
import { normalizeSnippet } from './report';
import { applyReview, initialSchedule, type ReviewResult } from './scheduler';

export function newId(prefix: string): string {
  const rnd =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rnd}`;
}

export interface NewCorrectionInput {
  kind: CorrectionRow['kind'];
  original: string;
  correction: string;
  reason?: string;
  category?: string;
  cueFa?: string;
  example?: string;
  source: CorrectionRow['source'];
  sourceId?: string | null;
  dayId?: string | null;
  on: ISODate;
}

export function newCorrectionRow(input: NewCorrectionInput, id = newId('c')): CorrectionRow {
  const s = initialSchedule(input.on);
  return {
    id,
    kind: input.kind,
    original: input.original.trim(),
    correction: input.correction.trim(),
    reason: (input.reason ?? '').trim(),
    category: (input.category ?? '').trim() || (input.kind === 'phrase' ? 'phrase' : 'other'),
    cueFa: (input.cueFa ?? '').trim(),
    example: (input.example ?? '').trim(),
    createdOn: input.on,
    source: input.source,
    sourceIds: input.sourceId ? [input.sourceId] : [],
    dayId: input.dayId ?? null,
    occurrences: 1,
    occurrenceDates: [input.on],
    anchorOn: s.anchorOn,
    stage: s.stage,
    nextDue: s.nextDue,
    status: 'active',
    archivedReason: null,
    reviewAttempts: 0,
    reviewSuccesses: 0,
    lastReviewedOn: null,
    target: false,
  };
}

/** Two rows describe the same item when their normalised wording matches. */
export function sameCorrection(a: Pick<CorrectionRow, 'kind' | 'original' | 'correction'>, b: Pick<CorrectionRow, 'kind' | 'original' | 'correction'>): boolean {
  return (
    a.kind === b.kind &&
    normalizeSnippet(a.original) === normalizeSnippet(b.original) &&
    normalizeSnippet(a.correction) === normalizeSnippet(b.correction)
  );
}

/**
 * The same correction was flagged again in another session: frequency goes up and
 * the spaced schedule restarts from that date. A repeat of the same source (the
 * same report pasted twice) changes nothing.
 */
export function withOccurrence(row: CorrectionRow, on: ISODate, sourceId: string | null): CorrectionRow {
  if (sourceId && row.sourceIds.includes(sourceId)) return row;
  const s = initialSchedule(on);
  return {
    ...row,
    occurrences: row.occurrences + 1,
    occurrenceDates: [...row.occurrenceDates, on],
    sourceIds: sourceId ? [...row.sourceIds, sourceId] : row.sourceIds,
    anchorOn: s.anchorOn,
    stage: s.stage,
    nextDue: s.nextDue,
    status: 'active',
    archivedReason: null,
  };
}

/** A review attempt changes the schedule and the attempt counters, never the frequency. */
export function withReview(row: CorrectionRow, result: ReviewResult, on: ISODate): CorrectionRow {
  const s = applyReview({ anchorOn: row.anchorOn, stage: row.stage, nextDue: row.nextDue, status: row.status }, result, on);
  return {
    ...row,
    anchorOn: s.anchorOn,
    stage: s.stage,
    nextDue: s.nextDue,
    status: s.status,
    archivedReason: s.status === 'archived' ? 'completed' : null,
    reviewAttempts: row.reviewAttempts + 1,
    reviewSuccesses: row.reviewSuccesses + (result === 'success' ? 1 : 0),
    lastReviewedOn: on,
  };
}

/** Fold `drop` into `keep`: frequencies and histories add up, the earlier due date wins. */
export function mergeRows(keep: CorrectionRow, drop: CorrectionRow): CorrectionRow {
  const dates = [...keep.occurrenceDates, ...drop.occurrenceDates].sort();
  const keepDue = keep.status === 'active' ? keep.nextDue : null;
  const dropDue = drop.status === 'active' ? drop.nextDue : null;
  const useDrop = dropDue !== null && (keepDue === null || diffDays(dropDue, keepDue) > 0);
  return {
    ...keep,
    reason: keep.reason || drop.reason,
    cueFa: keep.cueFa || drop.cueFa,
    example: keep.example || drop.example,
    createdOn: diffDays(keep.createdOn, drop.createdOn) < 0 ? drop.createdOn : keep.createdOn,
    occurrences: keep.occurrences + drop.occurrences,
    occurrenceDates: dates,
    sourceIds: [...new Set([...keep.sourceIds, ...drop.sourceIds])],
    reviewAttempts: keep.reviewAttempts + drop.reviewAttempts,
    reviewSuccesses: keep.reviewSuccesses + drop.reviewSuccesses,
    target: keep.target || drop.target,
    ...(useDrop
      ? { anchorOn: drop.anchorOn, stage: drop.stage, nextDue: drop.nextDue, status: 'active' as const, archivedReason: null }
      : {}),
  };
}

/**
 * Up to two recurring targets for a Voice prompt. Every stored correction has been
 * confirmed by the learner (import preview or manual entry). Pinned ones come first,
 * then the most frequent corrections that were flagged in at least two sessions.
 */
export function pickTargets(rows: readonly CorrectionRow[], max = 2): CorrectionRow[] {
  const active = rows.filter((r) => r.kind === 'correction' && r.status === 'active');
  const byFreq = (a: CorrectionRow, b: CorrectionRow) =>
    b.occurrences - a.occurrences ||
    (a.occurrenceDates[a.occurrenceDates.length - 1]! < b.occurrenceDates[b.occurrenceDates.length - 1]! ? 1 : -1);
  const pinned = active.filter((r) => r.target).sort(byFreq);
  const recurring = active.filter((r) => !r.target && r.occurrences >= 2).sort(byFreq);
  return [...pinned, ...recurring].slice(0, max);
}

export function toPromptTarget(r: CorrectionRow): PromptTarget {
  return { category: r.category, original: r.original, correction: r.correction };
}

/** First-letter cue for a saved phrase: "get ready for work" → "g__ r____ f__ w___". */
export function maskPhrase(phrase: string): string {
  return phrase.replace(/[A-Za-z][A-Za-z'’]*/g, (w) => w[0] + '_'.repeat(Math.max(1, w.length - 1)));
}
