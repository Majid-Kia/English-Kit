/** The 12-week route and exit tasks from the teaching contract. Always visible in the roadmap. */
export interface WeekGoal {
  week: number;
  titleEn: string;
  titleFa: string;
  exitEn: string;
  exitFa: string;
}

export const ROUTE: readonly WeekGoal[] = [
  {
    week: 1,
    titleEn: 'Finish a thought',
    titleFa: 'یک فکر را تمام کن',
    exitEn: 'Describe a routine for 60 seconds and handle two follow-ups.',
    exitFa: 'یک روال روزمره را ۶۰ ثانیه توصیف کن و به دو سؤال پیگیری جواب بده.',
  },
  {
    week: 2,
    titleEn: 'Tell a short story',
    titleFa: 'یک داستان کوتاه بگو',
    exitEn: 'Tell a 90-second story with your action and the outcome.',
    exitFa: 'یک داستان ۹۰ ثانیه‌ای با اقدام خودت و نتیجه‌اش تعریف کن.',
  },
  {
    week: 3,
    titleEn: 'Give a reason',
    titleFa: 'دلیل بیاور',
    exitEn: 'Explain two choices in different settings with a reason and a concrete example each.',
    exitFa: 'دو انتخاب را در دو موقعیت متفاوت، هر کدام با یک دلیل و یک مثال مشخص توضیح بده.',
  },
  {
    week: 4,
    titleEn: 'Keep a story on track',
    titleFa: 'داستان را روی مسیر نگه دار',
    exitEn: 'Return to a two-minute story after a question and finish it.',
    exitFa: 'بعد از یک سؤال، به داستان دودقیقه‌ای‌ات برگرد و آن را تمام کن.',
  },
  {
    week: 5,
    titleEn: 'Respond to disagreement',
    titleFa: 'به مخالفت پاسخ بده',
    exitEn: 'Paraphrase an objection and respond with an example.',
    exitFa: 'یک اعتراض را با زبان خودت بازگو کن و با یک مثال جواب بده.',
  },
  {
    week: 6,
    titleEn: 'Compare alternatives',
    titleFa: 'گزینه‌ها را مقایسه کن',
    exitEn: 'Compare two options on two criteria and reconsider when one constraint changes.',
    exitFa: 'دو گزینه را با دو معیار مقایسه کن و وقتی یک محدودیت عوض شد دوباره تصمیم بگیر.',
  },
  {
    week: 7,
    titleEn: 'Describe a problem',
    titleFa: 'یک مشکل را شرح بده',
    exitEn: 'Separate facts from guesses and propose a next step in one minute.',
    exitFa: 'در یک دقیقه واقعیت را از حدس جدا کن و قدم بعدی را پیشنهاد بده.',
  },
  {
    week: 8,
    titleEn: 'Repair a conversation',
    titleFa: 'گفتگو را ترمیم کن',
    exitEn: 'Sustain five minutes including paraphrase and clarification.',
    exitFa: 'پنج دقیقه گفتگو را با بازگویی و رفع ابهام ادامه بده.',
  },
  {
    week: 9,
    titleEn: 'Run a short meeting',
    titleFa: 'یک جلسهٔ کوتاه را اداره کن',
    exitEn: 'Negotiate a deadline and recap action, owner and date.',
    exitFa: 'دربارهٔ یک مهلت مذاکره کن و اقدام، مسئول و تاریخ را جمع‌بندی کن.',
  },
  {
    week: 10,
    titleEn: 'Adapt to the listener',
    titleFa: 'با شنونده هماهنگ شو',
    exitEn: 'Explain one change to a PM and a developer and field a question from each.',
    exitFa: 'یک تغییر را برای مدیر محصول و برای یک برنامه‌نویس توضیح بده و به سؤال هر کدام جواب بده.',
  },
  {
    week: 11,
    titleEn: 'Show your contribution',
    titleFa: 'سهم خودت را نشان بده',
    exitEn: 'Tell two real stories and answer three probes on choices and outcomes.',
    exitFa: 'دو داستان واقعی بگو و به سه سؤال دربارهٔ انتخاب‌ها و نتیجه‌ها جواب بده.',
  },
  {
    week: 12,
    titleEn: 'Unscripted interview',
    titleFa: 'مصاحبهٔ بدون متن',
    exitEn: 'Hold a 20-minute mixed interview. Compare matched two-minute samples with week one.',
    exitFa: 'یک مصاحبهٔ ترکیبی ۲۰ دقیقه‌ای انجام بده و نمونه‌های دودقیقه‌ای همسان را با هفتهٔ اول مقایسه کن.',
  },
];

export function weekGoal(week: number): WeekGoal {
  const g = ROUTE[week - 1];
  if (!g) throw new Error(`No route goal for week ${week}`);
  return g;
}

/** Weeks in which a comparable familiar-topic sample is also collected. */
export const FAMILIAR_WEEKS: readonly number[] = [1, 4, 8, 12];

export const TOTAL_WEEKS = 12;
export const TOTAL_BLOCKS = 6;
export const BUDGET_HOURS = 72;
