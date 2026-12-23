import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { copyText } from '../lib/clipboard';
import { toast, useUI } from '../state/ui';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

const VARIANT: Record<Variant, string> = {
  primary: 'bg-brand text-white hover:bg-brand-dark disabled:bg-stone-300 disabled:text-stone-600',
  secondary: 'bg-white text-brand-dark border border-stone-300 hover:bg-brand-soft disabled:text-stone-400 disabled:bg-stone-100',
  ghost: 'text-brand-dark hover:bg-brand-soft disabled:text-stone-400',
  danger: 'bg-white text-red-800 border border-red-300 hover:bg-red-50 disabled:text-stone-400',
};

export function Button({
  variant = 'secondary',
  big = false,
  className = '',
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; big?: boolean }) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors disabled:cursor-not-allowed ${
        big ? 'min-h-14 px-6 text-lg' : 'min-h-11 px-4 text-[0.95rem]'
      } ${VARIANT[variant]} ${className}`}
      {...rest}
    />
  );
}

export function Card({ children, className = '', tone = 'plain' }: { children: ReactNode; className?: string; tone?: 'plain' | 'soft' | 'warn' }) {
  const bg = tone === 'soft' ? 'bg-brand-soft border-teal-200' : tone === 'warn' ? 'bg-amber-50 border-amber-300' : 'bg-white border-stone-200';
  return <section className={`rounded-2xl border p-4 sm:p-5 ${bg} ${className}`}>{children}</section>;
}

export function H2({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <h2 id={id} className="mb-2 text-lg font-bold text-ink">
      {children}
    </h2>
  );
}

export function Muted({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <p className={`text-sm text-stone-600 ${className}`}>{children}</p>;
}

/** English text block: always LTR, left-aligned, English font. */
export function En({ children, className = '', block = true }: { children: ReactNode; className?: string; block?: boolean }) {
  return block ? (
    <p dir="ltr" lang="en" className={`en ${className}`}>
      {children}
    </p>
  ) : (
    <span dir="ltr" lang="en" className={`en ${className}`}>
      {children}
    </span>
  );
}

export function Pill({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'good' | 'brand' | 'warn' }) {
  const c =
    tone === 'good'
      ? 'bg-emerald-100 text-emerald-900'
      : tone === 'brand'
        ? 'bg-brand-soft text-brand-dark'
        : tone === 'warn'
          ? 'bg-amber-100 text-amber-900'
          : 'bg-stone-200 text-stone-800';
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${c}`}>{children}</span>;
}

export function Notice({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' | 'error' | 'good' }) {
  const c =
    tone === 'warn'
      ? 'border-amber-300 bg-amber-50 text-amber-950'
      : tone === 'error'
        ? 'border-red-300 bg-red-50 text-red-900'
        : tone === 'good'
          ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
          : 'border-teal-200 bg-brand-soft text-brand-dark';
  return (
    <div role={tone === 'error' ? 'alert' : 'note'} className={`rounded-xl border px-3 py-2 text-sm ${c}`}>
      {children}
    </div>
  );
}

/** Content that stays hidden until the learner asks for it. */
export function Reveal({
  label,
  hideLabel,
  children,
  disabled = false,
  onOpen,
}: {
  label: string;
  hideLabel?: string;
  children: ReactNode;
  disabled?: boolean;
  onOpen?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div>
      <Button
        aria-expanded={open}
        aria-controls={id}
        disabled={disabled}
        onClick={() => {
          if (!open) onOpen?.();
          setOpen(!open);
        }}
      >
        {open ? (hideLabel ?? 'پنهان کن') : label}
      </Button>
      <div id={id} hidden={!open} className="mt-3">
        {open ? children : null}
      </div>
    </div>
  );
}

/**
 * Copy a prompt to the clipboard. When the clipboard is unavailable the text is
 * offered for manual selection. `concealed` keeps the text blurred so that hidden
 * coach instructions are not read by accident while copying.
 */
export function CopyBox({
  text,
  label,
  concealed = false,
  onCopied,
  big = false,
}: {
  text: string;
  label: string;
  concealed?: boolean;
  onCopied?: () => void;
  big?: boolean;
}) {
  const [manual, setManual] = useState(false);
  const [show, setShow] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const id = useId();

  useEffect(() => {
    if (manual && ref.current) {
      ref.current.focus();
      ref.current.select();
    }
  }, [manual]);

  const copy = async () => {
    if (await copyText(text)) {
      toast('کپی شد. حالا در ChatGPT یا Claude جای‌گذاری کن.', 'success');
      setManual(false);
      onCopied?.();
    } else {
      setManual(true);
      setShow(true);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" big={big} onClick={() => void copy()}>
          {label}
        </Button>
        <Button
          variant="ghost"
          aria-expanded={show}
          aria-controls={id}
          onClick={() => {
            setShow(!show);
            if (show) setManual(false);
          }}
        >
          {show ? 'بستن متن' : 'انتخاب دستی متن'}
        </Button>
      </div>
      {manual && (
        <Notice tone="warn">
          کپی خودکار در این مرورگر ممکن نشد. متن پایین انتخاب شده است: با Ctrl+C (یا «کپی» در منوی لمسی) آن را بردار.
          {concealed ? ' متن عمداً تار است تا پیش از تمرین آن را نخوانی؛ تار بودن جلوی کپی را نمی‌گیرد.' : ''}
        </Notice>
      )}
      <div id={id} hidden={!show}>
        {show && (
          <>
            <label className="sr-only" htmlFor={`${id}-ta`}>
              متن برای کپی دستی
            </label>
            <textarea
              id={`${id}-ta`}
              ref={ref}
              readOnly
              dir="ltr"
              lang="en"
              rows={6}
              value={text}
              onFocus={(e) => e.currentTarget.select()}
              onClick={(e) => e.currentTarget.select()}
              className={`en w-full rounded-xl border border-stone-300 bg-stone-50 p-3 text-sm ${concealed ? 'concealed' : ''}`}
            />
            <Muted>{text.length.toLocaleString('fa-IR')} نویسه</Muted>
          </>
        )}
      </div>
    </div>
  );
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onClose={onClose}
      onCancel={onClose}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl border border-stone-200 bg-white p-5 text-ink"
    >
      <h2 id={id} className="mb-3 text-lg font-bold">
        {title}
      </h2>
      {open ? children : null}
    </dialog>
  );
}

export function Toasts() {
  const toasts = useUI((s) => s.toasts);
  const dismiss = useUI((s) => s.dismiss);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-3 z-50 flex flex-col items-center gap-2 px-3">
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.tone === 'error' ? 'alert' : 'status'}
          className={`pointer-events-auto flex max-w-md items-start gap-3 rounded-xl px-4 py-3 text-sm text-white shadow-lg ${
            t.tone === 'error' ? 'bg-red-800' : t.tone === 'success' ? 'bg-emerald-800' : 'bg-stone-800'
          }`}
        >
          <span>{t.text}</span>
          <button className="rounded px-1 font-bold" onClick={() => dismiss(t.id)} aria-label="بستن پیام">
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

export function StorageBanner() {
  const storage = useUI((s) => s.storage);
  const error = useUI((s) => s.storageError);
  const clear = useUI((s) => s.setStorageError);
  if (storage === 'idb' && !error) return null;
  return (
    <div className="space-y-2">
      {storage === 'memory' && (
        <Notice tone="warn">
          <strong>ذخیره‌سازی دائمی در این مرورگر در دسترس نیست.</strong> برنامه کار می‌کند، اما با بستن این صفحه همه‌چیز پاک
          می‌شود. پیش از بستن، از «تنظیمات ← پشتیبان» خروجی بگیر، یا برنامه را در پنجرهٔ معمولی (نه خصوصی) باز کن.
        </Notice>
      )}
      {error && (
        <Notice tone="error">
          {error}{' '}
          <button className="font-bold underline" onClick={() => clear(null)}>
            فهمیدم
          </button>
        </Notice>
      )}
    </div>
  );
}

export function Loading({ what = 'در حال بارگذاری…' }: { what?: string }) {
  return (
    <p role="status" className="py-10 text-center text-stone-600">
      {what}
    </p>
  );
}

export function PageTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <header className="mb-4">
      <h1 className="text-2xl font-extrabold text-ink">{children}</h1>
      {sub ? <p className="mt-1 text-sm text-stone-600">{sub}</p> : null}
    </header>
  );
}
