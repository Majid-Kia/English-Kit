import { beforeEach, describe, expect, it, vi } from 'vitest';
import starter from '../starter.json';
import { expectedIds } from '../src/content/schema';
import { loadStarterBlock } from '../src/content/starter';
import { applyContentImport, exportBackup, parseBackupText, parseContentText, previewContentImport, previewRestore, restoreBackup, wipeAll } from '../src/data/backup';
import { closeDatabase, db, openDatabase } from '../src/data/db';
import * as repo from '../src/data/repo';
import { addDays, setTodayOverride } from '../src/lib/dates';
import { parseReport, reportHash } from '../src/lib/report';
import { dueQueue } from '../src/lib/scheduler';
import { useUI } from '../src/state/ui';

const DAY = '2026-12-23';
let n = 0;

const report = (dayId: string, extra: Record<string, unknown> = {}) => ({
  schemaVersion: 1,
  dayId,
  strength: 'Kept going after a pause.',
  corrections: [
    { original: 'he go to work', correction: 'he goes to work', reason: 'third person', category: 'third-person' },
    { original: 'I am agree', correction: 'I agree', reason: 'no be', category: 'be-verb' },
  ],
  nextDrill: null,
  sampleSeconds: 61,
  restarts: 2,
  followUpsAnswered: 2,
  usedNotes: false,
  rubric: { completion: 2, structure: 1, grammar: 1, interaction: 2 },
  ...extra,
});

async function merge(dayId: string, obj: Record<string, unknown>) {
  const parsed = parseReport(JSON.stringify(obj), dayId);
  if (parsed.status !== 'ok') throw new Error('bad fixture');
  return repo.mergeReport({
    sessionId: dayId,
    data: parsed.report,
    source: 'paste',
    originalHash: reportHash(dayId, parsed.report),
    claimedDayId: null,
  });
}

beforeEach(async () => {
  closeDatabase();
  setTodayOverride(DAY);
  useUI.setState({ storageError: null });
  expect(await openDatabase({ forceMemory: true, name: `test-${++n}` })).toBe('memory');
  await repo.seedIfNeeded();
});

describe('seeding', () => {
  it('seeds weeks 1–2 once, with enrichment, and is idempotent', async () => {
    await repo.seedIfNeeded();
    expect(await db.days.count()).toBe(12);
    expect(await db.blocks.toArray()).toEqual([{ block: 1, importedOn: DAY, source: 'starter' }]);
    const d1 = await db.days.get('w01d01');
    expect(d1?.week).toBe(1);
    expect(d1?.enrichment?.possibleAnswersEn).toHaveLength(3);
    expect((await db.days.orderBy('order').toArray()).map((d) => d.id)).toEqual(expectedIds(1));
  });
});

describe('progress persistence', () => {
  it('persists by stable ID after each action and does not inflate on repeats', async () => {
    await repo.startDay('w01d01');
    await repo.markStep('w01d01', 'drill.cue0');
    await repo.markStep('w01d01', 'drill.cue0');
    await repo.completeBlock('w01d01', 'recall');
    await repo.completeBlock('w01d01', 'recall');
    const p = await db.progress.get('w01d01');
    expect(p?.doneBlocks).toEqual(['recall']);
    expect(Object.keys(p?.steps ?? {})).toEqual(['drill.cue0']);
    expect(p?.startedOn).toBe(DAY);
    expect(p?.completedOn).toBeNull();
  });

  it('tracks real minutes separately from planned minutes and completes once', async () => {
    await repo.startTimer('w01d01', 'recall', 1_000_000);
    await repo.startTimer('w01d01', 'focus', 1_000_000 + 120_000);
    await repo.stopTimer('w01d01', 1_000_000 + 300_000);
    let p = await db.progress.get('w01d01');
    expect(p?.secondsByBlock).toEqual({ recall: 120, focus: 180 });
    expect(p?.timer).toBeNull();
    expect((await db.dayLog.get(DAY))?.seconds).toBe(300);
    await repo.completeDay('w01d01', 42);
    setTodayOverride(addDays(DAY, 1));
    await repo.completeDay('w01d01', null);
    p = await db.progress.get('w01d01');
    expect(p?.completedOn).toBe(DAY);
    expect(p?.actualMinutes).toBe(42);
  });

  it('keeps history when a rest day is logged and never overwrites a study day with rest', async () => {
    await repo.completeBlock('w01d01', 'recall');
    await repo.logRest(DAY);
    expect((await db.dayLog.get(DAY))?.kind).toBe('study');
    await repo.logRest(addDays(DAY, 1));
    expect((await db.dayLog.get(addDays(DAY, 1)))?.kind).toBe('rest');
    expect(await db.dayLog.count()).toBe(2);
  });
});

describe('report import and spaced practice', () => {
  it('merges once and refuses the same report pasted again', async () => {
    expect((await merge('w01d01', report('w01d01'))).status).toBe('merged');
    expect((await merge('w01d01', report('w01d01'))).status).toBe('duplicate');
    expect(await db.reports.count()).toBe(1);
    const cs = await db.corrections.toArray();
    expect(cs).toHaveLength(2);
    expect(cs.every((c) => c.occurrences === 1 && c.nextDue === addDays(DAY, 1))).toBe(true);
  });

  it('counts the same correction from another session as frequency, not as a review', async () => {
    await merge('w01d01', report('w01d01'));
    setTodayOverride(addDays(DAY, 1));
    await merge('w01d02', report('w01d02', { strength: 'Different day.' }));
    const cs = await db.corrections.toArray();
    expect(cs).toHaveLength(2);
    expect(cs.every((c) => c.occurrences === 2 && c.reviewAttempts === 0)).toBe(true);
    expect(cs[0]!.nextDue).toBe(addDays(DAY, 2));
  });

  it('handles a delayed review: shown once, then the next future offset; failure retries tomorrow', async () => {
    await merge('w01d01', report('w01d01'));
    const late = addDays(DAY, 9);
    let queue = dueQueue(await db.corrections.toArray(), late, 3);
    expect(queue).toHaveLength(2);
    await repo.recordReview(queue[0]!.id, 'success', late);
    await repo.recordReview(queue[1]!.id, 'fail', late);
    const a = await db.corrections.get(queue[0]!.id);
    const b = await db.corrections.get(queue[1]!.id);
    expect(a?.nextDue).toBe(addDays(DAY, 14));
    expect(b?.nextDue).toBe(addDays(late, 1));
    expect(a?.occurrences).toBe(1);
    expect(a?.reviewAttempts).toBe(1);
    queue = dueQueue(await db.corrections.toArray(), late, 3);
    expect(queue).toHaveLength(0);
    expect(await db.reviews.count()).toBe(2);
  });

  it('supports manual create, merge and archive', async () => {
    const a = await repo.addCorrection({ kind: 'correction', original: 'in Monday', correction: 'on Monday', source: 'manual', on: DAY });
    const b = await repo.addCorrection({ kind: 'correction', original: 'at Monday', correction: 'on Monday', source: 'manual', on: DAY });
    await repo.mergeCorrections(a!.id, b!.id);
    expect(await db.corrections.count()).toBe(1);
    expect((await db.corrections.get(a!.id))?.occurrences).toBe(2);
    await repo.archiveCorrection(a!.id);
    expect((await db.corrections.get(a!.id))?.status).toBe('archived');
    await repo.unarchiveCorrection(a!.id, addDays(DAY, 5));
    expect((await db.corrections.get(a!.id))?.nextDue).toBe(addDays(DAY, 6));
  });
});

describe('content-only import', () => {
  const block2 = () => {
    const b = JSON.parse(JSON.stringify(loadStarterBlock())) as ReturnType<typeof loadStarterBlock>;
    b.block = 2;
    b.days.forEach((d, i) => (d.id = expectedIds(2)[i]!));
    return b;
  };

  it('previews and adds a new block without touching progress', async () => {
    await repo.completeBlock('w01d01', 'recall');
    const parsed = parseContentText(JSON.stringify(block2()));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const preview = await previewContentImport(parsed.value);
    expect(preview).toMatchObject({ block: 2, added: 12, replaced: [], consecutive: true, progressKept: 0 });
    expect(await applyContentImport(parsed.value)).toBe(true);
    expect(await db.days.count()).toBe(24);
    expect((await db.progress.get('w01d01'))?.doneBlocks).toEqual(['recall']);
  });

  it('reports conflicts for an existing block and never overwrites progress', async () => {
    await repo.completeBlock('w01d02', 'recall');
    const before = await db.progress.get('w01d02');
    const changed = JSON.parse(JSON.stringify(starter)) as typeof starter;
    changed.days[1]!.titleFa = 'عنوان تازه';
    const parsed = parseContentText(JSON.stringify(changed));
    if (!parsed.ok) throw new Error(parsed.issues.join());
    const preview = await previewContentImport(parsed.value);
    expect(preview.replaced).toEqual(['w01d02']);
    expect(preview.unchanged).toBe(11);
    expect(preview.progressKept).toBe(1);
    await applyContentImport(parsed.value);
    expect((await db.days.get('w01d02'))?.titleFa).toBe('عنوان تازه');
    expect((await db.days.get('w01d02'))?.enrichment).toBeDefined();
    expect(await db.progress.get('w01d02')).toEqual(before);
  });

  it('flags a non-consecutive block and rejects a backup file here', async () => {
    const b = block2();
    b.block = 4;
    b.days.forEach((d, i) => (d.id = expectedIds(4)[i]!));
    const preview = await previewContentImport(b);
    expect(preview.consecutive).toBe(false);
    expect(preview.expectedNext).toBe(2);
    expect(parseContentText(JSON.stringify(await exportBackup())).ok).toBe(false);
  });
});

describe('backup and restore', () => {
  async function populate() {
    await repo.startDay('w01d01');
    await repo.completeBlock('w01d01', 'recall');
    await repo.setListening('w01d01', { gist: 2, detail: 1, source: 'synthetic' });
    await merge('w01d01', report('w01d01'));
    await repo.recordReview((await db.corrections.toArray())[0]!.id, 'success', addDays(DAY, 1));
    await repo.saveEvidence({
      id: '1:day6', week: 1, kind: 'day6', dayId: 'w01d06', date: DAY, recorded: null, openingSeconds: 55, followUps: 2,
      usedNotes: false, restarts: null, concreteDetail: true, gist: 2, detail: 1,
      rubric: { completion: 2, structure: 1, grammar: 1, interaction: 2 }, notes: '',
    });
    await repo.updateSettings({ dailyCap: 2 });
    await repo.logRest(addDays(DAY, 2));
  }

  it('round-trips a full versioned backup into a fresh store', async () => {
    await populate();
    const backup = await exportBackup();
    expect(backup.backupVersion).toBe(1);
    const text = JSON.stringify(backup);
    closeDatabase();
    await openDatabase({ forceMemory: true, name: `fresh-${++n}` });
    expect(await db.days.count()).toBe(0);
    const parsed = parseBackupText(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const preview = await previewRestore(parsed.value);
    expect(preview.rows.find((r) => r.table === 'days')).toEqual({ table: 'days', current: 0, incoming: 12 });
    expect(await restoreBackup(parsed.value)).toBe(true);
    const again = await exportBackup();
    expect(again.data).toEqual(backup.data);
    expect((await repo.getSettings()).dailyCap).toBe(2);
    expect(await db.reviews.count()).toBe(1);
  });

  it('previews destructive changes before replacement', async () => {
    const empty = await exportBackup();
    await populate();
    const preview = await previewRestore(empty);
    expect(preview.lost).toBeGreaterThan(0);
    expect(preview.rows.find((r) => r.table === 'corrections')).toEqual({ table: 'corrections', current: 2, incoming: 0 });
  });

  it('rejects malformed, truncated, wrong-version and duplicate backups before any mutation', async () => {
    await populate();
    const good = await exportBackup();
    const text = JSON.stringify(good);
    const bad: string[] = [
      text.slice(0, text.length - 40),
      'not json',
      JSON.stringify({ ...good, backupVersion: 2 }),
      JSON.stringify({ ...good, app: 'something-else' }),
      JSON.stringify(starter),
      JSON.stringify({ ...good, data: { ...good.data, corrections: [...good.data.corrections, good.data.corrections[0]] } }),
      JSON.stringify({ ...good, data: { ...good.data, days: good.data.days.slice(1) } }),
      JSON.stringify({ ...good, data: { ...good.data, progress: [{ dayId: 'w01d01' }] } }),
      JSON.stringify({ ...good, data: { ...good.data, corrections: [{ ...good.data.corrections[0], nextDue: '2026-13-45' }] } }),
    ];
    for (const t of bad) {
      const r = parseBackupText(t);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.issues.length).toBeGreaterThan(0);
    }
    expect((await exportBackup()).data).toEqual(good.data);
  });

  it('wipes and re-seeds to the first-run state', async () => {
    await populate();
    expect(await wipeAll()).toBe(true);
    await repo.seedIfNeeded();
    expect(await db.days.count()).toBe(12);
    expect(await db.progress.count()).toBe(0);
  });
});

describe('storage failures', () => {
  it('makes a quota failure visible instead of losing it silently', async () => {
    const err = Object.assign(new Error('full'), { name: 'QuotaExceededError' });
    const spy = vi.spyOn(db.progress, 'put').mockRejectedValue(err);
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await repo.markStep('w01d01', 'focus.read');
    expect(useUI.getState().storageError).toContain('پر است');
    spy.mockRestore();
    quiet.mockRestore();
  });
});
