import Ajv from 'ajv';
import { describe, expect, it } from 'vitest';
import starter from '../starter.json';
import schema from '../schema/block.schema.json';
import { loadStarterBlock, starterEnrichmentIds } from '../src/content/starter';
import { expectedIds, parseBlockText, parseDayId, validateBlockFile } from '../src/content/schema';
import { ROUTE } from '../src/content/route';

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

describe('starter content', () => {
  it('is a valid block 1 with twelve ordered days', () => {
    const r = validateBlockFile(starter);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.days.map((d) => d.id)).toEqual(expectedIds(1));
  });

  it('keeps the supplied source untouched and adds all 12 enrichments', () => {
    const block = loadStarterBlock();
    expect(starterEnrichmentIds().sort()).toEqual(expectedIds(1));
    block.days.forEach((d, i) => {
      const src = starter.days[i]!;
      expect(d.voice).toBe(src.voice);
      expect(d.listening).toEqual(src.listening);
      expect(d.cuesFa).toEqual(src.cuesFa);
      expect(d.enrichment?.possibleAnswersEn).toHaveLength(3);
      expect(d.enrichment?.exampleEn.length).toBeGreaterThan(10);
      expect(d.enrichment?.transferCueFa).toMatch(/[\u0600-\u06FF]/);
    });
  });

  it('passes the JSON Schema, with and without enrichment', () => {
    const validate = new Ajv({ allErrors: true }).compile(schema);
    expect(validate(starter)).toBe(true);
    expect(validate(loadStarterBlock())).toBe(true);
  });

  it('exposes twelve weekly goals', () => {
    expect(ROUTE).toHaveLength(12);
    expect(ROUTE.map((g) => g.week)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });
});

describe('block validation for future imports', () => {
  const asBlock2 = () => {
    const b = clone(loadStarterBlock());
    b.block = 2;
    b.days.forEach((d, i) => (d.id = expectedIds(2)[i]!));
    return b;
  };

  it('accepts a well-formed block 2', () => {
    expect(validateBlockFile(asBlock2()).ok).toBe(true);
  });

  it('rejects a wrong schema version', () => {
    const b = { ...asBlock2(), schemaVersion: 2 };
    expect(validateBlockFile(b).ok).toBe(false);
  });

  it('rejects eleven days', () => {
    const b = asBlock2();
    b.days.pop();
    expect(validateBlockFile(b).ok).toBe(false);
  });

  it('rejects duplicate IDs', () => {
    const b = asBlock2();
    b.days[1]!.id = b.days[0]!.id;
    const r = validateBlockFile(b);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues.join(' ')).toContain('تکراری');
  });

  it('rejects IDs that belong to another block', () => {
    const b = asBlock2();
    b.block = 3;
    expect(validateBlockFile(b).ok).toBe(false);
  });

  it('rejects a missing required field and wrong counts', () => {
    const b = asBlock2() as unknown as { days: Record<string, unknown>[] };
    delete b.days[0]!.listening;
    expect(validateBlockFile(b).ok).toBe(false);
    const c = asBlock2();
    c.days[0]!.cuesFa = ['فقط یکی'];
    expect(validateBlockFile(c).ok).toBe(false);
    const e = asBlock2();
    e.days[0]!.enrichment!.possibleAnswersEn = ['one', 'two'];
    expect(validateBlockFile(e).ok).toBe(false);
  });

  it('checks the language of fields', () => {
    const b = asBlock2();
    b.days[0]!.titleFa = 'English only title';
    expect(validateBlockFile(b).ok).toBe(false);
    const c = asBlock2();
    c.days[0]!.chunks = ['سلام', 'ok then'];
    expect(validateBlockFile(c).ok).toBe(false);
  });

  it('rejects malformed text, fences and non-objects without throwing', () => {
    expect(parseBlockText('{"schemaVersion":1,').ok).toBe(false);
    expect(parseBlockText('```json\n{}\n```').ok).toBe(false);
    expect(parseBlockText('[1,2]').ok).toBe(false);
    expect(parseBlockText(JSON.stringify(asBlock2())).ok).toBe(true);
  });

  it('accepts a valid block wrapped in a sentence or a code fence, unchanged', () => {
    const file = asBlock2();
    file.days[0]!.topic = 'Ask about “a normal day” and Majid’s {real} plans.';
    const wrapped = `Here is the file:\n\`\`\`json\n${JSON.stringify(file, null, 1)}\n\`\`\`\nDone.`;
    const r = parseBlockText(wrapped);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.days[0]!.topic).toBe(file.days[0]!.topic);
    expect(parseBlockText(wrapped.slice(0, 4000)).ok).toBe(false);
  });

  it('parses day IDs into week, day and block', () => {
    expect(parseDayId('w04d06')).toEqual({ week: 4, dayNum: 6, block: 2, order: 24 });
    expect(parseDayId('w13d01')).toBeNull();
    expect(parseDayId('w01d07')).toBeNull();
  });
});
