import { useId, type ReactNode } from 'react';
import type { Score } from '../lib/report';

const inputCls =
  'w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-base text-ink placeholder:text-stone-400 disabled:bg-stone-100';

export function Field({ label, hint, children, htmlFor }: { label: string; hint?: string; children: ReactNode; htmlFor: string }) {
  return (
    <div className="space-y-1">
      <label htmlFor={htmlFor} className="block text-sm font-semibold text-ink">
        {label}
      </label>
      {children}
      {hint ? <p className="text-xs text-stone-600">{hint}</p> : null}
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  hint,
  en = false,
  placeholder,
  maxLength = 400,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  en?: boolean;
  placeholder?: string;
  maxLength?: number;
}) {
  const id = useId();
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      <input
        id={id}
        type="text"
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        dir={en ? 'ltr' : undefined}
        lang={en ? 'en' : undefined}
        autoComplete="off"
        autoCapitalize={en ? 'none' : undefined}
        onChange={(e) => onChange(e.target.value)}
        className={`${inputCls} ${en ? 'en' : ''}`}
      />
    </Field>
  );
}

export function TextArea({
  label,
  value,
  onChange,
  hint,
  en = false,
  rows = 3,
  placeholder,
  maxLength = 1500,
  auto = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  en?: boolean;
  rows?: number;
  placeholder?: string;
  maxLength?: number;
  /** dir="auto" for mixed Persian/English notes. */
  auto?: boolean;
}) {
  const id = useId();
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      <textarea
        id={id}
        value={value}
        rows={rows}
        maxLength={maxLength}
        placeholder={placeholder}
        dir={en ? 'ltr' : auto ? 'auto' : undefined}
        lang={en ? 'en' : undefined}
        onChange={(e) => onChange(e.target.value)}
        className={`${inputCls} ${en ? 'en' : ''}`}
      />
    </Field>
  );
}

/** Number input where an empty field means "not observed" (null), never zero. */
export function NumberField({
  label,
  value,
  onChange,
  hint,
  min = 0,
  max,
  step = 1,
}: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  hint?: string;
  min?: number;
  max?: number;
  step?: number;
}) {
  const id = useId();
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        dir="ltr"
        min={min}
        max={max}
        step={step}
        value={value ?? ''}
        placeholder="—"
        onChange={(e) => {
          const raw = e.target.value.trim();
          if (raw === '') return onChange(null);
          const n = Number(raw);
          onChange(Number.isFinite(n) ? n : null);
        }}
        className={`${inputCls} max-w-40 text-left`}
      />
    </Field>
  );
}

function Choice<T extends string | number>({
  legend,
  hint,
  options,
  value,
  onChange,
}: {
  legend: string;
  hint?: string;
  options: readonly { value: T | null; label: string }[];
  value: T | null;
  onChange: (v: T | null) => void;
}) {
  const name = useId();
  return (
    <fieldset className="space-y-1">
      <legend className="text-sm font-semibold text-ink">{legend}</legend>
      {hint ? <p className="text-xs text-stone-600">{hint}</p> : null}
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const checked = value === o.value;
          return (
            <label
              key={String(o.value)}
              className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-teal-600 ${
                checked ? 'border-brand bg-brand text-white' : 'border-stone-300 bg-white text-ink'
              }`}
            >
              <input type="radio" className="sr-only" name={name} checked={checked} onChange={() => onChange(o.value)} />
              {o.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** A 0–2 judgment. "ثبت نشد" stores null: no opportunity or not observed. */
export function Score02({
  legend,
  value,
  onChange,
  labels = ['۰', '۱', '۲'],
  hint,
}: {
  legend: string;
  value: Score;
  onChange: (v: Score) => void;
  labels?: readonly [string, string, string];
  hint?: string;
}) {
  return (
    <Choice<0 | 1 | 2>
      legend={legend}
      hint={hint}
      value={value}
      onChange={onChange}
      options={[
        { value: 0, label: labels[0] },
        { value: 1, label: labels[1] },
        { value: 2, label: labels[2] },
        { value: null, label: 'ثبت نشد' },
      ]}
    />
  );
}

export function TriState({
  legend,
  value,
  onChange,
  yes = 'بله',
  no = 'نه',
  hint,
}: {
  legend: string;
  value: boolean | null;
  onChange: (v: boolean | null) => void;
  yes?: string;
  no?: string;
  hint?: string;
}) {
  return (
    <Choice<'y' | 'n'>
      legend={legend}
      hint={hint}
      value={value === null ? null : value ? 'y' : 'n'}
      onChange={(v) => onChange(v === null ? null : v === 'y')}
      options={[
        { value: 'y', label: yes },
        { value: 'n', label: no },
        { value: null, label: 'نمی‌دانم' },
      ]}
    />
  );
}

export function Segmented<T extends string>({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return <Choice<T> legend={legend} options={options} value={value} onChange={(v) => v !== null && onChange(v)} />;
}

export function Check({ label, checked, onChange }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-1 text-sm">
      <input type="checkbox" className="mt-1 size-5 shrink-0 accent-teal-800" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

export const RUBRIC_LABELS = {
  completion: {
    fa: 'کامل‌کردن',
    levels: ['نتوانستم تمام کنم', 'با کمک تمام شد', 'مستقل تمام شد'],
  },
  structure: {
    fa: 'ساختار',
    levels: ['نامشخص', 'فقط ایدهٔ اصلی', 'دلیل و مثال (یا اقدام و نتیجه) به‌هم وصل'],
  },
  grammar: {
    fa: 'گرامر هدف',
    levels: ['از هم می‌پاشد', 'گاهی درست', 'دست‌کم در دو فرصت درست'],
  },
  interaction: {
    fa: 'تعامل',
    levels: ['بدون پاسخ', 'یک پیگیری مرتبط', 'دو پاسخ مرتبط'],
  },
} as const satisfies Record<string, { fa: string; levels: readonly [string, string, string] }>;

export type RubricKey = keyof typeof RUBRIC_LABELS;
export const RUBRIC_KEYS: readonly RubricKey[] = ['completion', 'structure', 'grammar', 'interaction'];
