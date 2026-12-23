import { useState } from 'react';
import { RecallCard } from '../../components/RecallCard';
import { Button, Card, En, H2, Muted, Notice } from '../../components/ui';
import { useDays, useRecallQueue, useToday } from '../../data/hooks';
import { markStep } from '../../data/repo';
import { fa } from '../../lib/dates';
import { hasStep } from '../../lib/lesson';
import { useSpeech } from '../../lib/speech';
import { SayButton, StepHeading, type BlockProps } from './shared';

/* ───────────── 1. Retrieval (5 min) ───────────── */

export function RecallBlock({ day, progress, onDone }: BlockProps) {
  const on = useToday();
  const rq = useRecallQueue();
  const days = useDays();
  const cold = day.order === 1;
  const prev = days?.find((d) => d.order === day.order - 1);
  const coldDone = hasStep(progress, 'recall.cold');
  const transferDone = hasStep(progress, 'recall.transfer');
  const item = rq.queue[0];
  const hidden = Math.max(0, rq.dueTotal - rq.queue.length);
  const nothingDue = rq.ready && !item && rq.reviewedToday === 0;
  const canFinish = rq.ready && !item && (cold ? coldDone : rq.reviewedToday > 0 || transferDone);

  return (
    <div className="space-y-4">
      {cold && (
        <Card tone={coldDone ? 'plain' : 'soft'}>
          <H2>شروع بدون کمک</H2>
          <p>
            همین حالا، بدون هیچ راهنما و بدون نوشتن، <strong>صبحِ امروزت</strong> را به انگلیسی تعریف کن. حدود یک دقیقه حرف بزن و هر
            جمله را تا آخر برسان، حتی اگر ساده باشد.
          </p>
          <Muted className="mt-2">این فقط نقطهٔ شروع است؛ چیزی نمره نمی‌گیرد و جایی ذخیره نمی‌شود.</Muted>
          <div className="mt-3">
            {coldDone ? (
              <Notice tone="good">انجام شد.</Notice>
            ) : (
              <Button variant="primary" onClick={() => void markStep(day.id, 'recall.cold')}>
                تعریف کردم
              </Button>
            )}
          </div>
        </Card>
      )}

      {item && (
        <div className="space-y-2">
          <Muted>
            {fa(rq.queue.length)} مورد برای یادآوری امروز مانده است (سقف روزانه رعایت می‌شود).
          </Muted>
          <RecallCard key={item.id} item={item} on={on} />
        </div>
      )}

      {hidden > 0 && !item && (
        <Notice>{fa(hidden)} مورد دیگر هم سررسید شده، اما سقف امروز پر است؛ روزهای بعد می‌آیند و بار فردا دو برابر نمی‌شود.</Notice>
      )}

      {!cold && nothingDue && (
        <Card tone={transferDone ? 'plain' : 'soft'}>
          <H2>ایدهٔ درس قبل در موقعیتی تازه</H2>
          <Muted>امروز موردی برای یادآوری سررسید نیست. به‌جایش ایدهٔ درس قبل را به یک موقعیت جدید ببر و بلند بگو:</Muted>
          {prev ? (
            <p className="mt-2">
              <span className="font-semibold">«{prev.titleFa}»</span>
              {prev.enrichment ? <> — {prev.enrichment.transferCueFa}</> : <> — همان هدف را دربارهٔ یک آدم دیگر یا یک روز دیگر بگو.</>}
            </p>
          ) : (
            <p className="mt-2">دو جملهٔ کامل دربارهٔ برنامهٔ امروزت بگو.</p>
          )}
          <div className="mt-3">
            {transferDone ? (
              <Notice tone="good">انجام شد.</Notice>
            ) : (
              <Button variant="primary" onClick={() => void markStep(day.id, 'recall.transfer')}>
                بلند گفتم
              </Button>
            )}
          </div>
        </Card>
      )}

      {!cold && rq.ready && !item && rq.reviewedToday > 0 && <Notice tone="good">یادآوری امروز انجام شد.</Notice>}

      <Button variant="primary" big disabled={!canFinish} onClick={onDone}>
        برو به نکتهٔ امروز
      </Button>
    </div>
  );
}

/* ───────────── 2. Short explanation and chunks (5 min) ───────────── */

export function FocusBlock({ day, settings, onDone }: BlockProps) {
  const speech = useSpeech(settings.voiceURI);
  return (
    <div className="space-y-4">
      <Card>
        <H2>{day.titleFa}</H2>
        <En className="mb-3 text-sm text-stone-600">Goal: {day.goal}</En>
        <p className="text-lg leading-9">{day.focusFa}</p>
        {day.enrichment && (
          <div className="mt-3 flex items-center gap-3 rounded-xl bg-brand-soft p-3">
            <SayButton text={day.enrichment.exampleEn} speech={speech} rate={settings.speechRate} />
            <div>
              <Muted>یک نمونهٔ کوچک</Muted>
              <En className="text-lg font-semibold">{day.enrichment.exampleEn}</En>
            </div>
          </div>
        )}
      </Card>
      <Card>
        <H2>عبارت‌های امروز</H2>
        <ul className="space-y-2">
          {day.chunks.map((c) => (
            <li key={c} className="flex items-center gap-3">
              <SayButton text={c.replace(/…/g, '')} speech={speech} rate={settings.speechRate} />
              <En className="text-lg font-semibold">{c}</En>
            </li>
          ))}
        </ul>
        <Muted className="mt-3">هر کدام را یک بار بلند بگو. در گام بعد این‌ها پنهان می‌شوند تا خودت جمله بسازی.</Muted>
      </Card>
      <Button variant="primary" big onClick={onDone}>
        خواندم؛ برویم سراغ تمرین
      </Button>
    </div>
  );
}

/* ───────────── 3. One sentence per cue (5 min) ───────────── */

const VARIATIONS = [
  'حالا همان جمله را دربارهٔ یک نفر دیگر (he / she) بگو.',
  'حالا همان جمله را برای دیروز یا هفتهٔ پیش بگو.',
  'حالا همان جمله را دربارهٔ چند نفر (they / we) بگو.',
] as const;

export function DrillBlock({ day, progress, settings, onDone }: BlockProps) {
  const speech = useSpeech(settings.voiceURI);
  const stepIds = ['drill.cue0', 'drill.cue1', 'drill.cue2', 'drill.transfer'] as const;
  const firstOpen = stepIds.findIndex((s) => !hasStep(progress, s));
  /** Repeating the drill is practice only: it moves a local cursor and never touches progress. */
  const [repeatAt, setRepeatAt] = useState<number | null>(null);
  const [attempted, setAttempted] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [peek, setPeek] = useState(false);
  const index = repeatAt ?? firstOpen;
  const finished = index < 0 || index >= stepIds.length;

  const reset = () => {
    setAttempted(false);
    setRevealed(false);
  };

  const next = async () => {
    const id = stepIds[index]!;
    if (repeatAt === null) await markStep(day.id, id);
    else setRepeatAt(repeatAt + 1 >= stepIds.length ? null : repeatAt + 1);
    reset();
  };

  if (finished) {
    return (
      <div className="space-y-4">
        <Notice tone="good">هر سه جمله و موقعیت تازه را گفتی.</Notice>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" big onClick={onDone}>
            برو به شنیدار
          </Button>
          <Button
            onClick={() => {
              reset();
              setRepeatAt(0);
            }}
          >
            یک دور دیگر تمرین کنم
          </Button>
        </div>
        <Muted>دور دوباره فقط تمرین است و چیزی به پیشرفت اضافه نمی‌کند.</Muted>
      </div>
    );
  }

  const isTransfer = index === 3;
  const cue = isTransfer
    ? (day.enrichment?.transferCueFa ?? 'همین ایده را در یک موقعیت کاملاً متفاوت (خانه، سفر یا خرید) بگو.')
    : day.cuesFa[index]!;
  const answer = isTransfer ? null : (day.enrichment?.possibleAnswersEn[index] ?? null);

  return (
    <div className="space-y-4">
      <Card tone="soft">
        <StepHeading n={index + 1} total={4}>
          {isTransfer ? 'موقعیت تازه' : 'یک جملهٔ کامل'}
          {repeatAt !== null ? ' (دور تمرینی)' : ''}
        </StepHeading>
        <p className="text-xl font-bold leading-10">{cue}</p>
        <Muted className="mt-2">به انگلیسی، بلند، و تا آخر جمله. اگر گیر کردی جمله را ساده‌تر کن، از اول شروع نکن.</Muted>
      </Card>

      {!attempted ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" big onClick={() => setAttempted(true)}>
            گفتم
          </Button>
          {answer && (
            <Button
              variant="ghost"
              onClick={() => {
                setAttempted(true);
                setRevealed(true);
              }}
            >
              بدون تلاش، یک پاسخ ممکن را نشان بده
            </Button>
          )}
        </div>
      ) : (
        <Card>
          {!isTransfer && <p className="font-semibold">{VARIATIONS[index % VARIATIONS.length]}</p>}
          {answer &&
            (revealed ? (
              <div className="mt-3 rounded-xl bg-stone-100 p-3">
                <Muted>یک پاسخ ممکن (جمله‌های درست دیگری هم هست؛ جملهٔ خودت را با این جایگزین نکن):</Muted>
                <div className="mt-1 flex items-center gap-3">
                  <SayButton text={answer} speech={speech} rate={settings.speechRate} />
                  <En className="text-lg font-semibold">{answer}</En>
                </div>
              </div>
            ) : (
              <div className="mt-3">
                <Button onClick={() => setRevealed(true)}>یک پاسخ ممکن را ببین</Button>
              </div>
            ))}
          {!answer && !isTransfer && <Muted className="mt-2">برای این درس پاسخ نمونه‌ای ثبت نشده است.</Muted>}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => void next()}>
              {isTransfer ? 'گفتم؛ تمام' : 'این را هم گفتم؛ بعدی'}
            </Button>
            <Button onClick={reset}>دوباره تلاش می‌کنم</Button>
          </div>
        </Card>
      )}

      {repeatAt !== null && (
        <Button
          variant="ghost"
          onClick={() => {
            reset();
            setRepeatAt(null);
          }}
        >
          پایان دور تمرینی
        </Button>
      )}

      <div>
        <Button variant="ghost" aria-expanded={peek} onClick={() => setPeek(!peek)}>
          {peek ? 'پنهان‌کردن عبارت‌ها' : 'نگاه کوتاه به عبارت‌ها'}
        </Button>
        {peek && (
          <ul className="mt-2 flex flex-wrap gap-2">
            {day.chunks.map((c) => (
              <li key={c} className="rounded-lg bg-white px-3 py-1 ring-1 ring-stone-200">
                <En block={false}>{c}</En>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
