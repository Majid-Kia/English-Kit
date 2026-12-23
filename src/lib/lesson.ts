import type { BlockId, Mode, ProgressRow } from '../data/types';

/** Planned minutes per block of a normal hour. */
export const PLANNED: Record<BlockId, number> = {
  recall: 5,
  focus: 5,
  drill: 5,
  listening: 10,
  conversation: 30,
  tutor: 30,
  wrap: 5,
};

export const BLOCK_FA: Record<BlockId, string> = {
  recall: 'یادآوری',
  focus: 'نکتهٔ امروز',
  drill: 'تمرین جمله',
  listening: 'شنیدار',
  conversation: 'گفتگو',
  tutor: 'جلسه با معلم',
  wrap: 'جمع‌بندی',
};

export const MODE_FA: Record<Mode, string> = {
  full: 'کامل (۶۰ دقیقه)',
  short: 'کوتاه (فقط گفتگو)',
  tutor: 'با معلم',
};

/** Five stages of the 30-minute conversation, in minutes. */
export const VOICE_STAGES: readonly { minutes: number; fa: string; cueEn: string }[] = [
  { minutes: 4, fa: 'تلاش مستقل', cueEn: 'Four minutes have passed. Please move to the one-sentence drills.' },
  { minutes: 6, fa: 'تمرین تک‌جمله‌ای', cueEn: 'Ten minutes have passed. Please start the guided story or role-play.' },
  { minutes: 8, fa: 'داستان یا نقش‌آفرینی هدایت‌شده', cueEn: 'Eighteen minutes have passed. Please move to follow-ups and the new situation.' },
  { minutes: 8, fa: 'پیگیری‌های بی‌خبر و موقعیت تازه', cueEn: 'Twenty-six minutes have passed. Please give feedback and let me retry.' },
  { minutes: 4, fa: 'بازخورد و تلاش دوباره', cueEn: 'Report.' },
];

/**
 * Blocks of a day in order.
 * - Day six starts with the speaking sample, before any hint.
 * - Short mode offers the conversation alone.
 * - Tutor mode replaces the speaking slot, or the whole hour (counted once).
 */
export function blocksFor(dayNum: number, mode: Mode, tutorFullHour: boolean): BlockId[] {
  if (mode === 'short') return ['conversation'];
  const speak: BlockId = mode === 'tutor' ? 'tutor' : 'conversation';
  if (mode === 'tutor' && tutorFullHour) return ['tutor', 'wrap'];
  if (dayNum === 6) return [speak, 'recall', 'focus', 'drill', 'listening', 'wrap'];
  return ['recall', 'focus', 'drill', 'listening', speak, 'wrap'];
}

export function blockMinutes(block: BlockId, mode: Mode, tutorFullHour: boolean): number {
  if (block === 'tutor' && mode === 'tutor' && tutorFullHour) return 55;
  return PLANNED[block];
}

export function plannedMinutes(dayNum: number, mode: Mode, tutorFullHour: boolean): number {
  return blocksFor(dayNum, mode, tutorFullHour).reduce((s, b) => s + blockMinutes(b, mode, tutorFullHour), 0);
}

export function emptyProgress(dayId: string, now = Date.now()): ProgressRow {
  return {
    dayId,
    mode: 'full',
    tutorFullHour: false,
    startedOn: null,
    completedOn: null,
    doneBlocks: [],
    steps: {},
    secondsByBlock: {},
    timer: null,
    actualMinutes: null,
    listening: { gist: null, detail: null, source: null },
    reflection: { phrase: '', strength: '', checkMet: null },
    updatedAt: now,
  };
}

export function dayBlocks(p: Pick<ProgressRow, 'mode' | 'tutorFullHour'>, dayNum: number): BlockId[] {
  return blocksFor(dayNum, p.mode, p.tutorFullHour);
}

/** First block of the current mode that is not finished yet. */
export function nextBlock(p: ProgressRow, dayNum: number): BlockId | null {
  return dayBlocks(p, dayNum).find((b) => !p.doneBlocks.includes(b)) ?? null;
}

export function remainingMinutes(p: ProgressRow, dayNum: number): number {
  if (p.completedOn) return 0;
  return dayBlocks(p, dayNum)
    .filter((b) => !p.doneBlocks.includes(b))
    .reduce((s, b) => s + blockMinutes(b, p.mode, p.tutorFullHour), 0);
}

export function allBlocksDone(p: ProgressRow, dayNum: number): boolean {
  return nextBlock(p, dayNum) === null;
}

/** Idempotent: finishing a block twice changes nothing. */
export function withBlockDone(p: ProgressRow, block: BlockId): ProgressRow {
  if (p.doneBlocks.includes(block)) return p;
  return { ...p, doneBlocks: [...p.doneBlocks, block] };
}

/** Idempotent: a step is a member of a set, so repeating a drill cannot inflate anything. */
export function withStep(p: ProgressRow, stepId: string): ProgressRow {
  if (p.steps[stepId]) return p;
  return { ...p, steps: { ...p.steps, [stepId]: true } };
}

export function hasStep(p: ProgressRow | undefined, stepId: string): boolean {
  return !!p?.steps[stepId];
}

export function trackedSeconds(p: ProgressRow): number {
  return Object.values(p.secondsByBlock).reduce((s, n) => s + n, 0);
}

/** Real minutes: the learner-confirmed figure when present, otherwise what the timer observed. */
export function realMinutes(p: ProgressRow): number {
  return p.actualMinutes ?? Math.round(trackedSeconds(p) / 60);
}

/** Share of a day's blocks that are finished (0–1), by stable ID. */
export function dayFraction(p: ProgressRow | undefined, dayNum: number): number {
  if (!p) return 0;
  if (p.completedOn) return 1;
  const blocks = dayBlocks(p, dayNum);
  return blocks.filter((b) => p.doneBlocks.includes(b)).length / blocks.length;
}

/** A timer left running for longer than this is treated as abandoned. */
export const STALE_TIMER_MS = 90 * 60 * 1000;

/**
 * Seconds to credit when a timer stops. A stale timer (tab closed for hours) is
 * credited only up to the block's remaining planned time, never the whole gap.
 */
export function creditSeconds(sinceMs: number, nowMs: number, alreadySeconds: number, plannedMin: number): {
  seconds: number;
  stale: boolean;
} {
  const elapsed = Math.max(0, Math.round((nowMs - sinceMs) / 1000));
  if (nowMs - sinceMs <= STALE_TIMER_MS) return { seconds: elapsed, stale: false };
  return { seconds: Math.max(0, Math.min(elapsed, plannedMin * 60 - alreadySeconds)), stale: true };
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}
