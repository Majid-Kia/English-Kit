import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Check, RUBRIC_KEYS, RUBRIC_LABELS, TextArea } from '../../components/forms';
import { Button, Card, CopyBox, En, H2, Loading, Muted, Notice, PageTitle, Pill } from '../../components/ui';
import { FAMILIAR_WEEKS, weekGoal } from '../../content/route';
import { expectedIds, weeksOfBlock } from '../../content/schema';
import { db } from '../../data/db';
import { useDays, useProgressMap, useToday } from '../../data/hooks';
import { deleteEvidence, nextSessionCounter, saveSummary } from '../../data/repo';
import type { EvidenceRow, TutorRow } from '../../data/types';
import { fa, formatFa } from '../../lib/dates';
import { buildFamiliarPrompt, buildNextBlockPrompt, nextUnfilledBlock, sessionIdFor } from '../../lib/prompts';
import { buildSummary, DECISION_FA } from '../../lib/rules';
import { toast } from '../../state/ui';
import { emptyEvidence, EvidenceForm, TutorForm } from './forms';

const show = (v: number | boolean | null, unit = '') =>
  v === null ? '—' : typeof v === 'boolean' ? (v ? 'بله' : 'نه') : `${fa(v)}${unit}`;

function EvidenceSummary({ e }: { e: EvidenceRow }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
      <div><dt className="text-stone-600">شروع مستقل</dt><dd className="font-semibold">{show(e.openingSeconds, ' ثانیه')}</dd></div>
      <div><dt className="text-stone-600">پیگیری‌ها</dt><dd className="font-semibold">{e.followUps === null ? '—' : `${fa(e.followUps)} از ۲`}</dd></div>
      <div><dt className="text-stone-600">یادداشت جلوی چشم</dt><dd className="font-semibold">{show(e.usedNotes)}</dd></div>
      <div><dt className="text-stone-600">شروع دوباره</dt><dd className="font-semibold">{show(e.restarts)}</dd></div>
      <div><dt className="text-stone-600">جزئیات مشخص</dt><dd className="font-semibold">{show(e.concreteDetail)}</dd></div>
      <div><dt className="text-stone-600">شنیدار (کلی / جزئی)</dt><dd className="font-semibold">{show(e.gist)} / {show(e.detail)}</dd></div>
      {RUBRIC_KEYS.map((k) => (
        <div key={k}><dt className="text-stone-600">{RUBRIC_LABELS[k].fa}</dt><dd className="font-semibold">{show(e.rubric[k])}</dd></div>
      ))}
    </dl>
  );
}

function WeekCard({ week, dayId, rows }: { week: number; dayId: string | null; rows: EvidenceRow[] }) {
  const on = useToday();
  const [editing, setEditing] = useState<'day6' | 'familiar' | null>(null);
  const [familiarId, setFamiliarId] = useState<string | null>(null);
  const day6 = rows.find((r) => r.kind === 'day6');
  const familiar = rows.find((r) => r.kind === 'familiar');
  const wantsFamiliar = FAMILIAR_WEEKS.includes(week);
  const goal = weekGoal(week);

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-lg font-bold">هفتهٔ {fa(week)}: {goal.titleFa}</h3>
        {day6 ? <Pill tone="good">نمونهٔ روز ششم ثبت شده</Pill> : <Pill>نمونهٔ روز ششم ثبت نشده</Pill>}
      </div>
      <Muted>{goal.exitFa}</Muted>

      <div className="mt-3 space-y-3">
        {day6 && editing !== 'day6' && <EvidenceSummary e={day6} />}
        {day6?.notes && editing !== 'day6' && <p dir="auto" className="text-sm">{day6.notes}</p>}
        {editing === 'day6' ? (
          <EvidenceForm initial={day6 ?? emptyEvidence(week, 'day6', dayId)} onSaved={() => setEditing(null)} />
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setEditing('day6')}>{day6 ? 'ویرایش نمونهٔ روز ششم' : 'ثبت دستی نمونهٔ روز ششم'}</Button>
            {day6 && (
              <Button variant="ghost" onClick={() => void deleteEvidence(day6.id)}>
                حذف این ثبت
              </Button>
            )}
          </div>
        )}
      </div>

      {wantsFamiliar && (
        <div className="mt-4 space-y-3 border-t border-stone-200 pt-3">
          <h4 className="font-bold">نمونهٔ «موضوع آشنا» (هفته‌های ۱، ۴، ۸ و ۱۲)</h4>
          <Muted>یک نمونهٔ دودقیقه‌ای دربارهٔ موضوعی آشنا ولی با محتوای تازه، تا بتوان این چهار هفته را با هم مقایسه کرد.</Muted>
          {familiar && editing !== 'familiar' && <EvidenceSummary e={familiar} />}
          {familiarId ? (
            <CopyBox text={buildFamiliarPrompt(familiarId, week)} label="کپی پرامپت نمونه" concealed />
          ) : (
            <Button
              onClick={() =>
                void (async () => {
                  setFamiliarId(sessionIdFor(on, await nextSessionCounter(null)));
                })()
              }
            >
              ساخت پرامپت نمونه
            </Button>
          )}
          {editing === 'familiar' ? (
            <EvidenceForm initial={familiar ?? emptyEvidence(week, 'familiar', null)} showListening={false} onSaved={() => setEditing(null)} />
          ) : (
            <Button onClick={() => setEditing('familiar')}>{familiar ? 'ویرایش نمونهٔ آشنا' : 'ثبت نتیجهٔ نمونهٔ آشنا'}</Button>
          )}
        </div>
      )}
    </Card>
  );
}

function Trends({ rows }: { rows: EvidenceRow[] }) {
  const day6 = rows.filter((r) => r.kind === 'day6').sort((a, b) => a.week - b.week);
  const familiar = rows.filter((r) => r.kind === 'familiar').sort((a, b) => a.week - b.week);
  const data = day6.map((r) => ({
    week: r.week,
    completion: r.rubric.completion,
    structure: r.rubric.structure,
    grammar: r.rubric.grammar,
    interaction: r.rubric.interaction,
    opening: r.openingSeconds,
  }));
  const rubricWeeks = data.filter((d) => RUBRIC_KEYS.some((k) => d[k] !== null)).length;
  const openingWeeks = data.filter((d) => d.opening !== null).length;
  const colors: Record<string, string> = { completion: '#0f5f56', structure: '#b45309', grammar: '#1d4ed8', interaction: '#9d174d' };
  const table = (list: EvidenceRow[], caption: string) => (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[36rem] border-collapse text-sm">
        <caption className="mb-1 text-start font-semibold">{caption}</caption>
        <thead>
          <tr className="border-b border-stone-300 text-start">
            <th scope="col" className="p-1 text-start">هفته</th>
            <th scope="col" className="p-1 text-start">شروع (ث)</th>
            <th scope="col" className="p-1 text-start">پیگیری</th>
            <th scope="col" className="p-1 text-start">شروع دوباره</th>
            {RUBRIC_KEYS.map((k) => (
              <th key={k} scope="col" className="p-1 text-start">{RUBRIC_LABELS[k].fa}</th>
            ))}
            <th scope="col" className="p-1 text-start">شنیدار</th>
          </tr>
        </thead>
        <tbody>
          {list.map((r) => (
            <tr key={r.id} className="border-b border-stone-200">
              <th scope="row" className="p-1 text-start">{fa(r.week)}</th>
              <td className="p-1">{show(r.openingSeconds)}</td>
              <td className="p-1">{show(r.followUps)}</td>
              <td className="p-1">{show(r.restarts)}</td>
              {RUBRIC_KEYS.map((k) => (
                <td key={k} className="p-1">{show(r.rubric[k])}</td>
              ))}
              <td className="p-1">{show(r.gist)} / {show(r.detail)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <Card>
      <H2>روند</H2>
      <Muted>فقط مقدارهای دیده‌شده نمایش داده می‌شود (— یعنی ثبت نشده) و فقط کارهای همسان با هم مقایسه می‌شوند.</Muted>
      {day6.length === 0 ? (
        <p className="mt-3">هنوز نمونه‌ای از روز ششم ثبت نشده است. اولین نمونه در پایان هفتهٔ اول می‌آید.</p>
      ) : (
        <div className="mt-3 space-y-4">
          {rubricWeeks >= 2 ? (
            <figure>
              <figcaption className="mb-1 text-sm font-semibold">چهار قضاوت روز ششم در هفته‌ها (۰ تا ۲). جدول پایین همین داده را به‌صورت متن دارد.</figcaption>
              <div dir="ltr" className="h-64 w-full" role="img" aria-label="نمودار خطی چهار قضاوت روز ششم بر حسب هفته؛ داده‌ها در جدول بعدی آمده است.">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#d6d3d1" />
                    <XAxis dataKey="week" tickFormatter={(w: number) => `هفتهٔ ${fa(w)}`} />
                    <YAxis domain={[0, 2]} ticks={[0, 1, 2]} allowDecimals={false} />
                    <Tooltip labelFormatter={(w) => `هفتهٔ ${fa(Number(w))}`} />
                    <Legend />
                    {RUBRIC_KEYS.map((k) => (
                      <Line key={k} type="linear" dataKey={k} name={RUBRIC_LABELS[k].fa} stroke={colors[k]} strokeWidth={2} dot={{ r: 4 }} connectNulls={false} isAnimationActive={false} />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </figure>
          ) : (
            <Notice>برای نمودار دست‌کم دو هفته با قضاوت ثبت‌شده لازم است؛ فعلاً جدول را ببین.</Notice>
          )}
          {openingWeeks >= 2 && (
            <figure>
              <figcaption className="mb-1 text-sm font-semibold">طول شروع مستقل (ثانیه) در نمونه‌های روز ششم</figcaption>
              <div dir="ltr" className="h-48 w-full" role="img" aria-label="نمودار خطی طول شروع مستقل بر حسب هفته؛ داده‌ها در جدول بعدی آمده است.">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#d6d3d1" />
                    <XAxis dataKey="week" tickFormatter={(w: number) => `هفتهٔ ${fa(w)}`} />
                    <YAxis />
                    <Tooltip labelFormatter={(w) => `هفتهٔ ${fa(Number(w))}`} />
                    <Line type="linear" dataKey="opening" name="شروع مستقل (ثانیه)" stroke="#0f5f56" strokeWidth={2} dot={{ r: 4 }} connectNulls={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </figure>
          )}
          {table(day6, 'نمونه‌های روز ششم')}
          {familiar.length > 0 && table(familiar, 'نمونه‌های موضوع آشنا (هفته‌های ۱، ۴، ۸، ۱۲)')}
        </div>
      )}
    </Card>
  );
}

function TutorSection({ sessions }: { sessions: TutorRow[] }) {
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <div className="flex items-center justify-between gap-2">
        <H2>جلسه‌های معلم ({fa(sessions.length)})</H2>
        <Button aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'بستن' : 'ثبت جلسهٔ معلم'}
        </Button>
      </div>
      <Muted>جلسهٔ هفتگی با معلم جای یک روز یا جای بخش گفتگو را می‌گیرد و یک بار شمرده می‌شود. در روزِ درس، حالت «با معلم» را انتخاب کن.</Muted>
      {open && (
        <div className="mt-3">
          <TutorForm dayId={null} fullHour={false} onSaved={() => setOpen(false)} />
        </div>
      )}
      {sessions.length > 0 && (
        <ul className="mt-3 space-y-2">
          {[...sessions]
            .sort((a, b) => b.date.localeCompare(a.date))
            .map((t) => (
              <li key={t.id} className="rounded-xl border border-stone-200 p-3 text-sm">
                <p className="font-semibold">
                  {formatFa(t.date)}
                  {t.dayId ? <> · <En block={false}>{t.dayId}</En></> : null}
                  {t.minutes !== null ? ` · ${fa(t.minutes)} دقیقه` : ''}
                  {t.fullHour ? ' · کل ساعت' : ''}
                </p>
                {t.strength && <p dir="auto">نقطهٔ قوت: {t.strength}</p>}
                {t.changedSituation && <p dir="auto">موقعیت تغییرکرده: {t.changedSituation}</p>}
                <p className="text-stone-600">
                  سؤال‌های ندیده: {show(t.unseenQuestions)} · پرسش از تصمیم: {show(t.probedDecision)} · {fa(t.corrections.length)} اصلاح
                </p>
              </li>
            ))}
        </ul>
      )}
    </Card>
  );
}

function SummarySection({ blocks }: { blocks: number[] }) {
  const on = useToday();
  const [block, setBlock] = useState(blocks[blocks.length - 1] ?? 1);
  const [text, setText] = useState('');
  const [snippets, setSnippets] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const stored = useLiveQuery(async () => (await db.summaries.get(block)) ?? null, [block]);

  const generate = async (withSnippets: boolean) => {
    const ids = new Set(expectedIds(block));
    const [days, progress, evidence, reports, tutors] = await Promise.all([
      db.days.where('block').equals(block).toArray(),
      db.progress.toArray(),
      db.evidence.toArray(),
      db.reports.toArray(),
      db.tutorSessions.toArray(),
    ]);
    return buildSummary({
      block,
      on,
      days,
      progress,
      evidence,
      reports,
      tutorSessions: tutors.filter((t) => t.dayId && ids.has(t.dayId)).length,
      includeSnippets: withSnippets,
    });
  };

  useEffect(() => {
    if (stored === undefined) return;
    setPrivacy(false);
    setDirty(false);
    if (stored) setText(stored.text);
    else void generate(false).then((s) => setText(s.text));
  }, [stored, block]); // eslint-disable-line react-hooks/exhaustive-deps

  const [wa, wb] = weeksOfBlock(block);
  const approve = async () => {
    const s = await generate(snippets);
    await saveSummary({ block, createdOn: stored?.createdOn ?? on, text: text.trim(), priorities: s.priorities, approved: true, approvedOn: on });
    toast('خلاصه تأیید و ذخیره شد. حالا در پرامپت دو هفتهٔ بعد استفاده می‌شود.', 'success');
  };

  return (
    <Card className="space-y-3">
      <H2>خلاصهٔ دوهفته‌ای</H2>
      <Muted>
        خلاصه‌ای کوتاه و انگلیسی از چیزهایی که واقعاً ثبت شده، برای دادن به نویسندهٔ محتوای دو هفتهٔ بعد. خودت آن را می‌خوانی، ویرایش
        می‌کنی و تأیید می‌کنی؛ برنامه چیزی را جایی نمی‌فرستد.
      </Muted>
      {blocks.length > 1 && (
        <div className="space-y-1">
          <label htmlFor="sum-block" className="block text-sm font-semibold">بلوک</label>
          <select id="sum-block" className="min-h-11 rounded-xl border border-stone-300 bg-white px-3" value={block} onChange={(e) => setBlock(Number(e.target.value))}>
            {blocks.map((b) => (
              <option key={b} value={b}>
                بلوک {fa(b)} (هفته‌های {fa(weeksOfBlock(b)[0])} و {fa(weeksOfBlock(b)[1])})
              </option>
            ))}
          </select>
        </div>
      )}
      <p className="text-sm">
        هفته‌های {fa(wa)} و {fa(wb)} ·{' '}
        {stored?.approved && !dirty ? (
          <Pill tone="good">تأییدشده در {formatFa(stored.approvedOn ?? stored.createdOn)}</Pill>
        ) : (
          <Pill tone="warn">هنوز تأیید نشده</Pill>
        )}
      </p>
      <TextArea
        label="متن خلاصه (قابل ویرایش)"
        value={text}
        onChange={(v) => {
          setText(v);
          setDirty(true);
          setPrivacy(false);
        }}
        en
        rows={14}
        maxLength={8000}
      />
      <Check checked={snippets} onChange={setSnippets} label="هنگام بازسازی، نمونهٔ جمله‌های خودم هم بیاید (پیش‌فرض: فقط دستهٔ خطا، بدون جملهٔ عینی)" />
      <div className="flex flex-wrap gap-2">
        <Button
          onClick={() =>
            void generate(snippets).then((s) => {
              setText(s.text);
              setDirty(true);
              setPrivacy(false);
              toast(s.lowAttendance ? 'از داده‌ها بازسازی شد. کمتر از چهار جلسه ثبت شده؛ این شکست نیست.' : 'از داده‌های ثبت‌شده بازسازی شد.');
            })
          }
        >
          بازسازی از داده‌ها
        </Button>
      </div>
      <Notice>
        <strong>مرور حریم خصوصی:</strong> پیش از تأیید، نام شرکت، نام آدم‌ها، جزئیات مصاحبه‌های واقعی و هر چیز خصوصی را از متن پاک کن.
      </Notice>
      <Check checked={privacy} onChange={setPrivacy} label="متن را خواندم؛ چیز خصوصی یا نادرستی در آن نیست و فقط شامل مشاهده‌های واقعی است." />
      <Button variant="primary" disabled={!privacy || !text.trim()} onClick={() => void approve()}>
        تأیید و ذخیرهٔ خلاصه
      </Button>
      <details>
        <summary className="cursor-pointer text-sm font-semibold">قاعده‌های تصمیم دوهفته‌ای</summary>
        <ul className="mt-2 list-disc space-y-1 ps-5 text-sm">
          <li>اگر یک مشکل در دو نمونهٔ مستقل جلوی فهم را بگیرد: {DECISION_FA.focus}.</li>
          <li>اگر {DECISION_FA.extend}.</li>
          <li>در غیر این صورت: {DECISION_FA.hold}.</li>
          <li>{DECISION_FA['no-evidence']}.</li>
          <li>هم‌زمان فقط دو اولویت؛ با کمتر از چهار جلسه، مهارت اصلیِ جامانده حفظ و کارهای اختیاری کوتاه می‌شود.</li>
        </ul>
      </details>
    </Card>
  );
}

function NextBlockSection({ blocks }: { blocks: number[] }) {
  const days = useDays();
  const summaries = useLiveQuery(() => db.summaries.toArray(), []);
  const progress = useProgressMap();
  const [full, setFull] = useState(false);
  if (!days || !summaries || !progress) return null;
  const next = nextUnfilledBlock(blocks);
  const last = blocks.length ? Math.max(...blocks) : null;
  const approved = summaries.find((s) => s.block === last && s.approved) ?? null;
  const lastIds = last ? expectedIds(last) : [];
  const lastDone = lastIds.filter((id) => progress.get(id)?.completedOn).length;
  const prompt = buildNextBlockPrompt({ importedBlocks: blocks, days, approvedSummary: approved?.text ?? null, fullLastBlock: full });

  return (
    <Card className="space-y-3">
      <H2>{next ? `پرامپت ساخت دو هفتهٔ بعد (بلوک ${fa(next)})` : 'پرامپت مقایسهٔ پایانی'}</H2>
      {next ? (
        <p>
          هفته‌های {fa(weeksOfBlock(next)[0])} و {fa(weeksOfBlock(next)[1])}: «{weekGoal(weeksOfBlock(next)[0]).titleFa}» و «
          {weekGoal(weeksOfBlock(next)[1]).titleFa}».
        </p>
      ) : (
        <p>هر شش بلوک وارد شده است. این پرامپت به‌جای هفتهٔ سیزدهم، یک مقایسهٔ پایانی و پیشنهاد چرخهٔ بعد می‌خواهد.</p>
      )}
      {last !== null && lastDone < 12 && (
        <Notice>
          از بلوک {fa(last)} تا حالا {fa(lastDone)} درس از ۱۲ کامل شده است. بهتر است بعد از روز دوازدهم این پرامپت را بسازی؛ ولی زودتر هم
          ممکن است.
        </Notice>
      )}
      {approved ? (
        <Notice tone="good">خلاصهٔ تأییدشدهٔ بلوک {fa(approved.block)} در پرامپت گذاشته می‌شود.</Notice>
      ) : (
        <Notice tone="warn">
          خلاصهٔ تأییدشده‌ای برای بلوک {last ? fa(last) : '—'} نیست. پرامپت بدون شواهد ساخته می‌شود و از نویسنده می‌خواهد سختی را ثابت
          نگه دارد. برای نتیجهٔ بهتر اول خلاصهٔ بالا را تأیید کن.
        </Notice>
      )}
      <Check checked={full} onChange={setFull} label="JSON کامل آخرین بلوک هم ضمیمه شود (طولانی‌تر؛ پیش‌فرض فقط فهرست کوتاه هدف‌ها و موضوع‌هاست)" />
      <CopyBox text={prompt} label="کپی پرامپت" big />
      <ol className="list-decimal space-y-1 ps-5 text-sm">
        <li>پرامپت را در Claude یا ChatGPT جای‌گذاری کن.</li>
        <li>خروجی باید یک فایل JSON باشد (بدون توضیح و بدون ```). آن را در یک فایل با پسوند <En block={false}>.json</En> ذخیره کن یا متنش را کپی کن.</li>
        <li>
          در{' '}
          <Link className="font-semibold text-brand-dark underline" to="/settings">
            تنظیمات ← افزودن محتوای دو هفتهٔ بعد
          </Link>{' '}
          واردش کن. برنامه پیش از ذخیره آن را بررسی می‌کند و پیشرفتت دست نمی‌خورد.
        </li>
      </ol>
    </Card>
  );
}

export default function EvidencePage() {
  const days = useDays();
  const evidence = useLiveQuery(() => db.evidence.toArray(), []);
  const tutors = useLiveQuery(() => db.tutorSessions.toArray(), []);
  const blocks = useLiveQuery(async () => (await db.blocks.toArray()).map((b) => b.block).sort((a, b) => a - b), []);
  if (!days || !evidence || !tutors || !blocks) return <Loading />;
  const weeks = [...new Set(days.map((d) => d.week))].sort((a, b) => a - b);

  return (
    <div className="space-y-4">
      <PageTitle sub="شاهد، نه نمرهٔ کلی. فقط چیزهایی که واقعاً دیده یا اندازه گرفته شده ثبت می‌شود.">شواهد پیشرفت</PageTitle>
      <Trends rows={evidence} />
      <section aria-labelledby="weeks-h" className="space-y-3">
        <H2 id="weeks-h">شواهد هفتگی</H2>
        {weeks.map((w) => (
          <WeekCard key={w} week={w} dayId={days.find((d) => d.week === w && d.dayNum === 6)?.id ?? null} rows={evidence.filter((e) => e.week === w)} />
        ))}
      </section>
      <TutorSection sessions={tutors} />
      <SummarySection blocks={blocks} />
      <NextBlockSection blocks={blocks} />
    </div>
  );
}
