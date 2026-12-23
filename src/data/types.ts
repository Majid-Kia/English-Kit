import { z } from 'zod';
import { DaySchema } from '../content/schema';
import { ReportSchema, RubricSchema, ScoreSchema, SESSION_ID_RE } from '../lib/report';
import { isValidISO } from '../lib/dates';

/**
 * Row schemas for everything the app stores. The TypeScript types are inferred
 * from these, and the same schemas validate a backup before it is restored.
 */

const isoDate = z.string().refine(isValidISO, 'تاریخ نامعتبر');
const score = ScoreSchema;

export const BLOCK_IDS = ['recall', 'focus', 'drill', 'listening', 'conversation', 'tutor', 'wrap'] as const;
export const BlockIdSchema = z.enum(BLOCK_IDS);
export type BlockId = z.infer<typeof BlockIdSchema>;

export const ModeSchema = z.enum(['full', 'short', 'tutor']);
export type Mode = z.infer<typeof ModeSchema>;

export const BlockRowSchema = z.object({
  block: z.number().int().min(1).max(6),
  importedOn: isoDate,
  source: z.enum(['starter', 'import']),
});
export type BlockRow = z.infer<typeof BlockRowSchema>;

export const DayRowSchema = DaySchema.extend({
  block: z.number().int().min(1).max(6),
  week: z.number().int().min(1).max(12),
  dayNum: z.number().int().min(1).max(6),
  order: z.number().int().min(1).max(72),
});
export type DayRow = z.infer<typeof DayRowSchema>;

export const ProgressRowSchema = z.object({
  dayId: z.string().regex(SESSION_ID_RE),
  mode: ModeSchema,
  tutorFullHour: z.boolean(),
  startedOn: isoDate.nullable(),
  completedOn: isoDate.nullable(),
  /** Set of finished blocks, keyed by stable ID — never a counter. */
  doneBlocks: z.array(BlockIdSchema),
  /** Set of finished sub-steps (e.g. "drill.cue0"), keyed by stable ID. */
  steps: z.record(z.string(), z.literal(true)),
  secondsByBlock: z.record(z.string(), z.number().min(0)),
  timer: z.object({ block: BlockIdSchema, since: z.number() }).nullable(),
  /** Learner-confirmed real minutes for the day; null until confirmed. */
  actualMinutes: z.number().min(0).max(600).nullable(),
  listening: z.object({
    gist: score,
    detail: score,
    source: z.enum(['synthetic', 'read-aloud', 'real']).nullable(),
  }),
  reflection: z.object({
    phrase: z.string().max(300),
    strength: z.string().max(800),
    checkMet: z.boolean().nullable(),
  }),
  updatedAt: z.number(),
});
export type ProgressRow = z.infer<typeof ProgressRowSchema>;

export const ReportRowSchema = z.object({
  id: z.string().min(1),
  /** The day or free session this report was merged into. */
  sessionId: z.string().regex(SESSION_ID_RE),
  importedOn: isoDate,
  source: z.enum(['paste', 'manual']),
  /** Hash of session + original contents, used to refuse a repeated paste. */
  contentHash: z.string().min(1),
  /** The dayId the pasted JSON claimed, when it differed from the session. */
  claimedDayId: z.string().nullable(),
  data: ReportSchema,
});
export type ReportRow = z.infer<typeof ReportRowSchema>;

export const CorrectionRowSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['correction', 'phrase']),
  /** Verbatim snippet as heard (empty for saved phrases). */
  original: z.string().max(400),
  /** Minimal correction, or the phrase itself. */
  correction: z.string().min(1).max(400),
  reason: z.string().max(400),
  category: z.string().max(60),
  /** Optional Persian retrieval cue written by the learner. */
  cueFa: z.string().max(300),
  /** Learner's own new example. */
  example: z.string().max(400),
  createdOn: isoDate,
  source: z.enum(['report', 'manual', 'tutor', 'lesson']),
  sourceIds: z.array(z.string()),
  dayId: z.string().nullable(),
  /** Correction frequency: in how many sessions this was flagged. */
  occurrences: z.number().int().min(1),
  occurrenceDates: z.array(isoDate),
  /** Spaced-practice schedule. */
  anchorOn: isoDate,
  stage: z.number().int().min(0).max(4),
  nextDue: isoDate.nullable(),
  status: z.enum(['active', 'archived']),
  archivedReason: z.enum(['completed', 'manual', 'merged']).nullable(),
  /** Review attempts are counted separately from correction frequency. */
  reviewAttempts: z.number().int().min(0),
  reviewSuccesses: z.number().int().min(0),
  lastReviewedOn: isoDate.nullable(),
  /** Learner chose this as a recurring target for Voice sessions. */
  target: z.boolean(),
});
export type CorrectionRow = z.infer<typeof CorrectionRowSchema>;

export const ReviewRowSchema = z.object({
  id: z.string().min(1),
  correctionId: z.string().min(1),
  on: isoDate,
  result: z.enum(['success', 'fail']),
  stageBefore: z.number().int().min(0).max(4),
  dueWas: isoDate.nullable(),
});
export type ReviewRow = z.infer<typeof ReviewRowSchema>;

export const EvidenceRowSchema = z.object({
  id: z.string().min(1),
  week: z.number().int().min(1).max(12),
  kind: z.enum(['day6', 'familiar']),
  dayId: z.string().nullable(),
  date: isoDate,
  /** null = not stated, false = learner chose not to record (respected). */
  recorded: z.boolean().nullable(),
  openingSeconds: z.number().positive().max(7200).nullable(),
  followUps: score,
  usedNotes: z.boolean().nullable(),
  restarts: z.number().int().min(0).max(999).nullable(),
  concreteDetail: z.boolean().nullable(),
  gist: score,
  detail: score,
  rubric: RubricSchema,
  notes: z.string().max(1500),
});
export type EvidenceRow = z.infer<typeof EvidenceRowSchema>;

export const TutorRowSchema = z.object({
  id: z.string().min(1),
  date: isoDate,
  dayId: z.string().nullable(),
  minutes: z.number().min(0).max(600).nullable(),
  fullHour: z.boolean(),
  unseenQuestions: z.boolean().nullable(),
  probedDecision: z.boolean().nullable(),
  changedSituation: z.string().max(600),
  strength: z.string().max(800),
  corrections: z
    .array(z.object({ original: z.string().max(400), correction: z.string().max(400), reason: z.string().max(400) }))
    .max(2),
  notes: z.string().max(1500),
});
export type TutorRow = z.infer<typeof TutorRowSchema>;

export const DayLogRowSchema = z.object({
  date: isoDate,
  kind: z.enum(['study', 'rest']),
  dayIds: z.array(z.string()),
  seconds: z.number().min(0),
});
export type DayLogRow = z.infer<typeof DayLogRowSchema>;

export const SummaryRowSchema = z.object({
  block: z.number().int().min(1).max(6),
  createdOn: isoDate,
  text: z.string().max(8000),
  priorities: z.array(z.string().max(300)).max(2),
  approved: z.boolean(),
  approvedOn: isoDate.nullable(),
});
export type SummaryRow = z.infer<typeof SummaryRowSchema>;

export const SettingsRowSchema = z.object({
  id: z.literal('app'),
  dailyCap: z.number().int().min(1).max(10),
  speechRate: z.number().min(0.5).max(1.5),
  voiceURI: z.string().nullable(),
  showTimer: z.boolean(),
  autoTimer: z.boolean(),
  lastBackupOn: isoDate.nullable(),
  sessionCounter: z.number().int().min(0),
  recentContexts: z.array(z.string()).max(12),
});
export type SettingsRow = z.infer<typeof SettingsRowSchema>;

export const DEFAULT_SETTINGS: SettingsRow = {
  id: 'app',
  dailyCap: 3,
  speechRate: 0.9,
  voiceURI: null,
  showTimer: true,
  autoTimer: true,
  lastBackupOn: null,
  sessionCounter: 0,
  recentContexts: [],
};

export const BACKUP_VERSION = 1;
export const APP_ID = 'english-coach-kit';

export const BackupDataSchema = z.object({
  blocks: z.array(BlockRowSchema),
  days: z.array(DayRowSchema),
  progress: z.array(ProgressRowSchema),
  reports: z.array(ReportRowSchema),
  corrections: z.array(CorrectionRowSchema),
  reviews: z.array(ReviewRowSchema),
  evidence: z.array(EvidenceRowSchema),
  tutorSessions: z.array(TutorRowSchema),
  dayLog: z.array(DayLogRowSchema),
  summaries: z.array(SummaryRowSchema),
  settings: z.array(SettingsRowSchema).max(1),
});
export type BackupData = z.infer<typeof BackupDataSchema>;

export const BackupSchema = z.object({
  app: z.literal(APP_ID),
  kind: z.literal('backup'),
  backupVersion: z.literal(BACKUP_VERSION),
  exportedAt: z.string().min(1),
  data: BackupDataSchema,
});
export type Backup = z.infer<typeof BackupSchema>;
