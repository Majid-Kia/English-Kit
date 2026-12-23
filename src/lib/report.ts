import { z } from 'zod';
import { formatIssues } from '../content/schema';

/**
 * Session report contract. The Voice prompt asks the coach for one JSON object in
 * this shape; whatever comes back is untrusted text and is only ever handled as data.
 */
export const REPORT_SHAPE = {
  schemaVersion: 1,
  dayId: 'w01d01',
  strength: null,
  corrections: [],
  nextDrill: null,
  sampleSeconds: null,
  restarts: null,
  followUpsAnswered: null,
  usedNotes: null,
  rubric: { completion: null, structure: null, grammar: null, interaction: null },
} as const;

export function reportShapeFor(dayId: string): string {
  return JSON.stringify({ ...REPORT_SHAPE, dayId });
}

export const SESSION_ID_RE = /^(w(0[1-9]|1[0-2])d0[1-6]|s-\d{8}-\d{1,3})$/;

export const ScoreSchema = z.union([z.literal(0), z.literal(1), z.literal(2)], { message: 'باید ۰، ۱، ۲ یا null باشد' }).nullable();
const score = ScoreSchema;

export const RubricSchema = z.object({
  completion: score,
  structure: score,
  grammar: score,
  interaction: score,
});

export const ReportCorrectionSchema = z.object({
  original: z.string().trim().min(1).max(400),
  correction: z.string().trim().min(1).max(400),
  reason: z.string().trim().max(400),
  category: z.string().trim().max(60),
});

export const ReportSchema = z.object({
  schemaVersion: z.literal(1, { message: 'schemaVersion باید ۱ باشد' }),
  dayId: z.string().regex(SESSION_ID_RE, 'dayId ناشناخته است'),
  strength: z.string().trim().max(800).nullable(),
  corrections: z.array(ReportCorrectionSchema).max(2, 'حداکثر دو اصلاح پذیرفته می‌شود'),
  nextDrill: z.string().trim().max(800).nullable(),
  sampleSeconds: z.number().positive('مدت نمونه باید مثبت باشد').max(7200).nullable(),
  restarts: z.number().int('تعداد شروع دوباره باید عدد صحیح باشد').min(0, 'تعداد شروع دوباره نمی‌تواند منفی باشد').max(999).nullable(),
  followUpsAnswered: score,
  usedNotes: z.boolean().nullable(),
  rubric: RubricSchema,
});

export type Rubric = z.infer<typeof RubricSchema>;
export type ReportCorrection = z.infer<typeof ReportCorrectionSchema>;
export type ReportData = z.infer<typeof ReportSchema>;
export type Score = 0 | 1 | 2 | null;

export const EMPTY_RUBRIC: Rubric = { completion: null, structure: null, grammar: null, interaction: null };

export function emptyReport(dayId: string): ReportData {
  return {
    schemaVersion: 1,
    dayId,
    strength: null,
    corrections: [],
    nextDrill: null,
    sampleSeconds: null,
    restarts: null,
    followUpsAnswered: null,
    usedNotes: null,
    rubric: { ...EMPTY_RUBRIC },
  };
}

/** Find balanced `{…}` candidates in free text (string-aware), outermost first. */
function jsonCandidates(text: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < text.length && out.length < 20) {
    const start = text.indexOf('{', i);
    if (start < 0) break;
    let depth = 0;
    let inStr = false;
    let esc = false;
    let end = -1;
    for (let j = start; j < text.length; j++) {
      const c = text[j];
      if (inStr) {
        if (esc) esc = false;
        else if (c === '\\') esc = true;
        else if (c === '"') inStr = false;
      } else if (c === '"') inStr = true;
      else if (c === '{') depth++;
      else if (c === '}') {
        depth--;
        if (depth === 0) {
          end = j;
          break;
        }
      }
    }
    if (end < 0) {
      i = start + 1;
      continue;
    }
    out.push(text.slice(start, end + 1));
    i = end + 1;
  }
  return out;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Pull the first JSON object that looks like a report out of pasted text. */
export function extractJsonObject(textInput: string): Record<string, unknown> | null {
  const variants = [textInput, textInput.replace(/[\u201C\u201D\u201E\u00AB\u00BB]/g, '"')];
  let fallback: Record<string, unknown> | null = null;
  for (const text of variants) {
    for (const cand of jsonCandidates(text)) {
      try {
        const v: unknown = JSON.parse(cand);
        if (!isPlainObject(v)) continue;
        if ('dayId' in v || 'schemaVersion' in v || 'corrections' in v) return v;
        fallback ??= v;
      } catch {
        /* not JSON, keep looking */
      }
    }
    if (fallback) return fallback;
  }
  return null;
}

export type ParsedReport =
  | { status: 'ok'; report: ReportData; mismatch: boolean }
  | { status: 'invalid'; issues: string[]; salvage: ReportData }
  | { status: 'no-json'; salvage: ReportData };

function str(v: unknown, max: number): string | null {
  return typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null;
}
function score02(v: unknown): 0 | 1 | 2 | null {
  return v === 0 || v === 1 || v === 2 ? v : null;
}

/** Best-effort recovery of valid-looking fields so that manual entry starts pre-filled. */
export function salvageReport(raw: Record<string, unknown> | null, dayId: string): ReportData {
  const r = emptyReport(dayId);
  if (!raw) return r;
  r.strength = str(raw.strength, 800);
  r.nextDrill = str(raw.nextDrill, 800);
  if (typeof raw.sampleSeconds === 'number' && raw.sampleSeconds > 0 && raw.sampleSeconds <= 7200) {
    r.sampleSeconds = raw.sampleSeconds;
  }
  if (typeof raw.restarts === 'number' && Number.isInteger(raw.restarts) && raw.restarts >= 0 && raw.restarts <= 999) {
    r.restarts = raw.restarts;
  }
  r.followUpsAnswered = score02(raw.followUpsAnswered);
  r.usedNotes = typeof raw.usedNotes === 'boolean' ? raw.usedNotes : null;
  if (isPlainObject(raw.rubric)) {
    r.rubric = {
      completion: score02(raw.rubric.completion),
      structure: score02(raw.rubric.structure),
      grammar: score02(raw.rubric.grammar),
      interaction: score02(raw.rubric.interaction),
    };
  }
  if (Array.isArray(raw.corrections)) {
    for (const c of raw.corrections.slice(0, 2)) {
      if (!isPlainObject(c)) continue;
      const original = str(c.original, 400);
      const correction = str(c.correction, 400);
      if (original && correction) {
        r.corrections.push({
          original,
          correction,
          reason: str(c.reason, 400) ?? '',
          category: str(c.category, 60) ?? '',
        });
      }
    }
  }
  return r;
}

/**
 * Parse a pasted coach report. A report whose dayId differs from the expected one is
 * still returned (`mismatch: true`) so the preview can show the difference.
 */
export function parseReport(textInput: string, expectedId: string): ParsedReport {
  const raw = extractJsonObject(textInput);
  if (!raw) return { status: 'no-json', salvage: emptyReport(expectedId) };
  const r = ReportSchema.safeParse(raw);
  if (!r.success) {
    return { status: 'invalid', issues: formatIssues(r.error.issues), salvage: salvageReport(raw, expectedId) };
  }
  return { status: 'ok', report: r.data, mismatch: r.data.dayId !== expectedId };
}

export function validateReport(data: unknown): { ok: true; report: ReportData } | { ok: false; issues: string[] } {
  const r = ReportSchema.safeParse(data);
  return r.success ? { ok: true, report: r.data } : { ok: false, issues: formatIssues(r.error.issues) };
}

/** Stable serialisation (sorted keys) used for content hashing. */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (isPlainObject(v)) {
    return `{${Object.keys(v)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v) ?? 'null';
}

/** cyrb53 — small synchronous string hash; not for security, only de-duplication. */
export function hashText(s: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** Identity of a report: the session it belongs to plus its contents. */
export function reportHash(sessionId: string, data: ReportData): string {
  return hashText(`${sessionId}|${canonical({ ...data, dayId: sessionId })}`);
}

export const CATEGORIES = [
  'be-verb',
  'third-person',
  'past-tense',
  'preposition',
  'sentence-completion',
  'word-choice',
  'word-order',
  'article',
  'other',
] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_FA: Record<Category, string> = {
  'be-verb': 'فعل be',
  'third-person': 'سوم‌شخص (s)',
  'past-tense': 'زمان گذشته',
  preposition: 'حرف اضافه',
  'sentence-completion': 'تمام‌کردن جمله',
  'word-choice': 'انتخاب واژه',
  'word-order': 'ترتیب کلمات',
  article: 'حرف تعریف',
  other: 'سایر',
};

/** Map a coach's free-text category onto the app's small fixed set. */
export function normalizeCategory(raw: string): Category {
  const s = raw.toLowerCase();
  if ((CATEGORIES as readonly string[]).includes(s)) return s as Category;
  if (/third|3rd|subject.?verb|agreement|\bs\b ending|-s\b/.test(s)) return 'third-person';
  if (/\bbe\b|be.?verb|copula|am\/is|is\/are/.test(s)) return 'be-verb';
  if (/past|tense/.test(s)) return 'past-tense';
  if (/prepos/.test(s)) return 'preposition';
  if (/restart|incomplete|unfinished|complet|fragment/.test(s)) return 'sentence-completion';
  if (/article|a\/an|\bthe\b/.test(s)) return 'article';
  if (/order|syntax/.test(s)) return 'word-order';
  if (/word|vocab|lexic|colloc|choice/.test(s)) return 'word-choice';
  return 'other';
}

export function normalizeSnippet(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
