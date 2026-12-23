import { z } from 'zod';

/**
 * Content data contract (see PRODUCT_PRD.md): one file = one two-week block.
 * The base fields mirror starter.json exactly; `enrichment` is optional so that
 * base imports stay valid.
 */

const PERSIAN = /[\u0600-\u06FF]/;
const text = (max: number) => z.string().trim().min(1).max(max);
const faText = (max: number) => text(max).refine((s) => PERSIAN.test(s), 'باید متن فارسی باشد');
const enText = (max: number) => text(max).refine((s) => !PERSIAN.test(s), 'باید متن انگلیسی باشد');

export const DAY_ID_RE = /^w(0[1-9]|1[0-2])d0[1-6]$/;

export const EnrichmentSchema = z.object({
  exampleEn: enText(300),
  possibleAnswersEn: z.array(enText(300)).length(3),
  transferCueFa: faText(400),
});

export const ListeningSchema = z.object({
  script: enText(1500),
  question: enText(300),
  key: enText(500),
});

export const DaySchema = z.object({
  id: z.string().regex(DAY_ID_RE, 'شناسهٔ روز باید به شکل w01d01 تا w12d06 باشد'),
  titleFa: faText(120),
  goal: enText(200),
  focusFa: faText(600),
  chunks: z.array(enText(80)).min(2).max(3),
  cuesFa: z.array(faText(300)).length(3),
  topic: enText(800),
  transfer: enText(800),
  listening: ListeningSchema,
  checkFa: faText(400),
  voice: enText(6000),
  enrichment: EnrichmentSchema.optional(),
});

export type Enrichment = z.infer<typeof EnrichmentSchema>;
export type DayContent = z.infer<typeof DaySchema>;

export function dayIdFor(week: number, dayNum: number): string {
  return `w${String(week).padStart(2, '0')}d${String(dayNum).padStart(2, '0')}`;
}

export function parseDayId(id: string): { week: number; dayNum: number; block: number; order: number } | null {
  if (!DAY_ID_RE.test(id)) return null;
  const week = Number(id.slice(1, 3));
  const dayNum = Number(id.slice(4, 6));
  return { week, dayNum, block: Math.ceil(week / 2), order: (week - 1) * 6 + dayNum };
}

export function weeksOfBlock(block: number): [number, number] {
  return [block * 2 - 1, block * 2];
}

/** The twelve IDs a block must contain, in order. */
export function expectedIds(block: number): string[] {
  const [a, b] = weeksOfBlock(block);
  const ids: string[] = [];
  for (const w of [a, b]) for (let d = 1; d <= 6; d++) ids.push(dayIdFor(w, d));
  return ids;
}

export const BlockFileSchema = z
  .object({
    schemaVersion: z.literal(1, { message: 'schemaVersion باید ۱ باشد' }),
    block: z.number().int().min(1).max(6),
    days: z.array(DaySchema).length(12, 'هر بلوک باید دقیقاً ۱۲ روز داشته باشد'),
  })
  .superRefine((file, ctx) => {
    const want = expectedIds(file.block);
    const seen = new Set<string>();
    file.days.forEach((d, i) => {
      if (seen.has(d.id)) {
        ctx.addIssue({ code: 'custom', path: ['days', i, 'id'], message: `شناسهٔ تکراری: ${d.id}` });
      }
      seen.add(d.id);
      if (d.id !== want[i]) {
        ctx.addIssue({
          code: 'custom',
          path: ['days', i, 'id'],
          message: `در بلوک ${file.block} جایگاه ${i + 1} باید ${want[i]} باشد، نه ${d.id}`,
        });
      }
    });
  });

export type BlockFile = z.infer<typeof BlockFileSchema>;

export interface ValidationOk<T> {
  ok: true;
  value: T;
}
export interface ValidationFail {
  ok: false;
  issues: string[];
}
export type Validation<T> = ValidationOk<T> | ValidationFail;

export function formatIssues(issues: readonly { path: PropertyKey[]; message: string }[], limit = 12): string[] {
  const out = issues.slice(0, limit).map((i) => {
    const p = i.path.map(String).join('.');
    return p ? `${p}: ${i.message}` : i.message;
  });
  if (issues.length > limit) out.push(`… و ${issues.length - limit} مورد دیگر`);
  return out;
}

export function validateBlockFile(input: unknown): Validation<BlockFile> {
  const r = BlockFileSchema.safeParse(input);
  if (r.success) return { ok: true, value: r.data };
  return { ok: false, issues: formatIssues(r.error.issues) };
}

/** Parse untrusted text as a block file. Never throws. */
export function parseBlockText(textInput: string): Validation<BlockFile> {
  const clean = textInput.replace(/^\uFEFF/, '').trim();
  let raw: unknown;
  try {
    raw = JSON.parse(clean);
  } catch {
    // Chat models often wrap the file in a sentence or a ``` fence. Take the outermost
    // object and try once more; the text inside strings is never rewritten.
    const from = clean.indexOf('{');
    const to = clean.lastIndexOf('}');
    try {
      if (from < 0 || to <= from) throw new Error('no object');
      raw = JSON.parse(clean.slice(from, to + 1));
    } catch {
      return { ok: false, issues: ['متن JSON معتبر نیست؛ ممکن است ناقص کپی شده باشد یا وسطش توضیح و کامنت آمده باشد.'] };
    }
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, issues: ['ریشهٔ فایل باید یک شیء JSON باشد.'] };
  }
  return validateBlockFile(raw);
}
