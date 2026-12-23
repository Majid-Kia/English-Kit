import { loadStarterBlock } from '../content/starter';
import { parseDayId, type BlockFile, type DayContent } from '../content/schema';
import { mergeRows, newCorrectionRow, newId, sameCorrection, withOccurrence, withReview, type NewCorrectionInput } from '../lib/corrections';
import { today, type ISODate } from '../lib/dates';
import { blockMinutes, creditSeconds, emptyProgress, withBlockDone, withStep } from '../lib/lesson';
import { normalizeCategory, reportHash, type ReportData } from '../lib/report';
import { initialSchedule, type ReviewResult } from '../lib/scheduler';
import { reportStorageError } from '../state/ui';
import { db } from './db';
import {
  DEFAULT_SETTINGS,
  type BlockId,
  type CorrectionRow,
  type DayRow,
  type EvidenceRow,
  type Mode,
  type ProgressRow,
  type ReportRow,
  type SettingsRow,
  type SummaryRow,
  type TutorRow,
} from './types';

/** Run a write; a failure (quota, blocked storage) is surfaced to the learner, never swallowed silently. */
async function write<T>(fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn();
  } catch (e) {
    reportStorageError(e);
    return undefined;
  }
}

export function toDayRow(d: DayContent): DayRow {
  const p = parseDayId(d.id);
  if (!p) throw new Error(`Bad day id ${d.id}`);
  return { ...d, block: p.block, week: p.week, dayNum: p.dayNum, order: p.order };
}

/** Store a validated block. Only content tables are touched — progress is never rewritten here. */
export async function putBlock(file: BlockFile, source: 'starter' | 'import'): Promise<void> {
  await db.transaction('rw', db.blocks, db.days, async () => {
    await db.days.bulkPut(file.days.map(toDayRow));
    await db.blocks.put({ block: file.block, importedOn: today(), source });
  });
}

/** First run: seed weeks 1–2 from the supplied starter content. Safe to call again. */
export async function seedIfNeeded(): Promise<void> {
  await write(async () => {
    if ((await db.blocks.count()) > 0) return;
    await putBlock(loadStarterBlock(), 'starter');
  });
}

/* ───────────── settings ───────────── */

export async function getSettings(): Promise<SettingsRow> {
  return (await db.settings.get('app')) ?? { ...DEFAULT_SETTINGS };
}

export async function updateSettings(patch: Partial<Omit<SettingsRow, 'id'>>): Promise<void> {
  await write(async () => {
    const cur = await getSettings();
    await db.settings.put({ ...cur, ...patch, id: 'app' });
  });
}

/* ───────────── progress ───────────── */

async function mutateProgress(dayId: string, fn: (p: ProgressRow) => ProgressRow): Promise<ProgressRow | undefined> {
  return write(() =>
    db.transaction('rw', db.progress, async () => {
      const stored = await db.progress.get(dayId);
      const cur = stored ?? emptyProgress(dayId);
      const next = fn(cur);
      if (next === cur) return cur;
      const row = { ...next, updatedAt: Date.now() };
      await db.progress.put(row);
      return row;
    }),
  );
}

async function touchLog(dayId: string, seconds: number, on: ISODate = today()): Promise<void> {
  await db.transaction('rw', db.dayLog, async () => {
    const cur = await db.dayLog.get(on);
    const dayIds = cur?.dayIds.includes(dayId) ? cur.dayIds : [...(cur?.dayIds ?? []), dayId];
    await db.dayLog.put({ date: on, kind: 'study', dayIds, seconds: (cur?.seconds ?? 0) + Math.max(0, seconds) });
  });
}

export async function startDay(dayId: string): Promise<void> {
  await mutateProgress(dayId, (p) => (p.startedOn ? p : { ...p, startedOn: today() }));
}

export async function setMode(dayId: string, mode: Mode, tutorFullHour: boolean): Promise<void> {
  await mutateProgress(dayId, (p) =>
    p.mode === mode && p.tutorFullHour === tutorFullHour ? p : { ...p, mode, tutorFullHour },
  );
}

export async function markStep(dayId: string, stepId: string): Promise<void> {
  await mutateProgress(dayId, (p) => withStep(p.startedOn ? p : { ...p, startedOn: today() }, stepId));
}

export async function completeBlock(dayId: string, block: BlockId): Promise<void> {
  await mutateProgress(dayId, (p) => withBlockDone(p.startedOn ? p : { ...p, startedOn: today() }, block));
  await write(() => touchLog(dayId, 0));
}

export async function setListening(dayId: string, patch: Partial<ProgressRow['listening']>): Promise<void> {
  await mutateProgress(dayId, (p) => ({ ...p, listening: { ...p.listening, ...patch } }));
}

export async function setReflection(dayId: string, patch: Partial<ProgressRow['reflection']>): Promise<void> {
  await mutateProgress(dayId, (p) => ({ ...p, reflection: { ...p.reflection, ...patch } }));
}

/** Finish the day once. Calling it again only updates the confirmed minutes. */
export async function completeDay(dayId: string, actualMinutes: number | null): Promise<void> {
  await stopTimer(dayId);
  await mutateProgress(dayId, (p) => ({
    ...p,
    startedOn: p.startedOn ?? today(),
    completedOn: p.completedOn ?? today(),
    actualMinutes: actualMinutes ?? p.actualMinutes,
  }));
  await write(() => touchLog(dayId, 0));
}

export async function setActualMinutes(dayId: string, minutes: number | null): Promise<void> {
  await mutateProgress(dayId, (p) => ({ ...p, actualMinutes: minutes }));
}

/** Stop the running timer (if any) and credit the observed time. Returns true when the timer was stale. */
export async function stopTimer(dayId: string, now = Date.now()): Promise<boolean> {
  let stale = false;
  let credited = 0;
  await mutateProgress(dayId, (p) => {
    if (!p.timer) return p;
    const already = p.secondsByBlock[p.timer.block] ?? 0;
    const planned = blockMinutes(p.timer.block, p.mode, p.tutorFullHour);
    const c = creditSeconds(p.timer.since, now, already, planned);
    stale = c.stale;
    credited = c.seconds;
    return { ...p, timer: null, secondsByBlock: { ...p.secondsByBlock, [p.timer.block]: already + c.seconds } };
  });
  if (credited > 0) await write(() => touchLog(dayId, credited));
  return stale;
}

export async function startTimer(dayId: string, block: BlockId, now = Date.now()): Promise<void> {
  const cur = await db.progress.get(dayId);
  if (cur?.timer?.block === block) return;
  if (cur?.timer) await stopTimer(dayId, now);
  await mutateProgress(dayId, (p) => ({ ...p, startedOn: p.startedOn ?? today(), timer: { block, since: now } }));
}

/* ───────────── rest days ───────────── */

export async function logRest(on: ISODate = today()): Promise<void> {
  await write(async () => {
    const cur = await db.dayLog.get(on);
    if (cur && cur.kind === 'study' && (cur.seconds > 0 || cur.dayIds.length > 0)) return;
    await db.dayLog.put({ date: on, kind: 'rest', dayIds: [], seconds: 0 });
  });
}

export async function clearRest(on: ISODate = today()): Promise<void> {
  await write(async () => {
    const cur = await db.dayLog.get(on);
    if (cur?.kind === 'rest') await db.dayLog.delete(on);
  });
}

/* ───────────── corrections and spaced practice ───────────── */

async function addCorrectionTx(input: NewCorrectionInput): Promise<CorrectionRow> {
  const all = await db.corrections.toArray();
  const draft = newCorrectionRow(input);
  const existing = all.find((r) => r.archivedReason !== 'merged' && sameCorrection(r, draft));
  if (existing) {
    const next = withOccurrence(existing, input.on, input.sourceId ?? null);
    if (next !== existing) await db.corrections.put(next);
    return next;
  }
  await db.corrections.add(draft);
  return draft;
}

/** Create a correction or phrase; an identical one already stored gains an occurrence instead. */
export async function addCorrection(input: NewCorrectionInput): Promise<CorrectionRow | undefined> {
  return write(() => db.transaction('rw', db.corrections, () => addCorrectionTx(input)));
}

export async function updateCorrection(
  id: string,
  patch: Partial<Pick<CorrectionRow, 'original' | 'correction' | 'reason' | 'category' | 'cueFa' | 'example' | 'target'>>,
): Promise<void> {
  await write(() => db.corrections.update(id, patch));
}

export async function recordReview(id: string, result: ReviewResult, on: ISODate = today()): Promise<void> {
  await write(() =>
    db.transaction('rw', db.corrections, db.reviews, async () => {
      const row = await db.corrections.get(id);
      if (!row) return;
      await db.reviews.add({ id: newId('rv'), correctionId: id, on, result, stageBefore: row.stage, dueWas: row.nextDue });
      await db.corrections.put(withReview(row, result, on));
    }),
  );
}

export async function archiveCorrection(id: string): Promise<void> {
  await write(() => db.corrections.update(id, { status: 'archived', nextDue: null, archivedReason: 'manual', target: false }));
}

/** Bring an archived item back; its schedule starts again from today. */
export async function unarchiveCorrection(id: string, on: ISODate = today()): Promise<void> {
  const s = initialSchedule(on);
  await write(() =>
    db.corrections.update(id, { status: 'active', archivedReason: null, anchorOn: s.anchorOn, stage: s.stage, nextDue: s.nextDue }),
  );
}

export async function mergeCorrections(keepId: string, dropId: string): Promise<void> {
  if (keepId === dropId) return;
  await write(() =>
    db.transaction('rw', db.corrections, db.reviews, async () => {
      const keep = await db.corrections.get(keepId);
      const drop = await db.corrections.get(dropId);
      if (!keep || !drop) return;
      await db.corrections.put(mergeRows(keep, drop));
      await db.reviews.where('correctionId').equals(dropId).modify({ correctionId: keepId });
      await db.corrections.delete(dropId);
    }),
  );
}

/* ───────────── session reports ───────────── */

export interface MergeReportInput {
  sessionId: string;
  /** Learner-reviewed data that will be stored. */
  data: ReportData;
  source: 'paste' | 'manual';
  /** Hash of the report as originally pasted (before edits); used to refuse a repeat. */
  originalHash: string | null;
  claimedDayId: string | null;
}

export type MergeReportResult = { status: 'merged'; reportId: string } | { status: 'duplicate' } | { status: 'error' };

export async function findDuplicateReport(sessionId: string, hashes: readonly string[]): Promise<ReportRow | undefined> {
  const rows = await db.reports.where('sessionId').equals(sessionId).toArray();
  return rows.find((r) => hashes.includes(r.id) || hashes.includes(r.contentHash));
}

/** Merge a confirmed report: store it once, then fold its corrections into spaced practice. */
export async function mergeReport(input: MergeReportInput): Promise<MergeReportResult> {
  const data: ReportData = { ...input.data, dayId: input.sessionId };
  const id = reportHash(input.sessionId, data);
  const contentHash = input.originalHash ?? id;
  const res = await write(() =>
    db.transaction('rw', db.reports, db.corrections, db.progress, async (): Promise<MergeReportResult> => {
      if (await findDuplicateReport(input.sessionId, [id, contentHash])) return { status: 'duplicate' };
      const on = today();
      await db.reports.add({
        id,
        sessionId: input.sessionId,
        importedOn: on,
        source: input.source,
        contentHash,
        claimedDayId: input.claimedDayId,
        data,
      });
      for (const c of data.corrections) {
        await addCorrectionTx({
          kind: 'correction',
          original: c.original,
          correction: c.correction,
          reason: c.reason,
          category: normalizeCategory(c.category),
          source: 'report',
          sourceId: id,
          dayId: input.sessionId,
          on,
        });
      }
      const p = await db.progress.get(input.sessionId);
      if (p && data.strength && !p.reflection.strength) {
        await db.progress.put({ ...p, reflection: { ...p.reflection, strength: data.strength }, updatedAt: Date.now() });
      }
      return { status: 'merged', reportId: id };
    }),
  );
  return res ?? { status: 'error' };
}

/* ───────────── evidence, tutor, summaries ───────────── */

export async function saveEvidence(row: EvidenceRow): Promise<void> {
  await write(() => db.evidence.put(row));
}

export async function deleteEvidence(id: string): Promise<void> {
  await write(() => db.evidence.delete(id));
}

export async function saveTutorSession(row: TutorRow): Promise<void> {
  await write(() =>
    db.transaction('rw', db.tutorSessions, db.corrections, async () => {
      await db.tutorSessions.put(row);
      for (const c of row.corrections) {
        if (!c.correction.trim()) continue;
        await addCorrectionTx({
          kind: 'correction',
          original: c.original,
          correction: c.correction,
          reason: c.reason,
          source: 'tutor',
          sourceId: row.id,
          dayId: row.dayId,
          on: row.date,
        });
      }
    }),
  );
}

export async function saveSummary(row: SummaryRow): Promise<void> {
  await write(() => db.summaries.put(row));
}

/** Reserve the next free-session number (used in `s-YYYYMMDD-n` IDs). */
export async function nextSessionCounter(context: string | null): Promise<number> {
  const cur = await getSettings();
  const n = cur.sessionCounter + 1;
  await updateSettings({
    sessionCounter: n,
    recentContexts: context ? [context, ...cur.recentContexts.filter((c) => c !== context)].slice(0, 4) : cur.recentContexts,
  });
  return n;
}
