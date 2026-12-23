import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { NumberField, RUBRIC_KEYS, RUBRIC_LABELS, Score02, TextArea, TextField, TriState, Check } from '../../components/forms';
import { Button, Card, En, H2, Muted, Notice } from '../../components/ui';
import { db } from '../../data/db';
import { mergeReport } from '../../data/repo';
import { fa } from '../../lib/dates';
import {
  CATEGORIES,
  CATEGORY_FA,
  emptyReport,
  normalizeCategory,
  parseReport,
  reportHash,
  validateReport,
  type ReportData,
} from '../../lib/report';
import { toast } from '../../state/ui';

type Stage =
  | { kind: 'idle' }
  | {
      kind: 'preview';
      draft: ReportData;
      source: 'paste' | 'manual';
      originalHash: string | null;
      claimedDayId: string | null;
      notes: string[];
      raw: string;
    };

/** Editable form for a report. Empty numbers mean "not observed" and are stored as null. */
export function ReportForm({ value, onChange }: { value: ReportData; onChange: (v: ReportData) => void }) {
  const set = <K extends keyof ReportData>(k: K, v: ReportData[K]) => onChange({ ...value, [k]: v });
  const setCorr = (i: number, patch: Partial<ReportData['corrections'][number]>) =>
    set(
      'corrections',
      value.corrections.map((c, j) => (j === i ? { ...c, ...patch } : c)),
    );
  return (
    <div className="space-y-4">
      <TextArea label="نقطهٔ قوت (با شاهد)" value={value.strength ?? ''} onChange={(v) => set('strength', v.trim() ? v : null)} auto maxLength={800} />

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">اصلاح‌ها (حداکثر دو مورد)</legend>
        {value.corrections.map((c, i) => (
          <div key={i} className="space-y-2 rounded-xl border border-stone-200 p-3">
            <TextField label={`جملهٔ خودت (عیناً) ${fa(i + 1)}`} value={c.original} onChange={(v) => setCorr(i, { original: v })} en />
            <TextField label="کمترین اصلاح لازم" value={c.correction} onChange={(v) => setCorr(i, { correction: v })} en />
            <TextField label="دلیل کوتاه" value={c.reason} onChange={(v) => setCorr(i, { reason: v })} />
            <div className="space-y-1">
              <label className="block text-sm font-semibold" htmlFor={`cat-${i}`}>
                دسته
              </label>
              <select
                id={`cat-${i}`}
                className="min-h-11 rounded-xl border border-stone-300 bg-white px-3"
                value={normalizeCategory(c.category)}
                onChange={(e) => setCorr(i, { category: e.target.value })}
              >
                {CATEGORIES.map((k) => (
                  <option key={k} value={k}>
                    {CATEGORY_FA[k]}
                  </option>
                ))}
              </select>
            </div>
            <Button variant="ghost" onClick={() => set('corrections', value.corrections.filter((_, j) => j !== i))}>
              حذف این اصلاح
            </Button>
          </div>
        ))}
        {value.corrections.length < 2 && (
          <Button onClick={() => set('corrections', [...value.corrections, { original: '', correction: '', reason: '', category: 'other' }])}>
            افزودن اصلاح
          </Button>
        )}
      </fieldset>

      <TextArea label="تمرین پیشنهادی بعدی" value={value.nextDrill ?? ''} onChange={(v) => set('nextDrill', v.trim() ? v : null)} auto maxLength={800} rows={2} />

      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField
          label="طول شروع مستقل (ثانیه)"
          hint="فقط اگر واقعاً اندازه گرفته شده؛ وگرنه خالی بگذار."
          value={value.sampleSeconds}
          onChange={(v) => set('sampleSeconds', v)}
          min={1}
          max={7200}
        />
        <NumberField
          label="شروع دوبارهٔ جمله در نمونهٔ دودقیقه‌ای"
          hint="فقط اگر شمرده شده."
          value={value.restarts}
          onChange={(v) => set('restarts', v)}
          min={0}
          max={999}
        />
      </div>
      <Score02
        legend="پیگیری‌های پاسخ‌داده‌شده (از دو)"
        value={value.followUpsAnswered}
        onChange={(v) => set('followUpsAnswered', v)}
        labels={['هیچ', 'یکی', 'هر دو']}
      />
      <TriState legend="از یادداشت یا متن جلوی چشم استفاده شد؟" value={value.usedNotes} onChange={(v) => set('usedNotes', v)} />
      {RUBRIC_KEYS.map((k) => (
        <Score02
          key={k}
          legend={`${RUBRIC_LABELS[k].fa} (۰ تا ۲)`}
          value={value.rubric[k]}
          onChange={(v) => set('rubric', { ...value.rubric, [k]: v })}
          labels={[`۰ · ${RUBRIC_LABELS[k].levels[0]}`, `۱ · ${RUBRIC_LABELS[k].levels[1]}`, `۲ · ${RUBRIC_LABELS[k].levels[2]}`]}
        />
      ))}
    </div>
  );
}

/**
 * Paste → preview → edit → confirm → merge. The pasted text is untrusted: it is only
 * parsed as JSON and shown as plain text, never rendered as markup.
 */
export function ReportImport({ sessionId, onMerged }: { sessionId: string; onMerged?: () => void }) {
  const [text, setText] = useState('');
  const [stage, setStage] = useState<Stage>({ kind: 'idle' });
  const [issues, setIssues] = useState<string[]>([]);
  const [acceptMismatch, setAcceptMismatch] = useState(false);
  const [busy, setBusy] = useState(false);
  const saved = useLiveQuery(() => db.reports.where('sessionId').equals(sessionId).toArray(), [sessionId]);

  const check = () => {
    setIssues([]);
    setAcceptMismatch(false);
    const r = parseReport(text, sessionId);
    if (r.status === 'ok') {
      const notes: string[] = [];
      if (r.mismatch) notes.push(`شناسهٔ داخل گزارش (${r.report.dayId}) با این جلسه (${sessionId}) یکی نیست.`);
      setStage({
        kind: 'preview',
        draft: { ...r.report, dayId: sessionId },
        source: 'paste',
        originalHash: reportHash(sessionId, r.report),
        claimedDayId: r.mismatch ? r.report.dayId : null,
        notes,
        raw: text,
      });
    } else if (r.status === 'invalid') {
      setStage({
        kind: 'preview',
        draft: r.salvage,
        source: 'manual',
        originalHash: null,
        claimedDayId: null,
        notes: ['JSON پیدا شد ولی با قالب گزارش نمی‌خواند. هر چه قابل‌استفاده بود در فرم آمده؛ بقیه را خودت کامل یا خالی رها کن.', ...r.issues],
        raw: text,
      });
    } else {
      setStage({
        kind: 'preview',
        draft: r.salvage,
        source: 'manual',
        originalHash: null,
        claimedDayId: null,
        notes: ['در این متن JSON معتبری پیدا نشد. می‌توانی گزارش را دستی وارد کنی؛ فقط چیزهایی را بنویس که واقعاً دیده شده.'],
        raw: text,
      });
    }
  };

  const manual = () => {
    setIssues([]);
    setStage({ kind: 'preview', draft: emptyReport(sessionId), source: 'manual', originalHash: null, claimedDayId: null, notes: [], raw: '' });
  };

  const confirm = async () => {
    if (stage.kind !== 'preview') return;
    const cleaned: ReportData = {
      ...stage.draft,
      dayId: sessionId,
      corrections: stage.draft.corrections.filter((c) => c.original.trim() || c.correction.trim()),
    };
    const v = validateReport(cleaned);
    if (!v.ok) {
      setIssues(v.issues);
      return;
    }
    setBusy(true);
    const res = await mergeReport({
      sessionId,
      data: v.report,
      source: stage.source,
      originalHash: stage.originalHash,
      claimedDayId: stage.claimedDayId,
    });
    setBusy(false);
    if (res.status === 'merged') {
      toast('گزارش ثبت شد و اصلاح‌ها به صف یادآوری رفتند.', 'success');
      setStage({ kind: 'idle' });
      setText('');
      onMerged?.();
    } else if (res.status === 'duplicate') {
      toast('همین گزارش قبلاً برای این جلسه ثبت شده بود؛ چیزی دوباره شمرده نشد.', 'info');
      setStage({ kind: 'idle' });
      setText('');
    }
  };

  return (
    <div className="space-y-3">
      {saved && saved.length > 0 && (
        <Notice tone="good">
          {fa(saved.length)} گزارش برای این جلسه ثبت شده است
          {saved[0]?.data.strength ? (
            <>
              . نقطهٔ قوت: <span dir="auto">{saved[0].data.strength}</span>
            </>
          ) : (
            '.'
          )}
        </Notice>
      )}

      {stage.kind === 'idle' ? (
        <>
          <TextArea
            label="متن گزارش را اینجا جای‌گذاری کن"
            hint="هر چه مربی نوشته را کامل بچسبان؛ برنامه فقط بخش JSON را برمی‌دارد و قبل از ثبت به تو نشان می‌دهد."
            value={text}
            onChange={setText}
            en
            rows={5}
            maxLength={20000}
          />
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={!text.trim()} onClick={check}>
              بررسی گزارش
            </Button>
            <Button onClick={manual}>ورود دستی</Button>
          </div>
        </>
      ) : (
        <Card>
          <H2>پیش‌نمایش پیش از ثبت</H2>
          <Muted className="mb-3">هیچ چیز هنوز ذخیره نشده است. بخوان، اگر لازم است اصلاح کن، بعد تأیید کن.</Muted>
          <div className="mb-3 space-y-2">
            {stage.notes.map((n, i) => (
              <Notice key={i} tone="warn">
                <span dir="auto">{n}</span>
              </Notice>
            ))}
          </div>
          {stage.claimedDayId && (
            <Check
              checked={acceptMismatch}
              onChange={setAcceptMismatch}
              label={
                <>
                  می‌دانم که گزارش برای <En block={false}>{stage.claimedDayId}</En> نوشته شده؛ با این حال برای همین جلسه (
                  <En block={false}>{sessionId}</En>) ثبت شود.
                </>
              }
            />
          )}
          <ReportForm value={stage.draft} onChange={(draft) => setStage({ ...stage, draft })} />
          {stage.raw && (
            <details className="mt-3">
              <summary className="cursor-pointer text-sm font-semibold">متن خام جای‌گذاری‌شده (فقط نمایش)</summary>
              <pre dir="ltr" className="en mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-stone-100 p-3 text-xs">
                {stage.raw.slice(0, 6000)}
              </pre>
            </details>
          )}
          {issues.length > 0 && (
            <div className="mt-3">
              <Notice tone="error">
                این موارد باید درست شود:
                <ul className="mt-1 list-disc ps-5">
                  {issues.map((s, i) => (
                    <li key={i} dir="auto">
                      {s}
                    </li>
                  ))}
                </ul>
              </Notice>
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="primary" disabled={busy || (!!stage.claimedDayId && !acceptMismatch)} onClick={() => void confirm()}>
              تأیید و ثبت
            </Button>
            <Button
              onClick={() => {
                setStage({ kind: 'idle' });
                setIssues([]);
              }}
            >
              انصراف
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
