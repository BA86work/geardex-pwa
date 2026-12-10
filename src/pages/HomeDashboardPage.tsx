import { useMemo, useState } from 'react';
import {
  ArrowUUpLeft,
  CalendarBlank,
  CaretDown,
  CheckCircle,
  ClipboardText,
  Copy,
  DeviceMobile,
  DownloadSimple,
  GlobeHemisphereWest,
  Package,
  Play,
  Plus,
  ShieldCheck,
  Trash,
  Truck,
  WarningCircle,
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
import { EventGearPickerSheet } from '../components/inspection/EventGearPickerSheet';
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
  onOpenDispatchPicker: () => void;
}

export function HomeDashboardPage({
  mode,
  onModeChange,
  eventPhase: _eventPhase,
  onEventPhaseChange,
  onStartFocus,
  onOpenDispatchPicker,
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
  const canDoInspect = canInspect(currentUser.role);

  const [slideDir, setSlideDir] = useState<'left' | 'right'>('right');
  const [showDamaged, setShowDamaged] = useState(false);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [annualStartOpen, setAnnualStartOpen] = useState(false);
  const [eventPickerOpen, setEventPickerOpen] = useState(false);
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

  // Annual Audit active round
  const activeAnnualRound = useMemo(
    () =>
      sessions.find(
        (s) => s.inspectionType === 'annual' && s.status === 'in_progress'
      ),
    [sessions]
  );

  // Active Event rounds (in-progress Check-Out or Check-In)
  const activeEventRounds = useMemo(
    () =>
      sessions.filter(
        (s) => s.inspectionType === 'event' && s.status === 'in_progress'
      ),
    [sessions]
  );

  // Completed Check-Out jobs that are STILL OUT (awaiting return Check-In!)
  const jobsAwaitingReturn = useMemo(() => {
    const completedCheckinCheckoutIds = new Set(
      sessions
        .filter(
          (s) =>
            s.inspectionType === 'event' &&
            s.phase === 'checkin' &&
            s.status === 'completed' &&
            s.linkedCheckoutId
        )
        .map((s) => s.linkedCheckoutId!)
    );
    const inProgressCheckinCheckoutIds = new Set(
      sessions
        .filter(
          (s) =>
            s.inspectionType === 'event' &&
            s.phase === 'checkin' &&
            s.status === 'in_progress' &&
            s.linkedCheckoutId
        )
        .map((s) => s.linkedCheckoutId!)
    );

    return sessions.filter(
      (s) =>
        s.inspectionType === 'event' &&
        s.phase === 'checkout' &&
        s.status === 'completed' &&
        !completedCheckinCheckoutIds.has(s.id) &&
        !inProgressCheckinCheckoutIds.has(s.id)
    );
  }, [sessions]);

  const recentClosed = useMemo(
    () =>
      sessions
        .filter((s) => s.inspectionType === mode && s.status === 'completed')
        .slice(0, 5),
    [sessions, mode]
  );

  const switchMode = (next: InspectionType) => {
    if (next === mode) return;
    setSlideDir(next === 'event' ? 'right' : 'left');
    setConfirmCancelId(null);
    onModeChange(next);
  };

  // Annual Audit Handlers
  const handleAnnualOpenOrStart = (jumpCat?: EquipmentCategory) => {
    if (activeAnnualRound) {
      setActiveSession(activeAnnualRound.id);
      onStartFocus(jumpCat);
      return;
    }
    setPendingJumpCat(jumpCat);
    setSelectedDate(new Date().toISOString().slice(0, 10));
    setAnnualStartOpen(true);
  };

  const handleConfirmStartAnnual = () => {
    const chosenDate = selectedDate || new Date().toISOString().slice(0, 10);
    startNewSession({
      title: `ตรวจประจำปี (${chosenDate})`,
      shootDate: chosenDate,
      inspectionType: 'annual',
      phase: 'audit',
    });
    setAnnualStartOpen(false);
    onStartFocus(pendingJumpCat);
    setPendingJumpCat(undefined);
  };

  // Event Dispatch Handlers
  const handleCreateEventDispatch = (params: {
    title: string;
    shootDate: string;
    includedEquipmentIds: string[];
    includedUnitIds?: Record<string, string[]>;
  }) => {
    onEventPhaseChange('checkout');
    startNewSession({
      title: params.title,
      shootDate: params.shootDate,
      inspectionType: 'event',
      phase: 'checkout',
      includedEquipmentIds: params.includedEquipmentIds,
      includedUnitIds: params.includedUnitIds,
    });
    onStartFocus();
  };

  const handleResumeEventRound = (session: InspectionSession) => {
    onEventPhaseChange(session.phase === 'checkin' ? 'checkin' : 'checkout');
    setActiveSession(session.id);
    onStartFocus();
  };

  const handleStartReturnForJob = (checkoutJob: InspectionSession) => {
    onEventPhaseChange('checkin');
    startCheckinFromSession(
      checkoutJob.id,
      new Date().toISOString().slice(0, 10)
    );
    onStartFocus();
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

  // Annual Stats & Category Grid
  const annualStats = activeAnnualRound
    ? computeSessionStats(equipment, activeAnnualRound)
    : null;

  const annualCategoryRows = useMemo(() => {
    const scoped = activeAnnualRound
      ? getSessionEquipment(equipment, activeAnnualRound)
      : activeItems;
    return CATEGORY_ORDER.map((cat) => {
      const items = scoped.filter((i) => i.category === cat);
      const checked = activeAnnualRound
        ? items.filter((i) => {
            const e = activeAnnualRound.entries[i.id];
            return e && e.status !== 'pending' && Boolean(e.photoDataUrl);
          }).length
        : items.filter(
            (i) => i.defaultDamagedQty === 0 && (i.missingQty ?? 0) === 0
          ).length;
      return {
        category: cat,
        label: CATEGORY_LABELS[cat],
        total: items.length,
        checked,
        remaining: Math.max(0, items.length - checked),
        done: items.length > 0 && checked === items.length,
      };
    }).filter((r) => r.total > 0);
  }, [activeAnnualRound, equipment, activeItems]);

  const annualPercent = annualStats
    ? annualStats.progressPercent
    : activeItems.length > 0
    ? Math.round((readyCount / activeItems.length) * 100)
    : 0;
  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (annualPercent / 100) * ringCircumference;

  return (
    <div className="space-y-4">
      {/* TOP STATUS BAR + MODE SWITCHER (Generous 44px+ touch targets) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-white/22 px-3.5 text-white ring-1 ring-white/35 backdrop-blur-sm">
            <span className="text-[11px] font-bold uppercase tracking-wider opacity-90">
              READY
            </span>
            <span className="text-sm font-black tabular-nums">
              {readyCount}/{activeItems.length}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowDamaged((v) => !v)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-white/95 px-3.5 text-xs font-extrabold text-[#D93B85] shadow-xs ring-1 ring-pink-200/80 active:scale-95 dark:bg-zinc-900 dark:text-pink-300 dark:ring-pink-900/60"
          >
            <WarningCircle size={15} weight="fill" />
            ชำรุด {damagedItems.length}
            {missingItems.length > 0 && ` · หาย ${missingItems.length}`}
            <CaretDown
              size={12}
              weight="bold"
              className={`transition-transform ${
                showDamaged ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>

        {/* Expandable Damaged / Missing Studio Items */}
        {showDamaged && issueCount > 0 && (
          <div className="animate-fade-down pogo-card space-y-2.5 p-4 text-left text-xs text-slate-700 dark:text-slate-200">
            {missingItems.map((item) => (
              <div
                key={`miss-${item.id}`}
                className="flex items-center justify-between gap-2"
              >
                <span className="truncate text-[13px] font-semibold text-amber-700 dark:text-amber-300">
                  #{item.itemNo} {item.name} (หาย {item.missingQty})
                </span>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => markItemFound(item.id)}
                    className="min-h-[36px] shrink-0 rounded-full bg-amber-100 px-3 text-xs font-bold text-amber-900 active:scale-95"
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
                <span className="truncate text-[13px]">
                  #{item.itemNo} {item.name}{' '}
                  <strong className="tabular-nums text-[#E0468F]">
                    ({item.defaultDamagedQty}/{item.expectedQty})
                  </strong>
                </span>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => markItemRepaired(item.id)}
                    className="min-h-[36px] shrink-0 rounded-full bg-[#EEF9F2] px-3 text-xs font-bold text-[#187A82] active:scale-95 dark:bg-teal-950 dark:text-teal-300"
                  >
                    ซ่อมแล้ว ✓
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Distinct 2-Mode Switcher (46px height, crisp contrast) */}
        <div className="relative grid grid-cols-2 rounded-full bg-white/25 p-1 ring-1 ring-white/35 backdrop-blur-md dark:bg-black/25 dark:ring-white/15">
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute bottom-1 top-1 w-[calc(50%-4px)] rounded-full bg-white shadow-sm transition-transform duration-250 ease-out dark:bg-zinc-900 ${
              mode === 'event' ? 'translate-x-[calc(100%+2px)]' : 'translate-x-0'
            }`}
          />
          <button
            type="button"
            onClick={() => switchMode('annual')}
            className={`relative z-10 flex min-h-[44px] items-center justify-center gap-1.5 rounded-full text-[13px] font-extrabold transition-colors ${
              mode === 'annual'
                ? 'text-[#187A82] dark:text-teal-300'
                : 'text-white/95'
            }`}
          >
            <ClipboardText
              size={17}
              weight="duotone"
              className={mode === 'annual' ? 'animate-icon-nod' : ''}
            />
            ตรวจคลังทั้งร้าน
          </button>

          <button
            type="button"
            onClick={() => switchMode('event')}
            className={`relative z-10 flex min-h-[44px] items-center justify-center gap-1.5 rounded-full text-[13px] font-extrabold transition-colors ${
              mode === 'event'
                ? 'text-[#187A82] dark:text-teal-300'
                : 'text-white/95'
            }`}
          >
            <Truck
              size={17}
              weight="duotone"
              className={mode === 'event' ? 'animate-truck-go' : ''}
            />
            เบิกของออกกอง
          </button>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* MODE 1: ANNUAL FULL-STORE AUDIT (Teal Theme — All 50 Items, 7 Cats)   */}
      {/* ===================================================================== */}
      {mode === 'annual' ? (
        <section
          key="mode-annual"
          className={`pogo-card overflow-hidden p-5 ${
            slideDir === 'right' ? 'animate-slide-right' : 'animate-slide-left'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="rounded-full bg-[#EEF9F2] px-3.5 py-1.5 text-xs font-extrabold text-[#187A82] ring-1 ring-[#6AD8AE] dark:bg-teal-950/60 dark:text-teal-300">
              ตรวจประจำปี (ทั้งร้าน 50 ชิ้น)
            </span>
            {canDoInspect && activeAnnualRound && (
              <DatePickerField
                variant="pill"
                value={activeAnnualRound.shootDate}
                onChange={(nextDate) =>
                  updateSessionDate(activeAnnualRound.id, nextDate)
                }
                sheetTitle="เปลี่ยนวันที่ตรวจประจำปี"
                ariaLabel="เปลี่ยนวันที่ตรวจประจำปี"
              />
            )}
          </div>

          {/* Circular Progress Gauge with Radar Pulse */}
          <div className="relative mt-4 flex flex-col items-center text-center">
            <div className="relative flex h-28 w-28 items-center justify-center">
              <div
                aria-hidden="true"
                className="animate-radar-pulse pointer-events-none absolute inset-0 rounded-full ring-2 ring-[#24C49B]/50"
              />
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
                  {annualPercent}%
                </span>
                <span className="mt-1 text-[11px] font-bold tabular-nums text-slate-400">
                  {annualStats
                    ? `${annualStats.checkedCount}/${annualStats.totalItems} ชิ้น`
                    : `พร้อม ${readyCount}/${activeItems.length}`}
                </span>
              </div>
            </div>

            <h2 className="mt-2.5 text-lg font-extrabold tracking-tight text-[#1E3A3A] dark:text-white">
              {activeAnnualRound
                ? activeAnnualRound.title
                : 'ตรวจคลังอุปกรณ์ทั้งร้าน'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {activeAnnualRound && annualStats
                ? annualStats.pendingCount === 0
                  ? 'ตรวจครบทั้งร้านแล้ว · กดเข้าสู่หน้ายืนยันหลักฐาน IP'
                  : `เหลืออีก ${annualStats.pendingCount} ชิ้นที่ต้องตรวจและถ่ายยืนยัน`
                : `ตรวจครบทั้ง 7 หมวด (${activeItems.length} รายการ) พร้อมถ่ายรูป & ยืนยัน IP`}
            </p>

            {canDoInspect && (
              <button
                type="button"
                onClick={() => handleAnnualOpenOrStart()}
                className="pogo-btn-primary mt-4 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full text-[15px] font-extrabold tracking-wide transition-transform active:scale-[0.98]"
              >
                {activeAnnualRound ? (
                  <>
                    <Play size={18} weight="fill" />
                    เดินตรวจต่อ!
                  </>
                ) : (
                  <>
                    <Plus size={19} weight="bold" />
                    เริ่มรอบตรวจทั้งร้าน!
                  </>
                )}
              </button>
            )}
          </div>

          {/* 7 Studio Categories — Comfortable 2-Column Grid */}
          <div className="mt-4 border-t border-emerald-100/90 pt-3.5 dark:border-teal-900/60">
            <div className="mb-2.5 flex items-center justify-between px-0.5">
              <span className="text-xs font-extrabold text-slate-600 dark:text-slate-300">
                {activeAnnualRound
                  ? `หมวดที่ต้องตรวจ (${annualCategoryRows.length} หมวด)`
                  : `ภาพรวมคลังทั้งร้าน (${annualCategoryRows.length} หมวด)`}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-bold tabular-nums text-[#188F7A] dark:text-teal-400">
                <CheckCircle size={14} weight="fill" />
                {annualStats
                  ? `${annualStats.checkedCount}/${annualStats.totalItems}`
                  : `พร้อม ${readyCount}/${activeItems.length}`}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {annualCategoryRows.map((row, idx) => {
                const Icon = getCategoryIcon(row.category);
                const isOddLast =
                  annualCategoryRows.length % 2 === 1 &&
                  idx === annualCategoryRows.length - 1;
                const shortLabel = row.label.split(' & ')[0];
                return (
                  <button
                    key={row.category}
                    type="button"
                    onClick={() => handleAnnualOpenOrStart(row.category)}
                    className={`flex min-h-[54px] items-center justify-between gap-2 rounded-2xl px-3 py-2.5 text-left transition-all active:scale-[0.97] ${
                      isOddLast ? 'col-span-2' : ''
                    } ${
                      row.done
                        ? 'bg-[#EEF9F2] ring-1 ring-[#8EE0B9]/80 dark:bg-teal-950/50 dark:ring-teal-800/70'
                        : 'bg-[#F5FBF8] ring-1 ring-emerald-100/90 hover:bg-[#EAF7F0] dark:bg-zinc-900/70 dark:ring-teal-900/50'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                          row.done
                            ? 'bg-gradient-to-br from-[#9BE285] to-[#24C49B] text-white'
                            : 'bg-white text-[#187A82] shadow-2xs dark:bg-teal-950 dark:text-teal-300'
                        }`}
                      >
                        <Icon size={16} weight="duotone" />
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold leading-tight text-[#1E3A3A] dark:text-slate-100">
                          {isOddLast ? row.label : shortLabel}
                        </div>
                        <div className="mt-0.5 text-[11px] font-bold tabular-nums text-[#229A86] dark:text-teal-400">
                          {row.checked}/{row.total} ชิ้น
                        </div>
                      </div>
                    </div>

                    {row.done ? (
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#24C49B] text-white">
                        <CheckCircle size={14} weight="fill" />
                      </span>
                    ) : row.checked > 0 ? (
                      <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10.5px] font-extrabold tabular-nums text-[#187A82] ring-1 ring-[#8EE0B9] dark:bg-teal-950 dark:text-teal-300">
                        -{row.remaining}
                      </span>
                    ) : (
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-200 dark:bg-teal-900" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Comfortable Full-Size Cancel Button (44px+ touch target!) */}
          {activeAnnualRound && canDoInspect && (
            <div className="mt-4 border-t border-emerald-100/90 pt-3.5 dark:border-teal-900/60">
              {confirmCancelId !== activeAnnualRound.id ? (
                <button
                  type="button"
                  onClick={() => setConfirmCancelId(activeAnnualRound.id)}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-rose-50/80 text-xs font-bold text-[#C82874] ring-1 ring-pink-200/80 transition-colors hover:bg-rose-100/80 active:scale-[0.98] dark:bg-pink-950/30 dark:text-pink-300 dark:ring-pink-900/60"
                >
                  <Trash size={15} weight="bold" />
                  ยกเลิกรอบตรวจนี้
                </button>
              ) : (
                <div className="space-y-2 rounded-2xl bg-pink-50 p-3 text-center ring-1 ring-pink-200 dark:bg-pink-950/40 dark:ring-pink-900">
                  <p className="text-xs font-bold text-[#C82874] dark:text-pink-200">
                    ยืนยันยกเลิกรอบตรวจประจำปีนี้?
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmCancelId(null)}
                      className="min-h-[42px] rounded-full bg-white text-xs font-bold text-slate-600 ring-1 ring-slate-200 active:scale-95 dark:bg-zinc-900 dark:text-slate-200"
                    >
                      เก็บไว้ต่อ
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        cancelSession(activeAnnualRound.id);
                        setConfirmCancelId(null);
                      }}
                      className="min-h-[42px] rounded-full bg-[#E0468F] text-xs font-extrabold text-white active:scale-95"
                    >
                      ยืนยันลบออก
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      ) : (
        /* =================================================================== */
        /* MODE 2: SHOOT DISPATCH & RETURN HUB (Cohesive Pokémon GO Green!)    */
        /* Distinct via 3-Step Horizontal Flow Pipeline + Staggered Cards      */
        /* =================================================================== */
        <div
          key="mode-event"
          className={`space-y-3.5 ${
            slideDir === 'right' ? 'animate-slide-right' : 'animate-slide-left'
          }`}
        >
          {/* Dispatch Hub Hero Card — Pokémon GO Mint-Teal with Horizontal Journey Pipeline */}
          <section className="pogo-card overflow-hidden p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF9F2] px-3.5 py-1.5 text-xs font-extrabold text-[#187A82] ring-1 ring-[#6AD8AE] dark:bg-teal-950/60 dark:text-teal-300">
                <Truck size={15} weight="fill" className="animate-truck-go" />
                ระบบเบิกของออกกอง
              </span>
              <span className="text-xs font-bold text-[#229A86] dark:text-teal-400">
                เลือกเฉพาะของที่ขนไป
              </span>
            </div>

            <h2 className="mt-3 text-lg font-extrabold tracking-tight text-[#1E3A3A] dark:text-white">
              เบิกอุปกรณ์ออกกอง &amp; รับคืน
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              ตั้งชื่องานและวันออกกอง → เลือกเฉพาะชิ้นที่จะขนไป → ขากลับกดเข้างานเดิมเพื่อเช็คคืนตามรายการที่เบิกไป
            </p>

            {/* 3-Step Horizontal Pipeline with Connecting Flow Line */}
            <div className="relative mt-4 grid grid-cols-3 gap-2 text-center">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-[18%] right-[18%] top-5 h-0.5 bg-gradient-to-r from-[#9BE285] via-[#24C49B] to-[#187A82]/60"
              />
              {[
                { num: '1', label: 'ตั้งวัน & งาน', delay: '0ms' },
                { num: '2', label: 'เลือกของเบิก', delay: '70ms' },
                { num: '3', label: 'ขากลับเช็คคืน', delay: '140ms' },
              ].map((st) => (
                <div
                  key={st.num}
                  style={{ animationDelay: st.delay }}
                  className="animate-stagger-up relative z-10 rounded-2xl bg-[#F4FBF7]/95 px-2 py-2.5 ring-1 ring-emerald-200/80 dark:bg-teal-950/35 dark:ring-teal-900/60"
                >
                  <div className="mx-auto flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-[#9BE285] to-[#24C49B] text-xs font-black text-white shadow-xs">
                    {st.num}
                  </div>
                  <div className="mt-1.5 text-xs font-bold text-[#187A82] dark:text-teal-200">
                    {st.label}
                  </div>
                </div>
              ))}
            </div>

            {canDoInspect && (
              <button
                type="button"
                onClick={onOpenDispatchPicker}
                className="pogo-btn-primary mt-4 flex min-h-[54px] w-full items-center justify-center gap-2 rounded-full text-[15px] font-extrabold transition-transform active:scale-[0.98]"
              >
                <Plus size={20} weight="bold" />
                สร้างใบเบิกออกกองใหม่
              </button>
            )}
          </section>

          {/* Active In-Progress Shoot Jobs (Check-Out OR Check-In) */}
          {activeEventRounds.length > 0 && (
            <section className="space-y-3">
              <div className="px-1 text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                งานที่กำลังเช็คอยู่ ({activeEventRounds.length})
              </div>
              {activeEventRounds.map((job, idx) => {
                const jobStats = computeSessionStats(equipment, job);
                const isReturn = job.phase === 'checkin';
                return (
                  <div
                    key={job.id}
                    style={{ animationDelay: `${idx * 65}ms` }}
                    className={`animate-stagger-up pogo-card space-y-3.5 p-4 ring-2 ${
                      isReturn
                        ? 'ring-[#187A82]/75'
                        : 'ring-[#24C49B]/80'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold whitespace-nowrap ${
                            isReturn
                              ? 'bg-[#E6F7F2] text-[#187A82] ring-1 ring-[#6AD8AE] dark:bg-teal-950/60 dark:text-teal-300'
                              : 'bg-[#EEF9F2] text-[#188F7A] ring-1 ring-[#8EE0B9] dark:bg-teal-950/60 dark:text-teal-300'
                          }`}
                        >
                          {isReturn ? (
                            <ArrowUUpLeft
                              size={14}
                              weight="bold"
                              className="animate-truck-return"
                            />
                          ) : (
                            <Truck
                              size={14}
                              weight="fill"
                              className="animate-truck-go"
                            />
                          )}
                          {isReturn ? 'ขากลับ · รับของคืน' : 'ขาออก · กำลังจัดของ'}
                        </span>

                        {canDoInspect && (
                          <DatePickerField
                            variant="pill"
                            value={job.shootDate}
                            onChange={(nextDate) =>
                              updateSessionDate(job.id, nextDate)
                            }
                            sheetTitle="เปลี่ยนวันที่งานออกกอง"
                            ariaLabel="เปลี่ยนวันที่งานออกกอง"
                          />
                        )}
                      </div>

                      <h3 className="truncate text-base font-extrabold text-[#1E3A3A] dark:text-white">
                        {job.title}
                      </h3>
                      <div className="flex items-center gap-2 whitespace-nowrap text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <CalendarBlank size={14} />
                          {job.shootDate}
                        </span>
                        <span>·</span>
                        <span className="font-bold text-[#187A82] dark:text-teal-300">
                          เบิก {jobStats.totalItems} รายการ
                        </span>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div>
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-slate-600 dark:text-slate-300">
                          ความคืบหน้า
                        </span>
                        <span className="tabular-nums text-[#187A82] dark:text-teal-300">
                          {jobStats.checkedCount}/{jobStats.totalItems} รายการ (
                          {jobStats.progressPercent}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#E3F4EC] dark:bg-teal-950">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#9EE285] to-[#24C49B] transition-all duration-500"
                          style={{ width: `${jobStats.progressPercent}%` }}
                        />
                      </div>
                    </div>

                    {/* Comfortable 48px+ Action Buttons */}
                    <div className="space-y-2.5">
                      <button
                        type="button"
                        onClick={() => handleResumeEventRound(job)}
                        className="pogo-btn-primary flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full text-[15px] font-extrabold transition-transform active:scale-[0.98]"
                      >
                        <Play size={18} weight="fill" />
                        {isReturn
                          ? `เช็ครับคืนต่อ (${jobStats.checkedCount}/${jobStats.totalItems})`
                          : `เช็คขาออกต่อ (${jobStats.checkedCount}/${jobStats.totalItems})`}
                      </button>

                      {canDoInspect &&
                        (confirmCancelId !== job.id ? (
                          <button
                            type="button"
                            onClick={() => setConfirmCancelId(job.id)}
                            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-rose-50/80 text-[13px] font-bold text-[#C82874] ring-1 ring-pink-200/80 active:scale-[0.98] dark:bg-pink-950/30 dark:text-pink-300 dark:ring-pink-900/60"
                          >
                            <Trash size={16} weight="bold" />
                            ยกเลิกงานนี้
                          </button>
                        ) : (
                          <div className="space-y-2.5 rounded-2xl bg-pink-50 p-3.5 text-center ring-1 ring-pink-200 dark:bg-pink-950/40 dark:ring-pink-900">
                            <p className="text-xs font-bold text-[#C82874] dark:text-pink-200">
                              ยืนยันยกเลิกงาน &quot;{job.title}&quot;?
                            </p>
                            <div className="grid grid-cols-2 gap-2.5">
                              <button
                                type="button"
                                onClick={() => setConfirmCancelId(null)}
                                className="min-h-[44px] rounded-full bg-white text-xs font-bold text-slate-600 ring-1 ring-slate-200 active:scale-95"
                              >
                                เก็บไว้ต่อ
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  cancelSession(job.id);
                                  setConfirmCancelId(null);
                                }}
                                className="min-h-[44px] rounded-full bg-[#E0468F] text-xs font-extrabold text-white active:scale-95"
                              >
                                ยืนยันลบออก
                              </button>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {/* Completed Outbound Jobs Awaiting Return (ขากลับ → กลับเข้างานเดิม!) */}
          {jobsAwaitingReturn.length > 0 && (
            <section className="space-y-2.5">
              <div className="px-1 text-xs font-extrabold uppercase tracking-wider text-[#059669] dark:text-emerald-400">
                งานที่กำลังออกกอง · รอรับของคืน ({jobsAwaitingReturn.length})
              </div>
              {jobsAwaitingReturn.map((job) => {
                const jobItems = getSessionEquipment(equipment, job);
                return (
                  <div
                    key={job.id}
                    className="pogo-card space-y-3 p-4 ring-1 ring-emerald-200 dark:ring-emerald-900"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-extrabold text-[#1E3A3A] dark:text-white">
                          {job.title}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          ออกกองวันที่ {job.shootDate} ·{' '}
                          <strong className="text-[#059669] dark:text-emerald-400">
                            เบิกไป {jobItems.length} รายการ
                          </strong>
                        </div>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                        <Package size={13} weight="fill" />
                        ออกกองอยู่
                      </span>
                    </div>

                    {canDoInspect && (
                      <button
                        type="button"
                        onClick={() => handleStartReturnForJob(job)}
                        className="pogo-btn-primary flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full text-sm font-extrabold active:scale-[0.98]"
                      >
                        <ArrowUUpLeft size={17} weight="bold" />
                        รับของคืนจากงานนี้ ({jobItems.length} รายการ)
                      </button>
                    )}
                  </div>
                );
              })}
            </section>
          )}
        </div>
      )}

      {/* RECENT VERIFIED REPORTS (Comfortable 44px+ buttons) */}
      {recentClosed.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              รายงานที่ปิดรอบแล้ว ({recentClosed.length})
            </h3>
          </div>
          <div className="space-y-2">
            {recentClosed.map((s) => {
              const st = computeSessionStats(equipment, s);
              return (
                <div
                  key={s.id}
                  className="pogo-card flex items-center justify-between gap-2.5 p-3.5"
                >
                  <button
                    type="button"
                    onClick={() => setViewingReport(s)}
                    className="min-w-0 flex-1 text-left active:opacity-80"
                  >
                    <div className="truncate text-sm font-bold text-[#1E3A3A] dark:text-slate-100">
                      {s.title}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                      <span>{s.shootDate}</span>
                      <span>·</span>
                      <span>{st.totalItems} รายการ</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 font-bold text-[#188F7A] dark:text-teal-400">
                        <ShieldCheck size={13} weight="fill" />
                        ยืนยัน {s.signOffs.length} คน
                      </span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyLine(s)}
                    aria-label={`คัดลอกสรุป ${s.title}`}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#EEF9F2] text-[#187A82] ring-1 ring-emerald-200/80 active:scale-95 dark:bg-teal-950/60 dark:text-teal-300"
                  >
                    <Copy size={17} weight="bold" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 2-Step Event Shoot Dispatch & Gear Picker Sheet */}
      <EventGearPickerSheet
        open={eventPickerOpen}
        onClose={() => setEventPickerOpen(false)}
        equipment={equipment}
        onCreateDispatch={handleCreateEventDispatch}
      />

      {/* Annual Audit Date Picker Sheet */}
      <BottomSheet
        open={annualStartOpen}
        onClose={() => setAnnualStartOpen(false)}
        title="เริ่มรอบตรวจประจำปี (ทั้งร้าน)"
        subtitle={`ตรวจครบทั้ง 7 หมวด (${activeItems.length} รายการ) · เลือกวันที่ตรวจ`}
        size="auto"
        footer={
          <button
            type="button"
            onClick={handleConfirmStartAnnual}
            className="pogo-btn-primary flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full text-sm font-extrabold active:scale-[0.985]"
          >
            <Play size={18} weight="fill" />
            ยืนยันวันที่ &amp; เริ่มตรวจทั้งร้าน!
          </button>
        }
      >
        <div className="space-y-3">
          <DatePickerField
            variant="row"
            label="วันที่ตรวจประจำปี"
            sheetTitle="เลือกวันที่ตรวจประจำปี"
            value={selectedDate}
            onChange={setSelectedDate}
            ariaLabel="เลือกวันที่ตรวจประจำปี"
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
        size="full"
        scrollable={false}
        footer={
          viewingReport ? (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleDownloadCsv(viewingReport)}
                className="flex min-h-[50px] items-center justify-center gap-1.5 rounded-full bg-[#EEF9F2] text-xs font-extrabold text-[#187A82] ring-1 ring-[#6AD8AE] active:scale-[0.985] dark:bg-teal-950/60 dark:text-teal-300"
              >
                <DownloadSimple size={17} weight="bold" />
                ไฟล์ CSV
              </button>
              <button
                type="button"
                onClick={() => void handleCopyLine(viewingReport)}
                className="pogo-btn-primary flex min-h-[50px] items-center justify-center gap-1.5 rounded-full text-xs font-extrabold active:scale-[0.985]"
              >
                <Copy size={17} weight="bold" />
                คัดลอกส่ง LINE
              </button>
            </div>
          ) : undefined
        }
      >
        {viewingReport &&
          (() => {
            const rStats = computeSessionStats(equipment, viewingReport);
            const scoped = getSessionEquipment(equipment, viewingReport);
            const issues = scoped.filter((item) => {
              const e = viewingReport.entries[item.id];
              return e && (e.status === 'damaged' || e.status === 'partial');
            });
            return (
              <div className="flex min-h-0 flex-1 flex-col gap-3">
                <div className="grid shrink-0 grid-cols-3 gap-2 text-center">
                  <div className="rounded-2xl bg-[#EEF9F2] py-3 ring-1 ring-emerald-200/70 dark:bg-teal-950/40 dark:ring-teal-900">
                    <div className="text-xl font-black tabular-nums text-[#187A82] dark:text-teal-300">
                      {rStats.okCount}
                    </div>
                    <div className="text-xs font-bold text-slate-500">
                      ครบปกติ
                    </div>
                  </div>
                  <div className="rounded-2xl bg-pink-50/90 py-3 ring-1 ring-pink-200/70 dark:bg-pink-950/30 dark:ring-pink-900">
                    <div className="text-xl font-black tabular-nums text-[#E0468F]">
                      {rStats.damagedCount}
                    </div>
                    <div className="text-xs font-bold text-slate-500">
                      ชำรุด
                    </div>
                  </div>
                  <div className="rounded-2xl bg-amber-50/90 py-3 ring-1 ring-amber-200/70 dark:bg-amber-950/30 dark:ring-amber-900">
                    <div className="text-xl font-black tabular-nums text-amber-600">
                      {rStats.partialCount}
                    </div>
                    <div className="text-xs font-bold text-slate-500">
                      ไม่ครบ
                    </div>
                  </div>
                </div>

                <ScrollSection
                  deps={[viewingReport.id]}
                  header={
                    <div className="flex items-center justify-between text-xs font-extrabold text-[#187A82] dark:text-teal-300">
                      <span>
                        ปัญหา {issues.length} · ผู้ยืนยัน{' '}
                        {viewingReport.signOffs.length} คน
                      </span>
                    </div>
                  }
                >
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <h4 className="text-xs font-bold text-slate-500">
                        รายการที่พบปัญหา ({issues.length})
                      </h4>
                      {issues.length === 0 ? (
                        <div className="rounded-xl bg-white px-3.5 py-3 text-xs font-semibold text-[#187A82] ring-1 ring-emerald-100 dark:bg-zinc-900 dark:text-teal-300">
                          อุปกรณ์ครบและใช้งานได้ปกติทุกรายการ ✓
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {issues.map((item) => {
                            const entry = viewingReport.entries[item.id];
                            return (
                              <div
                                key={item.id}
                                className="rounded-xl bg-white px-3.5 py-3 text-xs ring-1 ring-pink-100 dark:bg-zinc-900"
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
                                  <p className="mt-1 text-xs text-slate-500">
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
                      <h4 className="text-xs font-bold text-slate-500">
                        หลักฐานผู้ยืนยัน ({viewingReport.signOffs.length} คน)
                      </h4>
                      {viewingReport.signOffs.length === 0 ? (
                        <p className="rounded-xl bg-white py-3 text-center text-xs text-slate-400 dark:bg-zinc-900">
                          ไม่มีบันทึกผู้ยืนยัน
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {viewingReport.signOffs.map((so, idx) => (
                            <div
                              key={so.userId}
                              className="rounded-xl bg-white p-3.5 ring-1 ring-emerald-100 dark:bg-zinc-900"
                            >
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="inline-flex items-center gap-1.5 font-bold text-[#1E3A3A] dark:text-slate-100">
                                  <CheckCircle
                                    size={16}
                                    weight="fill"
                                    className="text-[#24C49B]"
                                  />
                                  {idx + 1}. {so.userName}
                                </span>
                                <span className="font-mono text-[11px] font-bold text-[#188F7A] dark:text-teal-400">
                                  #{so.verificationHash.slice(0, 8)}
                                </span>
                              </div>
                              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 pl-5 text-xs text-slate-500">
                                <span className="inline-flex items-center gap-1 font-mono">
                                  <GlobeHemisphereWest size={13} />
                                  {so.ipAddress}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <DeviceMobile size={13} />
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
