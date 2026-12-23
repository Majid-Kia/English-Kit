import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Segmented } from '../../components/forms';
import { Button, Card, H2, Loading, Muted, Notice, PageTitle, Pill } from '../../components/ui';
import { BUDGET_HOURS, weekGoal } from '../../content/route';
import { db } from '../../data/db';
import { currentDay, useDays, useProgressMap, useRecallQueue, useToday } from '../../data/hooks';
import { clearRest, logRest, setMode } from '../../data/repo';
import type { DayLogRow, DayRow, Mode, ProgressRow } from '../../data/types';
import { addDays, diffDays, fa, formatFa } from '../../lib/dates';
import { BLOCK_FA, emptyProgress, MODE_FA, nextBlock, plannedMinutes, realMinutes, remainingMinutes } from '../../lib/lesson';
import { nextUnfilledBlock } from '../../lib/prompts';

function HistoryStrip({ on, log }: { on: string; log: DayLogRow[] }) {
  const byDate = new Map(log.map((l) => [l.date, l]));
  const days = Array.from({ length: 14 }, (_, i) => addDays(on, i - 13));
  const study = days.filter((d) => byDate.get(d)?.kind === 'study').length;
  const rest = days.filter((d) => byDate.get(d)?.kind === 'rest').length;
  return (
    <Card>
      <H2>چهارده روز گذشته</H2>
      <p className="text-sm">
        {fa(study)} روز تمرین، {fa(rest)} روز استراحت. روزهای خالی فقط خالی‌اند؛ برنامه از همان‌جا که مانده ادامه پیدا می‌کند.
      </p>
      <ol className="mt-3 flex gap-1" aria-hidden="true">
        {days.map((d) => {
          const k = byDate.get(d)?.kind;
          return (
            <li
              key={d}
              title={formatFa(d)}
              className={`h-6 flex-1 rounded ${k === 'study' ? 'bg-brand' : k === 'rest' ? 'bg-amber-300' : 'bg-stone-200'} ${d === on ? 'ring-2 ring-stone-500 ring-offset-1' : ''}`}
            />
          );
        })}
      </ol>
      <p className="mt-2 flex flex-wrap gap-3 text-xs text-stone-600" aria-hidden="true">
        <span><span className="inline-block size-3 rounded bg-brand align-middle" /> تمرین</span>
        <span><span className="inline-block size-3 rounded bg-amber-300 align-middle" /> استراحت</span>
        <span><span className="inline-block size-3 rounded bg-stone-200 align-middle" /> خالی</span>
      </p>
    </Card>
  );
}

function ContinueCard({ day, p, started }: { day: DayRow; p: ProgressRow; started: boolean }) {
  const goal = weekGoal(day.week);
  const next = nextBlock(p, day.dayNum);
  const remaining = remainingMinutes(p, day.dayNum);
  const options = (['full', 'short', 'tutor'] as const).map((m) => ({ value: m, label: MODE_FA[m] }));
  return (
    <Card tone="soft" className="space-y-4">
      <div>
        <p className="text-sm font-semibold text-brand-dark">
          هفتهٔ {fa(day.week)} از ۱۲ · {goal.titleFa} · روز {fa(day.dayNum)}
        </p>
        <h2 className="mt-1 text-2xl font-extrabold">{day.titleFa}</h2>
      </div>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-xl bg-white p-3">
          <dt className="text-stone-600">گام بعدی</dt>
          <dd className="text-lg font-bold">{next ? BLOCK_FA[next] : 'ثبت پایان روز'}</dd>
        </div>
        <div className="rounded-xl bg-white p-3">
          <dt className="text-stone-600">زمان باقی‌مانده</dt>
          <dd className="text-lg font-bold">{fa(remaining)} دقیقه</dd>
        </div>
      </dl>
      <Link
        to={`/lesson/${day.id}`}
        className="flex min-h-16 items-center justify-center rounded-2xl bg-brand px-6 text-xl font-extrabold text-white hover:bg-brand-dark"
      >
        {started ? 'ادامهٔ امروز' : 'شروع تمرین امروز'}
      </Link>
      <div className="space-y-2">
        <Segmented<Mode> legend="امروز چقدر وقت داری؟" options={options} value={p.mode} onChange={(m) => void setMode(day.id, m, m === 'tutor' ? p.tutorFullHour : false)} />
        {p.mode === 'tutor' && (
          <Check checked={p.tutorFullHour} onChange={(v) => void setMode(day.id, 'tutor', v)} label="معلم کل یک ساعت را پر می‌کند (یک بار شمرده می‌شود)" />
        )}
        {p.mode === 'short' && <Muted>روز کوتاه: فقط گفتگوی ۳۰ دقیقه‌ای. فردا هم یک روز معمولی است، نه دو برابر.</Muted>}
        {day.dayNum === 6 && <Muted>روز ششم با نمونهٔ گفتاریِ بدون راهنما شروع می‌شود.</Muted>}
      </div>
    </Card>
  );
}

export default function TodayPage() {
  const on = useToday();
  const days = useDays();
  const progress = useProgressMap();
  const rq = useRecallQueue();
  const log = useLiveQuery(() => db.dayLog.toArray(), []);
  const blocks = useLiveQuery(() => db.blocks.toArray(), []);
  const [anyway, setAnyway] = useState(false);

  if (!days || !progress || !log || !blocks) return <Loading />;

  const day = currentDay(days, progress);
  const p = day ? (progress.get(day.id) ?? emptyProgress(day.id)) : null;
  const started = !!p && (p.doneBlocks.length > 0 || Object.keys(p.steps).length > 0);
  const doneToday = [...progress.values()].filter((x) => x.completedOn === on);
  const todayLog = log.find((l) => l.date === on);
  const resting = todayLog?.kind === 'rest';
  const lastStudy = log
    .filter((l) => l.kind === 'study' && l.date < on)
    .map((l) => l.date)
    .sort()
    .pop();
  const gap = lastStudy ? diffDays(lastStudy, on) - 1 : 0;
  const completed = [...progress.values()].filter((x) => x.completedOn);
  const realTotal = completed.reduce((s, x) => s + realMinutes(x), 0);
  const plannedTotal = completed.reduce((s, x) => {
    const d = days.find((dd) => dd.id === x.dayId);
    return s + (d ? plannedMinutes(d.dayNum, x.mode, x.tutorFullHour) : 0);
  }, 0);
  const nextBlockNo = nextUnfilledBlock(blocks.map((b) => b.block));
  const holdForToday = doneToday.length > 0 && !started && !anyway;

  return (
    <div className="space-y-4">
      <PageTitle sub={formatFa(on)}>سلام مجید</PageTitle>

      {gap >= 1 && !resting && doneToday.length === 0 && (
        <Notice>
          {fa(gap)} روز فاصله افتاده است. اشکالی ندارد؛ از همان‌جا که مانده بودی ادامه می‌دهیم و چیزی دو برابر نمی‌شود.
        </Notice>
      )}

      {doneToday.length > 0 && (
        <Notice tone="good">
          تمرین امروز ثبت شد ({fa(doneToday.reduce((s, x) => s + realMinutes(x), 0))} دقیقهٔ واقعی). برای امروز کافی است.
        </Notice>
      )}

      {resting && !anyway ? (
        <Card>
          <H2>امروز روز استراحت است</H2>
          <p>استراحت بخشی از برنامه است. درس بعدی همان‌جا منتظر می‌ماند.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              onClick={() => {
                void clearRest(on);
                setAnyway(true);
              }}
            >
              نظرم عوض شد؛ تمرین می‌کنم
            </Button>
          </div>
        </Card>
      ) : day && p ? (
        holdForToday ? (
          <Card>
            <H2>درس بعدی برای فردا</H2>
            <p>
              <span className="font-semibold">{day.titleFa}</span> (هفتهٔ {fa(day.week)}، روز {fa(day.dayNum)}). هر روز یک درس کافی است.
            </p>
            <div className="mt-3">
              <Button variant="ghost" onClick={() => setAnyway(true)}>
                با این حال می‌خواهم همین حالا شروعش کنم
              </Button>
            </div>
          </Card>
        ) : (
          <ContinueCard day={day} p={p} started={started} />
        )
      ) : (
        <Card tone="soft">
          <H2>همهٔ درس‌های واردشده تمام شد</H2>
          {nextBlockNo ? (
            <p>
              برای ادامه، محتوای دو هفتهٔ بعد (بلوک {fa(nextBlockNo)}) را بساز و وارد کن: اول در «شواهد» خلاصهٔ دوهفته‌ای را تأیید کن
              و پرامپت بلوک بعد را کپی کن، بعد فایل JSON را در «تنظیمات» وارد کن.
            </p>
          ) : (
            <p>هر دوازده هفته کامل شد. در «شواهد» نمونه‌های هفتهٔ اول و دوازدهم را کنار هم ببین و مقایسهٔ پایانی را بساز.</p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <Link className="inline-flex min-h-11 items-center rounded-xl bg-brand px-4 font-semibold text-white" to="/evidence">
              رفتن به شواهد
            </Link>
            <Link className="inline-flex min-h-11 items-center rounded-xl border border-stone-300 bg-white px-4 font-semibold text-brand-dark" to="/settings">
              وارد کردن محتوا
            </Link>
          </div>
        </Card>
      )}

      {rq.ready && rq.queue.length > 0 && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <H2>یادآوری امروز</H2>
              <p>
                {fa(rq.queue.length)} مورد سررسید است <Pill>سقف روزانه {fa(rq.queue.length + rq.reviewedToday)}</Pill>
              </p>
              <Muted>در پنج دقیقهٔ اول درس می‌آیند؛ اگر فقط مرور می‌خواهی از اینجا برو.</Muted>
            </div>
            <Link className="inline-flex min-h-11 items-center rounded-xl border border-stone-300 bg-white px-4 font-semibold text-brand-dark hover:bg-brand-soft" to="/review">
              مرور
            </Link>
          </div>
        </Card>
      )}

      {!resting && doneToday.length === 0 && !started && (
        <div>
          <Button variant="ghost" onClick={() => void logRest(on)}>
            امروز روز استراحت من است
          </Button>
        </div>
      )}

      <HistoryStrip on={on} log={log} />

      <Card>
        <H2>بودجهٔ زمان</H2>
        <p>
          تا امروز <strong>{fa(Math.round((realTotal / 60) * 10) / 10)}</strong> ساعت واقعی تمرین کرده‌ای (برنامه‌ریزی‌شده برای همان
          روزها: {fa(Math.round((plannedTotal / 60) * 10) / 10)} ساعت) از بودجهٔ {fa(BUDGET_HOURS)} ساعته.
        </p>
        <Muted>
          {fa(completed.length)} درس کامل شده. دقیقهٔ واقعی و دقیقهٔ برنامه جدا نگه داشته می‌شوند.{' '}
          <Link className="font-semibold text-brand-dark underline" to="/roadmap">
            دیدن مسیر ۱۲ هفته
          </Link>
        </Muted>
      </Card>
    </div>
  );
}
