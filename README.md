# English Coach Kit — مربی انگلیسی مجید

A personal, local-first English speaking practice app: twelve weeks, six one-hour days a week, built
from the learner profile, teaching strategy and product brief in this folder. The interface is Persian
(RTL); everything to be spoken or heard is English.

There is no server, sync or tracking. A simple login screen (`src/lib/auth.ts`) keeps casual visitors out;
its values are in the public code, so it is not real security. All data stays in this browser (IndexedDB). The app
never calls an AI service: you copy a prompt into ChatGPT Voice or Claude yourself and paste the
report back.

## Run it

Requires Node.js 20.19+ (or 22.12+).

```bash
npm install
npm run build
npm run preview      # http://localhost:4173  (production build, works offline after first load)
```

For development: `npm run dev` (http://localhost:5173, no offline cache).

| Command | What it does |
| --- | --- |
| `npm run typecheck` | TypeScript, strict |
| `npm test` | Vitest unit and data-layer tests (67) |
| `npm run build` | typecheck + production build + service worker |
| `npm run preview` | serve the production build on port 4173 |
| `npm run icons` | regenerate the PWA icons |

To use it on a phone, serve `dist/` from any static host you control (it uses relative paths and hash
routes), or open the preview address from the phone on the same network (`npm run preview -- --host`).
Installing as an app and offline use need `localhost` or HTTPS.

## راهنمای کوتاه فارسی

**اجرا**

1. یک بار `npm install` را اجرا کن.
2. `npm run build` و بعد `npm run preview`؛ سپس `http://localhost:4173` را در Chrome یا Edge باز کن.
3. بعد از اولین بار، برنامه بدون اینترنت هم باز می‌شود. از منوی مرورگر می‌توانی آن را نصب کنی (Install app).

**شروع روز اول**

1. در صفحهٔ «امروز» روی «شروع تمرین امروز» بزن. هفته‌های ۱ و ۲ از قبل آماده‌اند؛ آزمون تعیین سطح تازه‌ای لازم نیست.
2. شش گام را به ترتیب برو: یادآوری (۵)، نکتهٔ امروز (۵)، تمرین جمله (۵)، شنیدار (۱۰)، گفتگو (۳۰)، جمع‌بندی (۵).
3. در گام گفتگو «کپی پرامپت جلسه» را بزن، آن را در ChatGPT (حالت Voice) یا Claude بفرست و صحبت کن. متن پرامپت را از قبل نخوان.
4. در پایان گفتگو بگو “report”، هر چه مربی نوشت را در برنامه جای‌گذاری کن، پیش‌نمایش را ببین و تأیید کن.
5. در جمع‌بندی یک عبارت و یک نقطهٔ قوت ذخیره کن و دقیقهٔ واقعی را ثبت کن.

اگر وقت کم داری «کوتاه (فقط گفتگو)» را انتخاب کن؛ اگر جلسه با معلم داری «با معلم». روز خالی فقط خالی است و چیزی
روی هم جمع نمی‌شود. روز ششم هر هفته با یک نمونهٔ گفتاریِ بدون راهنما شروع می‌شود.

**اگر چیزی کار نکرد**

- صدا پخش نشد: در گام شنیدار «مسیر بدون صدا» دستور «بلند بخوان» را برای دستیار صوتی کپی می‌کند.
- کپی کار نکرد: «انتخاب دستی متن» را بزن و با Ctrl+C بردار.
- گزارش مربی خراب بود: «ورود دستی» همان فرم را باز می‌کند.

**ساخت هفتهٔ ۳ بعد از روز دوازدهم**

1. «شواهد» ← «خلاصهٔ دوهفته‌ای»: متن را بخوان، هر چیز خصوصی را پاک کن و «تأیید و ذخیرهٔ خلاصه» را بزن.
2. همان صفحه ← «پرامپت ساخت دو هفتهٔ بعد» ← «کپی پرامپت» و جای‌گذاری در Claude یا ChatGPT.
3. خروجی یک فایل JSON است. در «تنظیمات» ← «افزودن محتوای دو هفتهٔ بعد» فایل را انتخاب کن یا متنش را بچسبان.
4. برنامه فایل را بررسی می‌کند و پیش‌نمایش می‌دهد؛ با «وارد کن» هفته‌های ۳ و ۴ باز می‌شوند. پیشرفتت دست نمی‌خورد.

**پشتیبان**: «تنظیمات» ← «دانلود فایل پشتیبان». داده‌ها فقط در همین مرورگر هستند؛ پاک کردن دادهٔ مرورگر آن‌ها را حذف
می‌کند، پس هر هفته یک پشتیبان بگیر.

## What is in the app

- **Today** – the next lesson, remaining time, full / short / tutor mode, rest days, a fourteen-day
  strip and real versus planned hours against the 72-hour budget.
- **Lesson** – recall, focus, one-cue-at-a-time drill, listening (gist, detail, transcript, shadow,
  retell), a five-stage 30-minute voice handoff with timer cues, report import and wrap-up. Progress
  is saved after every step and survives a refresh.
- **Review** – spaced recall (1, 3, 7, 14, 30 days), at most three items a day, late items shown once.
- **Speak** – extra unscripted conversations and interviews with their own reports.
- **Evidence** – weekly day-six samples, familiar-topic samples (weeks 1, 4, 8, 12), tutor sessions,
  the two-week summary and the next-block prompt builder.
- **Roadmap** – all twelve weekly goals; weeks without content say which file opens them.
- **Settings** – backup and restore, content import, speech voice and rate, timer, test tools.

Content for weeks 3–12 is added two weeks at a time as one JSON file per block
(`schema/block.schema.json`). `starter.json` holds block 1; the twelve app-owned enrichments
(model example, three hidden possible answers, a Persian transfer cue) are in
`src/content/enrichments.block1.json`.

## Checks performed

Automated: strict typecheck, 67 unit and data-layer tests (content validation, scheduler, report
parsing, lesson progress, prompts, decision rules, IndexedDB repository, backup and restore), and the
production build.

Exercised by hand in a Chromium browser against the production build, phone (375×812) and desktop
(1280×800) layouts:

- complete day-one flow, including finishing the day with real minutes
- refresh in the middle of the drill (resumes on the same cue, timer continues)
- day six opens with the speaking sample and no hints. Every lesson step is selectable from the start, and skipping ahead leaves earlier steps unfinished.
- absent speech and absent clipboard (fallback paths)
- report import: JSON inside prose and code fences, inert HTML, repeat import, mismatched session,
  invalid values, manual entry
- delayed review with a later date, recurrence of the same correction from a new session
- short and tutor modes, free sessions, weekly evidence, trend charts, two-week summary,
  next-block prompt
- backup export; truncated, foreign, wrong-version, duplicated and incomplete backups rejected;
  wipe, then restore into the fresh store
- content import of a second block, repeat import, changed re-import, non-consecutive block
- offline reload with the server stopped

## Known limits

- Audible text-to-speech was not confirmed: the test browser's speech engine was silent. The app
  detects a silent engine and offers the no-audio path, but check the voice once in Settings on your
  own device.
- The install prompt, real phones and Safari were not tested.
- The round trip with a real ChatGPT Voice or Claude session was not run; reports were pasted by hand
  in the documented shape.
- The spoken text in listening is machine speech, labelled as such in the app.
