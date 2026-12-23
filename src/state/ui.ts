import { create } from 'zustand';
import { isValidISO, setTodayOverride } from '../lib/dates';

export type Tone = 'info' | 'success' | 'error';
export interface Toast {
  id: number;
  text: string;
  tone: Tone;
}

/** Test tools: simulate missing capabilities for this browser tab only. */
export interface TestFlags {
  noSpeech: boolean;
  noClipboard: boolean;
  memoryStore: boolean;
  date: string | null;
}

const FLAGS_KEY = 'eck-test-flags';
const DEFAULT_FLAGS: TestFlags = { noSpeech: false, noClipboard: false, memoryStore: false, date: null };

export function readFlags(): TestFlags {
  try {
    const raw = sessionStorage.getItem(FLAGS_KEY);
    if (!raw) return { ...DEFAULT_FLAGS };
    const v = JSON.parse(raw) as Partial<TestFlags>;
    return {
      noSpeech: v.noSpeech === true,
      noClipboard: v.noClipboard === true,
      memoryStore: v.memoryStore === true,
      date: isValidISO(v.date) ? v.date : null,
    };
  } catch {
    return { ...DEFAULT_FLAGS };
  }
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface UIState {
  storage: 'idb' | 'memory';
  storageError: string | null;
  toasts: Toast[];
  flags: TestFlags;
  installEvent: BeforeInstallPromptEvent | null;
  /** Bumped whenever the test date changes so that date-dependent views re-render. */
  dateTick: number;
  setStorage: (s: 'idb' | 'memory') => void;
  setStorageError: (e: string | null) => void;
  toast: (text: string, tone?: Tone) => void;
  dismiss: (id: number) => void;
  setFlags: (patch: Partial<TestFlags>) => void;
  setInstallEvent: (e: BeforeInstallPromptEvent | null) => void;
}

let toastId = 0;

export const useUI = create<UIState>((set, get) => ({
  storage: 'idb',
  storageError: null,
  toasts: [],
  flags: { ...DEFAULT_FLAGS },
  installEvent: null,
  dateTick: 0,
  setStorage: (storage) => set({ storage }),
  setStorageError: (storageError) => set({ storageError }),
  toast: (text, tone = 'info') => {
    const id = ++toastId;
    set({ toasts: [...get().toasts.slice(-2), { id, text, tone }] });
    setTimeout(() => get().dismiss(id), tone === 'error' ? 9000 : 4500);
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
  setFlags: (patch) => {
    const flags = { ...get().flags, ...patch };
    try {
      sessionStorage.setItem(FLAGS_KEY, JSON.stringify(flags));
    } catch {
      /* session storage is optional */
    }
    setTodayOverride(flags.date);
    set({ flags, dateTick: get().dateTick + 1 });
  },
  setInstallEvent: (installEvent) => set({ installEvent }),
}));

export function initFlags(): TestFlags {
  const flags = readFlags();
  setTodayOverride(flags.date);
  useUI.setState({ flags });
  return flags;
}

export function toast(text: string, tone: Tone = 'info'): void {
  useUI.getState().toast(text, tone);
}

/** Make a failed write visible instead of silently losing progress. */
export function reportStorageError(e: unknown): void {
  const err = e as { name?: string; inner?: { name?: string }; message?: string };
  const quota = err?.name === 'QuotaExceededError' || err?.inner?.name === 'QuotaExceededError';
  const msg = quota
    ? 'فضای ذخیره‌سازی این دستگاه پر است و آخرین تغییر ذخیره نشد. از تنظیمات پشتیبان بگیر و کمی فضا آزاد کن.'
    : `آخرین تغییر ذخیره نشد (${err?.name ?? 'خطا'}). صفحه را تازه کن؛ اگر تکرار شد از تنظیمات پشتیبان بگیر.`;
  useUI.getState().setStorageError(msg);
  console.error('[storage]', e);
}
