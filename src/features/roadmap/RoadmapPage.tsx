import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { Card, En, Loading, Muted, PageTitle, Pill } from '../../components/ui';
import { BUDGET_HOURS, FAMILIAR_WEEKS, ROUTE } from '../../content/route';
import { expectedIds } from '../../content/schema';
import { db } from '../../data/db';
import { currentDay, useDays, useProgressMap } from '../../data/hooks';
import { fa } from '../../lib/dates';
import { dayFraction, MODE_FA, plannedMinutes, realMinutes } from '../../lib/lesson';

/** All twelve weekly goals stay visible; only imported days can be opened. */
export default function RoadmapPage() {
  const days = useDays();
  const progress = useProgressMap();
  const summaries = useLiveQuery(() => db.summaries.toArray(), []);
  if (!days || !progress || !summaries) return <Loading />;

  const current = currentDay(days, progress);
  const done = [...progress.values()].filter((p) => p.completedOn);
  const real = done.reduce((s, p) => s + realMinutes(p), 0);
  const planned = done.reduce((s, p) => {
    const d = days.find((x) => x.id === p.dayId);
    return s + (d ? plannedMinutes(d.dayNum, p.mode, p.tutorFullHour) : 0);
  }, 0);

  return (
    <div className="space-y-4">
      <PageTitle sub="دوازده هفته، هر هفته شش روزِ یک‌ساعته و یک روز استراحت. هدف هر هفته ثابت است؛ محتوا دو هفته دو هفته اضافه می‌شود.">
        مسیر ۱۲ هفته
      </PageTitle>

      <Card>
        <p>
          {fa(done.length)} درس کامل · {fa(Math.round((real / 60) * 10) / 10)} ساعت واقعی (برنامه: {fa(Math.round((planned / 60) * 10) / 10)} ساعت) از
          بودجهٔ {fa(BUDGET_HOURS)} ساعته.
        </p>
        <Muted>دقیقهٔ واقعی از تایمر یا عددی که خودت ثبت کرده‌ای می‌آید و با دقیقهٔ برنامه یکی حساب نمی‌شود.</Muted>
      </Card>

      <ol className="space-y-3">
        {ROUTE.map((g) => {
          const block = Math.ceil(g.week / 2);
          const weekDays = days.filter((d) => d.week === g.week);
          const imported = weekDays.length > 0;
          const weekDone = imported && weekDays.every((d) => progress.get(d.id)?.completedOn);
          const isCurrent = current?.week === g.week;
          const adjust = summaries.find((s) => s.block === block - 1 && s.approved && s.priorities.length > 0);
          const ids = expectedIds(block);
          return (
            <li key={g.week}>
              <Card tone={isCurrent ? 'soft' : 'plain'}>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold">
                    هفتهٔ {fa(g.week)}: {g.titleFa}
                  </h2>
                  {weekDone ? <Pill tone="good">کامل شد</Pill> : isCurrent ? <Pill tone="brand">هفتهٔ فعلی</Pill> : !imported ? <Pill>هنوز وارد نشده</Pill> : null}
                  {FAMILIAR_WEEKS.includes(g.week) && <Pill tone="warn">نمونهٔ موضوع آشنا</Pill>}
                </div>
                <En className="text-sm text-stone-600">{g.titleEn}</En>
                <p className="mt-1">
                  <span className="font-semibold">کار پایانی هفته: </span>
                  {g.exitFa}
                </p>

                {adjust && (
                  <div className="mt-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm">
                    <p className="font-semibold">تنظیم‌شده بر اساس مرور دوهفته‌ای بلوک {fa(block - 1)}:</p>
                    <ul className="list-disc ps-5">
                      {adjust.priorities.map((x, i) => (
                        <li key={i}>
                          <En block={false}>{x}</En>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {imported ? (
                  <ul className="mt-3 space-y-1">
                    {weekDays.map((d) => {
                      const p = progress.get(d.id);
                      const frac = dayFraction(p, d.dayNum);
                      const state = p?.completedOn ? 'done' : frac > 0 || (p && Object.keys(p.steps).length > 0) ? 'doing' : 'todo';
                      return (
                        <li key={d.id}>
                          <Link
                            to={`/lesson/${d.id}`}
                            className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white px-3 py-2 hover:bg-brand-soft"
                          >
                            <span className="min-w-0">
                              <span className="text-stone-600">روز {fa(d.dayNum)} · </span>
                              <span className="font-semibold">{d.titleFa}</span>
                              {d.dayNum === 6 && <span className="text-stone-600"> (سنجش)</span>}
                            </span>
                            <span className="shrink-0 text-sm">
                              {state === 'done' && p ? (
                                <Pill tone="good">
                                  ✓ {MODE_FA[p.mode].split(' ')[0]} · {fa(realMinutes(p))} دقیقه
                                </Pill>
                              ) : state === 'doing' ? (
                                <Pill tone="brand">نیمه‌تمام ({fa(Math.round(frac * 100))}٪)</Pill>
                              ) : d.id === current?.id ? (
                                <Pill tone="brand">بعدی</Pill>
                              ) : (
                                <Pill>شروع نشده</Pill>
                              )}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="mt-3 rounded-xl bg-stone-100 p-3 text-sm">
                    <p>
                      برای باز شدن این هفته، فایل <strong>بلوک {fa(block)}</strong> را وارد کن؛ شامل دوازده روز با شناسه‌های{' '}
                      <En block={false}>{ids[0]}</En> تا <En block={false}>{ids[11]}</En>.
                    </p>
                    <p className="mt-1">
                      <Link className="font-semibold text-brand-dark underline" to="/evidence">
                        ساخت پرامپت دو هفتهٔ بعد
                      </Link>{' '}
                      ·{' '}
                      <Link className="font-semibold text-brand-dark underline" to="/settings">
                        وارد کردن فایل
                      </Link>
                    </p>
                  </div>
                )}
              </Card>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
