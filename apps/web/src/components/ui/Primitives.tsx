import { useId, type ReactNode } from 'react';
import { motion, AnimatePresence, useTransform } from 'motion/react';
import { AlertTriangle, ArrowLeft, WifiOff, Inbox, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/stores/app';
import { sfx } from '@/lib/audio';
import { useNavigate } from 'react-router-dom';
import { useCountUp } from '@/hooks/useMotion';

/* ------------------------------ Tabs ------------------------------- */
export interface TabItem<T extends string = string> {
  value: T;
  label: ReactNode;
  icon?: ReactNode;
  badge?: number | string;
}

export function Segmented<T extends string>({ items, value, onChange, className, size = 'md' }: { items: TabItem<T>[]; value: T; onChange: (v: T) => void; className?: string; size?: 'sm' | 'md' }) {
  const id = useId();
  return (
    <div className={cn('relative flex w-full rounded-2xl bg-night/80 p-1 border border-line', className)}>
      {items.map((it) => {
        const active = it.value === value;
        return (
          <button
            key={it.value}
            onClick={() => {
              sfx.toggle();
              onChange(it.value);
            }}
            className={cn(
              'relative z-10 flex flex-1 items-center justify-center gap-1.5 rounded-xl font-semibold transition-colors',
              size === 'sm' ? 'h-8 text-[12px]' : 'h-10 text-[13px]',
              active ? 'text-white' : 'text-muted hover:text-ink',
            )}
          >
            {active && (
              <motion.span
                layoutId={`seg-${id}`}
                className="absolute inset-0 rounded-xl bg-gradient-to-r from-brand to-violet shadow-glow-brand"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              />
            )}
            <span className="relative flex items-center gap-1.5">
              {it.icon}
              {it.label}
              {it.badge ? (
                <span className="ms-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-gold px-1 text-[10px] font-bold text-[#2a1d05]">{it.badge}</span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Horizontal pill tabs that scroll (categories, wallet filters). */
export function Pills<T extends string>({ items, value, onChange, className }: { items: TabItem<T>[]; value: T; onChange: (v: T) => void; className?: string }) {
  const id = useId();
  return (
    <div className={cn('hide-scrollbar-x flex gap-2', className)}>
      {items.map((it) => {
        const active = it.value === value;
        return (
          <button
            key={it.value}
            onClick={() => onChange(it.value)}
            className={cn(
              'relative h-9 shrink-0 whitespace-nowrap rounded-full border px-4 text-[13px] font-semibold transition-colors',
              active ? 'border-transparent text-white' : 'border-line bg-night/60 text-muted hover:text-ink',
            )}
          >
            {active && <motion.span layoutId={`pill-${id}-${it.value}`} className="absolute inset-0 rounded-full bg-gradient-to-r from-brand to-violet" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
            <span className="relative flex items-center gap-1.5">{it.icon}{it.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------ Chips ------------------------------- */
export function Chip({ children, color, className, onClick, active }: { children: ReactNode; color?: string | null; className?: string; onClick?: () => void; active?: boolean }) {
  const Tag = onClick ? 'button' : 'span';
  return (
    <Tag
      onClick={onClick}
      className={cn('inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold', onClick && 'active:scale-95 transition', className)}
      style={{
        borderColor: color ? `${color}66` : 'rgb(50 42 77 / 0.8)',
        background: color ? `${color}1f` : active ? 'rgb(146 59 255 / 0.18)' : 'rgb(25 21 39 / 0.7)',
        color: color ?? (active ? '#fff' : '#A9A2B8'),
      }}
    >
      {children}
    </Tag>
  );
}

/* --------------------------- Progress bar --------------------------- */
export function ProgressBar({ value, color = '#923BFF', className, height = 8, glow }: { value: number; color?: string; className?: string; height?: number; glow?: boolean }) {
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className={cn('w-full overflow-hidden rounded-full bg-white/8', className)} style={{ height }}>
      <motion.div
        className="h-full rounded-full"
        initial={{ width: 0 }}
        animate={{ width: `${v * 100}%` }}
        transition={{ type: 'spring', stiffness: 80, damping: 20, delay: 0.15 }}
        style={{ background: `linear-gradient(90deg, ${color}, ${color}cc)`, boxShadow: glow ? `0 0 12px ${color}` : undefined }}
      />
    </div>
  );
}

/* --------------------------- Level ring ----------------------------- */
export function LevelRing({ level, progress, size = 64, color = '#923BFF', children }: { level: number; progress: number; size?: number; color?: string; children?: ReactNode }) {
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.08)" strokeWidth="4" fill="none" />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth="4"
          strokeLinecap="round"
          fill="none"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - Math.max(0, Math.min(1, progress))) }}
          transition={{ type: 'spring', stiffness: 60, damping: 18, delay: 0.2 }}
          style={{ filter: `drop-shadow(0 0 6px ${color})` }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children ?? <span className="text-[15px] font-black text-gradient-brand">{level}</span>}</div>
    </div>
  );
}

/* --------------------------- Skeleton etc --------------------------- */
export const Skeleton = ({ className }: { className?: string }) => <div className={cn('skeleton', className)} />;

export const Spinner = ({ className, size = 22 }: { className?: string; size?: number }) => <Loader2 className={cn('animate-spin text-violet', className)} style={{ width: size, height: size }} />;

export const CenterSpinner = ({ className }: { className?: string }) => (
  <div className={cn('grid h-40 place-items-center', className)}>
    <motion.div
      className="h-10 w-10 rounded-2xl bg-gradient-to-br from-brand to-violet"
      animate={{ rotate: [0, 180, 360], scale: [1, 0.8, 1], borderRadius: ['28%', '50%', '28%'] }}
      transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
    />
  </div>
);

export function EmptyState({ icon, title, hint, action, className }: { icon?: ReactNode; title: string; hint?: string; action?: ReactNode; className?: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={cn('flex flex-col items-center justify-center px-8 py-12 text-center', className)}>
      <div className="relative mb-4 grid h-20 w-20 place-items-center rounded-3xl bg-gradient-to-br from-brand/20 to-violet/5 border border-brand/20">
        <span className="absolute inset-0 rounded-3xl bg-brand/10 blur-xl" />
        <span className="relative text-3xl">{icon ?? <Inbox className="h-8 w-8 text-violet" />}</span>
      </div>
      <p className="text-[15px] font-semibold text-ink">{title}</p>
      {hint && <p className="mt-1 max-w-[260px] text-[13px] leading-relaxed text-muted">{hint}</p>}
      {action && <div className="mt-5">{action}</div>}
    </motion.div>
  );
}

export function ErrorState({ title, hint, onRetry, className }: { title?: string; hint?: string; onRetry?: () => void; className?: string }) {
  const { t } = useTranslation();
  return (
    <div className={cn('flex flex-col items-center justify-center px-8 py-12 text-center', className)}>
      <div className="relative mb-4 grid h-20 w-20 place-items-center rounded-3xl bg-danger/10 border border-danger/20">
        <AlertTriangle className="h-8 w-8 text-danger" />
      </div>
      <p className="text-[15px] font-semibold">{title ?? t('common.error')}</p>
      <p className="mt-1 max-w-[260px] text-[13px] text-muted">{hint ?? t('errors.server')}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-5 h-10 rounded-xl bg-danger/15 px-5 text-sm font-semibold text-danger">
          {t('common.retry')}
        </button>
      )}
    </div>
  );
}

/* ------------------------------ Toggle ------------------------------ */
export function Toggle({ checked, onChange, label, hint, className }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; hint?: string; className?: string }) {
  return (
    <label className={cn('flex items-center justify-between gap-4 py-3', className)}>
      {(label || hint) && (
        <span className="min-w-0">
          {label && <span className="block text-[14px] font-medium text-ink">{label}</span>}
          {hint && <span className="block text-[12px] text-muted">{hint}</span>}
        </span>
      )}
      <button
        role="switch"
        aria-checked={checked}
        onClick={() => {
          sfx.toggle();
          onChange(!checked);
        }}
        className={cn('relative h-7 w-12 shrink-0 rounded-full transition-colors', checked ? 'bg-gradient-to-r from-brand to-violet' : 'bg-white/12')}
      >
        <motion.span layout transition={{ type: 'spring', stiffness: 600, damping: 32 }} className={cn('absolute top-0.5 h-6 w-6 rounded-full bg-white shadow', checked ? 'end-0.5' : 'start-0.5')} />
      </button>
    </label>
  );
}

/* ------------------------------ Header ------------------------------ */
export function PageHeader({ title, subtitle, rightSlot, onBack, transparent, className, backTo }: { title: ReactNode; subtitle?: ReactNode; rightSlot?: ReactNode; onBack?: () => void; transparent?: boolean; className?: string; backTo?: string }) {
  const navigate = useNavigate();
  return (
    <header className={cn('sticky top-0 z-30 flex items-center gap-2 px-3 pt-[calc(env(safe-area-inset-top)+10px)] pb-2.5 safe-top', !transparent && 'glass-strong border-b border-white/5', className)}>
      <motion.button
        whileTap={{ scale: 0.9 }}
        onClick={() => (onBack ? onBack() : backTo ? navigate(backTo) : navigate(-1))}
        className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/6 text-ink border border-white/5"
        aria-label="back"
      >
        <ArrowLeft className="h-5 w-5 rtl:rotate-180" />
      </motion.button>
      <div className="min-w-0 flex-1">
        <motion.h1 initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} className="truncate text-[18px] font-bold leading-tight">
          {title}
        </motion.h1>
        {subtitle && <div className="truncate text-[12px] text-muted">{subtitle}</div>}
      </div>
      {rightSlot && <div className="flex shrink-0 items-center gap-2">{rightSlot}</div>}
    </header>
  );
}

/* --------------------------- Currency pills ------------------------- */
export function CoinIcon({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden>
      <defs>
        <linearGradient id="coinG" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFE29A" />
          <stop offset="1" stopColor="#D8AD55" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="11" fill="url(#coinG)" />
      <circle cx="12" cy="12" r="7" fill="none" stroke="#FFF3CF" strokeWidth="1.6" opacity="0.9" />
      <path d="M12 7.5v9M9.5 9.8h4a1.6 1.6 0 0 1 0 3.2h-3a1.6 1.6 0 0 0 0 3.2h4" stroke="#7A5210" strokeWidth="1.5" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function GemIcon({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden>
      <defs>
        <linearGradient id="gemG" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#B6F6FB" />
          <stop offset="0.5" stopColor="#27D8E8" />
          <stop offset="1" stopColor="#5269D9" />
        </linearGradient>
      </defs>
      <path d="M6 3h12l4 6-10 12L2 9z" fill="url(#gemG)" />
      <path d="M2 9h20M9 9l3 12M15 9l-3 12M6 3l3 6M18 3l-3 6" stroke="#0F3A4A" strokeWidth="0.9" opacity="0.5" fill="none" />
    </svg>
  );
}

export function CurrencyPill({ kind = 'coins', value, className, onClick }: { kind?: 'coins' | 'gems'; value: number; className?: string; onClick?: () => void }) {
  const spring = useCountUp(value);
  const display = useTransform(spring, (v) => Math.round(v).toLocaleString('en-US'));
  return (
    <motion.div
      whileTap={onClick ? { scale: 0.95 } : undefined}
      onClick={onClick}
      className={cn('inline-flex h-9 items-center gap-1.5 rounded-full border border-white/8 bg-night/80 px-3 text-[14px] font-bold tabular', className)}
    >
      {kind === 'coins' ? <CoinIcon size={16} /> : <GemIcon size={16} />}
      <motion.span>{display}</motion.span>
    </motion.div>
  );
}

/* ------------------------------ Toasts ------------------------------ */
export function Toaster() {
  const toasts = useAppStore((s) => s.toasts);
  const dismiss = useAppStore((s) => s.dismiss);
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[calc(env(safe-area-inset-top)+12px)] z-[80] flex flex-col items-center gap-2 px-4">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: -24, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            whileTap={t.onClick ? { scale: 0.97 } : undefined}
            onClick={() => {
              dismiss(t.id);
              t.onClick?.();
            }}
            role={t.onClick ? 'button' : undefined}
            className={cn(
              'pointer-events-auto flex max-w-[420px] items-center gap-3 rounded-2xl border px-4 py-2.5 shadow-xl backdrop-blur-xl',
              t.onClick && 'cursor-pointer',
              t.kind === 'error' && 'bg-danger/90 border-danger/40 text-white',
              t.kind === 'success' && 'bg-success/90 border-success/40 text-white',
              (t.kind === 'reward' || t.kind === 'achievement') && 'bg-gold text-[#2a1d05] border-gold-2',
              t.kind === 'info' && 'glass-strong border-line text-ink',
            )}
          >
            {t.icon && <span className="text-xl">{t.icon}</span>}
            <div className="min-w-0">
              <p className="truncate text-[13px] font-bold leading-tight">{t.title}</p>
              {t.message && <p className="truncate text-[12px] opacity-85">{t.message}</p>}
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

/* --------------------------- Offline bar ---------------------------- */
export function OfflineBanner() {
  return (
    <motion.div initial={{ y: -40 }} animate={{ y: 0 }} className="absolute inset-x-0 top-0 z-[70] flex items-center justify-center gap-2 bg-danger px-4 py-2 text-center text-[13px] font-semibold text-white">
      <WifiOff className="h-4 w-4" /> Offline – reconnecting…
    </motion.div>
  );
}

