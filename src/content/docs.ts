/**
 * Compact, app-owned restatements of the project documents. They are only ever
 * placed into prompts that the learner copies by hand; nothing is sent anywhere.
 */

export const COMPACT_PROFILE = `Majid is a Persian-speaking senior frontend engineer. Goal: natural, spontaneous speaking in everyday situations, international teams and interviews; listening comes second. He prefers a clear plan, one question at a time, slower delivery when needed, enough thinking time and minimal changes to his own sentences.
Voice assessment of 23 December 2026 (approximate instructional estimates, not certificates; do not repeat placement or promise a CEFR jump): overall spoken English and speaking early B1; interaction, expressing ideas and vocabulary around B1; listening B1, sometimes approaching B2; grammar in use and fluency A2–B1; reading and writing not assessed.
He can discuss the changing role of engineers with AI, give reasons and continue a conversation. Help him finish a sentence before restarting, use be and third-person endings, keep past events in the past and choose prepositions. Recycle “I try not to discuss technical details” and “extend the deadline by two days” as examples, never as claims of verbatim errors. Start from the idea, the reason and a specific example. In stories ask which action was his, which belonged to the team, why and what changed.
Reading prepared answers weakened an earlier assessment: never show scripts ahead of speaking. Real contexts: daily routines, exercise, travel, disagreements, reviewing AI suggestions, frontend migration, mocked APIs, explaining product impact. Never invent employers, results, metrics or memories. Do not turn every exchange into a job interview.`;

export const TEACHING_SUMMARY = `Twelve weeks, six 60-minute days a week, one rest day; roughly 70% oral production, 20% listening, 10% explicit study. A normal hour: 5 min retrieval of up to three due items aloud; 5 min one short Persian explanation with two or three English chunks (examples hidden before production); 5 min one sentence per cue, then change subject or time (a possible answer only after an attempt); 10 min listening (gist once, answer aloud, replay for detail, then transcript and key, shadow one phrase, retell); 30 min five-stage Voice conversation (4 min independent attempt, 6 min one-sentence drills, 8 min guided story or role-play, 8 min unannounced follow-ups and transfer, 4 min feedback and retry); 5 min saving one phrase, one strength and up to two corrections. Day six of each week starts with the unseen speaking sample before any hints.`;

export const DECISION_RULES = `At each two-week review:
- If the same issue blocks meaning across two independent samples, spend the next three drill blocks on it in different settings.
- If two independent samples meet the target without help, add a constraint or a new audience.
- Otherwise retain difficulty and change context.
- With no evidence preserve the current difficulty.
- Review only two priorities at once.
- If fewer than four sessions were done, retain the missed core skill and shorten optional tasks.
- Keep the 12-week route visible and mark changes. Never label inactivity as failure.
Rubric (separate 0–2 judgments; null when there was no opportunity): completion = unable to finish / finishes with support / finishes independently; structure = unclear / main idea only / linked reason and example or action and result; target grammar = breakdown / mixed / reliable in at least two opportunities; interaction = no answer / one relevant follow-up / two relevant answers. Compare matched tasks only. Give evidence rather than a global level.`;

export const DATA_CONTRACT = `The file is a UTF-8 JSON object: {"schemaVersion": 1, "block": <integer 1–6>, "days": [...]}.
Each block contains exactly 12 unique days, six per week, in order. Block b covers weeks 2b−1 and 2b, so its IDs run from w{2b−1}d01 … w{2b−1}d06 to w{2b}d01 … w{2b}d06 (two-digit week, e.g. block 2 = w03d01 … w04d06).
Every day requires:
- id: the day ID.
- titleFa: short Persian title.
- goal: one narrow English goal.
- focusFa: one short Persian explanation.
- chunks: 2–3 short English strings.
- cuesFa: exactly three Persian spoken prompts.
- topic: English instruction to the coach (what to ask).
- transfer: English direction for an unseen follow-up situation (kept away from the learner).
- listening: {"script": original natural English passage, "question": one gist/detail question, "key": the answer}.
- checkFa: observable Persian success criterion.
- voice: the complete English five-stage, 30-minute coach prompt for that day.
- enrichment: {"exampleEn": one short English micro-example, "possibleAnswersEn": exactly three strings, one acceptable answer per cue in the same order, "transferCueFa": a Persian cue that moves the idea to a new situation}.
Persian fields must be Persian, English fields must be English. Do not put the report JSON shape inside "voice": the app appends the report instruction, the day ID and the shape at copy time.
No comments, no trailing commas and no Markdown fences inside the JSON.`;

/** Real contexts named in the learner profile, used to vary free sessions. */
export const EVERYDAY_CONTEXTS = [
  'a daily routine',
  'exercise or sport',
  'a recent or planned trip',
  'a weekend plan that changed',
  'a small decision at home',
] as const;

export const WORK_CONTEXTS = [
  'a disagreement with a teammate',
  'reviewing a suggestion from an AI tool',
  'a frontend migration',
  'building against a mocked API',
  'explaining the product impact of a technical change',
  'asking for more time on a task',
] as const;
