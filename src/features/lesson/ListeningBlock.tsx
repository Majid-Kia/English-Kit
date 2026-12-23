import { useState } from 'react';
import { Score02, Segmented } from '../../components/forms';
import { Button, Card, CopyBox, En, H2, Muted, Notice } from '../../components/ui';
import { markStep, setListening, updateSettings } from '../../data/repo';
import { hasStep } from '../../lib/lesson';
import { buildReadAloudInstruction } from '../../lib/prompts';
import { splitSentences, useSpeech } from '../../lib/speech';
import { SayButton, StepHeading, type BlockProps } from './shared';

const SPEEDS = [
  { value: '0.75', label: 'آهسته' },
  { value: '0.9', label: 'کمی آهسته' },
  { value: '1', label: 'معمولی' },
  { value: '1.1', label: 'کمی تند' },
] as const;

const SOURCES = [
  { value: 'synthetic', label: 'صدای ماشینی مرورگر' },
  { value: 'read-aloud', label: 'دستیار صوتی متن را خواند' },
  { value: 'real', label: 'صدای واقعی (معلم یا فایل ضبط‌شده)' },
] as const;

/* ───────────── 4. Listening (10 min) ───────────── */

export function ListeningBlock({ day, progress, settings, onDone }: BlockProps) {
  const speech = useSpeech(settings.voiceURI);
  const [plays, setPlays] = useState(0);
  const [fallback, setFallback] = useState(false);
  const [showScript, setShowScript] = useState(false);
  const [showKey, setShowKey] = useState(false);

  const gist = hasStep(progress, 'listening.gist');
  const detail = hasStep(progress, 'listening.detail');
  const scored = hasStep(progress, 'listening.scored');
  const shadow = hasStep(progress, 'listening.shadow');
  const retell = hasStep(progress, 'listening.retell');
  const phase = !gist ? 1 : !detail ? 2 : !scored ? 3 : !shadow ? 4 : !retell ? 5 : 6;

  const noAudio = speech.status === 'unsupported' || speech.status === 'no-voice';
  const useFallback = fallback || noAudio || speech.failed;
  const rate = settings.speechRate;
  const source = progress.listening.source ?? (useFallback ? 'read-aloud' : 'synthetic');
  const script = day.listening.script;
  const sentences = splitSentences(script);
  const mark = (id: string) => void markStep(day.id, id);

  const play = () => {
    if (!progress.listening.source) void setListening(day.id, { source: 'synthetic' });
    speech.speak(script, rate, () => setPlays((n) => n + 1));
  };

  return (
    <div className="space-y-4">
      <Card>
        <H2>پخش متن</H2>
        <Muted>
          این متن برای تمرین ساخته شده و با صدای ماشینیِ همین دستگاه خوانده می‌شود؛ گفتار واقعی نیست. هفته‌ای یک بار می‌توانی
          به‌جایش از صدای واقعی (معلم یا فایلی که خودت داری) استفاده کنی.
        </Muted>

        {speech.status === 'checking' && (
          <p role="status" className="mt-3 text-sm text-stone-600">
            در حال آماده‌کردن صدا… (روی بعضی دستگاه‌ها چند ثانیه طول می‌کشد)
          </p>
        )}
        {noAudio && (
          <div className="mt-3">
            <Notice tone="warn">
              {speech.status === 'unsupported'
                ? 'این مرورگر پخش صوتی متن ندارد.'
                : 'روی این دستگاه صدای انگلیسی برای پخش متن پیدا نشد.'}{' '}
              از مسیر بدون صدا در پایین استفاده کن.
            </Notice>
          </div>
        )}
        {speech.failed && !noAudio && (
          <div className="mt-3">
            <Notice tone="warn">صدا پخش نشد. دوباره امتحان کن، یا از مسیر بدون صدا در پایین استفاده کن.</Notice>
          </div>
        )}

        {!noAudio && (
          <div className="mt-3 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary" disabled={speech.status !== 'ready' || speech.playing} onClick={play}>
                {plays === 0 ? 'پخش' : 'پخش دوباره'}
              </Button>
              <Button disabled={!speech.playing} onClick={speech.stop}>
                توقف
              </Button>
              <span role="status" aria-live="polite" className="text-sm text-stone-600">
                {speech.playing ? 'در حال پخش…' : plays > 0 ? `${plays.toLocaleString('fa-IR')} بار پخش شد` : ''}
              </span>
            </div>
            <Segmented
              legend="سرعت"
              options={SPEEDS}
              value={(SPEEDS.find((s) => Number(s.value) === rate)?.value ?? '0.9') as (typeof SPEEDS)[number]['value']}
              onChange={(v) => void updateSettings({ speechRate: Number(v) })}
            />
            {speech.voice && (
              <Muted>
                صدا: <En block={false}>{speech.voice.name}</En>
              </Muted>
            )}
          </div>
        )}

        <div className="mt-3">
          {!noAudio && (
            <Button variant="ghost" aria-expanded={useFallback} onClick={() => setFallback(!fallback)}>
              {fallback ? 'بستن مسیر بدون صدا' : 'صدا ندارم یا خوب نیست'}
            </Button>
          )}
          {useFallback && (
            <div className="mt-2 space-y-3 rounded-xl border border-stone-200 p-3">
              <p className="font-semibold">مسیر بدون صدا</p>
              <ol className="list-decimal space-y-1 ps-5 text-sm">
                <li>دکمهٔ زیر یک دستور انگلیسی را کپی می‌کند که از ChatGPT Voice یا Claude می‌خواهد متن را بلند بخواند.</li>
                <li>آن را جای‌گذاری کن و فقط گوش بده؛ به متن نگاه نکن. برای شنیدن دوباره بگو «again».</li>
                <li>یا از معلمت بخواه متن را برایت بخواند (از «انتخاب دستی متن» می‌تواند آن را ببیند).</li>
              </ol>
              <CopyBox text={buildReadAloudInstruction(script)} label="کپی دستور «بلند بخوان»" concealed />
              <Segmented
                legend="این بار چطور شنیدی؟"
                options={SOURCES}
                value={source}
                onChange={(v) => void setListening(day.id, { source: v })}
              />
            </div>
          )}
        </div>
      </Card>

      {phase === 1 && (
        <Card tone="soft">
          <StepHeading n={1} total={5}>
            ایدهٔ کلی
          </StepHeading>
          <p className="text-lg">
            فقط <strong>یک بار</strong> گوش کن. بعد در یک جمله، بلند و به انگلیسی بگو: گوینده دربارهٔ چه چیزی حرف زد؟
          </p>
          <div className="mt-3">
            <Button variant="primary" disabled={plays === 0 && !useFallback} onClick={() => mark('listening.gist')}>
              یک بار شنیدم و ایدهٔ کلی را گفتم
            </Button>
          </div>
          {plays === 0 && !useFallback && <Muted className="mt-2">اول متن را پخش کن.</Muted>}
        </Card>
      )}

      {phase === 2 && (
        <Card tone="soft">
          <StepHeading n={2} total={5}>
            جزئیات
          </StepHeading>
          <Muted>این سؤال را بخوان، دوباره گوش کن و جواب را بلند بگو:</Muted>
          <En className="my-2 text-xl font-bold">{day.listening.question}</En>
          <Button variant="primary" onClick={() => mark('listening.detail')}>
            دوباره شنیدم و جواب را بلند گفتم
          </Button>
        </Card>
      )}

      {phase >= 3 && (
        <Card tone={phase === 3 ? 'soft' : 'plain'}>
          <StepHeading n={3} total={5}>
            مقایسه و نمره
          </StepHeading>
          <En className="mb-3 font-semibold">{day.listening.question}</En>
          <div className="flex flex-wrap gap-2">
            <Button aria-expanded={showScript} onClick={() => setShowScript(!showScript)} disabled={phase === 5}>
              {showScript ? 'بستن متن' : 'نمایش متن'}
            </Button>
            <Button aria-expanded={showKey} onClick={() => setShowKey(!showKey)}>
              {showKey ? 'بستن پاسخ' : 'نمایش پاسخ'}
            </Button>
          </div>
          {showKey && (
            <div className="mt-3 rounded-xl bg-brand-soft p-3">
              <Muted>پاسخ</Muted>
              <En className="font-semibold">{day.listening.key}</En>
            </div>
          )}
          {showScript && phase !== 5 && (
            <div className="mt-3 rounded-xl bg-stone-100 p-3">
              <Muted>متن (هر جمله را می‌توانی جدا بشنوی)</Muted>
              <ul className="mt-2 space-y-2">
                {sentences.map((s, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <SayButton text={s} speech={speech} rate={rate} label="پخش جمله" />
                    <En className="pt-2">{s}</En>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Score02
              legend="ایدهٔ کلی را گرفتم"
              value={progress.listening.gist}
              onChange={(v) => void setListening(day.id, { gist: v })}
              labels={['نگرفتم', 'تا حدی', 'کامل']}
            />
            <Score02
              legend="جزئیات را گرفتم"
              value={progress.listening.detail}
              onChange={(v) => void setListening(day.id, { detail: v })}
              labels={['نگرفتم', 'تا حدی', 'کامل']}
            />
          </div>
          {phase === 3 && (
            <div className="mt-3">
              <Button variant="primary" onClick={() => mark('listening.scored')}>
                ثبت و ادامه
              </Button>
            </div>
          )}
        </Card>
      )}

      {phase === 4 && (
        <Card tone="soft">
          <StepHeading n={4} total={5}>
            سایه‌خوانی
          </StepHeading>
          <p>متن را باز کن، یک جملهٔ کوتاه را انتخاب کن، آن را پخش کن و دو سه بار هم‌زمان با صدا تکرارش کن.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {!showScript && <Button onClick={() => setShowScript(true)}>نمایش متن</Button>}
            <Button variant="primary" onClick={() => mark('listening.shadow')}>
              یک جمله را تکرار کردم
            </Button>
          </div>
        </Card>
      )}

      {phase === 5 && (
        <Card tone="soft">
          <StepHeading n={5} total={5}>
            بازگویی
          </StepHeading>
          <p>متن بسته است. همان ماجرا را با کلمه‌های خودت، در سه چهار جمله، بلند بازگو کن.</p>
          <div className="mt-3">
            <Button
              variant="primary"
              onClick={() => {
                setShowScript(false);
                mark('listening.retell');
              }}
            >
              بازگو کردم
            </Button>
          </div>
        </Card>
      )}

      {phase === 6 && (
        <Button variant="primary" big onClick={onDone}>
          شنیدار تمام شد؛ ادامه
        </Button>
      )}
    </div>
  );
}
