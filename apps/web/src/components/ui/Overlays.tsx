import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useDragControls } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

/* Open overlays, innermost last. Escape and the Android back button close only the top one. */
const overlays: Array<{ close: () => void }> = [];

/** Close the topmost open overlay. Returns false when there is none (used by the Android back button). */
export function closeTopOverlay(): boolean {
  const top = overlays[overlays.length - 1];
  if (!top) return false;
  top.close();
  return true;
}

/** Register a full-screen layer (sheet, dialog, tour, gift animation) so Escape / back dismiss it. */
export function useBackOverlay(active: boolean, onBack: () => void) {
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => {
    if (!active) return;
    // One stable entry per open overlay keeps the stacking order when parents re-render.
    const entry = { close: () => latest.current() };
    overlays.push(entry);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && overlays[overlays.length - 1] === entry) entry.close();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      const i = overlays.indexOf(entry);
      if (i >= 0) overlays.splice(i, 1);
      window.removeEventListener('keydown', onKey);
    };
  }, [active]);
}

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  className?: string;
  rightSlot?: ReactNode;
  bodyClassName?: string;
}

/** iOS-style bottom sheet with drag-to-dismiss. Rendered inside the app frame so it stays in the phone column. */
export function Sheet({ open, onClose, title, subtitle, children, className, rightSlot, bodyClassName }: SheetProps) {
  const controls = useDragControls();
  useBackOverlay(open, onClose);

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="absolute inset-0 z-50 flex flex-col justify-end" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          <motion.div className="absolute inset-0 bg-[#07050d]/70 backdrop-blur-[3px]" onClick={onClose} />
          <motion.div
            drag="y"
            dragControls={controls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.55 }}
            dragSnapToOrigin
            onDragEnd={(_, info) => {
              if (info.offset.y > 110 || info.velocity.y > 700) onClose();
            }}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 36, mass: 0.9 }}
            className={cn('relative flex max-h-[88%] flex-col rounded-t-[28px] border border-line bg-night shadow-[0_-20px_60px_-20px_rgba(0,0,0,0.8)]', className)}
          >
            <div onPointerDown={(e) => controls.start(e)} className="flex cursor-grab touch-none justify-center pt-2.5 pb-1 active:cursor-grabbing">
              <span className="h-1.5 w-10 rounded-full bg-white/20" />
            </div>
            {(title || rightSlot) && (
              <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-1">
                <div className="min-w-0">
                  {title && <h3 className="truncate text-[18px] font-bold text-ink">{title}</h3>}
                  {subtitle && <p className="mt-0.5 text-[13px] text-muted">{subtitle}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {rightSlot}
                  <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full bg-white/5 text-muted hover:text-ink" aria-label="close">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
            <div className={cn('no-scrollbar flex-1 overflow-y-auto px-5 pb-[calc(env(safe-area-inset-bottom)+20px)] pt-2', bodyClassName)}>{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.getElementById('app-frame') ?? document.body,
  );
}

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  className?: string;
}

export function Dialog({ open, onClose, title, children, className }: DialogProps) {
  useBackOverlay(open, onClose);
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="absolute inset-0 z-[60] grid place-items-center p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div className="absolute inset-0 bg-[#07050d]/75 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            initial={{ scale: 0.85, y: 20, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.9, y: 10, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 400, damping: 28 }}
            className={cn('relative w-full max-w-[360px] rounded-3xl border border-line bg-card p-6 shadow-2xl', className)}
          >
            {title && <h3 className="mb-3 text-[18px] font-bold">{title}</h3>}
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.getElementById('app-frame') ?? document.body,
  );
}
