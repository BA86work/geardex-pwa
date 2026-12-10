import React from 'react';
import {
  House,
  Sliders,
  WifiSlash,
  Moon,
  Sun,
} from '@phosphor-icons/react';
import { useAppStore } from '../../store/useAppStore';
import { ROLE_META } from '../../utils/rbac';

export type TabId = 'home' | 'manage';
export type CanvasMood = 'annual' | 'checkout' | 'checkin' | 'neutral';

interface AppShellProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  mood?: CanvasMood;
  hideBottomNav?: boolean;
  children: React.ReactNode;
}

const TABS: { id: TabId; label: string; icon: React.ComponentType<any> }[] = [
  { id: 'home', label: 'หน้าแรก', icon: House },
  { id: 'manage', label: 'คลัง & สิทธิ์', icon: Sliders },
];

const MOOD_SURFACE: Record<
  CanvasMood,
  { bg: string; header: string; wash: string }
> = {
  annual: {
    bg: 'bg-[#EEF8F5] dark:bg-[#0B1414]',
    header: 'bg-[#3CA99B]/95 dark:bg-[#0E2424]/95',
    wash: 'from-[#3CA99B] via-[#7AD5B2]/80 to-transparent dark:from-[#164A48] dark:via-[#113130]/50 dark:to-transparent',
  },
  checkout: {
    bg: 'bg-[#F0FAF3] dark:bg-[#0B1511]',
    header: 'bg-[#48B99B]/95 dark:bg-[#0F261F]/95',
    wash: 'from-[#48B99B] via-[#9EE29B]/85 to-transparent dark:from-[#1B4D3E] dark:via-[#123328]/50 dark:to-transparent',
  },
  checkin: {
    bg: 'bg-[#ECF9F4] dark:bg-[#091513]',
    header: 'bg-[#2BB89A]/95 dark:bg-[#0D2621]/95',
    wash: 'from-[#2BB89A] via-[#7EE0B5]/85 to-transparent dark:from-[#134B3F] dark:via-[#0E312B]/50 dark:to-transparent',
  },
  neutral: {
    bg: 'bg-[#EFF8F5] dark:bg-[#0B1413]',
    header: 'bg-[#3AA89A]/95 dark:bg-[#102422]/95',
    wash: 'from-[#3AA89A] via-[#8CDCB0]/75 to-transparent dark:from-[#164540] dark:via-[#102D2A]/40 dark:to-transparent',
  },
};

export function AppShell({
  activeTab,
  onTabChange,
  mood = 'neutral',
  hideBottomNav = false,
  children,
}: AppShellProps) {
  const { currentUser, isOnline, theme, toggleTheme, toastMessage } =
    useAppStore();
  const roleMeta = ROLE_META[currentUser.role];
  const moodStyle = MOOD_SURFACE[mood];

  return (
    <div
      className={`relative mx-auto flex min-h-[100dvh] w-full max-w-md flex-col transition-colors duration-700 ease-out sm:border-x sm:border-stone-200/80 sm:dark:border-zinc-800/80 ${moodStyle.bg}`}
    >
      {/* Pokémon GO Atmospheric Sky-to-Mint Backdrop */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b transition-all duration-700 ease-out ${moodStyle.wash}`}
      />

      {/* Slim Pokémon GO Teal Top Bar */}
      <header
        className={`no-print pt-safe-header sticky top-0 z-30 border-b border-white/20 px-5 pb-3 backdrop-blur-xl transition-colors duration-700 ease-out dark:border-teal-900/60 ${moodStyle.header}`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="text-[17px] font-extrabold tracking-tight text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.12)]">
              GearDex
            </h1>
            <span className="inline-flex items-center rounded-full bg-white/22 px-2.5 py-0.5 text-[10px] font-bold leading-none text-white ring-1 ring-white/35">
              {roleMeta.shortLabel}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {!isOnline && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-300 px-2 py-0.5 text-[10px] font-bold text-amber-950">
                <WifiSlash size={12} weight="bold" aria-hidden="true" />
                Offline
              </span>
            )}
            <span className="max-w-[110px] truncate text-xs font-semibold text-white/95">
              {currentUser.name.split(' ')[0]}
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                theme === 'dark' ? 'เปลี่ยนเป็นโหมดสว่าง' : 'เปลี่ยนเป็นโหมดมืด'
              }
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 active:scale-95"
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 px-5 pb-28 pt-4">{children}</main>

      {/* Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="no-print animate-toast fixed bottom-24 left-1/2 z-50 max-w-[calc(100vw-40px)] -translate-x-1/2 rounded-2xl bg-stone-900/95 px-4 py-2.5 text-center text-xs font-medium text-white shadow-lg dark:bg-stone-100/95 dark:text-stone-900"
        >
          {toastMessage}
        </div>
      )}

      {/* Pokémon GO Fresh Bottom Dock */}
      {!hideBottomNav && (
        <nav
          aria-label="แถบนำทางหลัก"
          className="no-print pb-safe-dock fixed bottom-0 left-1/2 z-40 w-full max-w-md -translate-x-1/2 border-t border-emerald-200/70 bg-white/95 pt-1.5 backdrop-blur-xl dark:border-teal-900/70 dark:bg-[#0E1A18]/95"
        >
          <div className="grid grid-cols-2 px-6">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onTabChange(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 transition-colors active:scale-95 ${
                    isActive
                      ? 'text-[#187A82] dark:text-[#5CE1B8]'
                      : 'text-slate-400 hover:text-[#187A82] dark:text-slate-500 dark:hover:text-teal-300'
                  }`}
                >
                  <Icon
                    size={22}
                    weight={isActive ? 'fill' : 'regular'}
                    aria-hidden="true"
                  />
                  <span
                    className={`text-[11px] leading-tight ${
                      isActive ? 'font-bold' : 'font-medium'
                    }`}
                  >
                    {tab.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
