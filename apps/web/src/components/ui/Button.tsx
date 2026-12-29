import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { motion, type HTMLMotionProps } from 'motion/react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { sfx } from '@/lib/audio';

type Variant = 'primary' | 'secondary' | 'ghost' | 'gold' | 'danger' | 'outline' | 'soft' | 'aqua';
type Size = 'sm' | 'md' | 'lg' | 'icon' | 'icon-sm';

export interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'ref' | 'children'> {
  children?: ReactNode;
  variant?: Variant;
  size?: Size;
  full?: boolean;
  loading?: boolean;
  icon?: ReactNode;
  silent?: boolean;
}

const variants: Record<Variant, string> = {
  primary: 'bg-gradient-to-r from-brand to-violet text-white shadow-glow-brand border border-white/10',
  secondary: 'bg-card-2 text-ink border border-line hover:border-brand/50',
  ghost: 'bg-transparent text-muted hover:text-ink hover:bg-white/5',
  gold: 'bg-gradient-to-r from-gold to-gold-2 text-[#2a1d05] font-bold shadow-glow-gold border border-white/20',
  danger: 'bg-danger/15 text-danger border border-danger/30 hover:bg-danger/25',
  outline: 'bg-transparent text-ink border border-line hover:bg-white/5',
  soft: 'bg-brand/15 text-violet border border-brand/30 hover:bg-brand/25',
  aqua: 'bg-gradient-to-r from-aqua to-indigo text-[#061a22] font-semibold shadow-glow-aqua border border-white/10',
};

const sizes: Record<Size, string> = {
  sm: 'h-9 px-3.5 text-[13px] rounded-xl gap-1.5',
  md: 'h-11 px-5 text-[15px] rounded-2xl gap-2',
  lg: 'h-13 px-6 text-[16px] rounded-2xl gap-2.5',
  icon: 'h-11 w-11 rounded-2xl',
  'icon-sm': 'h-9 w-9 rounded-xl',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', full, loading, icon, silent, className, children, disabled, onClick, ...rest },
  ref,
) {
  return (
    <motion.button
      ref={ref}
      whileTap={{ scale: 0.96 }}
      whileHover={{ scale: 1.02 }}
      transition={{ type: 'spring', stiffness: 500, damping: 28 }}
      className={cn(
        'relative inline-flex select-none items-center justify-center font-semibold whitespace-nowrap transition-colors disabled:opacity-50 disabled:pointer-events-none active:scale-[0.97]',
        variants[variant],
        sizes[size],
        full && 'w-full',
        className,
      )}
      disabled={disabled || loading}
      onClick={(e) => {
        if (!silent) sfx.tap();
        onClick?.(e);
      }}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
      {children}
    </motion.button>
  );
});
