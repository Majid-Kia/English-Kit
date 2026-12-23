import { useEffect, useRef, useState } from 'react';
import { Check, NumberField, Segmented, TextArea } from '../../components/forms';
import { Button, Card, CopyBox, En, H2, Muted, Notice, PageTitle } from '../../components/ui';
import type { BlockFile } from '../../content/schema';
import {
  applyContentImport,
  backupFileName,
  exportBackup,
  markBackupDone,
  parseBackupText,
  parseContentText,
  previewContentImport,
  previewRestore,
  restoreBackup,
  wipeAll,
  type ContentPreview,
  type RestorePreview,
} from '../../data/backup';
import { useSettings } from '../../data/hooks';
import { seedIfNeeded, updateSettings } from '../../data/repo';
import type { Backup } from '../../data/types';
import { downloadText, readFileText } from '../../lib/clipboard';
import { fa, formatFa, isValidISO } from '../../lib/dates';
import { useSpeech } from '../../lib/speech';
import { toast, useUI } from '../../state/ui';

const TABLE_FA: Record<string, string> = {
  blocks: 'بلوک‌های محتوا',
  days: 'درس‌ها',
  progress: 'پیشرفت روزها',
  reports: 'گزارش‌های جلسه',
  corrections: 'اصلاح‌ها و عبارت‌ها',
  reviews: 'سابقهٔ مرور',
  evidence: 'شواهد هفتگی',
  tutorSessions: 'جلسه‌های معلم',
  dayLog: 'تقویم تمرین و استراحت',
  summaries: 'خلاصه‌های دوهفته‌ای',
  settings: 'تنظیمات',
};

function FileOrPaste({ label, onText }: { label: string; onText: (text: string) => void }) {
  const [text, setText] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-3">
      <div>
        <input
          ref={ref}
          type="file"
          accept=".json,application/json,text/plain"
          className="sr-only"
          aria-label={label}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            if (f.size > 8_000_000) {
              toast('این فایل برای یک پشتیبان یا فایل محتوا خیلی بزرگ است.', 'error');
              return;
            }
            void readFileText(f).then(onText, () => toast('خواندن فایل ممکن نشد.', 'error'));
          }}
        />
        <Button onClick={() => ref.current?.click()}>{label}</Button>
      </div>
      <TextArea label="یا متن JSON را اینجا جای‌گذاری کن" value={text} onChange={setText} en rows={4} maxLength={2_000_000} />
      <Button disabled={!text.trim()} onClick={() => onText(text)}>
        بررسی متن
      </Button>
    </div>
  );
}

function Issues({ issues }: { issues: string[] }) {
  return (
    <Notice tone="error">
      <strong>این فایل پذیرفته نشد و هیچ چیزی تغییر نکرد.</strong>
      <ul className="mt-1 list-disc ps-5">
        {issues.map((s, i) => (
          <li key={i} dir="auto">
            {s}
          </li>
        ))}
      </ul>
    </Notice>
  );
}

async function doBackup(): Promise<string> {
  const backup = await exportBackup();
  const text = JSON.stringify(backup);
  if (downloadText(backupFileName(), text)) {
    await markBackupDone();
    toast('فایل پشتیبان ساخته شد. آن را جای امنی نگه دار.', 'success');
  } else {
    toast('دانلود فایل ممکن نشد؛ از «کپی متن پشتیبان» استفاده کن.', 'error');
  }
  return text;
}

function BackupSection() {
  const settings = useSettings();
  const [text, setText] = useState<string | null>(null);
  return (
    <Card className="space-y-3">
      <H2>پشتیبان کامل</H2>
      <p>
        یک فایل نسخه‌دار شامل همه‌چیز: محتوای درس‌ها، پیشرفت، گزارش‌ها، اصلاح‌ها، سابقهٔ مرور، شواهد و تنظیمات. برای جابه‌جایی به دستگاه
        دیگر، همین فایل را آنجا بازیابی کن.
      </p>
      <Muted>آخرین پشتیبان: {settings.lastBackupOn ? formatFa(settings.lastBackupOn) : 'هنوز گرفته نشده'}</Muted>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => void doBackup().then(setText)}>
          دانلود فایل پشتیبان
        </Button>
        <Button onClick={() => void exportBackup().then((b) => setText(JSON.stringify(b)))}>نمایش برای کپی دستی</Button>
      </div>
      {text && <CopyBox text={text} label="کپی متن پشتیبان" />}
    </Card>
  );
}

function RestoreSection() {
  const [issues, setIssues] = useState<string[]>([]);
  const [backup, setBackup] = useState<Backup | null>(null);
  const [preview, setPreview] = useState<RestorePreview | null>(null);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);

  const onText = async (text: string) => {
    setAgree(false);
    const r = parseBackupText(text);
    if (!r.ok) {
      setIssues(r.issues);
      setBackup(null);
      setPreview(null);
      return;
    }
    setIssues([]);
    setBackup(r.value);
    setPreview(await previewRestore(r.value));
  };

  const run = async () => {
    if (!backup) return;
    setBusy(true);
    const ok = await restoreBackup(backup);
    setBusy(false);
    if (ok) {
      toast('بازیابی انجام شد.', 'success');
      setBackup(null);
      setPreview(null);
    }
  };

  return (
    <Card className="space-y-3">
      <H2>بازیابی پشتیبان</H2>
      <Muted>فایل پیش از هر تغییری کامل بررسی می‌شود. فایل خراب، ناقص، تکراری یا با نسخهٔ دیگر رد می‌شود و چیزی عوض نمی‌شود.</Muted>
      {!backup && <FileOrPaste label="انتخاب فایل پشتیبان" onText={(t) => void onText(t)} />}
      {issues.length > 0 && <Issues issues={issues} />}
      {backup && preview && (
        <div className="space-y-3">
          <Notice tone="warn">
            <strong>بازیابی، همهٔ داده‌های فعلی این دستگاه را با محتوای فایل جایگزین می‌کند.</strong>{' '}
            {preview.lost > 0 ? `${fa(preview.lost)} رکوردِ فعلی در این فایل نیست و حذف می‌شود.` : 'همهٔ رکوردهای فعلی در این فایل هم هستند؛ چیزی گم نمی‌شود.'}
          </Notice>
          <p className="text-sm">
            تاریخ ساخت فایل: <En block={false}>{preview.exportedAt}</En>
          </p>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">مقایسهٔ تعداد رکوردها</caption>
              <thead>
                <tr className="border-b border-stone-300">
                  <th scope="col" className="p-1 text-start">بخش</th>
                  <th scope="col" className="p-1 text-start">الان</th>
                  <th scope="col" className="p-1 text-start">بعد از بازیابی</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((r) => (
                  <tr key={r.table} className="border-b border-stone-200">
                    <th scope="row" className="p-1 text-start font-normal">{TABLE_FA[r.table]}</th>
                    <td className="p-1">{fa(r.current)}</td>
                    <td className={`p-1 ${r.incoming < r.current ? 'font-bold text-red-800' : ''}`}>{fa(r.incoming)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button onClick={() => void doBackup()}>اول از وضعیت فعلی پشتیبان بگیر</Button>
          <Check checked={agree} onChange={setAgree} label="می‌دانم داده‌های فعلی جایگزین می‌شوند و می‌خواهم ادامه بدهم." />
          <div className="flex flex-wrap gap-2">
            <Button variant="danger" disabled={!agree || busy} onClick={() => void run()}>
              جایگزینی و بازیابی
            </Button>
            <Button
              onClick={() => {
                setBackup(null);
                setPreview(null);
              }}
            >
              انصراف
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}

function ContentSection() {
  const [issues, setIssues] = useState<string[]>([]);
  const [file, setFile] = useState<BlockFile | null>(null);
  const [preview, setPreview] = useState<ContentPreview | null>(null);
  const [agree, setAgree] = useState(false);

  const onText = async (text: string) => {
    setAgree(false);
    const r = parseContentText(text);
    if (!r.ok) {
      setIssues(r.issues);
      setFile(null);
      setPreview(null);
      return;
    }
    setIssues([]);
    setFile(r.value);
    setPreview(await previewContentImport(r.value));
  };

  const run = async () => {
    if (!file) return;
    if (await applyContentImport(file)) {
      toast(`بلوک ${fa(file.block)} وارد شد. پیشرفت و اصلاح‌ها دست نخوردند.`, 'success');
      setFile(null);
      setPreview(null);
    }
  };

  const destructive = (preview?.replaced.length ?? 0) > 0;

  return (
    <Card className="space-y-3">
      <H2>افزودن محتوای دو هفتهٔ بعد</H2>
      <Muted>
        فقط محتوای درس (فایل JSON یک بلوک دوازده‌روزه). این کار هیچ‌وقت پیشرفت، گزارش‌ها یا اصلاح‌ها را تغییر نمی‌دهد. قالب فایل در{' '}
        <En block={false}>schema/block.schema.json</En> آمده است.
      </Muted>
      {!file && <FileOrPaste label="انتخاب فایل محتوا" onText={(t) => void onText(t)} />}
      {issues.length > 0 && <Issues issues={issues} />}
      {file && preview && (
        <div className="space-y-3">
          <Notice tone="good">
            فایل معتبر است: بلوک {fa(preview.block)}، شناسه‌های <En block={false}>{preview.ids[0]}</En> تا <En block={false}>{preview.ids[11]}</En>.
          </Notice>
          <ul className="list-disc space-y-1 ps-5 text-sm">
            <li>درس تازه: {fa(preview.added)}</li>
            <li>درس موجود و بدون تغییر: {fa(preview.unchanged)}</li>
            <li>درس موجود که محتوایش جایگزین می‌شود: {fa(preview.replaced.length)}</li>
            <li>پیشرفت ثبت‌شده برای این روزها: {fa(preview.progressKept)} مورد (دست نمی‌خورد)</li>
            {preview.missingEnrichment > 0 && <li>{fa(preview.missingEnrichment)} درس «پاسخ ممکن» و «موقعیت تازه» ندارد؛ آن بخش‌ها ساده‌تر نمایش داده می‌شوند.</li>}
          </ul>
          {!preview.consecutive && (
            <Notice tone="warn">
              این بلوک پشت‌سرهم نیست: بلوک بعدیِ مورد انتظار {preview.expectedNext ? fa(preview.expectedNext) : '—'} است. می‌توانی واردش کنی،
              ولی هفته‌های میانی خالی می‌مانند.
            </Notice>
          )}
          {destructive && (
            <>
              <Notice tone="warn">
                محتوای این روزها با فایل تازه جایگزین می‌شود: <En block={false}>{preview.replaced.join(', ')}</En>. اگر مطمئن نیستی، اول
                پشتیبان بگیر.
              </Notice>
              <Button onClick={() => void doBackup()}>اول پشتیبان بگیر</Button>
              <Check checked={agree} onChange={setAgree} label="می‌دانم محتوای این درس‌ها جایگزین می‌شود." />
            </>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={(destructive && !agree) || (preview.added === 0 && !destructive)} onClick={() => void run()}>
              {preview.added === 0 && !destructive ? 'چیزی برای وارد کردن نیست' : 'وارد کن'}
            </Button>
            <Button
              onClick={() => {
                setFile(null);
                setPreview(null);
              }}
            >
              انصراف
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}

function StorageSection() {
  const storage = useUI((s) => s.storage);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [usage, setUsage] = useState<string | null>(null);
  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted, () => setPersisted(null));
    void navigator.storage?.estimate?.().then(
      (e) => e.usage !== undefined && setUsage(`${fa(Math.max(1, Math.round(e.usage / 1024)))} کیلوبایت`),
      () => undefined,
    );
  }, []);
  return (
    <Card className="space-y-2">
      <H2>داده‌ها کجا هستند؟</H2>
      <p>
        همه‌چیز فقط روی همین دستگاه و در حافظهٔ همین مرورگر ذخیره می‌شود. ورود به حساب، سرور، همگام‌سازی ابری و ردیابی وجود ندارد و هیچ
        صدایی ضبط یا ذخیره نمی‌شود.
      </p>
      <ul className="list-disc space-y-1 ps-5 text-sm">
        <li>اگر «داده‌های سایت» را در مرورگر پاک کنی، یا مرورگر در کمبود فضا خودش پاک کند، این داده‌ها از بین می‌روند. هر هفته یک پشتیبان بگیر.</li>
        <li>برای رفتن به دستگاه یا مرورگر دیگر: اینجا پشتیبان بگیر، فایل را خودت منتقل کن و آنجا «بازیابی» را بزن.</li>
        <li>بعد از اولین بار باز شدن، برنامه و داده‌های ذخیره‌شده بدون اینترنت هم کار می‌کنند. ChatGPT Voice و Claude و بعضی صداهای پخش متن اینترنت می‌خواهند.</li>
      </ul>
      <p className="text-sm">
        وضعیت: {storage === 'memory' ? 'فقط حافظهٔ موقت (ذخیرهٔ دائمی در دسترس نیست)' : 'ذخیرهٔ دائمی مرورگر (IndexedDB)'}
        {storage === 'idb' && persisted !== null ? ` · ${persisted ? 'مرورگر قول داده خودکار پاکش نکند' : 'مرورگر ممکن است در کمبود فضا پاکش کند'}` : ''}
        {usage ? ` · حجم تقریبی: ${usage}` : ''}
      </p>
      {storage === 'idb' && persisted === false && (
        <Button
          onClick={() =>
            void navigator.storage?.persist?.().then((ok) => {
              setPersisted(ok);
              toast(ok ? 'مرورگر پذیرفت که داده‌ها را نگه دارد.' : 'مرورگر فعلاً نپذیرفت؛ نصب برنامه روی صفحهٔ اصلی معمولاً کمک می‌کند.');
            })
          }
        >
          درخواست نگه‌داری دائمی
        </Button>
      )}
    </Card>
  );
}

function PreferencesSection() {
  const settings = useSettings();
  const speech = useSpeech(settings.voiceURI);
  const install = useUI((s) => s.installEvent);
  const setInstall = useUI((s) => s.setInstallEvent);
  return (
    <>
      <Card className="space-y-3">
        <H2>یادآوری</H2>
        <NumberField
          label="سقف موارد یادآوری در روز"
          hint="پیش‌فرض ۳. بقیهٔ موارد سررسید به روزهای بعد می‌روند."
          value={settings.dailyCap}
          onChange={(v) => v !== null && v >= 1 && v <= 10 && void updateSettings({ dailyCap: Math.round(v) })}
          min={1}
          max={10}
        />
      </Card>

      <Card className="space-y-3">
        <H2>صدای شنیدار</H2>
        {speech.status === 'checking' && <Muted>در حال پیدا کردن صداها…</Muted>}
        {speech.status === 'unsupported' && <Notice tone="warn">این مرورگر پخش صوتی متن ندارد. در درس‌ها مسیر بدون صدا نمایش داده می‌شود.</Notice>}
        {speech.status === 'no-voice' && <Notice tone="warn">صدای انگلیسی روی این دستگاه پیدا نشد. در درس‌ها مسیر بدون صدا نمایش داده می‌شود.</Notice>}
        {speech.status === 'ready' && (
          <>
            <div className="space-y-1">
              <label htmlFor="voice" className="block text-sm font-semibold">
                صدای انگلیسی
              </label>
              <select
                id="voice"
                dir="ltr"
                className="en min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3"
                value={settings.voiceURI ?? ''}
                onChange={(e) => void updateSettings({ voiceURI: e.target.value || null })}
              >
                <option value="">Automatic ({speech.voice?.name ?? 'default'})</option>
                {speech.voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>
            <Segmented
              legend="سرعت"
              options={[
                { value: '0.75', label: 'آهسته' },
                { value: '0.9', label: 'کمی آهسته' },
                { value: '1', label: 'معمولی' },
                { value: '1.1', label: 'کمی تند' },
              ]}
              value={String(settings.speechRate)}
              onChange={(v) => void updateSettings({ speechRate: Number(v) })}
            />
            <div className="flex gap-2">
              <Button onClick={() => speech.speak('On most days I get ready for work in half an hour.', settings.speechRate)}>آزمایش صدا</Button>
              <Button disabled={!speech.playing} onClick={speech.stop}>
                توقف
              </Button>
            </div>
            {speech.failed && <Notice tone="warn">صدا پخش نشد. صدای دیگری را انتخاب کن.</Notice>}
          </>
        )}
      </Card>

      <Card className="space-y-1">
        <H2>زمان‌سنج درس</H2>
        <Check checked={settings.showTimer} onChange={(v) => void updateSettings({ showTimer: v })} label="نمایش زمان‌سنج در درس" />
        <Check checked={settings.autoTimer} onChange={(v) => void updateSettings({ autoTimer: v })} label="با باز شدن هر بخش، زمان خودکار شروع شود" />
        <Muted>زمان‌سنج اختیاری است. در پایان هر روز می‌توانی دقیقهٔ واقعی را خودت اصلاح کنی.</Muted>
      </Card>

      <Card className="space-y-2">
        <H2>نصب روی دستگاه</H2>
        <p className="text-sm">
          برنامه را می‌توانی مثل یک اپ نصب کنی: در Chrome یا Edge از منوی مرورگر «Install app / افزودن به صفحهٔ اصلی»، و در Safari آیفون از
          «Share ← Add to Home Screen».
        </p>
        {install && (
          <Button
            variant="primary"
            onClick={() =>
              void install.prompt().then(() => {
                setInstall(null);
              })
            }
          >
            نصب برنامه
          </Button>
        )}
      </Card>
    </>
  );
}

function TestTools() {
  const flags = useUI((s) => s.flags);
  const setFlags = useUI((s) => s.setFlags);
  const [date, setDate] = useState(flags.date ?? '');
  return (
    <details className="rounded-2xl border border-stone-200 bg-white p-4">
      <summary className="cursor-pointer font-bold">ابزار آزمون (فقط برای همین زبانهٔ مرورگر)</summary>
      <div className="mt-3 space-y-2">
        <Muted>برای امتحان کردن مسیرهای جایگزین. این‌ها در داده‌های برنامه ذخیره نمی‌شوند و با بستن زبانه از بین می‌روند.</Muted>
        <Check checked={flags.noSpeech} onChange={(v) => setFlags({ noSpeech: v })} label="فرض کن پخش صوتی متن وجود ندارد" />
        <Check checked={flags.noClipboard} onChange={(v) => setFlags({ noClipboard: v })} label="فرض کن کلیپ‌بورد کار نمی‌کند" />
        <Check
          checked={flags.memoryStore}
          onChange={(v) => {
            setFlags({ memoryStore: v });
            toast('برای اعمال، صفحه را تازه کن.');
          }}
          label="فرض کن ذخیره‌سازی دائمی در دسترس نیست (بعد از تازه‌سازی صفحه)"
        />
        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1">
            <label htmlFor="test-date" className="block text-sm font-semibold">
              تاریخ آزمایشی (برای دیدن یادآوری‌های دیرشده)
            </label>
            <input id="test-date" type="date" dir="ltr" className="min-h-11 rounded-xl border border-stone-300 bg-white px-3" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <Button disabled={!isValidISO(date)} onClick={() => setFlags({ date })}>
            اعمال
          </Button>
          <Button
            onClick={() => {
              setDate('');
              setFlags({ date: null });
            }}
          >
            برگشت به امروز
          </Button>
        </div>
        {flags.date && <Notice tone="warn">تاریخ آزمایشی فعال است: {formatFa(flags.date)}. هر چه الان ثبت کنی با این تاریخ ذخیره می‌شود.</Notice>}
      </div>
    </details>
  );
}

function DangerZone() {
  const [agree, setAgree] = useState(false);
  return (
    <details className="rounded-2xl border border-red-200 bg-white p-4">
      <summary className="cursor-pointer font-bold text-red-900">پاک کردن همه‌چیز و شروع از اول</summary>
      <div className="mt-3 space-y-2">
        <p className="text-sm">همهٔ پیشرفت، گزارش‌ها، اصلاح‌ها و محتوای واردشده حذف می‌شود و برنامه با هفته‌های ۱ و ۲ از نو شروع می‌کند. برگشتی ندارد.</p>
        <Button onClick={() => void doBackup()}>اول پشتیبان بگیر</Button>
        <Check checked={agree} onChange={setAgree} label="می‌دانم که همه‌چیز پاک می‌شود." />
        <Button
          variant="danger"
          disabled={!agree}
          onClick={() =>
            void (async () => {
              if (await wipeAll()) {
                await seedIfNeeded();
                setAgree(false);
                toast('همه‌چیز پاک شد و برنامه از نو آماده است.', 'success');
              }
            })()
          }
        >
          پاک کن
        </Button>
      </div>
    </details>
  );
}

export default function SettingsPage() {
  return (
    <div className="space-y-4">
      <PageTitle sub="پشتیبان، محتوای تازه و تنظیمات دستگاه">تنظیمات</PageTitle>
      <StorageSection />
      <BackupSection />
      <RestoreSection />
      <ContentSection />
      <PreferencesSection />
      <TestTools />
      <DangerZone />
    </div>
  );
}
