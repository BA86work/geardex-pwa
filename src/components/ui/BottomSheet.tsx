import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from '@phosphor-icons/react';

export type SheetSize = 'md' | 'lg' | 'full' | 'auto';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: SheetSize;
  scrollable?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

const SIZE_CLASS: Record<SheetSize, string> = {
  md: 'h-[66dvh] max-h-[580px]',
  lg: 'h-[88dvh] sm:h-[84dvh] sm:max-h-[780px]',
  full: 'h-[94dvh] sm:h-[88dvh] sm:max-h-[820px]',
  auto: 'max-h-[90dvh]',
};

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  size = 'lg',
  scrollable = true,
  footer,
  children,
}: BottomSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-[#091F1C]/50 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className={`animate-sheet-up flex w-full max-w-md flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl ring-1 ring-zinc-200 dark:bg-zinc-900 dark:ring-zinc-800 sm:rounded-[28px] ${SIZE_CLASS[size]}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Fixed Header */}
        <div className="shrink-0 px-5 pb-2.5 pt-2.5">
          <div className="mx-auto mb-2.5 h-1.5 w-11 rounded-full bg-zinc-200 dark:bg-zinc-700 sm:hidden" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50">
                {title}
              </h2>
              {subtitle && (
                <p className="mt-0.5 text-xs leading-snug text-zinc-500 dark:text-zinc-400">
                  {subtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่าง"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-zinc-100/80 text-zinc-500 transition-colors hover:bg-zinc-200/80 active:scale-95 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700"
            >
              <X size={18} weight="bold" />
            </button>
          </div>
        </div>

        {/* Fixed-width Scrollable Body (or Flex Container for Independent Section Scrolling) */}
        <div
          className={
            scrollable
              ? `no-scrollbar flex-1 overflow-y-auto px-5 pt-1.5 ${
                  footer ? 'pb-3.5' : 'pb-safe-sheet'
                }`
              : `flex min-h-0 flex-1 flex-col overflow-hidden px-5 pt-1.5 ${
                  footer ? 'pb-3' : 'pb-safe-sheet'
                }`
          }
        >
          {children}
        </div>

        {/* Optional Pinned Bottom CTA Footer (never jumps vertically!) */}
        {footer && (
          <div className="pb-safe-sheet shrink-0 border-t border-zinc-100 bg-white px-5 pt-3 dark:border-zinc-800 dark:bg-zinc-900">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
