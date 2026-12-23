import { useState } from 'react';
import { recordReview } from '../data/repo';
import type { CorrectionRow } from '../data/types';
import { maskPhrase } from '../lib/corrections';
import { fa } from '../lib/dates';
import { CATEGORY_FA, type Category } from '../lib/report';
import { daysOverdue, OFFSETS } from '../lib/scheduler';
import { Button, Card, En, Muted, Pill } from './ui';

export function categoryLabel(c: string): string {
  return c in CATEGORY_FA ? CATEGORY_FA[c as Category] : c === 'phrase' ? 'عبارت' : c || 'سایر';
}

/**
 * One retrieval attempt, said aloud. The answer stays hidden until the learner has
 * tried (or explicitly asks). The learner judges the result; nothing is matched as text.
 */
export function RecallCard({ item, on, onDone }: { item: CorrectionRow; on: string; onDone?: () => void }) {
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const late = daysOverdue(item, on);

  const answer = async (result: 'success' | 'fail') => {
    setBusy(true);
    await recordReview(item.id, result, on);
    setBusy(false);
    setShown(false);
    onDone?.();
  };

  return (
    <Card>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Pill tone="brand">{categoryLabel(item.category)}</Pill>
        <Pill>
          مرحلهٔ {fa(item.stage + 1)} از {fa(OFFSETS.length)}
        </Pill>
        {late > 0 && <Pill tone="warn">{fa(late)} روز از موعد گذشته؛ فقط همین یک بار می‌آید</Pill>}
      </div>

      {item.kind === 'correction' ? (
        <>
          <Muted>این جمله شنیده شده بود. شکل درستش را بلند بگو و یک جملهٔ تازه با همان الگو بساز:</Muted>
          <En className="my-2 text-lg font-semibold">{item.original || '—'}</En>
        </>
      ) : (
        <>
          <Muted>این عبارت را به یاد بیاور و در یک جملهٔ تازه بلند بگو:</Muted>
          {item.cueFa ? <p className="my-2 text-lg font-semibold">{item.cueFa}</p> : null}
          <En className="my-2 text-lg font-semibold tracking-wider">{maskPhrase(item.correction)}</En>
        </>
      )}

      {!shown ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => setShown(true)}>
            بلند گفتم؛ پاسخ را ببینم
          </Button>
          <Button variant="ghost" onClick={() => setShown(true)}>
            یادم نمی‌آید، نشان بده
          </Button>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          <div className="rounded-xl bg-brand-soft p-3">
            <En className="text-lg font-semibold">{item.correction}</En>
            {item.reason ? (
              <p dir="auto" className="mt-1 text-sm text-stone-700">
                {item.reason}
              </p>
            ) : null}
            {item.example ? (
              <En className="mt-1 text-sm text-stone-700">
                <span className="font-semibold">Your example: </span>
                {item.example}
              </En>
            ) : null}
          </div>
          <Muted>خودت قضاوت کن. چند جملهٔ درست ممکن است.</Muted>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={busy} onClick={() => void answer('success')}>
              یادم بود
            </Button>
            <Button disabled={busy} onClick={() => void answer('fail')}>
              یادم نبود (فردا دوباره)
            </Button>
          </div>
        </div>
      )}
      <Muted className="mt-3">
        تکرار در جلسه‌ها: {fa(item.occurrences)} · دفعات مرور: {fa(item.reviewAttempts)} (موفق {fa(item.reviewSuccesses)})
      </Muted>
    </Card>
  );
}
