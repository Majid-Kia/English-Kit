import Dexie, { type Table } from 'dexie';
import type {
  BlockRow,
  CorrectionRow,
  DayLogRow,
  DayRow,
  EvidenceRow,
  ProgressRow,
  ReportRow,
  ReviewRow,
  SettingsRow,
  SummaryRow,
  TutorRow,
} from './types';

export const DB_NAME = 'english-coach-kit';

export class CoachDB extends Dexie {
  blocks!: Table<BlockRow, number>;
  days!: Table<DayRow, string>;
  progress!: Table<ProgressRow, string>;
  reports!: Table<ReportRow, string>;
  corrections!: Table<CorrectionRow, string>;
  reviews!: Table<ReviewRow, string>;
  evidence!: Table<EvidenceRow, string>;
  tutorSessions!: Table<TutorRow, string>;
  dayLog!: Table<DayLogRow, string>;
  summaries!: Table<SummaryRow, number>;
  settings!: Table<SettingsRow, string>;

  constructor(name: string, options?: ConstructorParameters<typeof Dexie>[1]) {
    super(name, options);
    this.version(1).stores({
      blocks: 'block',
      days: 'id, block, week, order',
      progress: 'dayId',
      reports: 'id, sessionId, contentHash',
      corrections: 'id, status, nextDue',
      reviews: 'id, correctionId, on',
      evidence: 'id, week, kind',
      tutorSessions: 'id, date',
      dayLog: 'date',
      summaries: 'block',
      settings: 'id',
    });
  }
}

export const TABLES = [
  'blocks',
  'days',
  'progress',
  'reports',
  'corrections',
  'reviews',
  'evidence',
  'tutorSessions',
  'dayLog',
  'summaries',
  'settings',
] as const;

/** The live database. Assigned once by `openDatabase` before the app renders. */
export let db: CoachDB;

export type StorageKind = 'idb' | 'memory';

/**
 * Open IndexedDB. When the browser has no usable IndexedDB (some private modes,
 * blocked storage) the app keeps working on an in-memory store for the session
 * and tells the learner clearly that nothing will persist.
 */
export async function openDatabase(opts: { forceMemory?: boolean; name?: string } = {}): Promise<StorageKind> {
  const name = opts.name ?? DB_NAME;
  if (!opts.forceMemory && typeof indexedDB !== 'undefined') {
    try {
      const real = new CoachDB(name);
      await real.open();
      db = real;
      return 'idb';
    } catch (e) {
      console.warn('[storage] IndexedDB unavailable, using in-memory store', e);
    }
  }
  const fake = await import('fake-indexeddb');
  const mem = new CoachDB(name, { indexedDB: new fake.IDBFactory(), IDBKeyRange: fake.IDBKeyRange });
  await mem.open();
  db = mem;
  return 'memory';
}

export function closeDatabase(): void {
  db?.close();
}
