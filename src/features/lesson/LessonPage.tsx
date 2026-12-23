import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { NumberField, Segmented, Check } from '../../components/forms';
import { Button, Card, H2, Loading, Muted, Notice, StorageBanner } from '../../components/ui';
import { db } from '../../data/db';
import { useDay, useProgress, useSettings } from '../../data/hooks';
import { completeBlock, completeDay, setMode, startDay, startTimer, stopTimer } from '../../data/repo';
import type { BlockId, DayRow, Mode, ProgressRow } from '../../data/types';
import { weekGoal } from '../../content/route';
import { fa } from '../../lib/dates';
import {
  BLOCK_FA,
  blockMinutes,
  dayBlocks,
  emptyProgress,
  formatClock,
  MODE_FA,
  nextBlock,
  plannedMinutes,
  realMinutes,
  STALE_TIMER_MS,
  trackedSeconds,
} from '../../lib/lesson';
import { toast } from '../../state/ui';
import { ListeningBlock } from './ListeningBlock';
import { DrillBlock, FocusBlock, RecallBlock } from './PracticeBlocks';
import { ConversationBlock, TutorBlock, WrapBlock } from './SpeakingBlocks';
import type { BlockProps } from './shared';

const PAUSE_KEY = 'eck-paused-day';

function isPaused(dayId: string): boolean {
  try {
    return sessionStorage.getItem(PAUSE_KEY) === dayId;
  } catch {
    return false;
  }
}
function setPaused(dayId: string | null): void {
  try {
    if (dayId) sessionStorage.setItem(PAUSE_KEY, dayId);
    else sessionStorage.removeItem(PAUSE_KEY);
  } catch {
    /* optional */
  }
}

/** Wall-clock timer per block. It survives a refresh and never credits a tab that was left for hours. */
function useLessonTimer(dayId: string, p: ProgressRow, active: BlockId | null, auto: boolean, ready: boolean) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!ready || !dayId) return;
    void (async () => {
      const cur = await db.progress.get(dayId);
      if (cancelled) return;
      if (cur?.timer && Date.now() - cur.timer.since > STALE_TIMER_MS) {
        await stopTimer(dayId);
        toast('تایمر از دفعهٔ قبل باز مانده بود؛ فقط زمان برنامه‌ریزی‌شدهٔ همان بخش حساب شد. در پایان می‌توانی زمان واقعی را اصلاح کنی.');
      }
      if (cancelled) return;
      if (auto && active && !isPaused(dayId)) await startTimer(dayId, active);
      else if (!auto || !active) await stopTimer(dayId);
    })();
    return () => {
      cancelled = true;
    };
  }, [dayId, active, auto, ready]);

  useEffect(
    () => () => {
      if (dayId) void stopTimer(dayId);
    },
    [dayId],
  );

  const running = !!active && p.timer?.block === active;
  const base = active ? (p.secondsByBlock[active] ?? 0) : 0;
  const elapsed = base + (running && p.timer ? Math.max(0, (now - p.timer.since) / 1000) : 0);
  const toggle = () => {
    if (!active) return;
    if (running) {
      setPaused(dayId);
      void stopTimer(dayId);
    } else {
      setPaused(null);
      void startTimer(dayId, active);
    }
  };
  return { elapsed, running, toggle };
}

function Stepper({
  blocks,
  p,
  active,
  next,
  onSelect,
}: {
  blocks: BlockId[];
  p: ProgressRow;
  active: BlockId | null;
  next: BlockId | null;
  onSelect: (b: BlockId) => void;
}) {
  return (
    <nav aria-label="گام‌های درس">
      <ol className="flex gap-1 overflow-x-auto pb-1">
        {blocks.map((b, i) => {
          const done = p.doneBlocks.includes(b);
          const current = b === active;
          const reachable = done || b === next;
          return (
            <li key={b} className="min-w-0 flex-1">
              <button
                type="button"
                disabled={!reachable}
                aria-current={current ? 'step' : undefined}
                onClick={() => onSelect(b)}
                className={`flex w-full min-w-16 flex-col items-center gap-0.5 rounded-xl border px-1 py-2 text-xs font-semibold ${
                  current
                    ? 'border-brand bg-brand text-white'
                    : done
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                      : reachable
                        ? 'border-stone-300 bg-white text-ink'
                        : 'border-stone-200 bg-stone-100 text-stone-500'
                }`}
              >
                <span aria-hidden="true">{done ? '✓' : fa(i + 1)}</span>
                <span className="truncate">{BLOCK_FA[b]}</span>
                <span className="sr-only">{done ? ' (انجام شد)' : current ? ' (گام فعلی)' : reachable ? '' : ' (هنوز باز نشده)'}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function ModePicker({ day, p }: { day: DayRow; p: ProgressRow }) {
  const options = (['full', 'short', 'tutor'] as const).map((m) => ({ value: m, label: MODE_FA[m] }));
  return (
    <div className="space-y-2">
      <Segmented<Mode> legend="حالت امروز" options={options} value={p.mode} onChange={(m) => void setMode(day.id, m, m === 'tutor' ? p.tutorFullHour : false)} />
      {p.mode === 'tutor' && (
        <Check
          checked={p.tutorFullHour}
          onChange={(v) => void setMode(day.id, 'tutor', v)}
          label="معلم کل یک ساعت را پر می‌کند (یک بار شمرده می‌شود)"
        />
      )}
      {p.mode === 'short' && <Muted>فقط گفتگوی ۳۰ دقیقه‌ای. بقیهٔ بخش‌ها حذف می‌شوند و بار فردا بیشتر نمی‌شود.</Muted>}
    </div>
  );
}

function FinishPanel({ day, p }: { day: DayRow; p: ProgressRow }) {
  const tracked = Math.round(trackedSeconds(p) / 60);
  const [minutes, setMinutes] = useState<number | null>(p.actualMinutes ?? (tracked > 0 ? tracked : null));
  const planned = plannedMinutes(day.dayNum, p.mode, p.tutorFullHour);
  return (
    <Card tone="soft">
      <H2>پایان روز</H2>
      <p>همهٔ بخش‌های امروز انجام شد. زمان واقعی را ثبت کن (نه زمان برنامه‌ریزی‌شده).</p>
      <div className="mt-3">
        <NumberField
          label="امروز واقعاً چند دقیقه تمرین کردی؟"
          hint={`برنامه: ${fa(planned)} دقیقه${tracked > 0 ? ` · تایمر: ${fa(tracked)} دقیقه` : ''}. اگر نمی‌دانی خالی بگذار.`}
          value={minutes}
          onChange={setMinutes}
          min={0}
          max={600}
        />
      </div>
      <div className="mt-4">
        <Button variant="primary" big onClick={() => void completeDay(day.id, minutes === null ? null : Math.max(0, Math.round(minutes)))}>
          ثبت و پایان روز
        </Button>
      </div>
    </Card>
  );
}

export default function LessonPage() {
  const { dayId } = useParams();
  const day = useDay(dayId);
  const stored = useProgress(dayId);
  const settings = useSettings();
  const [selected, setSelected] = useState<BlockId | null>(null);
  const [showMode, setShowMode] = useState(false);

  useEffect(() => {
    if (day) void startDay(day.id);
  }, [day?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const p = stored ?? emptyProgress(dayId ?? 'w01d01');
  const blocks = day ? dayBlocks(p, day.dayNum) : [];
  const next = day ? nextBlock(p, day.dayNum) : null;
  const canShow = (b: BlockId | null): b is BlockId => !!b && blocks.includes(b) && (p.doneBlocks.includes(b) || b === next);
  const active: BlockId | null = canShow(selected) ? selected : (next ?? null);
  const activeOpen = !!active && !p.doneBlocks.includes(active) && !p.completedOn;
  const timer = useLessonTimer(dayId ?? '', p, activeOpen ? active : null, settings.showTimer && settings.autoTimer, !!day && stored !== undefined);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [active]);

  if (day === undefined || stored === undefined) return <Loading />;
  if (day === null) {
    return (
      <main className="mx-auto max-w-2xl p-4">
        <Notice tone="warn">این درس روی این دستگاه نیست. شاید هنوز محتوای آن هفته وارد نشده باشد.</Notice>
        <div className="mt-4">
          <Link className="font-semibold text-brand-dark underline" to="/">
            بازگشت به امروز
          </Link>
        </div>
      </main>
    );
  }

  const goal = weekGoal(day.week);
  const finish = (b: BlockId) => {
    setSelected(null);
    void completeBlock(day.id, b);
  };
  const props: BlockProps = { day, progress: p, settings, elapsed: timer.elapsed, onDone: () => active && finish(active) };
  const planned = active ? blockMinutes(active, p.mode, p.tutorFullHour) : 0;
  const allDone = next === null;

  return (
    <div className="mx-auto min-h-dvh max-w-2xl px-3 pb-16 pt-3 sm:px-4">
      <header className="mb-3 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-stone-600">
              هفتهٔ {fa(day.week)} · روز {fa(day.dayNum)} · {goal.titleFa}
            </p>
            <h1 className="truncate text-xl font-extrabold">{day.titleFa}</h1>
          </div>
          <Link
            to="/"
            className="inline-flex min-h-11 shrink-0 items-center rounded-xl border border-stone-300 bg-white px-3 text-sm font-semibold text-brand-dark hover:bg-brand-soft"
          >
            خروج و ادامه بعداً
          </Link>
        </div>
        <Stepper blocks={blocks} p={p} active={allDone && !selected ? null : active} next={next} onSelect={setSelected} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          {settings.showTimer && activeOpen && active ? (
            <div className="flex items-center gap-2">
              <span
                role="timer"
                aria-label="زمان این بخش"
                dir="ltr"
                className={`rounded-lg px-2 py-1 font-mono text-base ${timer.elapsed > planned * 60 ? 'bg-amber-100 text-amber-900' : 'bg-white text-ink'} ring-1 ring-stone-200`}
              >
                {formatClock(timer.elapsed)} / {formatClock(planned * 60)}
              </span>
              <Button onClick={timer.toggle} aria-pressed={!timer.running}>
                {timer.running ? 'مکث' : 'ادامهٔ زمان'}
              </Button>
            </div>
          ) : (
            <span />
          )}
          {!p.completedOn && (
            <Button variant="ghost" aria-expanded={showMode} onClick={() => setShowMode(!showMode)}>
              حالت: {MODE_FA[p.mode]}
            </Button>
          )}
        </div>
        {showMode && !p.completedOn && (
          <Card>
            <ModePicker day={day} p={p} />
          </Card>
        )}
        <StorageBanner />
      </header>

      <main>
        {p.completedOn && (
          <div className="mb-4">
            <Notice tone="good">
              این روز کامل شده است ({fa(realMinutes(p))} دقیقهٔ واقعی). می‌توانی بخش‌ها را مرور کنی؛ مرور دوباره چیزی به پیشرفت اضافه
              نمی‌کند.{' '}
              <Link className="font-bold underline" to="/">
                بازگشت به امروز
              </Link>
            </Notice>
          </div>
        )}

        {allDone && !p.completedOn && !selected ? (
          <FinishPanel day={day} p={p} />
        ) : active ? (
          <section aria-labelledby="block-title">
            <h2 id="block-title" className="mb-3 text-lg font-bold">
              {BLOCK_FA[active]}{' '}
              <span className="text-sm font-normal text-stone-600">({fa(planned)} دقیقه)</span>
            </h2>
            {active === 'recall' && <RecallBlock {...props} />}
            {active === 'focus' && <FocusBlock {...props} />}
            {active === 'drill' && <DrillBlock {...props} />}
            {active === 'listening' && <ListeningBlock {...props} />}
            {active === 'conversation' && <ConversationBlock {...props} />}
            {active === 'tutor' && <TutorBlock {...props} />}
            {active === 'wrap' && <WrapBlock {...props} />}
          </section>
        ) : (
          <Card>
            <p>{p.completedOn ? 'برای مرور، یکی از گام‌های بالا را انتخاب کن.' : 'بخشی برای نمایش انتخاب نشده است. از گام‌های بالا یکی را انتخاب کن.'}</p>
          </Card>
        )}

        {allDone && !p.completedOn && selected && (
          <div className="mt-4">
            <Button variant="primary" onClick={() => setSelected(null)}>
              رفتن به پایان روز
            </Button>
          </div>
        )}
      </main>
    </div>
  );
}
