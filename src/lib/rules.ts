import { ROUTE } from '../content/route';
import { weeksOfBlock } from '../content/schema';
import type { DayRow, EvidenceRow, ProgressRow, ReportRow } from '../data/types';
import type { ISODate } from './dates';
import { plannedMinutes, realMinutes } from './lesson';
import { normalizeCategory, type Category, type Score } from './report';

/** Outcome of the two-week decision rules for one target. */
export type Decision = 'focus' | 'extend' | 'hold' | 'no-evidence';

export const DECISION_EN: Record<Decision, string> = {
  focus: 'spend the next three drill blocks on it in different settings',
  extend: 'target met twice without help: add a constraint or a new audience',
  hold: 'retain difficulty and change context',
  'no-evidence': 'no evidence: preserve the current difficulty',
};

export const DECISION_FA: Record<Decision, string> = {
  focus: 'سه بلوک تمرین بعدی روی همین مورد، در موقعیت‌های متفاوت',
  extend: 'دو نمونهٔ مستقل بدون کمک به هدف رسید: یک محدودیت یا مخاطب تازه اضافه شود',
  hold: 'سختی ثابت بماند و موقعیت عوض شود',
  'no-evidence': 'شاهدی ثبت نشده: سختی فعلی حفظ شود',
};

/**
 * Rules from the teaching contract, applied to independent samples of one 0–2 judgment.
 * Two samples at 2 → extend; two samples at 0 → focus; any other evidence → hold.
 */
export function decideFromSamples(samples: readonly Score[]): Decision {
  const seen = samples.filter((s): s is 0 | 1 | 2 => s !== null);
  if (seen.length === 0) return 'no-evidence';
  if (seen.length >= 2 && seen.every((s) => s === 2)) return 'extend';
  if (seen.length >= 2 && seen.every((s) => s === 0)) return 'focus';
  return 'hold';
}

/** In how many independent sessions each correction category was flagged. */
export function categorySessions(reports: readonly ReportRow[]): Map<Category, number> {
  const out = new Map<Category, number>();
  for (const r of reports) {
    const cats = new Set(r.data.corrections.map((c) => normalizeCategory(c.category)));
    for (const c of cats) out.set(c, (out.get(c) ?? 0) + 1);
  }
  return out;
}

export interface SummaryInput {
  block: number;
  on: ISODate;
  days: readonly DayRow[];
  progress: readonly ProgressRow[];
  evidence: readonly EvidenceRow[];
  reports: readonly ReportRow[];
  tutorSessions: number;
  /** Include verbatim snippets (off by default: the summary is meant to leave the device). */
  includeSnippets?: boolean;
}

export interface SummaryResult {
  text: string;
  priorities: string[];
  sessionsDone: number;
  lowAttendance: boolean;
  decisions: { label: string; decision: Decision }[];
}

const RUBRIC_KEYS = ['completion', 'structure', 'grammar', 'interaction'] as const;

function show(v: number | boolean | null, unit = ''): string {
  if (v === null) return 'not observed';
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  return `${v}${unit}`;
}

function mean(xs: number[]): string {
  return (xs.reduce((s, n) => s + n, 0) / xs.length).toFixed(1);
}

/**
 * Compact two-week summary built from observed values only. Nothing here is a
 * measurement the app did not actually receive; missing values are named as such.
 */
export function buildSummary(input: SummaryInput): SummaryResult {
  const [wa, wb] = weeksOfBlock(input.block);
  const dayIds = new Set(input.days.map((d) => d.id));
  const dayById = new Map(input.days.map((d) => [d.id, d]));
  const prog = input.progress.filter((p) => dayIds.has(p.dayId));
  const done = prog.filter((p) => p.completedOn);
  const byMode = { full: 0, short: 0, tutor: 0 };
  let real = 0;
  let planned = 0;
  for (const p of done) {
    byMode[p.mode]++;
    real += realMinutes(p);
    planned += plannedMinutes(dayById.get(p.dayId)?.dayNum ?? 1, p.mode, p.tutorFullHour);
  }
  const lowAttendance = done.length < 4;
  const lines: string[] = [];
  lines.push(`Two-week summary — block ${input.block} (weeks ${wa}–${wb}), prepared ${input.on}.`);
  lines.push(
    `Route goals: week ${wa} “${ROUTE[wa - 1]!.titleEn}”, week ${wb} “${ROUTE[wb - 1]!.titleEn}”.`,
  );
  lines.push(
    `Sessions completed: ${done.length} of ${input.days.length} (full ${byMode.full}, short ${byMode.short}, tutor ${byMode.tutor}). Real minutes ${real}; planned minutes for those sessions ${planned}. Tutor sessions logged: ${input.tutorSessions}.`,
  );

  const ev = input.evidence.filter((e) => e.week === wa || e.week === wb);
  const day6 = [wa, wb].map((w) => ev.find((e) => e.week === w && e.kind === 'day6') ?? null);
  lines.push('Day-six speaking samples (matched tasks only; null = not observed):');
  [wa, wb].forEach((w, i) => {
    const e = day6[i];
    if (!e) {
      lines.push(`- Week ${w}: no sample recorded.`);
      return;
    }
    lines.push(
      `- Week ${w}: independent opening ${show(e.openingSeconds, ' s')}; follow-ups answered ${show(e.followUps, '/2')}; visible notes used ${show(e.usedNotes)}; restarts in the two-minute sample ${show(e.restarts)}; concrete detail ${show(e.concreteDetail)}; listening gist ${show(e.gist)} and detail ${show(e.detail)} (0–2); rubric completion ${show(e.rubric.completion)}, structure ${show(e.rubric.structure)}, target grammar ${show(e.rubric.grammar)}, interaction ${show(e.rubric.interaction)}.`,
    );
  });
  for (const e of ev.filter((x) => x.kind === 'familiar')) {
    lines.push(
      `Familiar-topic sample, week ${e.week}: opening ${show(e.openingSeconds, ' s')}; follow-ups ${show(e.followUps, '/2')}; rubric completion ${show(e.rubric.completion)}, structure ${show(e.rubric.structure)}, target grammar ${show(e.rubric.grammar)}, interaction ${show(e.rubric.interaction)}.`,
    );
  }

  const gist = prog.map((p) => p.listening.gist).filter((v): v is 0 | 1 | 2 => v !== null);
  const detail = prog.map((p) => p.listening.detail).filter((v): v is 0 | 1 | 2 => v !== null);
  lines.push(
    gist.length || detail.length
      ? `Daily listening self-scores (0–2): gist observed on ${gist.length} days${gist.length ? `, mean ${mean(gist)}` : ''}; detail observed on ${detail.length} days${detail.length ? `, mean ${mean(detail)}` : ''}.`
      : 'Daily listening self-scores: not observed.',
  );

  const reports = input.reports.filter((r) => dayIds.has(r.sessionId));
  const cats = [...categorySessions(reports).entries()].sort((a, b) => b[1] - a[1]);
  if (cats.length === 0) {
    lines.push(`Corrections from session reports: none recorded (${reports.length} reports). Do not infer errors from this.`);
  } else {
    lines.push(`Corrections from ${reports.length} session reports (frequency = sessions in which the category was flagged):`);
    for (const [cat, n] of cats) {
      let line = `- ${cat}: ${n} session${n === 1 ? '' : 's'}`;
      if (input.includeSnippets) {
        const ex = reports.flatMap((r) => r.data.corrections).find((c) => normalizeCategory(c.category) === cat);
        if (ex) line += ` — e.g. “${ex.original}” → “${ex.correction}”`;
      }
      lines.push(line);
    }
  }

  const decisions: { label: string; decision: Decision }[] = [];
  for (const k of RUBRIC_KEYS) {
    decisions.push({ label: `rubric ${k}`, decision: decideFromSamples(day6.map((e) => (e ? e.rubric[k] : null))) });
  }
  const recurring = cats.filter(([, n]) => n >= 2);
  const priorities: string[] = [];
  for (const [cat, n] of recurring) {
    if (priorities.length < 2) {
      priorities.push(`${cat} — flagged in ${n} independent sessions; if it blocks meaning, ${DECISION_EN.focus}`);
    }
  }
  for (const d of decisions) {
    if (priorities.length < 2 && d.decision === 'focus') priorities.push(`${d.label} — ${DECISION_EN.focus}`);
  }
  for (const d of decisions) {
    if (priorities.length < 2 && d.decision === 'extend') priorities.push(`${d.label} — ${DECISION_EN.extend}`);
  }

  lines.push('Decision rules applied to the two day-six samples:');
  for (const d of decisions) lines.push(`- ${d.label}: ${DECISION_EN[d.decision]}.`);
  lines.push(
    priorities.length
      ? `Priorities for the next block (at most two):\n${priorities.map((p, i) => `${i + 1}. ${p}`).join('\n')}`
      : 'Priorities for the next block: none indicated by the evidence; retain difficulty and change context.',
  );
  if (lowAttendance) {
    lines.push('Fewer than four sessions were completed: retain the missed core skill and shorten optional tasks. This is not a failure.');
  }
  return { text: lines.join('\n'), priorities, sessionsDone: done.length, lowAttendance, decisions };
}
