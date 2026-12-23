import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { Check, TextField, TriState } from '../../components/forms';
import { categoryLabel } from '../../components/RecallCard';
import { Button, Card, CopyBox, En, H2, Muted, Notice } from '../../components/ui';
import { db } from '../../data/db';
import { useCorrections } from '../../data/hooks';
import { addCorrection, markStep, setReflection, updateCorrection } from '../../data/repo';
import type { CorrectionRow } from '../../data/types';
import { pickTargets, toPromptTarget } from '../../lib/corrections';
import { addDays, fa, formatFa, today } from '../../lib/dates';
import { formatClock, hasStep, VOICE_STAGES } from '../../lib/lesson';
import { buildTutorBrief, buildVoicePrompt } from '../../lib/prompts';
import { CATEGORIES, CATEGORY_FA } from '../../lib/report';
import { EvidenceForm, emptyEvidence, TutorForm } from '../evidence/forms';
import { ReportImport } from '../report/ReportImport';
import type { BlockProps } from './shared';

/** The five stages of the 30-minute conversation with the cue to say at each boundary. */
export function StageTracker({ elapsed, timed }: { elapsed: number; timed: boolean }) {
  let acc = 0;
  const bounds = VOICE_STAGES.map((s) => (acc += s.minutes * 60));
  const current = timed ? bounds.findIndex((b) => elapsed < b) : -1;
  return (
    <ol className="space-y-1">
      {VOICE_STAGES.map((s, i) => {
        const isNow = timed && (current === i || (current === -1 && i === VOICE_STAGES.length - 1));
        return (
          <li key={s.fa} className={`rounded-xl px-3 py-2 ${isNow ? 'bg-brand-soft ring-1 ring-teal-300' : ''}`} aria-current={isNow ? 'step' : undefined}>
            <div className="flex items-baseline justify-between gap-2">
              <span className={isNow ? 'font-bold' : ''}>
                {fa(i + 1)}. {s.fa}
              </span>
              <span className="text-sm text-stone-600">
                {fa(s.minutes)} دقیقه · تا {formatClock(bounds[i]!)}
              </span>
            </div>
            {isNow && (
              <p className="mt-1 text-sm">
                {i < VOICE_STAGES.length - 1 ? 'وقتی زمان این مرحله تمام شد بگو: ' : 'برای گرفتن گزارش بگو: '}
                <En block={false} className="font-semibold">
                  “{s.cueEn}”
                </En>
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function TargetPicker({
  rows,
  selected,
  onChange,
}: {
  rows: CorrectionRow[];
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const active = rows.filter((r) => r.kind === 'correction' && r.status === 'active');
  if (active.length === 0) return null;
  const sorted = [...active].sort((a, b) => b.occurrences - a.occurrences).slice(0, 6);
  return (
    <fieldset className="space-y-1">
      <legend className="text-sm font-semibold">هدف‌های تکرارشونده در پرامپت (حداکثر دو مورد)</legend>
      <Muted>فقط از اصلاح‌هایی که خودت تأیید کرده‌ای. مربی با آن‌ها مثل نمونه رفتار می‌کند، نه خطای امروز.</Muted>
      {sorted.map((r) => {
        const on = selected.includes(r.id);
        return (
          <Check
            key={r.id}
            checked={on}
            onChange={(v) => onChange(v ? [...selected, r.id].slice(-2) : selected.filter((x) => x !== r.id))}
            label={
              <>
                <En block={false}>
                  {r.original} → {r.correction}
                </En>{' '}
                <span className="text-stone-600">
                  ({categoryLabel(r.category)}، {fa(r.occurrences)} جلسه)
                </span>
              </>
            }
          />
        );
      })}
    </fieldset>
  );
}

/* ───────────── 5. Conversation with ChatGPT Voice or Claude (30 min) ───────────── */

export function ConversationBlock({ day, progress, settings, elapsed, onDone }: BlockProps) {
  const corrections = useCorrections();
  const assessment = day.dayNum === 6;
  const [picked, setPicked] = useState<string[] | null>(null);
  const [peek, setPeek] = useState(false);

  useEffect(() => {
    if (picked === null && corrections) setPicked(pickTargets(corrections).map((r) => r.id));
  }, [corrections, picked]);

  const targets = (corrections ?? []).filter((r) => picked?.includes(r.id)).map(toPromptTarget);
  const prompt = buildVoicePrompt(day, targets);
  const copied = hasStep(progress, 'conversation.copied');
  const timed = settings.showTimer && !!progress.timer;

  return (
    <div className="space-y-4">
      {assessment && (
        <Notice tone="warn">
          <strong>روز سنجش:</strong> اول، بدون هیچ راهنما و بدون دیدن عبارت‌ها، صحبت کن. نکته، تمرین و شنیدار بعد از این بخش باز
          می‌شوند. دو دقیقهٔ اول و دو سؤال پیگیری را بدون کمک نگه دار.
        </Notice>
      )}

      <Card>
        <H2>۱. پرامپت جلسه را بردار</H2>
        <Muted>
          یک متن واحد است: درس امروز، موقعیتِ بعدی (که نباید از قبل ببینی)، هدف‌های تکرارشونده و قالب گزارش. متن را نخوان؛ فقط
          کپی کن.
        </Muted>
        {corrections && picked && (
          <div className="mt-3">
            <TargetPicker rows={corrections} selected={picked} onChange={setPicked} />
          </div>
        )}
        <div className="mt-3">
          <CopyBox text={prompt} label="کپی پرامپت جلسه" concealed big onCopied={() => void markStep(day.id, 'conversation.copied')} />
        </div>
        {copied && <Muted className="mt-2">پرامپت یک بار کپی شده است؛ اگر لازم شد دوباره کپی کن.</Muted>}
      </Card>

      <Card>
        <H2>۲. گفتگو را شروع کن</H2>
        <ol className="list-decimal space-y-1 ps-5">
          <li>
            ChatGPT (حالت Voice) یا Claude را خودت باز کن و پرامپت را به‌صورت متن بفرست:{' '}
            <a className="font-semibold text-brand-dark underline" href="https://chatgpt.com/" target="_blank" rel="noreferrer noopener">
              chatgpt.com
            </a>{' '}
            یا{' '}
            <a className="font-semibold text-brand-dark underline" href="https://claude.ai/" target="_blank" rel="noreferrer noopener">
              claude.ai
            </a>
          </li>
          <li>گفتگوی صوتی را شروع کن. مربی هر بار فقط یک سؤال می‌پرسد؛ برای فکر کردن عجله نکن.</li>
          <li>مربی ساعت ندارد. با جدول زیر، سرِ هر مرحله جملهٔ زمان‌بندی را بگو.</li>
          <li>
            در پایان بگو <En block={false} className="font-semibold">“report”</En> و متن گزارش را همین‌جا جای‌گذاری کن.
          </li>
        </ol>
        <div className="mt-3">
          <StageTracker elapsed={elapsed} timed={timed} />
        </div>
        {!timed && <Muted className="mt-2">تایمر خاموش یا متوقف است؛ مرحله‌ها را با ساعت خودت جلو ببر.</Muted>}
        {!assessment && (
          <div className="mt-3">
            <Button variant="ghost" aria-expanded={peek} onClick={() => setPeek(!peek)}>
              {peek ? 'پنهان‌کردن عبارت‌ها' : 'نگاه کوتاه به عبارت‌های امروز'}
            </Button>
            {peek && (
              <>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {day.chunks.map((c) => (
                    <li key={c} className="rounded-lg bg-stone-100 px-3 py-1">
                      <En block={false}>{c}</En>
                    </li>
                  ))}
                </ul>
                <Muted className="mt-1">اگر موقع حرف زدن به این‌ها نگاه کردی، در گزارش «یادداشت جلوی چشم بود» را «بله» بزن.</Muted>
              </>
            )}
          </div>
        )}
      </Card>

      <Card>
        <H2>۳. گزارش را وارد کن</H2>
        <ReportImport sessionId={day.id} />
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" big onClick={onDone}>
          گفتگو تمام شد
        </Button>
        <Muted>اگر گزارشی نداری هم می‌توانی ادامه بدهی؛ چیزی از خودمان حدس نمی‌زنیم.</Muted>
      </div>
    </div>
  );
}

/* ───────────── 5b. Tutor session instead of the Voice conversation ───────────── */

export function TutorBlock({ day, progress, onDone }: BlockProps) {
  const sessions = useLiveQuery(() => db.tutorSessions.filter((t) => t.dayId === day.id).toArray(), [day.id]);
  const saved = (sessions?.length ?? 0) > 0;
  const assessment = day.dayNum === 6;
  return (
    <div className="space-y-4">
      {assessment && (
        <Notice tone="warn">
          <strong>روز سنجش:</strong> از معلم بخواه دو دقیقهٔ اول و دو سؤال پیگیری را بدون هیچ کمکی بگذراند و بعد بازخورد بدهد.
        </Notice>
      )}
      <Card>
        <H2>راهنمای کوتاه برای معلم</H2>
        <Muted>
          این متن انگلیسی را برای معلمت بفرست یا نشانش بده. شامل موقعیتِ بعدی است که خودت نباید از قبل ببینی، برای همین تار نمایش
          داده می‌شود.
        </Muted>
        <div className="mt-3">
          <CopyBox text={buildTutorBrief(day, assessment)} label="کپی راهنمای معلم" concealed />
        </div>
        <ul className="mt-3 list-disc space-y-1 ps-5 text-sm">
          <li>سؤال‌ها را معلم انتخاب کند و از قبل به تو نگوید.</li>
          <li>مکث‌هایت را تحمل کند و جمله را به‌جای تو تمام نکند.</li>
          <li>دربارهٔ یک تصمیم و نتیجه‌اش بیشتر بپرسد.</li>
          <li>یک نقطهٔ قوت و دو اصلاح حداقلی بدهد، بعد یک موقعیتِ تغییرکرده را امتحان کند.</li>
        </ul>
      </Card>
      <Card>
        <H2>بعد از جلسه</H2>
        {saved ? (
          <Notice tone="good">یادداشت جلسهٔ معلم برای این روز ثبت شده است.</Notice>
        ) : (
          <TutorForm dayId={day.id} fullHour={progress.tutorFullHour} onSaved={onDone} />
        )}
      </Card>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant={saved ? 'primary' : 'secondary'} big={saved} onClick={onDone}>
          {saved ? 'ادامه' : 'بدون یادداشت ادامه می‌دهم'}
        </Button>
      </div>
    </div>
  );
}

/* ───────────── 6. Wrap-up (5 min) ───────────── */

function ExampleInput({ row }: { row: CorrectionRow }) {
  const [v, setV] = useState(row.example);
  return (
    <div className="space-y-2 rounded-xl border border-stone-200 p-3">
      <En>
        <span className="text-stone-500 line-through decoration-stone-400">{row.original}</span>
        {row.original ? ' → ' : ''}
        <span className="font-semibold">{row.correction}</span>
      </En>
      {row.reason && (
        <p dir="auto" className="text-sm text-stone-600">
          {row.reason}
        </p>
      )}
      <div onBlur={() => v.trim() !== row.example && void updateCorrection(row.id, { example: v.trim() })}>
        <TextField
          label="یک مثال تازه با همین الگو (اول بلند بگو، بعد اگر خواستی بنویس)"
          value={v}
          onChange={setV}
          en
        />
      </div>
    </div>
  );
}

export function WrapBlock({ day, progress, onDone }: BlockProps) {
  const mine = useLiveQuery(
    async () => (await db.corrections.toArray()).filter((c) => c.kind === 'correction' && c.dayId === day.id),
    [day.id],
  );
  const reports = useLiveQuery(() => db.reports.where('sessionId').equals(day.id).toArray(), [day.id]);
  const evidence = useLiveQuery(async () => (await db.evidence.get(`${day.week}:day6`)) ?? null, [day.week]);

  const [phrase, setPhrase] = useState(progress.reflection.phrase);
  const [cue, setCue] = useState('');
  const [strength, setStrength] = useState(progress.reflection.strength);
  const [met, setMet] = useState<boolean | null>(progress.reflection.checkMet);
  const [adding, setAdding] = useState(false);
  const [orig, setOrig] = useState('');
  const [corr, setCorr] = useState('');
  const [reason, setReason] = useState('');
  const [cat, setCat] = useState<string>('other');
  const [evidenceSaved, setEvidenceSaved] = useState(false);

  useEffect(() => {
    if (!strength && progress.reflection.strength) setStrength(progress.reflection.strength);
  }, [progress.reflection.strength, strength]);

  const phraseSaved = hasStep(progress, 'wrap.phrase');
  const tomorrow = formatFa(addDays(today(), 1));
  const report = reports?.[0]?.data;

  const addManual = async () => {
    if (!corr.trim()) return;
    await addCorrection({ kind: 'correction', original: orig, correction: corr, reason, category: cat, source: 'manual', dayId: day.id, on: today() });
    setOrig('');
    setCorr('');
    setReason('');
    setAdding(false);
  };

  const finish = async () => {
    await setReflection(day.id, { phrase: phrase.trim(), strength: strength.trim(), checkMet: met });
    if (phrase.trim() && !phraseSaved) {
      await addCorrection({
        kind: 'phrase',
        original: '',
        correction: phrase.trim(),
        cueFa: cue.trim(),
        source: 'lesson',
        sourceId: `phrase:${day.id}`,
        dayId: day.id,
        on: today(),
      });
      await markStep(day.id, 'wrap.phrase');
    }
    onDone();
  };

  const evInitial =
    evidence ??
    (() => {
      const e = emptyEvidence(day.week, 'day6', day.id);
      if (report) {
        e.openingSeconds = report.sampleSeconds;
        e.followUps = report.followUpsAnswered;
        e.usedNotes = report.usedNotes;
        e.restarts = report.restarts;
        e.rubric = { ...report.rubric };
      }
      e.gist = progress.listening.gist;
      e.detail = progress.listening.detail;
      return e;
    })();

  return (
    <div className="space-y-4">
      <Card>
        <H2>معیار امروز</H2>
        <p className="text-lg">{day.checkFa}</p>
        <div className="mt-3">
          <TriState legend="به این معیار رسیدی؟" value={met} onChange={setMet} yes="بله" no="هنوز نه" />
        </div>
      </Card>

      <Card>
        <H2>یک عبارت به‌دردبخور</H2>
        <Muted>یکی را نگه دار که واقعاً می‌خواهی دوباره استفاده کنی. از فردا در یادآوری می‌آید.</Muted>
        <div className="mt-2 flex flex-wrap gap-2">
          {day.chunks.map((c) => (
            <button
              key={c}
              type="button"
              disabled={phraseSaved}
              onClick={() => setPhrase(c)}
              className="min-h-11 rounded-full border border-stone-300 bg-white px-3 text-sm hover:bg-brand-soft disabled:text-stone-400"
            >
              <En block={false}>{c}</En>
            </button>
          ))}
        </div>
        <div className="mt-3 space-y-3">
          <TextField label="عبارت" value={phrase} onChange={setPhrase} en maxLength={300} />
          {!phraseSaved && <TextField label="یادآور فارسی (اختیاری)" hint="مثلاً معنی یا موقعیتی که به کارت می‌آید." value={cue} onChange={setCue} maxLength={300} />}
          {phraseSaved && <Muted>این عبارت قبلاً به صف یادآوری رفته است.</Muted>}
        </div>
      </Card>

      <Card>
        <H2>یک نقطهٔ قوت</H2>
        <TextField label="امروز چه چیزی خوب بود؟" hint="با یک شاهد کوچک؛ مثلاً «سه جمله را بدون برگشتن تمام کردم»." value={strength} onChange={setStrength} maxLength={800} />
      </Card>

      <Card>
        <H2>تا دو اصلاح، هر کدام با یک مثال تازه</H2>
        {mine === undefined ? null : mine.length === 0 ? (
          <Muted>از گزارش امروز اصلاحی ثبت نشده است. اگر خودت چیزی یادت مانده، اضافه‌اش کن؛ اگر نه، خالی بماند.</Muted>
        ) : (
          <div className="space-y-3">
            {mine.slice(0, 2).map((r) => (
              <ExampleInput key={r.id} row={r} />
            ))}
          </div>
        )}
        {mine !== undefined && mine.length < 2 && (
          <div className="mt-3">
            {!adding ? (
              <Button onClick={() => setAdding(true)}>افزودن اصلاح دستی</Button>
            ) : (
              <div className="space-y-3 rounded-xl border border-stone-200 p-3">
                <TextField label="جملهٔ خودت (همان‌طور که گفتی)" value={orig} onChange={setOrig} en />
                <TextField label="کمترین اصلاح لازم" value={corr} onChange={setCorr} en />
                <TextField label="دلیل کوتاه" value={reason} onChange={setReason} />
                <div className="space-y-1">
                  <label htmlFor="wrap-cat" className="block text-sm font-semibold">
                    دسته
                  </label>
                  <select id="wrap-cat" className="min-h-11 rounded-xl border border-stone-300 bg-white px-3" value={cat} onChange={(e) => setCat(e.target.value)}>
                    {CATEGORIES.map((k) => (
                      <option key={k} value={k}>
                        {CATEGORY_FA[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex gap-2">
                  <Button variant="primary" disabled={!corr.trim()} onClick={() => void addManual()}>
                    ذخیرهٔ اصلاح
                  </Button>
                  <Button onClick={() => setAdding(false)}>انصراف</Button>
                </div>
              </div>
            )}
          </div>
        )}
        <Muted className="mt-3">یادآوری بعدیِ این موارد: {tomorrow}، سپس ۳، ۷، ۱۴ و ۳۰ روز بعد.</Muted>
      </Card>

      {day.dayNum === 6 && evidence !== undefined && reports !== undefined && (
        <Card>
          <H2>شواهد هفتهٔ {fa(day.week)}</H2>
          <Muted className="mb-3">
            همان دو دقیقهٔ اولِ امروز، برای مقایسه با هفته‌های دیگر. فقط چیزهایی را پر کن که واقعاً دیده شده؛ بقیه «ثبت نشد» بماند.
          </Muted>
          <EvidenceForm key={`${evidence?.id ?? 'new'}:${report ? 'r' : 'n'}`} initial={evInitial} onSaved={() => setEvidenceSaved(true)} />
          {(evidence || evidenceSaved) && (
            <div className="mt-3">
              <Notice tone="good">شواهد این هفته ذخیره شده است.</Notice>
            </div>
          )}
        </Card>
      )}

      <Button variant="primary" big onClick={() => void finish()}>
        ذخیره و پایان جمع‌بندی
      </Button>
    </div>
  );
}
