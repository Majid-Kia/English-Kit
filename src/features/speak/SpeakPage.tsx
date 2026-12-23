import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { Segmented } from '../../components/forms';
import { Button, Card, CopyBox, En, H2, Loading, Muted, Notice, PageTitle } from '../../components/ui';
import { db } from '../../data/db';
import { useCorrections, useSettings, useToday } from '../../data/hooks';
import { nextSessionCounter } from '../../data/repo';
import { pickTargets, toPromptTarget } from '../../lib/corrections';
import { fa, formatFa } from '../../lib/dates';
import { buildSessionPrompt, pickContext, SESSION_TYPE_FA, sessionIdFor, type SessionType } from '../../lib/prompts';
import { ReportImport } from '../report/ReportImport';

const KEY = 'eck-free-session';

interface Pending {
  sessionId: string;
  type: SessionType;
  minutes: number;
  context: string;
}

function loadPending(): Pending | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Pending) : null;
  } catch {
    return null;
  }
}

/**
 * Free practice outside the daily lesson: recurring interviews and conversations.
 * Each session gets a new starting context and unseen follow-ups; there is never a script.
 */
export default function SpeakPage() {
  const on = useToday();
  const settings = useSettings();
  const corrections = useCorrections();
  const past = useLiveQuery(async () => (await db.reports.toArray()).filter((r) => r.sessionId.startsWith('s-')), []);
  const [type, setType] = useState<SessionType>('interview');
  const [minutes, setMinutes] = useState('20');
  const [pending, setPending] = useState<Pending | null>(() => loadPending());

  useEffect(() => {
    try {
      if (pending) sessionStorage.setItem(KEY, JSON.stringify(pending));
      else sessionStorage.removeItem(KEY);
    } catch {
      /* optional */
    }
  }, [pending]);

  if (!corrections || !past) return <Loading />;

  const create = async () => {
    const context = pickContext(type, settings.recentContexts);
    const n = await nextSessionCounter(context);
    setPending({ sessionId: sessionIdFor(on, n), type, minutes: Number(minutes), context });
  };

  const targets = pickTargets(corrections).map(toPromptTarget);

  return (
    <div className="space-y-4">
      <PageTitle sub="هر وقت خواستی، جدا از درس روز. هر جلسه سؤال‌های تازه و پیگیری‌های ندیده دارد؛ هیچ متن آماده‌ای در کار نیست.">
        گفتگو و مصاحبهٔ آزاد
      </PageTitle>

      {!pending ? (
        <Card className="space-y-4">
          <H2>جلسهٔ تازه</H2>
          <Segmented<SessionType>
            legend="نوع جلسه"
            options={(Object.keys(SESSION_TYPE_FA) as SessionType[]).map((k) => ({ value: k, label: SESSION_TYPE_FA[k] }))}
            value={type}
            onChange={setType}
          />
          <Segmented
            legend="مدت"
            options={[
              { value: '10', label: '۱۰ دقیقه' },
              { value: '20', label: '۲۰ دقیقه' },
              { value: '30', label: '۳۰ دقیقه' },
            ]}
            value={minutes}
            onChange={setMinutes}
          />
          <Muted>همه‌چیز مصاحبهٔ کاری نیست؛ گفتگوی روزمره هم به همان اندازه تمرین است.</Muted>
          <Button variant="primary" big onClick={() => void create()}>
            ساخت پرامپت جلسه
          </Button>
        </Card>
      ) : (
        <>
          <Card className="space-y-3">
            <H2>
              {SESSION_TYPE_FA[pending.type]} · {fa(pending.minutes)} دقیقه
            </H2>
            <Muted>
              شناسهٔ جلسه: <En block={false}>{pending.sessionId}</En>. پرامپت را نخوان؛ کپی کن، در ChatGPT Voice یا Claude بفرست و
              شروع کن. در پایان بگو <En block={false}>“report”</En>.
            </Muted>
            <CopyBox
              text={buildSessionPrompt({ sessionId: pending.sessionId, type: pending.type, minutes: pending.minutes, context: pending.context, targets })}
              label="کپی پرامپت جلسه"
              concealed
              big
            />
            {targets.length > 0 && <Muted>{fa(targets.length)} هدف تکرارشونده از اصلاح‌های تأییدشده در پرامپت هست.</Muted>}
          </Card>
          <Card>
            <H2>گزارش جلسه</H2>
            <ReportImport sessionId={pending.sessionId} onMerged={() => setPending(null)} />
          </Card>
          <Button variant="ghost" onClick={() => setPending(null)}>
            بستن این جلسه (بدون گزارش)
          </Button>
        </>
      )}

      <section aria-labelledby="past-h">
        <H2 id="past-h">جلسه‌های ثبت‌شده ({fa(past.length)})</H2>
        {past.length === 0 ? (
          <Muted>هنوز گزارشی از جلسهٔ آزاد ثبت نشده است.</Muted>
        ) : (
          <ul className="space-y-2">
            {[...past]
              .sort((a, b) => b.importedOn.localeCompare(a.importedOn))
              .map((r) => (
                <li key={r.id} className="rounded-2xl border border-stone-200 bg-white p-3">
                  <p className="text-sm text-stone-600">
                    {formatFa(r.importedOn)} · <En block={false}>{r.sessionId}</En>
                  </p>
                  {r.data.strength ? (
                    <p dir="auto">{r.data.strength}</p>
                  ) : (
                    <Muted>نقطهٔ قوتی ثبت نشده است.</Muted>
                  )}
                  <p className="text-sm text-stone-600">{fa(r.data.corrections.length)} اصلاح</p>
                </li>
              ))}
          </ul>
        )}
      </section>
      <Notice>این برنامه به هیچ سرویسی وصل نمی‌شود؛ پرامپت و گزارش را خودت دستی جابه‌جا می‌کنی.</Notice>
    </div>
  );
}
