import type { ReactNode } from 'react';
import type { DayRow, ProgressRow, SettingsRow } from '../../data/types';
import type { SpeechApi } from '../../lib/speech';

export interface BlockProps {
  day: DayRow;
  progress: ProgressRow;
  settings: SettingsRow;
  /** Seconds observed so far in the active block (0 when the timer is off). */
  elapsed: number;
  /** Mark the block finished (idempotent) and move on. */
  onDone: () => void;
}

/** Small "play this English text" button. Renders nothing when speech is unavailable. */
export function SayButton({ text, speech, rate, label = 'پخش' }: { text: string; speech: SpeechApi; rate: number; label?: string }) {
  if (speech.status === 'unsupported' || speech.status === 'no-voice') return null;
  return (
    <button
      type="button"
      onClick={() => speech.speak(text, rate)}
      disabled={speech.status === 'checking'}
      aria-label={`${label}: ${text}`}
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-stone-300 bg-white text-brand-dark hover:bg-brand-soft disabled:text-stone-400"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="currentColor">
        <path d="M8 5v14l11-7z" />
      </svg>
    </button>
  );
}

export function StepHeading({ n, total, children }: { n: number; total: number; children: ReactNode }) {
  return (
    <p className="mb-2 text-sm font-semibold text-brand-dark">
      گام {n.toLocaleString('fa-IR')} از {total.toLocaleString('fa-IR')} · {children}
    </p>
  );
}
