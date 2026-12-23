import { describe, expect, it } from 'vitest';
import { canonical, extractJsonObject, normalizeCategory, parseReport, reportHash, reportShapeFor, validateReport } from '../src/lib/report';

const good = {
  schemaVersion: 1,
  dayId: 'w01d01',
  strength: 'Finished three sentences about the morning without restarting.',
  corrections: [
    { original: 'my friend start his day', correction: 'my friend starts his day', reason: 'third-person -s', category: 'third person' },
  ],
  nextDrill: 'Describe a colleague’s morning.',
  sampleSeconds: 58,
  restarts: null,
  followUpsAnswered: 2,
  usedNotes: false,
  rubric: { completion: 2, structure: 1, grammar: 1, interaction: null },
};

describe('report parsing', () => {
  it('accepts the exact shape that the prompt supplies', () => {
    const r = parseReport(reportShapeFor('w01d06'), 'w01d06');
    expect(r.status).toBe('ok');
  });

  it('finds the JSON inside prose and a code fence', () => {
    const text = `Here is your report {great work}.\n\n\`\`\`json\n${JSON.stringify(good, null, 2)}\n\`\`\`\nKeep going!`;
    const r = parseReport(text, 'w01d01');
    expect(r.status).toBe('ok');
    if (r.status === 'ok') {
      expect(r.mismatch).toBe(false);
      expect(r.report.corrections[0]!.correction).toBe('my friend starts his day');
    }
  });

  it('tolerates curly quotes from a voice transcript', () => {
    const text = JSON.stringify(good).replace(/"/g, (_m, i: number) => (i % 2 ? '\u201D' : '\u201C'));
    expect(extractJsonObject(text)).not.toBeNull();
  });

  it('flags a mismatched day ID instead of rejecting it', () => {
    const r = parseReport(JSON.stringify(good), 'w01d02');
    expect(r.status).toBe('ok');
    if (r.status === 'ok') expect(r.mismatch).toBe(true);
  });

  it('rejects invalid values and offers salvaged fields for manual entry', () => {
    const cases: Record<string, unknown>[] = [
      { ...good, sampleSeconds: -5 },
      { ...good, sampleSeconds: 0 },
      { ...good, restarts: 1.5 },
      { ...good, restarts: -1 },
      { ...good, followUpsAnswered: 3 },
      { ...good, rubric: { ...good.rubric, grammar: 3 } },
      { ...good, schemaVersion: 2 },
      { ...good, corrections: [good.corrections[0], good.corrections[0], good.corrections[0]] },
      { ...good, corrections: [{ original: 'x', correction: 5 }] },
      { ...good, dayId: 'w99d01' },
    ];
    for (const c of cases) {
      const r = parseReport(JSON.stringify(c), 'w01d01');
      expect(r.status).toBe('invalid');
      if (r.status === 'invalid') {
        expect(r.issues.length).toBeGreaterThan(0);
        expect(r.salvage.dayId).toBe('w01d01');
        expect(r.salvage.corrections.length).toBeLessThanOrEqual(2);
        expect(validateReport(r.salvage).ok).toBe(true);
      }
    }
  });

  it('reports plain text and broken JSON as no-json', () => {
    expect(parseReport('You did well today, no JSON here.', 'w01d01').status).toBe('no-json');
    expect(parseReport('{"schemaVersion":1,"dayId":"w01d01"', 'w01d01').status).toBe('no-json');
  });

  it('keeps markup inert: HTML in a report stays a plain string', () => {
    const evil = { ...good, strength: '<img src=x onerror=alert(1)><script>alert(2)</script>' };
    const r = parseReport(JSON.stringify(evil), 'w01d01');
    expect(r.status).toBe('ok');
    if (r.status === 'ok') expect(r.report.strength).toBe(evil.strength);
  });

  it('hashes by session and contents, independent of key order', () => {
    const v = validateReport(good);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    const { rubric, ...rest } = good;
    const reordered = JSON.parse(JSON.stringify({ rubric, ...rest })) as typeof good;
    const v2 = validateReport(reordered);
    if (!v2.ok) throw new Error('unexpected');
    expect(canonical(v.report)).toBe(canonical(v2.report));
    expect(reportHash('w01d01', v.report)).toBe(reportHash('w01d01', v2.report));
    expect(reportHash('w01d02', v.report)).not.toBe(reportHash('w01d01', v.report));
    expect(reportHash('w01d01', { ...v.report, strength: 'different' })).not.toBe(reportHash('w01d01', v.report));
  });

  it('maps free-text categories to the fixed set', () => {
    expect(normalizeCategory('Third person -s')).toBe('third-person');
    expect(normalizeCategory('past tense')).toBe('past-tense');
    expect(normalizeCategory('Prepositions')).toBe('preposition');
    expect(normalizeCategory('be verb')).toBe('be-verb');
    expect(normalizeCategory('restarted sentence')).toBe('sentence-completion');
    expect(normalizeCategory('???')).toBe('other');
  });
});
