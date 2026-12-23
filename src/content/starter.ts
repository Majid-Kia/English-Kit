import { z } from 'zod';
import starterRaw from '../../starter.json';
import enrichmentsRaw from './enrichments.block1.json';
import { EnrichmentSchema, validateBlockFile, type BlockFile } from './schema';

const EnrichmentFileSchema = z.object({
  schemaVersion: z.literal(1),
  block: z.literal(1),
  enrichments: z.record(z.string(), EnrichmentSchema),
});

/**
 * The supplied starter block stays untouched on disk; the app-owned enrichments
 * are merged on top at load time and the result is validated like any import.
 */
export function loadStarterBlock(): BlockFile {
  const base = validateBlockFile(starterRaw);
  if (!base.ok) throw new Error(`starter.json is invalid: ${base.issues.join(' | ')}`);
  const extra = EnrichmentFileSchema.parse(enrichmentsRaw);
  const merged = {
    ...base.value,
    days: base.value.days.map((d) => {
      const e = extra.enrichments[d.id];
      return e && !d.enrichment ? { ...d, enrichment: e } : d;
    }),
  };
  const checked = validateBlockFile(merged);
  if (!checked.ok) throw new Error(`starter enrichment is invalid: ${checked.issues.join(' | ')}`);
  return checked.value;
}

export function starterEnrichmentIds(): string[] {
  return Object.keys(EnrichmentFileSchema.parse(enrichmentsRaw).enrichments);
}

/** Re-apply the app-owned block-1 enrichments to a base file that arrives without them. */
export function withAppEnrichment(file: BlockFile): BlockFile {
  if (file.block !== 1) return file;
  const extra = EnrichmentFileSchema.parse(enrichmentsRaw);
  return {
    ...file,
    days: file.days.map((d) => {
      const e = extra.enrichments[d.id];
      return e && !d.enrichment ? { ...d, enrichment: e } : d;
    }),
  };
}
