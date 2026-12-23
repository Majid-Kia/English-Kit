import { useState } from 'react';
import { Segmented, TextField } from '../../components/forms';
import { categoryLabel, RecallCard } from '../../components/RecallCard';
import { Button, Card, En, H2, Loading, Muted, Notice, PageTitle, Pill } from '../../components/ui';
import { useCorrections, useRecallQueue, useSettings, useToday } from '../../data/hooks';
import { addCorrection, archiveCorrection, mergeCorrections, unarchiveCorrection, updateCorrection } from '../../data/repo';
import type { CorrectionRow } from '../../data/types';
import { fa, formatFa } from '../../lib/dates';
import { CATEGORIES, CATEGORY_FA } from '../../lib/report';
import { toast } from '../../state/ui';

function CategorySelect({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-semibold">
        دسته
      </label>
      <select id={id} className="min-h-11 rounded-xl border border-stone-300 bg-white px-3" value={value} onChange={(e) => onChange(e.target.value)}>
        {CATEGORIES.map((k) => (
          <option key={k} value={k}>
            {CATEGORY_FA[k]}
          </option>
        ))}
      </select>
    </div>
  );
}

function AddForm({ on }: { on: string }) {
  const [kind, setKind] = useState<'correction' | 'phrase'>('correction');
  const [original, setOriginal] = useState('');
  const [correction, setCorrection] = useState('');
  const [reason, setReason] = useState('');
  const [cueFa, setCueFa] = useState('');
  const [category, setCategory] = useState('other');
  const save = async () => {
    if (!correction.trim()) return;
    await addCorrection({
      kind,
      original: kind === 'correction' ? original : '',
      correction,
      reason,
      cueFa,
      category: kind === 'phrase' ? 'phrase' : category,
      source: 'manual',
      on,
    });
    toast('ذخیره شد؛ اولین یادآوری فردا است.', 'success');
    setOriginal('');
    setCorrection('');
    setReason('');
    setCueFa('');
  };
  return (
    <div className="space-y-3">
      <Segmented
        legend="چه چیزی اضافه می‌کنی؟"
        options={[
          { value: 'correction', label: 'اصلاح یک جمله' },
          { value: 'phrase', label: 'یک عبارت به‌دردبخور' },
        ]}
        value={kind}
        onChange={setKind}
      />
      {kind === 'correction' && <TextField label="جملهٔ خودت (همان‌طور که گفتی)" value={original} onChange={setOriginal} en />}
      <TextField label={kind === 'correction' ? 'کمترین اصلاح لازم' : 'عبارت'} value={correction} onChange={setCorrection} en />
      {kind === 'correction' ? (
        <>
          <TextField label="دلیل کوتاه" value={reason} onChange={setReason} />
          <CategorySelect id="add-cat" value={category} onChange={setCategory} />
        </>
      ) : (
        <TextField label="یادآور فارسی (اختیاری)" value={cueFa} onChange={setCueFa} />
      )}
      <Button variant="primary" disabled={!correction.trim()} onClick={() => void save()}>
        افزودن به یادآوری
      </Button>
    </div>
  );
}

function ItemRow({ row, others, on }: { row: CorrectionRow; others: CorrectionRow[]; on: string }) {
  const [mode, setMode] = useState<'view' | 'edit' | 'merge' | 'now'>('view');
  const [original, setOriginal] = useState(row.original);
  const [correction, setCorrection] = useState(row.correction);
  const [reason, setReason] = useState(row.reason);
  const [category, setCategory] = useState(row.category);
  const [mergeInto, setMergeInto] = useState('');
  const sameKind = others.filter((o) => o.kind === row.kind && o.id !== row.id);

  if (mode === 'now') {
    return (
      <li>
        <RecallCard item={row} on={on} onDone={() => setMode('view')} />
        <div className="mt-1">
          <Button variant="ghost" onClick={() => setMode('view')}>
            بستن
          </Button>
        </div>
      </li>
    );
  }

  return (
    <li className="rounded-2xl border border-stone-200 bg-white p-3">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <Pill tone="brand">{categoryLabel(row.category)}</Pill>
        {row.target && <Pill tone="warn">هدف گفتگو</Pill>}
        <span className="text-xs text-stone-600">
          {row.status === 'active' && row.nextDue ? `یادآوری بعدی: ${formatFa(row.nextDue)}` : 'بایگانی'}
        </span>
      </div>
      {mode === 'edit' ? (
        <div className="space-y-3">
          {row.kind === 'correction' && <TextField label="جملهٔ خودت" value={original} onChange={setOriginal} en />}
          <TextField label={row.kind === 'correction' ? 'اصلاح' : 'عبارت'} value={correction} onChange={setCorrection} en />
          <TextField label="دلیل کوتاه" value={reason} onChange={setReason} />
          {row.kind === 'correction' && <CategorySelect id={`cat-${row.id}`} value={CATEGORIES.includes(category as never) ? category : 'other'} onChange={setCategory} />}
          <div className="flex gap-2">
            <Button
              variant="primary"
              disabled={!correction.trim()}
              onClick={() => {
                void updateCorrection(row.id, { original: original.trim(), correction: correction.trim(), reason: reason.trim(), category });
                setMode('view');
              }}
            >
              ذخیره
            </Button>
            <Button onClick={() => setMode('view')}>انصراف</Button>
          </div>
        </div>
      ) : (
        <>
          <En>
            {row.original && (
              <>
                <span className="text-stone-500 line-through decoration-stone-400">{row.original}</span>
                {' → '}
              </>
            )}
            <span className="font-semibold">{row.correction}</span>
          </En>
          {row.reason && (
            <p dir="auto" className="text-sm text-stone-600">
              {row.reason}
            </p>
          )}
          <p className="mt-1 text-xs text-stone-600">
            تکرار در جلسه‌ها (بسامد خطا): {fa(row.occurrences)} · دفعات مرور: {fa(row.reviewAttempts)} (موفق {fa(row.reviewSuccesses)}) · اولین بار:{' '}
            {formatFa(row.createdOn)}
          </p>
        </>
      )}

      {mode === 'merge' && (
        <div className="mt-3 space-y-2 rounded-xl bg-stone-100 p-3">
          <label htmlFor={`merge-${row.id}`} className="block text-sm font-semibold">
            این مورد با کدام یکی شود؟ (بسامدها جمع می‌شوند و این ردیف حذف می‌شود)
          </label>
          <select
            id={`merge-${row.id}`}
            dir="ltr"
            className="en min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3"
            value={mergeInto}
            onChange={(e) => setMergeInto(e.target.value)}
          >
            <option value="">—</option>
            {sameKind.map((o) => (
              <option key={o.id} value={o.id}>
                {o.original ? `${o.original} → ` : ''}
                {o.correction}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <Button
              variant="primary"
              disabled={!mergeInto}
              onClick={() => {
                void mergeCorrections(mergeInto, row.id);
                toast('دو مورد یکی شد.', 'success');
              }}
            >
              ادغام
            </Button>
            <Button onClick={() => setMode('view')}>انصراف</Button>
          </div>
        </div>
      )}

      {mode === 'view' && (
        <div className="mt-2 flex flex-wrap gap-1">
          {row.status === 'active' ? (
            <>
              <Button variant="ghost" onClick={() => setMode('now')}>
                الان مرور کن
              </Button>
              {row.kind === 'correction' && (
                <Button variant="ghost" aria-pressed={row.target} onClick={() => void updateCorrection(row.id, { target: !row.target })}>
                  {row.target ? 'برداشتن از هدف‌ها' : 'هدف گفتگو کن'}
                </Button>
              )}
              <Button variant="ghost" onClick={() => setMode('edit')}>
                ویرایش
              </Button>
              {sameKind.length > 0 && (
                <Button variant="ghost" onClick={() => setMode('merge')}>
                  ادغام
                </Button>
              )}
              <Button variant="ghost" onClick={() => void archiveCorrection(row.id)}>
                بایگانی
              </Button>
            </>
          ) : (
            <Button variant="ghost" onClick={() => void unarchiveCorrection(row.id, on)}>
              برگرداندن به یادآوری
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

export default function ReviewPage() {
  const on = useToday();
  const rows = useCorrections();
  const rq = useRecallQueue();
  const settings = useSettings();
  const [adding, setAdding] = useState(false);
  if (!rows || !rq.ready) return <Loading />;

  const active = rows.filter((r) => r.status === 'active').sort((a, b) => (a.nextDue ?? '').localeCompare(b.nextDue ?? ''));
  const archived = rows.filter((r) => r.status === 'archived');
  const item = rq.queue[0];
  const waiting = Math.max(0, rq.dueTotal - rq.queue.length);

  return (
    <div className="space-y-4">
      <PageTitle sub="هر مورد ۱، ۳، ۷، ۱۴ و ۳۰ روز بعد از اولین بار برمی‌گردد. اگر یادت نبود، از فردا دوباره شروع می‌شود.">مرور و یادآوری</PageTitle>

      <section aria-labelledby="due-h" className="space-y-3">
        <H2 id="due-h">یادآوری امروز</H2>
        {item ? (
          <>
            <Muted>
              {fa(rq.queue.length)} مورد مانده · سقف روزانه {fa(settings.dailyCap)} · امروز {fa(rq.reviewedToday)} مورد مرور شده
            </Muted>
            <RecallCard key={item.id} item={item} on={on} />
          </>
        ) : (
          <Notice tone={rq.reviewedToday > 0 ? 'good' : 'info'}>
            {rq.reviewedToday > 0 ? 'یادآوری امروز انجام شد.' : 'امروز موردی سررسید نیست.'}
          </Notice>
        )}
        {waiting > 0 && (
          <Notice>
            {fa(waiting)} مورد دیگر هم سررسید است ولی از سقف روزانه بیشتر است؛ روزهای بعد می‌آیند. (سقف را در تنظیمات می‌توانی عوض کنی.)
          </Notice>
        )}
      </section>

      <Card>
        <div className="flex items-center justify-between gap-2">
          <H2>افزودن دستی</H2>
          <Button aria-expanded={adding} onClick={() => setAdding(!adding)}>
            {adding ? 'بستن' : 'مورد تازه'}
          </Button>
        </div>
        {adding && (
          <div className="mt-3">
            <AddForm on={on} />
          </div>
        )}
      </Card>

      <section aria-labelledby="active-h" className="space-y-2">
        <H2 id="active-h">موارد فعال ({fa(active.length)})</H2>
        {active.length === 0 ? (
          <Muted>هنوز چیزی ثبت نشده است. اصلاح‌ها بعد از وارد کردن گزارشِ گفتگو اینجا می‌آیند.</Muted>
        ) : (
          <ul className="space-y-2">
            {active.map((r) => (
              <ItemRow key={r.id} row={r} others={active} on={on} />
            ))}
          </ul>
        )}
      </section>

      {archived.length > 0 && (
        <details>
          <summary className="cursor-pointer py-2 font-bold">بایگانی ({fa(archived.length)})</summary>
          <ul className="mt-2 space-y-2">
            {archived.map((r) => (
              <ItemRow key={r.id} row={r} others={[]} on={on} />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
