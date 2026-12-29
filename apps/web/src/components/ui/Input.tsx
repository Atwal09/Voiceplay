import { forwardRef, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

interface CommonProps {
  label?: string;
  error?: string | null;
  hint?: string;
  leftIcon?: ReactNode;
  rightSlot?: ReactNode;
  className?: string;
}

const base =
  'w-full rounded-2xl border bg-night px-4 text-[15px] text-ink placeholder:text-muted/60 outline-none transition-all duration-200 focus:border-brand focus:ring-4 focus:ring-brand/20 focus:bg-night/80';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & CommonProps>(function Input(
  { label, error, hint, leftIcon, rightSlot, className, ...rest },
  ref,
) {
  return (
    <label className={cn('block', className)}>
      {label && <span className="mb-1.5 block text-[13px] font-medium text-muted">{label}</span>}
      <span className="relative block">
        {leftIcon && <span className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-muted">{leftIcon}</span>}
        <input
          ref={ref}
          className={cn(base, 'h-12', leftIcon && 'ps-12', rightSlot && 'pe-12', error ? 'border-danger/70 focus:border-danger focus:ring-danger/20' : 'border-line')}
          {...rest}
        />
        {rightSlot && <span className="absolute end-3 top-1/2 -translate-y-1/2">{rightSlot}</span>}
      </span>
      {error ? <span className="mt-1.5 block text-xs text-danger">{error}</span> : hint ? <span className="mt-1.5 block text-xs text-muted/80">{hint}</span> : null}
    </label>
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & CommonProps>(function Textarea(
  { label, error, hint, className, ...rest },
  ref,
) {
  return (
    <label className={cn('block', className)}>
      {label && <span className="mb-1.5 block text-[13px] font-medium text-muted">{label}</span>}
      <textarea
        ref={ref}
        className={cn(base, 'min-h-24 resize-none py-3 leading-relaxed', error ? 'border-danger/70' : 'border-line')}
        {...rest}
      />
      {error ? <span className="mt-1.5 block text-xs text-danger">{error}</span> : hint ? <span className="mt-1.5 block text-xs text-muted/80">{hint}</span> : null}
    </label>
  );
});

export function Field({ label, error, hint, children, className }: { children: ReactNode } & CommonProps) {
  return (
    <div className={cn('block', className)}>
      {label && <span className="mb-1.5 block text-[13px] font-medium text-muted">{label}</span>}
      {children}
      {error ? <span className="mt-1.5 block text-xs text-danger">{error}</span> : hint ? <span className="mt-1.5 block text-xs text-muted/80">{hint}</span> : null}
    </div>
  );
}

export function OtpInput({ value, onChange, length = 6, error, autoFocus }: { value: string; onChange: (v: string) => void; length?: number; error?: string | null; autoFocus?: boolean }) {
  return (
    <div className="flex gap-2 justify-center" dir="ltr">
      {Array.from({ length }).map((_, i) => (
        <input
          key={i}
          value={value[i] ?? ''}
          onChange={(e) => {
            const digit = e.target.value.replace(/\D/g, '').slice(-1);
            const next = value.split('');
            next[i] = digit;
            onChange(next.join('').padEnd(value.length, '').slice(0, length));
            if (digit && i < length - 1) {
              const el = ((e.target as HTMLInputElement).parentElement?.children[i + 1] as HTMLInputElement | undefined);
              el?.focus();
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && !value[i] && i > 0) ((e.target as HTMLInputElement).parentElement?.children[i - 1] as HTMLInputElement | undefined)?.focus();
          }}
          onFocus={(e) => e.target.select()}
          autoFocus={autoFocus && i === 0}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={1}
          className={cn(
            'h-14 w-11 rounded-2xl border bg-night text-center text-2xl font-bold text-ink outline-none transition-all focus:border-brand focus:ring-4 focus:ring-brand/20',
            error ? 'border-danger/70' : value[i] ? 'border-brand/60' : 'border-line',
          )}
        />
      ))}
    </div>
  );
}
