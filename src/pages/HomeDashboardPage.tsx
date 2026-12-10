import { useMemo, useState } from 'react';
import {
  Play,
  Plus,
  ShieldCheck,
  Copy,
  ClipboardText,
  Truck,
  WarningCircle,
  CaretDown,
  CheckCircle,
  GlobeHemisphereWest,
  DeviceMobile,
  Trash,
  Sparkle,
  DownloadSimple,
} from '@phosphor-icons/react';
import { useAppStore } from '../store/useAppStore';
import {
  computeSessionStats,
  exportSessionAsCsv,
  formatLineSummary,
  getSessionEquipment,
  getSessionModeLabel,
} from '../utils/inspection';
import { canEditEquipment, canInspect } from '../utils/rbac';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  EquipmentCategory,
  InspectionSession,
  InspectionType,
} from '../types/inventory';
import { NewSessionSheet } from '../components/inspection/NewSessionSheet';
import { DatePickerField } from '../components/ui/DatePickerField';
import { BottomSheet } from '../components/ui/BottomSheet';
import { ScrollSection } from '../components/ui/ScrollSection';
import { getCategoryIcon } from '../components/ui/GearVisualBadge';

interface HomeDashboardPageProps {
  mode: InspectionType;
  onModeChange: (mode: InspectionType) => void;
  eventPhase: 'checkout' | 'checkin';
  onEventPhaseChange: (phase: 'checkout' | 'checkin') => void;
  onStartFocus: (initialCategory?: EquipmentCategory) => void;
}

export function HomeDashboardPage({
  mode,
  onModeChange,
  eventPhase,
  onEventPhaseChange,
  onStartFocus,
}: HomeDashboardPageProps) {
  const {
    equipment,
    sessions,
    currentUser,
    setActiveSession,
    updateSessionDate,
    startNewSession,
    startCheckinFromSession,
    cancelSession,
    markItemRepaired,
    markItemFound,
    showToast,
  } = useAppStore();

  const isAdmin = canEditEquipment(currentUser.role);

  const [slideDir, setSlideDir] = useState<'left' | 'right'>('right');
  const [showDamaged, setShowDamaged] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [startPromptOpen, setStartPromptOpen] = useState(false);
  const [pendingJumpCat, setPendingJumpCat] = useState<
    EquipmentCategory | undefined
  >(undefined);
  const [viewingReport, setViewingReport] = useState<InspectionSession | null>(
    null
  );
  const [selectedDate, setSelectedDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );

  const activeItems = useMemo(
    () => equipment.filter((e) => e.active),
    [equipment]
  );

  const damagedItems = useMemo(
    () => activeItems.filter((e) => e.defaultDamagedQty > 0),
    [activeItems]
  );

  const missingItems = useMemo(
    () => activeItems.filter((e) => (e.missingQty ?? 0) > 0),
    [activeItems]
  );

  const issueCount = damagedItems.length + missingItems.length;
  const readyCount = activeItems.filter(
    (e) => e.defaultDamagedQty === 0 && (e.missingQty ?? 0) === 0
  ).length;

  const activeRound = useMemo(() => {
    if (mode === 'annual') {
      return sessions.find(
        (s) => s.inspectionType === 'annual' && s.status === 'in_progress'
      );
    }
    return sessions.find(
      (s) =>
        s.inspectionType === 'event' &&
        s.phase === eventPhase &&
        s.status === 'in_progress'
    );
  }, [sessions, mode, eventPhase]);

  const recentClosed = useMemo(
    () =>
      sessions
        .filter((s) => s.inspectionType === mode && s.status === 'completed')
        .slice(0, 4),
    [sessions, mode]
  );

  const latestEventCheckout = useMemo(
    () =>
      sessions.find(
        (s) =>
          s.inspectionType === 'event' &&
          s.phase === 'checkout' &&
          s.status === 'completed'
      ) ??
      sessions.find(
        (s) => s.inspectionType === 'event' && s.phase === 'checkout'
      ),
    [sessions]
  );

  const switchMode = (next: InspectionType) => {
    if (next === mode) return;
    setSlideDir(next === 'event' ? 'right' : 'left');
    onModeChange(next);
  };

  const switchPhase = (next: 'checkout' | 'checkin') => {
    if (next === eventPhase) return;
    setSlideDir(next === 'checkin' ? 'right' : 'left');
    onEventPhaseChange(next);
  };

  const handleOpenOrStart = (jumpCat?: EquipmentCategory) => {
    if (activeRound) {
      setActiveSession(activeRound.id);
      onStartFocus(jumpCat);
      return;
    }
    // New flow: tap "เริ่มรอบตรวจเช็ค!" first -> then pick the date in a focused sheet
    setPendingJumpCat(jumpCat);
    setSelectedDate(new Date().toISOString().slice(0, 10));
    setStartPromptOpen(true);
  };

  const handleConfirmStartNewRound = () => {
    const chosenDate = selectedDate || new Date().toISOString().slice(0, 10);

    if (mode === 'annual') {
      startNewSession({
        title: `ตรวจประจำปี (${chosenDate})`,
        shootDate: chosenDate,
        inspectionType: 'annual',
        phase: 'audit',
      });
    } else if (eventPhase === 'checkin') {
      if (latestEventCheckout) {
        startCheckinFromSession(latestEventCheckout.id, chosenDate);
      } else {
        startNewSession({
          title: `รับของคืนหลังจบงาน (${chosenDate})`,
          shootDate: chosenDate,
          inspectionType: 'event',
          phase: 'checkin',
        });
      }
    } else {
      startNewSession({
        title: `เบิกของออกงาน (${chosenDate})`,
        shootDate: chosenDate,
        inspectionType: 'event',
        phase: 'checkout',
      });
    }
    setStartPromptOpen(false);
    onStartFocus(pendingJumpCat);
    setPendingJumpCat(undefined);
  };

  const handleCopyLine = async (session: InspectionSession) => {
    try {
      await navigator.clipboard.writeText(
        formatLineSummary(equipment, session)
      );
      showToast('คัดลอกสรุปส่ง LINE แล้ว');
    } catch {
      showToast('ไม่สามารถคัดลอกได้');
    }
  };

  const handleDownloadCsv = (session: InspectionSession) => {
    const csv = exportSessionAsCsv(equipment, session);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `geardex-${session.shootDate}-${session.id.slice(0, 6)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('ดาวน์โหลดไฟล์ CSV (Excel) แล้ว');
  };

  const activeStats = activeRound
    ? computeSessionStats(equipment, activeRound)
    : null;

  // Activity rows for the 7 studio categories
  const activityRows = useMemo(() => {
    const scoped = activeRound
      ? getSessionEquipment(equipment, activeRound)
      : activeItems;
    return CATEGORY_ORDER.map((cat) => {
      const items = scoped.filter((i) => i.category === cat);
      const checked = activeRound
        ? items.filter((i) => {
            const st = activeRound.entries[i.id]?.status;
            return st && st !== 'pending';
          }).length
        : items.filter(
            (i) => i.defaultDamagedQty === 0 && (i.missingQty ?? 0) === 0
          ).length;
      const percent =
        items.length > 0 ? Math.round((checked / items.length) * 100) : 0;
      return {
        category: cat,
        label: CATEGORY_LABELS[cat],
        total: items.length,
        checked,
        remaining: Math.max(0, items.length - checked),
        percent,
        done: items.length > 0 && checked === items.length,
      };
    }).filter((r) => r.total > 0);
  }, [activeRound, equipment, activeItems]);

  const heroPercent = activeStats
    ? activeStats.progressPercent
    : activeItems.length > 0
    ? Math.round((readyCount / activeItems.length) * 100)
    : 0;
  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (heroPercent / 100) * ringCircumference;

  return (
    <div className="space-y-4">
      {/* TOP CP-STYLE STUDIO STATUS HEADER */}
      <section className="space-y-2.5 text-center">
        <div className="flex items-center justify-between">
          <div className="inline-flex items-baseline gap-1 rounded-full bg-white/20 px-3 py-1 text-white ring-1 ring-white/30 backdrop-blur-sm">
            <span className="text-[10px] font-bold uppercase tracking-wider opacity-90">
              READY
            </span>
            <span className="text-sm font-extrabold tabular-nums">
              {readyCount}/{activeItems.length}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowDamaged((v) => !v)}
            className="inline-flex items-center gap-1 rounded-full bg-white/95 px-3 py-1 text-[11px] font-bold text-[#D93B85] shadow-xs ring-1 ring-pink-200/70 active:scale-95 dark:bg-zinc-900 dark:text-pink-300 dark:ring-pink-900/60"
          >
            <WarningCircle size={13} weight="fill" />
            ชำรุด {damagedItems.length}
            {missingItems.length > 0 && ` · หาย ${missingItems.length}`}
            <CaretDown
              size={11}
              weight="bold"
              className={`transition-transform ${
                showDamaged ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>

        {/* Expandable Damaged / Missing Studio Items */}
        {showDamaged && issueCount > 0 && (
          <div className="animate-fade-down pogo-card space-y-2 p-3.5 text-left text-xs text-slate-700 dark:text-slate-200">
            {missingItems.map((item) => (
              <div
                key={`miss-${item.id}`}
                className="flex items-center justify-between gap-2"
              >
                <span className="truncate font-semibold text-amber-700 dark:text-amber-300">
                  #{item.itemNo} {item.name} (หาย {item.missingQty})
                </span>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => markItemFound(item.id)}
                    className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10.5px] font-bold text-amber-900 active:scale-95"
                  >
                    เจอแล้ว ✓
                  </button>
                )}
              </div>
            ))}
            {damagedItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2"
              >
                <span className="truncate">
                  #{item.itemNo} {item.name}{' '}
                  <strong className="tabular-nums text-[#E0468F]">
                    ({item.defaultDamagedQty}/{item.expectedQty})
                  </strong>
                </span>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => markItemRepaired(item.id)}
                    className="shrink-0 rounded-full bg-[#EEF9F2] px-2.5 py-0.5 text-[10.5px] font-bold text-[#187A82] active:scale-95 dark:bg-teal-950 dark:text-teal-300"
                  >
                    ซ่อมแล้ว ✓
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Mode Switcher Pills */}
        <div className="relative grid grid-cols-2 rounded-full bg-white/25 p-1 ring-1 ring-white/35 backdrop-blur-md dark:bg-black/25 dark:ring-white/15">
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute bottom-1 top-1 w-[calc(50%-4px)] rounded-full bg-white shadow-sm transition-transform duration-250 ease-out dark:bg-[#1A7E86] ${
              mode === 'event' ? 'translate-x-[calc(100%+2px)]' : 'translate-x-0'
            }`}
          />
          <button
            type="button"
            onClick={() => switchMode('annual')}
            className={`relative z-10 flex min-h-[38px] items-center justify-center gap-1.5 rounded-full text-xs font-bold transition-colors ${
              mode === 'annual'
                ? 'text-[#187A82] dark:text-white'
                : 'text-white/95'
            }`}
          >
            <ClipboardText size={15} weight="duotone" />
            ตรวจประจำปี
          </button>

          <button
            type="button"
            onClick={() => switchMode('event')}
            className={`relative z-10 flex min-h-[38px] items-center justify-center gap-1.5 rounded-full text-xs font-bold transition-colors ${
              mode === 'event'
                ? 'text-[#187A82] dark:text-white'
                : 'text-white/95'
            }`}
          >
            <Truck size={15} weight="duotone" />
            เบิกของออกงาน
          </button>
        </div>
      </section>

      {/* POKÉMON GO BUDDY & ACTIVITIES HERO CARD */}
      <section
        key={`${mode}-${mode === 'event' ? eventPhase : 'audit'}`}
        className={`pogo-card overflow-hidden p-5 ${
          slideDir === 'right' ? 'animate-slide-right' : 'animate-slide-left'
        }`}
      >
        {/* Top Row: Event Phase Sub-Pills + Date Picker */}
        <div className="flex items-center justify-between gap-2">
          {mode === 'event' ? (
            <div className="flex shrink-0 gap-1.5">
              <button
                type="button"
                onClick={() => switchPhase('checkout')}
                className={`whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors ${
                  eventPhase === 'checkout'
                    ? 'bg-[#EEF9F2] text-[#187A82] ring-1 ring-[#6AD8AE]'
                    : 'bg-slate-100 text-slate-400 dark:bg-zinc-800 dark:text-slate-400'
                }`}
              >
                เบิกออก
              </button>
              <button
                type="button"
                onClick={() => switchPhase('checkin')}
                className={`whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors ${
                  eventPhase === 'checkin'
                    ? 'bg-pink-50 text-[#D93B85] ring-1 ring-pink-300'
                    : 'bg-slate-100 text-slate-400 dark:bg-zinc-800 dark:text-slate-400'
                }`}
              >
                รับคืน
              </button>
            </div>
          ) : (
            <span className="rounded-full bg-[#EEF9F2] px-3 py-1 text-[11px] font-bold text-[#187A82] ring-1 ring-[#6AD8AE]">
              ตรวจประจำปี (ตรวจใหญ่)
            </span>
          )}

          {canInspect(currentUser.role) && activeRound && (
            <DatePickerField
              variant="pill"
              value={activeRound.shootDate}
              onChange={(nextDate) =>
                updateSessionDate(activeRound.id, nextDate)
              }
              sheetTitle="เปลี่ยนวันที่รอบตรวจ"
              ariaLabel="เปลี่ยนวันที่รอบตรวจ"
            />
          )}
        </div>

        {/* Circular Round Progress Gauge (Pokémon GO Arc Style — 100% Relevant to Inspection!) */}
        <div className="relative mt-4 flex flex-col items-center text-center">
          <div className="relative flex h-28 w-28 items-center justify-center">
            <svg
              className="h-full w-full -rotate-90"
              viewBox="0 0 112 112"
              aria-hidden="true"
            >
              <defs>
                <linearGradient
                  id="pogoRingGrad"
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="100%"
                >
                  <stop offset="0%" stopColor="#A2E483" />
                  <stop offset="100%" stopColor="#24C49B" />
                </linearGradient>
              </defs>
              <circle
                cx="56"
                cy="56"
                r={ringRadius}
                fill="none"
                stroke="#E4F5ED"
                strokeWidth="9"
                className="dark:stroke-teal-950"
              />
              <circle
                cx="56"
                cy="56"
                r={ringRadius}
                fill="none"
                stroke="url(#pogoRingGrad)"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                className="transition-all duration-500 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-black tabular-nums leading-none text-[#187A82] dark:text-teal-300">
                {heroPercent}%
              </span>
              <span className="mt-1 text-[10px] font-bold tabular-nums text-slate-400">
                {activeStats
                  ? `${activeStats.checkedCount}/${activeStats.totalItems} ชิ้น`
                  : `พร้อม ${readyCount}/${activeItems.length}`}
              </span>
            </div>
          </div>

          <h2 className="mt-2.5 text-lg font-extrabold tracking-tight text-[#1E3A3A] dark:text-white">
            {activeRound
              ? activeRound.title
              : mode === 'annual'
              ? 'ตรวจประจำปี (ตรวจใหญ่)'
              : eventPhase === 'checkout'
              ? 'เบิกอุปกรณ์ออกงาน'
              : 'ตรวจรับอุปกรณ์คืน'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {activeRound && activeStats
              ? activeStats.pendingCount === 0
                ? 'ตรวจครบทุกรายการแล้ว · กดเข้าสู่หน้ายืนยันหลักฐาน IP'
                : `เหลืออีก ${activeStats.pendingCount} ชิ้นที่ยังไม่ตรวจ`
              : mode === 'annual'
              ? `ตรวจครบทุกหมวด ${activeItems.length} รายการ พร้อมบันทึกหลักฐาน IP`
              : eventPhase === 'checkout'
              ? 'เช็คของทีละหมวดก่อนขนขึ้นรถ พร้อมสแกน QR'
              : 'เทียบยอดของหายและชำรุดจากรอบเบิกออกล่าสุดอัตโนมัติ'}
          </p>

          {/* Signature Pokémon GO Mint-to-Teal PLAY! Pill CTA */}
          {canInspect(currentUser.role) && (
            <div className="mt-4 flex w-full items-center gap-2">
              <button
                type="button"
                onClick={() => handleOpenOrStart()}
                className="pogo-btn-primary flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-full text-sm font-extrabold tracking-wide transition-transform active:scale-[0.97]"
              >
                {activeRound ? (
                  <>
                    <Play size={17} weight="fill" />
                    เดินตรวจต่อ!
                  </>
                ) : (
                  <>
                    <Plus size={18} weight="bold" />
                    เริ่มรอบตรวจเช็ค!
                  </>
                )}
              </button>
              {!activeRound && (
                <button
                  type="button"
                  onClick={() => setCustomOpen(true)}
                  aria-label="ตั้งชื่องาน / เลือกบางหมวด"
                  title="ตั้งชื่องาน / เลือกบางหมวด"
                  className="flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-full bg-[#EEF9F2] text-[#187A82] ring-1 ring-[#8EE0B9] transition-transform active:scale-95 dark:bg-teal-950/60 dark:text-teal-300"
                >
                  <Sparkle size={20} weight="fill" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* 7 Studio Categories — Compact 2-Column Grid (Tap to Jump Directly!) */}
        <div className="mt-4 border-t border-emerald-100/90 pt-3 dark:border-teal-900/60">
          <div className="mb-2 flex items-center justify-between px-0.5">
            <span className="text-[11px] font-extrabold tracking-wide text-slate-500 dark:text-slate-400">
              {activeRound
                ? `หมวดที่ต้องตรวจ (${activityRows.length})`
                : `สถานะคลังแยกตามหมวด (${activityRows.length})`}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold tabular-nums text-[#188F7A] dark:text-teal-400">
              <CheckCircle size={13} weight="fill" />
              {activeStats
                ? `${activeStats.checkedCount}/${activeStats.totalItems}`
                : `พร้อม ${readyCount}/${activeItems.length}`}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {activityRows.map((row, idx) => {
              const Icon = getCategoryIcon(row.category);
              const isOddLast =
                activityRows.length % 2 === 1 &&
                idx === activityRows.length - 1;
              const shortLabel = row.label.split(' & ')[0];
              return (
                <button
                  key={row.category}
                  type="button"
                  onClick={() => handleOpenOrStart(row.category)}
                  className={`flex items-center justify-between gap-2 rounded-2xl px-2.5 py-2 text-left transition-all active:scale-[0.97] ${
                    isOddLast ? 'col-span-2' : ''
                  } ${
                    row.done
                      ? 'bg-[#EEF9F2] ring-1 ring-[#8EE0B9]/80 dark:bg-teal-950/50 dark:ring-teal-800/70'
                      : 'bg-[#F5FBF8] ring-1 ring-emerald-100/90 hover:bg-[#EAF7F0] dark:bg-zinc-900/70 dark:ring-teal-900/50'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                        row.done
                          ? 'bg-gradient-to-br from-[#9BE285] to-[#24C49B] text-white'
                          : 'bg-white text-[#187A82] shadow-2xs dark:bg-teal-950 dark:text-teal-300'
                      }`}
                    >
                      <Icon size={14} weight="duotone" />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-[11.5px] font-bold leading-tight text-[#1E3A3A] dark:text-slate-100">
                        {isOddLast ? row.label : shortLabel}
                      </div>
                      <div className="mt-0.5 text-[10px] font-bold tabular-nums text-[#229A86] dark:text-teal-400">
                        {row.checked}/{row.total} ชิ้น
                      </div>
                    </div>
                  </div>

                  {/* Compact Status Indicator */}
                  {row.done ? (
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#24C49B] text-white">
                      <CheckCircle size={13} weight="fill" />
                    </span>
                  ) : row.checked > 0 ? (
                    <span className="shrink-0 rounded-full bg-white px-1.5 py-0.5 text-[9.5px] font-extrabold tabular-nums text-[#187A82] ring-1 ring-[#8EE0B9] dark:bg-teal-950 dark:text-teal-300">
                      -{row.remaining}
                    </span>
                  ) : (
                    <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-200 dark:bg-teal-900" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* COMPACT OVERALL PROGRESS BAR + CANCEL */}
        {activeRound && activeStats && (
          <div className="mt-3 border-t border-emerald-100/90 pt-2.5 dark:border-teal-900/60">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-extrabold tabular-nums text-[#187A82] dark:text-teal-300">
                ความคืบหน้ารอบนี้ · {activeStats.checkedCount}/{activeStats.totalItems} ({activeStats.progressPercent}%)
              </span>
              {canInspect(currentUser.role) && !confirmCancel && (
                <button
                  type="button"
                  onClick={() => setConfirmCancel(true)}
                  className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-slate-400 transition-colors hover:text-[#E0468F]"
                >
                  <Trash size={11} />
                  ยกเลิกรอบนี้
                </button>
              )}
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#E3F4EC] dark:bg-teal-950">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#9EE285] to-[#24C49B] transition-all duration-500"
                style={{ width: `${activeStats.progressPercent}%` }}
              />
            </div>

            {canInspect(currentUser.role) && confirmCancel && (
              <div className="mt-2 flex items-center justify-center gap-2 rounded-full bg-pink-50 px-3 py-1.5 text-xs dark:bg-pink-950/40">
                <span className="font-semibold text-[#C82874] dark:text-pink-200">
                  ยืนยันยกเลิกรอบนี้?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    cancelSession(activeRound.id);
                    setConfirmCancel(false);
                  }}
                  className="rounded-full bg-[#E0468F] px-3 py-0.5 text-[11px] font-bold text-white active:scale-95"
                >
                  ลบออก
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmCancel(false)}
                  className="rounded-full bg-white px-3 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200"
                >
                  เก็บไว้
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* RECENT VERIFIED REPORTS */}
      {recentClosed.length > 0 && (
        <section className="space-y-2">
          <h3 className="px-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
            รายงานล่าสุด ({recentClosed.length})
          </h3>
          <div className="pogo-card divide-y divide-emerald-50 overflow-hidden dark:divide-teal-900/50">
            {recentClosed.map((session) => {
              const st = computeSessionStats(equipment, session);
              const firstProof = session.signOffs[0];
              return (
                <div
                  key={session.id}
                  onClick={() => setViewingReport(session)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setViewingReport(session);
                    }
                  }}
                  className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[#F3FBF7] active:bg-[#E7F7EF] dark:hover:bg-teal-950/30"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-[#1E3A3A] dark:text-slate-100">
                      {session.title}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500">
                      <span>{getSessionModeLabel(session)}</span>
                      <span>•</span>
                      <span className="tabular-nums">
                        {st.checkedCount}/{st.totalItems}
                      </span>
                      {firstProof && (
                        <span className="inline-flex items-center gap-0.5 font-mono text-[10px] font-semibold text-[#188F7A] dark:text-teal-400">
                          <ShieldCheck size={11} weight="fill" />
                          {firstProof.ipAddress}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleCopyLine(session);
                    }}
                    aria-label="คัดลอกสรุปส่ง LINE"
                    className="flex h-9 shrink-0 items-center gap-1 rounded-full bg-[#EEF9F2] px-3.5 text-xs font-bold text-[#187A82] active:scale-95 dark:bg-teal-950 dark:text-teal-300"
                  >
                    <Copy size={13} />
                    LINE
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <NewSessionSheet
        open={customOpen}
        onClose={() => setCustomOpen(false)}
        onCreated={() => onStartFocus()}
      />

      {/* Step 2 Sheet: Pick Date AFTER tapping "เริ่มรอบตรวจเช็ค!" */}
      <BottomSheet
        open={startPromptOpen}
        onClose={() => setStartPromptOpen(false)}
        title={
          mode === 'annual'
            ? 'เริ่มรอบตรวจประจำปี'
            : eventPhase === 'checkout'
            ? 'เริ่มรอบเบิกของออกงาน'
            : 'เริ่มรอบตรวจรับคืน'
        }
        subtitle="ขั้นที่ 2 — เลือกวันที่สำหรับรอบตรวจนี้ก่อนเข้าสู่หน้าตรวจ"
        size="auto"
        footer={
          <button
            type="button"
            onClick={handleConfirmStartNewRound}
            className="pogo-btn-primary flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full text-sm font-extrabold active:scale-[0.985]"
          >
            <Play size={17} weight="fill" />
            ยืนยันวันที่ &amp; เริ่มตรวจเช็ค!
          </button>
        }
      >
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#EEF9F2] p-3.5 text-xs text-[#1E3A3A] ring-1 ring-emerald-200/80 dark:bg-teal-950/40 dark:text-slate-100 dark:ring-teal-900">
            <div className="font-bold text-[#187A82] dark:text-teal-300">
              รูปแบบที่เลือก
            </div>
            <div className="mt-0.5 font-semibold">
              {mode === 'annual'
                ? `ตรวจประจำปี (ตรวจใหญ่ ${activeItems.length} รายการ)`
                : eventPhase === 'checkout'
                ? 'เบิกอุปกรณ์ออกงาน (Check-Out)'
                : 'ตรวจรับอุปกรณ์คืน (Check-In)'}
            </div>
          </div>

          <DatePickerField
            variant="row"
            label={
              mode === 'annual'
                ? 'วันที่ตรวจประจำปี'
                : eventPhase === 'checkout'
                ? 'วันที่ออกงาน'
                : 'วันที่รับของคืน'
            }
            sheetTitle="เลือกวันที่รอบตรวจ"
            value={selectedDate}
            onChange={setSelectedDate}
            ariaLabel="เลือกวันที่รอบตรวจ"
          />
        </div>
      </BottomSheet>

      {/* Past Report Forensic Detail Sheet */}
      <BottomSheet
        open={Boolean(viewingReport)}
        onClose={() => setViewingReport(null)}
        title={viewingReport?.title ?? 'รายละเอียดรายงาน'}
        subtitle={
          viewingReport
            ? `${getSessionModeLabel(viewingReport)} • วันที่ ${viewingReport.shootDate}`
            : undefined
        }
        size="lg"
        scrollable={false}
        footer={
          viewingReport ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleDownloadCsv(viewingReport)}
                className="flex min-h-[50px] items-center justify-center gap-1.5 rounded-full bg-[#EEF9F2] text-xs font-extrabold text-[#187A82] ring-1 ring-[#6AD8AE] active:scale-[0.985] dark:bg-teal-950/60 dark:text-teal-300"
              >
                <DownloadSimple size={16} weight="bold" />
                ไฟล์ CSV
              </button>
              <button
                type="button"
                onClick={() => void handleCopyLine(viewingReport)}
                className="pogo-btn-primary flex min-h-[50px] items-center justify-center gap-1.5 rounded-full text-xs font-extrabold active:scale-[0.985]"
              >
                <Copy size={16} weight="bold" />
                ส่ง LINE
              </button>
            </div>
          ) : undefined
        }
      >
        {viewingReport &&
          (() => {
            const reportStats = computeSessionStats(equipment, viewingReport);
            const scoped = getSessionEquipment(equipment, viewingReport);
            const issues = scoped.filter((item) => {
              const st = viewingReport.entries[item.id]?.status;
              return st === 'damaged' || st === 'partial';
            });

            return (
              <div className="flex min-h-0 flex-1 flex-col gap-3">
                {/* SECTION 1 (Fixed): 3-Box Summary */}
                <div className="grid shrink-0 grid-cols-3 gap-2 rounded-2xl bg-[#EEF9F2] p-3 text-center ring-1 ring-emerald-200/70 dark:bg-teal-950/40 dark:ring-teal-900">
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500">
                      ครบปกติ
                    </div>
                    <div className="mt-0.5 text-lg font-extrabold tabular-nums text-[#188F7A] dark:text-teal-400">
                      {reportStats.okCount}
                    </div>
                  </div>
                  <div className="border-x border-emerald-200/80 dark:border-teal-900">
                    <div className="text-[11px] font-semibold text-slate-500">
                      ชำรุด
                    </div>
                    <div className="mt-0.5 text-lg font-extrabold tabular-nums text-[#E0468F] dark:text-pink-400">
                      {reportStats.damagedCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500">
                      ไม่ครบ
                    </div>
                    <div className="mt-0.5 text-lg font-extrabold tabular-nums text-amber-600 dark:text-amber-400">
                      {reportStats.partialCount}
                    </div>
                  </div>
                </div>

                {/* SECTION 2 (Bounded Independent Scroll): Issues + Sign-Offs */}
                <ScrollSection
                  deps={[viewingReport.id]}
                  header={
                    <div className="flex items-center justify-between text-xs font-extrabold text-[#187A82] dark:text-teal-300">
                      <span>ปัญหา {issues.length} · ผู้ยืนยัน {viewingReport.signOffs.length} คน</span>
                    </div>
                  }
                >
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <h4 className="text-[11px] font-bold text-slate-500">
                        รายการที่พบปัญหา ({issues.length})
                      </h4>
                      {issues.length === 0 ? (
                        <div className="rounded-xl bg-white px-3.5 py-2.5 text-xs font-semibold text-[#187A82] ring-1 ring-emerald-100 dark:bg-zinc-900 dark:text-teal-300">
                          อุปกรณ์ครบและใช้งานได้ปกติทุกรายการ ✓
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {issues.map((item) => {
                            const entry = viewingReport.entries[item.id];
                            return (
                              <div
                                key={item.id}
                                className="rounded-xl bg-white px-3.5 py-2.5 text-xs ring-1 ring-pink-100 dark:bg-zinc-900"
                              >
                                <div className="flex items-center justify-between gap-2 font-semibold text-slate-900 dark:text-slate-100">
                                  <span>
                                    #{item.itemNo} {item.name}
                                  </span>
                                  <span
                                    className={
                                      entry?.status === 'damaged'
                                        ? 'text-[#E0468F]'
                                        : 'text-amber-600'
                                    }
                                  >
                                    {entry?.status === 'damaged'
                                      ? `ชำรุด ${entry.damagedQty}`
                                      : `พบ ${entry?.foundQty ?? 0}/${item.expectedQty}`}
                                  </span>
                                </div>
                                {entry?.note && (
                                  <p className="mt-1 text-[11px] text-slate-500">
                                    หมายเหตุ: {entry.note}
                                  </p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <h4 className="text-[11px] font-bold text-slate-500">
                        หลักฐานผู้ยืนยัน ({viewingReport.signOffs.length} คน)
                      </h4>
                      {viewingReport.signOffs.length === 0 ? (
                        <p className="rounded-xl bg-white py-3 text-center text-xs text-slate-400 dark:bg-zinc-900">
                          ไม่มีบันทึกผู้ยืนยัน
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {viewingReport.signOffs.map((so, idx) => (
                            <div
                              key={so.userId}
                              className="rounded-xl bg-white p-3 ring-1 ring-emerald-100 dark:bg-zinc-900"
                            >
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="inline-flex items-center gap-1.5 font-bold text-[#1E3A3A] dark:text-slate-100">
                                  <CheckCircle
                                    size={15}
                                    weight="fill"
                                    className="text-[#24C49B]"
                                  />
                                  {idx + 1}. {so.userName}
                                </span>
                                <span className="font-mono text-[10px] font-bold text-[#188F7A] dark:text-teal-400">
                                  #{so.verificationHash.slice(0, 8)}
                                </span>
                              </div>
                              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 pl-5 text-[11px] text-slate-500">
                                <span className="inline-flex items-center gap-1 font-mono">
                                  <GlobeHemisphereWest size={12} />
                                  {so.ipAddress}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <DeviceMobile size={12} />
                                  {so.deviceInfo}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </ScrollSection>
              </div>
            );
          })()}
      </BottomSheet>
    </div>
  );
}
