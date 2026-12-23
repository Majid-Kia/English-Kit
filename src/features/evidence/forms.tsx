import { useState } from 'react';
import { Check, NumberField, RUBRIC_KEYS, RUBRIC_LABELS, Score02, TextArea, TextField, TriState } from '../../components/forms';
import { Button, Muted, Notice } from '../../components/ui';
import { saveEvidence, saveTutorSession } from '../../data/repo';
import type { EvidenceRow, TutorRow } from '../../data/types';
import { newId } from '../../lib/corrections';
import { today } from '../../lib/dates';
import { EMPTY_RUBRIC } from '../../lib/report';
import { toast } from '../../state/ui';

export function emptyEvidence(week: number, kind: EvidenceRow['kind'], dayId: string | null): EvidenceRow {
  return {
    id: `${week}:${kind}`,
    week,
    kind,
    dayId,
    date: today(),
    recorded: null,
    openingSeconds: null,
    followUps: null,
    usedNotes: null,
    restarts: null,
    concreteDetail: null,
    gist: null,
    detail: null,
    rubric: { ...EMPTY_RUBRIC },
    notes: '',
  };
}

/**
 * Weekly evidence: the comparable first two-minute window plus the four separate
 * 0–2 judgments. Every field can stay "not observed"; nothing is estimated.
 */
export function EvidenceForm({
  initial,
  onSaved,
  showListening = true,
}: {
  initial: EvidenceRow;
  onSaved?: () => void;
  showListening?: boolean;
}) {
  const [v, setV] = useState<EvidenceRow>(initial);
  const set = <K extends keyof EvidenceRow>(k: K, val: EvidenceRow[K]) => setV((cur) => ({ ...cur, [k]: val }));
  const save = async () => {
    await saveEvidence({ ...v, openingSeconds: v.openingSeconds && v.openingSeconds > 0 ? v.openingSeconds : null });
    toast('شواهد این هفته ذخیره شد.', 'success');
    onSaved?.();
  };
  return (
    <div className="space-y-4">
      <TriState
        legend="این نمونه را ضبط کردی؟"
        hint="ضبط اختیاری است و هیچ صدایی در این برنامه ذخیره نمی‌شود. «نه» هم کاملاً قابل‌قبول است."
        value={v.recorded}
        onChange={(x) => set('recorded', x)}
        no="نه، نمی‌خواهم"
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField
          label="شروع مستقل چند ثانیه طول کشید؟"
          hint="فقط اگر با ساعت یا ضبط دیده‌ای؛ از روی متن حدس نزن."
          value={v.openingSeconds}
          onChange={(x) => set('openingSeconds', x)}
          min={1}
          max={7200}
        />
        <NumberField
          label="شروع دوبارهٔ جمله در دو دقیقهٔ اول"
          hint="فقط اگر شمرده شده."
          value={v.restarts}
          onChange={(x) => set('restarts', x === null ? null : Math.max(0, Math.round(x)))}
          min={0}
          max={999}
        />
      </div>
      <Score02 legend="پیگیری‌های پاسخ‌داده‌شده (از دو)" value={v.followUps} onChange={(x) => set('followUps', x)} labels={['هیچ', 'یکی', 'هر دو']} />
      <TriState legend="یادداشت یا متن جلوی چشم بود؟" value={v.usedNotes} onChange={(x) => set('usedNotes', x)} />
      <TriState legend="دست‌کم یک جزئیات مشخص گفتی؟" value={v.concreteDetail} onChange={(x) => set('concreteDetail', x)} />
      {showListening && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Score02 legend="شنیدار: ایدهٔ کلی" value={v.gist} onChange={(x) => set('gist', x)} labels={['نگرفتم', 'تا حدی', 'کامل']} />
          <Score02 legend="شنیدار: جزئیات" value={v.detail} onChange={(x) => set('detail', x)} labels={['نگرفتم', 'تا حدی', 'کامل']} />
        </div>
      )}
      <fieldset className="space-y-3 rounded-xl border border-stone-200 p-3">
        <legend className="px-1 text-sm font-bold">چهار قضاوت جدا (۰ تا ۲)</legend>
        <Muted>هر کدام جداگانه. اگر فرصتی برایش پیش نیامد «ثبت نشد» بماند. سطح کلی نمی‌دهیم؛ فقط شاهد.</Muted>
        {RUBRIC_KEYS.map((k) => (
          <Score02
            key={k}
            legend={RUBRIC_LABELS[k].fa}
            value={v.rubric[k]}
            onChange={(x) => set('rubric', { ...v.rubric, [k]: x })}
            labels={[`۰ · ${RUBRIC_LABELS[k].levels[0]}`, `۱ · ${RUBRIC_LABELS[k].levels[1]}`, `۲ · ${RUBRIC_LABELS[k].levels[2]}`]}
          />
        ))}
      </fieldset>
      <TextArea label="یادداشت نمونهٔ دودقیقه‌ای" hint="مثلاً موضوع، و یک جمله که خوب گفتی." value={v.notes} onChange={(x) => set('notes', x)} auto rows={2} />
      <Button variant="primary" onClick={() => void save()}>
        ذخیرهٔ شواهد
      </Button>
    </div>
  );
}

type TutorCorrection = TutorRow['corrections'][number];

/** Notes from a human tutor session: one strength, two minimal corrections, a changed situation. */
export function TutorForm({
  dayId,
  fullHour,
  onSaved,
}: {
  dayId: string | null;
  fullHour: boolean;
  onSaved?: () => void;
}) {
  const [minutes, setMinutes] = useState<number | null>(fullHour ? 60 : 30);
  const [unseen, setUnseen] = useState<boolean | null>(null);
  const [probed, setProbed] = useState<boolean | null>(null);
  const [changed, setChanged] = useState('');
  const [strength, setStrength] = useState('');
  const [corrections, setCorrections] = useState<TutorCorrection[]>([{ original: '', correction: '', reason: '' }]);
  const [notes, setNotes] = useState('');
  const [hour, setHour] = useState(fullHour);
  const [error, setError] = useState('');

  const setCorr = (i: number, patch: Partial<TutorCorrection>) =>
    setCorrections((cur) => cur.map((c, j) => (j === i ? { ...c, ...patch } : c)));

  const save = async () => {
    const kept = corrections.filter((c) => c.correction.trim());
    if (corrections.some((c) => c.original.trim() && !c.correction.trim())) {
      setError('برای هر جمله‌ای که نوشته‌ای، شکل اصلاح‌شده را هم بنویس یا آن ردیف را خالی کن.');
      return;
    }
    setError('');
    await saveTutorSession({
      id: newId('t'),
      date: today(),
      dayId,
      minutes,
      fullHour: hour,
      unseenQuestions: unseen,
      probedDecision: probed,
      changedSituation: changed.trim(),
      strength: strength.trim(),
      corrections: kept,
      notes: notes.trim(),
    });
    toast('جلسهٔ معلم ثبت شد.', 'success');
    onSaved?.();
  };

  return (
    <div className="space-y-4">
      <NumberField label="مدت واقعی جلسه (دقیقه)" value={minutes} onChange={setMinutes} min={0} max={600} />
      {dayId === null && <Check checked={hour} onChange={setHour} label="معلم کل یک ساعت را پر کرد (یک بار شمرده می‌شود)" />}
      <TriState legend="سؤال‌ها را از قبل ندیده بودی؟" value={unseen} onChange={setUnseen} />
      <TriState legend="معلم دربارهٔ یک تصمیم و نتیجه‌اش بیشتر پرسید؟" value={probed} onChange={setProbed} />
      <TextArea label="موقعیتِ تغییرکرده‌ای که امتحان شد" value={changed} onChange={setChanged} auto rows={2} maxLength={600} />
      <TextArea label="یک نقطهٔ قوت" value={strength} onChange={setStrength} auto rows={2} maxLength={800} />
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">تا دو اصلاح حداقلی</legend>
        {corrections.map((c, i) => (
          <div key={i} className="space-y-2 rounded-xl border border-stone-200 p-3">
            <TextField label="جملهٔ خودت" value={c.original} onChange={(x) => setCorr(i, { original: x })} en />
            <TextField label="اصلاح" value={c.correction} onChange={(x) => setCorr(i, { correction: x })} en />
            <TextField label="دلیل کوتاه" value={c.reason} onChange={(x) => setCorr(i, { reason: x })} />
          </div>
        ))}
        {corrections.length < 2 && (
          <Button onClick={() => setCorrections((cur) => [...cur, { original: '', correction: '', reason: '' }])}>اصلاح دوم</Button>
        )}
      </fieldset>
      <TextArea label="یادداشت" value={notes} onChange={setNotes} auto rows={2} />
      {error && <Notice tone="error">{error}</Notice>}
      <Button variant="primary" onClick={() => void save()}>
        ثبت جلسهٔ معلم
      </Button>
    </div>
  );
}
