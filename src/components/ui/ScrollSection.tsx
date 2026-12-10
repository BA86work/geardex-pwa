import React, { useEffect, useRef, useState } from 'react';
import { CaretDown } from '@phosphor-icons/react';

interface ScrollSectionProps {
  header?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  deps?: unknown[];
}

/**
 * Bounded section container that scrolls independently inside a BottomSheet,
 * showing a slim visible scrollbar + fade edges + "เลื่อนดูเพิ่ม" cue when overflowing.
 */
export function ScrollSection({
  header,
  children,
  className = '',
  deps = [],
}: ScrollSectionProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [canScrollDown, setCanScrollDown] = useState(false);
  const [canScrollUp, setCanScrollUp] = useState(false);

  const updateHints = () => {
    const el = scrollRef.current;
    if (!el) {
      setCanScrollDown(false);
      setCanScrollUp(false);
      return;
    }
    setCanScrollUp(el.scrollTop > 6);
    setCanScrollDown(el.scrollTop + el.clientHeight < el.scrollHeight - 6);
  };

  useEffect(() => {
    const raf = requestAnimationFrame(updateHints);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return (
    <section
      className={`flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl bg-[#F4FBF7]/90 p-3 ring-1 ring-emerald-200/75 dark:bg-teal-950/25 dark:ring-teal-900/70 ${className}`}
    >
      {header && <div className="mb-2 shrink-0">{header}</div>}

      <div className="relative flex min-h-0 flex-1 flex-col">
        {canScrollUp && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 z-10 h-4 bg-gradient-to-b from-[#F4FBF7] to-transparent dark:from-[#0E1A18]"
          />
        )}

        <div
          ref={scrollRef}
          onScroll={updateHints}
          className="subtle-scrollbar flex-1 space-y-2 overflow-y-auto px-0.5 py-0.5 pr-1"
        >
          {children}
        </div>

        {canScrollDown && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-end justify-center bg-gradient-to-t from-[#F4FBF7] via-[#F4FBF7]/85 to-transparent pb-0.5 pt-5 dark:from-[#0E1A18] dark:via-[#0E1A18]/80">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-bold text-[#187A82] shadow-xs ring-1 ring-emerald-200/80 dark:bg-zinc-800 dark:text-teal-300 dark:ring-teal-800">
              เลื่อนดูเพิ่ม
              <CaretDown size={10} weight="bold" className="animate-bounce" />
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
