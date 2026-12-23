import { expectedIds, formatIssues, parseBlockText, type BlockFile, type Validation } from '../content/schema';
import { withAppEnrichment } from '../content/starter';
import { today } from '../lib/dates';
import { nextUnfilledBlock } from '../lib/prompts';
import { canonical } from '../lib/report';
import { reportStorageError } from '../state/ui';
import { db, TABLES } from './db';
import { putBlock, toDayRow, updateSettings } from './repo';
import { APP_ID, BACKUP_VERSION, BackupSchema, type Backup, type BackupData } from './types';

/* ───────────── full backup ───────────── */

export async function readAll(): Promise<BackupData> {
  const [blocks, days, progress, reports, corrections, reviews, evidence, tutorSessions, dayLog, summaries, settings] =
    await Promise.all([
      db.blocks.toArray(),
      db.days.orderBy('order').toArray(),
      db.progress.toArray(),
      db.reports.toArray(),
      db.corrections.toArray(),
      db.reviews.toArray(),
      db.evidence.toArray(),
      db.tutorSessions.toArray(),
      db.dayLog.toArray(),
      db.summaries.toArray(),
      db.settings.toArray(),
    ]);
  return { blocks, days, progress, reports, corrections, reviews, evidence, tutorSessions, dayLog, summaries, settings };
}

/** Versioned backup of everything: content, progress, reports, corrections, reviews, evidence and settings. */
export async function exportBackup(): Promise<Backup> {
  const data = await readAll();
  return { app: APP_ID, kind: 'backup', backupVersion: BACKUP_VERSION, exportedAt: new Date().toISOString(), data };
}

export function backupFileName(on = today()): string {
  return `english-coach-backup-${on}.json`;
}

const KEY_OF: { [K in keyof BackupData]: (row: BackupData[K][number]) => string | number } = {
  blocks: (r) => r.block,
  days: (r) => r.id,
  progress: (r) => r.dayId,
  reports: (r) => r.id,
  corrections: (r) => r.id,
  reviews: (r) => r.id,
  evidence: (r) => r.id,
  tutorSessions: (r) => r.id,
  dayLog: (r) => r.date,
  summaries: (r) => r.block,
  settings: (r) => r.id,
};

function duplicateKeys(data: BackupData): string[] {
  const issues: string[] = [];
  for (const table of TABLES) {
    const seen = new Set<string | number>();
    const keyOf = KEY_OF[table] as (row: unknown) => string | number;
    for (const row of data[table] as unknown[]) {
      const k = keyOf(row);
      if (seen.has(k)) issues.push(`${table}: رکورد تکراری با کلید ${String(k)}`);
      seen.add(k);
    }
  }
  return issues;
}

/** Validate untrusted backup text completely before anything is written. Never throws. */
export function parseBackupText(textInput: string): Validation<Backup> {
  let raw: unknown;
  try {
    raw = JSON.parse(textInput.replace(/^\uFEFF/, ''));
  } catch {
    return { ok: false, issues: ['فایل JSON معتبر نیست؛ ممکن است ناقص کپی یا خراب شده باشد.'] };
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, issues: ['ریشهٔ فایل باید یک شیء JSON باشد.'] };
  }
  const o = raw as Record<string, unknown>;
  if (o.app !== APP_ID || o.kind !== 'backup') {
    const hint = 'days' in o && 'block' in o ? ' این فایل شبیه «محتوای درس» است؛ از بخش «افزودن محتوای دو هفتهٔ بعد» واردش کن.' : '';
    return { ok: false, issues: [`این فایل پشتیبان این برنامه نیست.${hint}`] };
  }
  if (o.backupVersion !== BACKUP_VERSION) {
    return {
      ok: false,
      issues: [`نسخهٔ پشتیبان (${String(o.backupVersion)}) با نسخهٔ قابل‌قبول (${BACKUP_VERSION}) یکی نیست.`],
    };
  }
  const r = BackupSchema.safeParse(raw);
  if (!r.success) return { ok: false, issues: formatIssues(r.error.issues) };
  const dups = duplicateKeys(r.data.data);
  if (dups.length) return { ok: false, issues: dups.slice(0, 12) };
  const dayIds = new Set(r.data.data.days.map((d) => d.id));
  const blocks = new Set(r.data.data.blocks.map((b) => b.block));
  const structural: string[] = [];
  for (const b of blocks) {
    const missing = expectedIds(b).filter((id) => !dayIds.has(id));
    if (missing.length) structural.push(`بلوک ${b} ناقص است (${missing.length} روز کم دارد).`);
  }
  for (const d of r.data.data.days) if (!blocks.has(d.block)) structural.push(`روز ${d.id} به بلوکی تعلق دارد که در فایل نیست.`);
  if (structural.length) return { ok: false, issues: structural.slice(0, 12) };
  return { ok: true, value: r.data };
}

export interface RestorePreview {
  rows: { table: (typeof TABLES)[number]; current: number; incoming: number }[];
  exportedAt: string;
  /** Records that exist now and are absent from the backup (they will be removed). */
  lost: number;
}

export async function previewRestore(backup: Backup): Promise<RestorePreview> {
  const cur = await readAll();
  let lost = 0;
  const rows = TABLES.map((table) => {
    const keyOf = KEY_OF[table] as (row: unknown) => string | number;
    const incoming = new Set((backup.data[table] as unknown[]).map(keyOf));
    for (const row of cur[table] as unknown[]) if (!incoming.has(keyOf(row))) lost++;
    return { table, current: cur[table].length, incoming: backup.data[table].length };
  });
  return { rows, exportedAt: backup.exportedAt, lost };
}

/** Replace everything with the backup, atomically. Call only after validation and confirmation. */
export async function restoreBackup(backup: Backup): Promise<boolean> {
  try {
    await db.transaction('rw', TABLES.map((t) => db[t]), async () => {
      for (const t of TABLES) await db[t].clear();
      const d = backup.data;
      await db.blocks.bulkAdd(d.blocks);
      await db.days.bulkAdd(d.days);
      await db.progress.bulkAdd(d.progress);
      await db.reports.bulkAdd(d.reports);
      await db.corrections.bulkAdd(d.corrections);
      await db.reviews.bulkAdd(d.reviews);
      await db.evidence.bulkAdd(d.evidence);
      await db.tutorSessions.bulkAdd(d.tutorSessions);
      await db.dayLog.bulkAdd(d.dayLog);
      await db.summaries.bulkAdd(d.summaries);
      await db.settings.bulkAdd(d.settings);
    });
    return true;
  } catch (e) {
    reportStorageError(e);
    return false;
  }
}

/** Remove everything and return to the first-run state (the caller re-seeds). */
export async function wipeAll(): Promise<boolean> {
  try {
    await db.transaction('rw', TABLES.map((t) => db[t]), async () => {
      for (const t of TABLES) await db[t].clear();
    });
    return true;
  } catch (e) {
    reportStorageError(e);
    return false;
  }
}

export async function markBackupDone(): Promise<void> {
  await updateSettings({ lastBackupOn: today() });
}

/* ───────────── content-only import ───────────── */

export interface ContentPreview {
  block: number;
  ids: string[];
  /** Days that are new to this device. */
  added: number;
  /** Existing days whose content would be replaced (destructive for content only). */
  replaced: string[];
  /** Existing days that are identical to the incoming ones. */
  unchanged: number;
  /** Progress records for these days — they are kept untouched. */
  progressKept: number;
  missingEnrichment: number;
  /** False when an earlier block has not been imported yet. */
  consecutive: boolean;
  expectedNext: number | null;
}

export async function previewContentImport(file: BlockFile): Promise<ContentPreview> {
  const incomingFile = withAppEnrichment(file);
  const ids = file.days.map((d) => d.id);
  const existing = await db.days.bulkGet(ids);
  const replaced: string[] = [];
  let unchanged = 0;
  let added = 0;
  incomingFile.days.forEach((d, i) => {
    const cur = existing[i];
    if (!cur) added++;
    else if (canonical(cur) === canonical(toDayRow(d))) unchanged++;
    else replaced.push(d.id);
  });
  const progressKept = (await db.progress.bulkGet(ids)).filter(Boolean).length;
  const imported = (await db.blocks.toArray()).map((b) => b.block);
  const expectedNext = nextUnfilledBlock(imported);
  return {
    block: file.block,
    ids,
    added,
    replaced,
    unchanged,
    progressKept,
    missingEnrichment: incomingFile.days.filter((d) => !d.enrichment).length,
    consecutive: imported.includes(file.block) || expectedNext === file.block,
    expectedNext,
  };
}

export function parseContentText(textInput: string): Validation<BlockFile> {
  try {
    const raw: unknown = JSON.parse(textInput.replace(/^\uFEFF/, ''));
    if (typeof raw === 'object' && raw !== null && (raw as Record<string, unknown>).kind === 'backup') {
      return { ok: false, issues: ['این یک فایل پشتیبان کامل است، نه محتوای درس. از بخش «بازیابی پشتیبان» استفاده کن.'] };
    }
  } catch {
    /* parseBlockText reports the JSON error */
  }
  return parseBlockText(textInput);
}

/** Apply a validated block. Progress, reports and corrections are not touched. */
export async function applyContentImport(file: BlockFile): Promise<boolean> {
  try {
    await putBlock(withAppEnrichment(file), 'import');
    return true;
  } catch (e) {
    reportStorageError(e);
    return false;
  }
}
