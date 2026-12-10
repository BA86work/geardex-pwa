import { useMemo, useState } from 'react';
import {
  Check,
  QrCode,
  Plus,
  MagnifyingGlass,
  WarningCircle,
  Camera,
  Trash,
  Minus,
  CheckCircle,
  Checks,
  Copy,
  CaretRight,
  ShieldCheck,
  GlobeHemisphereWest,
  DeviceMobile,
  ListBullets,
  Fire,
  Cards,
  List,
  Trophy,
  ArrowRight,
  SkipForward,
} from '@phosphor-icons/react';
import { useAppStore } from '../../store/useAppStore';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  EquipmentCategory,
  EquipmentItem,
  InspectionItemStatus,
  InspectionSession,
} from '../../types/inventory';
import {
  computeSessionStats,
  formatLineSummary,
  getSessionEquipment,
} from '../../utils/inspection';
import { canInspect } from '../../utils/rbac';
import { BottomSheet } from '../ui/BottomSheet';
import { QrScannerSheet } from '../qr/QrScannerSheet';

type FilterChip = 'all' | 'pending' | 'damaged' | EquipmentCategory;

interface InlineChecklistProps {
  session: InspectionSession;
}

export function InlineChecklist({ session }: InlineChecklistProps) {
  const {
    equipment,
    currentUser,
    setActiveSession,
    quickToggleOk,
    markCategoryOk,
    updateEntry,
    markByQrCode,
    addExtraOrder,
    removeExtraOrder,
    signOffActiveSession,
    completeActiveSession,
    showToast,
  } = useAppStore();

  const editable =
    canInspect(currentUser.role) && session.status === 'in_progress';

  // View toggle: 'challenge' (1-by-1 gamified focus cards) vs 'list' (classic full list)
  const [viewMode, setViewMode] = useState<'challenge' | 'list'>('challenge');
  const [activeStage, setActiveStage] = useState<EquipmentCategory>('cameras');
  const [skippedIds, setSkippedIds] = useState<Record<string, boolean>>({});
  const [streak, setStreak] = useState(0);

  // List view state
  const [filter, setFilter] = useState<FilterChip>('all');
  const [query, setQuery] = useState('');
  const [signing, setSigning] = useState(false);

  // Drawers
  const [qrOpen, setQrOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<EquipmentItem | null>(null);

  const [editStatus, setEditStatus] = useState<InspectionItemStatus>('ok');
  const [editFoundQty, setEditFoundQty] = useState(1);
  const [editDamagedQty, setEditDamagedQty] = useState(0);
  const [editNote, setEditNote] = useState('');
  const [editPhoto, setEditPhoto] = useState<string | undefined>(undefined);

  const [extraName, setExtraName] = useState('');
  const [extraQty, setExtraQty] = useState(1);

  const scopedEquipment = useMemo(
    () =>
      getSessionEquipment(equipment, session).sort(
        (a, b) => a.itemNo - b.itemNo
      ),
    [equipment, session]
  );

  const stats = useMemo(
    () => computeSessionStats(equipment, session),
    [equipment, session]
  );

  // Build available stages (only categories present in this session)
  const stages = useMemo(() => {
    return CATEGORY_ORDER.map((cat) => {
      const items = scopedEquipment.filter((i) => i.category === cat);
      const checked = items.filter((i) => {
        const st = session.entries[i.id]?.status;
        return st && st !== 'pending';
      }).length;
      const damaged = items.filter((i) => {
        const e = session.entries[i.id];
        return e && (e.status === 'damaged' || e.damagedQty > 0);
      }).length;
      return {
        category: cat,
        label: CATEGORY_LABELS[cat],
        items,
        checked,
        total: items.length,
        damaged,
        done: items.length > 0 && checked === items.length,
      };
    }).filter((s) => s.total > 0);
  }, [scopedEquipment, session.entries]);

  const currentStageObj =
    stages.find((s) => s.category === activeStage) ?? stages[0];
  const currentStageIndex = stages.findIndex(
    (s) => s.category === currentStageObj?.category
  );

  // Next unchecked item in the current stage (respecting skipped items last)
  const currentChallengeItem = useMemo(() => {
    if (!currentStageObj) return null;
    const pending = currentStageObj.items.filter((item) => {
      const st = session.entries[item.id]?.status;
      return !st || st === 'pending';
    });
    if (pending.length === 0) return null;
    const nonSkipped = pending.find((i) => !skippedIds[i.id]);
    return nonSkipped ?? pending[0];
  }, [currentStageObj, session.entries, skippedIds]);

  const nextIncompleteStage = useMemo(() => {
    if (!stages.length) return null;
    // Look after current stage first, then wrap around
    for (let offset = 1; offset <= stages.length; offset += 1) {
      const candidate = stages[(currentStageIndex + offset) % stages.length];
      if (!candidate.done) return candidate;
    }
    return null;
  }, [stages, currentStageIndex]);

  const completedStagesCount = stages.filter((s) => s.done).length;
  const allMissionDone = stats.totalItems > 0 && stats.pendingCount === 0;

  // Filtered items for List View
  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scopedEquipment.filter((item) => {
      const entry = session.entries[item.id];
      const status = entry?.status ?? 'pending';

      if (filter === 'pending' && status !== 'pending') return false;
      if (
        filter === 'damaged' &&
        status !== 'damaged' &&
        (entry?.damagedQty ?? 0) === 0
      )
        return false;
      if (
        filter !== 'all' &&
        filter !== 'pending' &&
        filter !== 'damaged' &&
        item.category !== filter
      ) {
        return false;
      }

      if (q) {
        const hay =
          `${item.itemNo} ${item.qrCode} ${item.name} ${item.ownerTag ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [scopedEquipment, session.entries, filter, query]);

  const groupedByCategory = useMemo(() => {
    const map = new Map<EquipmentCategory, EquipmentItem[]>();
    for (const cat of CATEGORY_ORDER) {
      const items = filteredItems.filter((i) => i.category === cat);
      if (items.length > 0) map.set(cat, items);
    }
    return map;
  }, [filteredItems]);

  const hasSignedOff = session.signOffs.some(
    (s) => s.userId === currentUser.id
  );

  const ensureActive = () => {
    setActiveSession(session.id);
  };

  const handleChallengeOk = (item: EquipmentItem) => {
    ensureActive();
    updateEntry(item.id, {
      status: 'ok',
      foundQty: item.expectedQty,
      damagedQty: 0,
    });
    setStreak((s) => s + 1);
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(14);
      } catch {
        // ignore
      }
    }
  };

  const handleChallengeSkip = (item: EquipmentItem) => {
    setSkippedIds((prev) => ({ ...prev, [item.id]: true }));
    showToast(`ข้าม #${item.itemNo} ไว้ตรวจทีหลัง`);
  };

  const openItemEditor = (item: EquipmentItem, presetDamaged = false) => {
    ensureActive();
    const entry = session.entries[item.id];
    setEditingItem(item);
    setEditStatus(presetDamaged ? 'damaged' : entry?.status ?? 'pending');
    setEditFoundQty(entry?.foundQty ?? item.expectedQty);
    setEditDamagedQty(
      presetDamaged
        ? Math.max(1, entry?.damagedQty ?? item.defaultDamagedQty)
        : entry?.damagedQty ?? item.defaultDamagedQty
    );
    setEditNote(entry?.note ?? item.defaultNote ?? '');
    setEditPhoto(entry?.photoDataUrl);
  };

  const handleSaveItemEdit = () => {
    if (!editingItem) return;
    ensureActive();
    updateEntry(editingItem.id, {
      status: editStatus,
      foundQty: editFoundQty,
      damagedQty: editDamagedQty,
      note: editNote.trim() || undefined,
      photoDataUrl: editPhoto,
    });
    setEditingItem(null);
    setStreak((s) => s + 1);
    showToast(`บันทึก #${editingItem.itemNo} แล้ว`);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setEditPhoto(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleScanCode = (code: string) => {
    ensureActive();
    const item = markByQrCode(code);
    if (!item) return { ok: false, message: `ไม่พบรหัส "${code}"` };
    setStreak((s) => s + 1);
    return { ok: true, message: `ติ๊กครบแล้ว: #${item.itemNo} ${item.name}` };
  };

  const handleSignOff = async () => {
    ensureActive();
    setSigning(true);
    try {
      await signOffActiveSession();
    } finally {
      setSigning(false);
    }
  };

  const handleFinishAndShare = async () => {
    ensureActive();
    completeActiveSession();
    try {
      await navigator.clipboard.writeText(
        formatLineSummary(equipment, session)
      );
      showToast('ปิดรอบและคัดลอกสรุปส่ง LINE แล้ว');
    } catch {
      showToast('ปิดรอบเรียบร้อยแล้ว');
    }
  };

  const handleAddExtra = (e: React.FormEvent) => {
    e.preventDefault();
    if (!extraName.trim()) return;
    ensureActive();
    addExtraOrder({ name: extraName, qty: extraQty });
    setExtraName('');
    setExtraQty(1);
  };

  const modeAccentBar =
    session.inspectionType === 'annual'
      ? 'bg-slate-600 dark:bg-slate-400'
      : session.phase === 'checkin'
      ? 'bg-emerald-700/85 dark:bg-emerald-400'
      : 'bg-amber-600/80 dark:bg-amber-400';

  return (
    <div className="space-y-3.5">
      {/* Compact Mission Status Card */}
      <div className="overflow-hidden rounded-2xl bg-white shadow-[0_2px_10px_rgba(0,0,0,0.03)] ring-1 ring-stone-200/80 dark:bg-zinc-900 dark:ring-zinc-800">
        <div
          className={`h-1 w-full transition-colors duration-300 ${modeAccentBar}`}
        />
        <div className="p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="truncate text-sm font-bold text-stone-900 dark:text-stone-50">
                  {session.title}
                </h3>
                {streak >= 2 && (
                  <span
                    key={streak}
                    className="animate-check-pop inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                  >
                    <Fire size={11} weight="fill" />
                    {streak} ติด
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-[11px] tabular-nums text-stone-500">
                ผ่าน {completedStagesCount}/{stages.length} ด่าน • ตรวจแล้ว{' '}
                {stats.checkedCount}/{stats.totalItems} ({stats.progressPercent}%)
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {/* Challenge / List View Switcher */}
              <div className="flex rounded-full bg-stone-100 p-0.5 dark:bg-zinc-800">
                <button
                  type="button"
                  onClick={() => setViewMode('challenge')}
                  aria-label="โหมดด่านทีละชิ้น"
                  className={`flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold transition-colors ${
                    viewMode === 'challenge'
                      ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'
                      : 'text-stone-500'
                  }`}
                >
                  <Cards size={13} weight="bold" />
                  ด่าน
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="โหมดรายการทั้งหมด"
                  className={`flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold transition-colors ${
                    viewMode === 'list'
                      ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'
                      : 'text-stone-500'
                  }`}
                >
                  <List size={13} weight="bold" />
                  ลิสต์
                </button>
              </div>

              <button
                type="button"
                onClick={() => setDetailsOpen(true)}
                aria-label="หลักฐานและสั่งเพิ่ม"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100 text-stone-700 active:scale-95 dark:bg-zinc-800 dark:text-stone-200"
              >
                <ListBullets size={15} />
              </button>
            </div>
          </div>

          {/* Overall Mission Progress Bar */}
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-stone-100 dark:bg-zinc-800">
            <div
              className={`h-full rounded-full transition-all duration-500 ease-out ${modeAccentBar}`}
              style={{ width: `${stats.progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* ============================================================
          MODE A: GAMIFIED 7-STAGE FOCUS CARD CHALLENGE
         ============================================================ */}
      {viewMode === 'challenge' && (
        <div className="space-y-3.5">
          {/* 7-Stage Mission Map Strip */}
          <div className="no-scrollbar -mx-5 flex gap-1.5 overflow-x-auto px-5 pb-0.5">
            {stages.map((st, idx) => {
              const isCurrent = st.category === currentStageObj?.category;
              return (
                <button
                  key={st.category}
                  type="button"
                  onClick={() => setActiveStage(st.category)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all active:scale-95 ${
                    st.done
                      ? isCurrent
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800'
                      : isCurrent
                      ? 'bg-stone-900 text-white shadow-xs dark:bg-stone-100 dark:text-stone-900'
                      : 'bg-white text-stone-600 ring-1 ring-stone-200/80 dark:bg-zinc-900 dark:text-stone-400 dark:ring-zinc-800'
                  }`}
                >
                  {st.done ? (
                    <Check size={12} weight="bold" />
                  ) : (
                    <span className="tabular-nums opacity-70">{idx + 1}.</span>
                  )}
                  <span>{st.label}</span>
                  <span className="tabular-nums text-[10px] opacity-75">
                    {st.checked}/{st.total}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active Challenge Deck */}
          {allMissionDone ? (
            /* ALL STAGES COMPLETE CELEBRATION CARD */
            <div className="animate-stage-celebrate rounded-3xl bg-white p-6 text-center shadow-[0_6px_24px_rgba(0,0,0,0.06)] ring-1 ring-stone-200/80 dark:bg-zinc-900 dark:ring-zinc-800">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                <Trophy size={30} weight="duotone" />
              </div>
              <h4 className="mt-3 text-base font-bold text-stone-900 dark:text-stone-50">
                ตรวจครบทุกด่านแล้ว! ({stats.totalItems}/{stats.totalItems})
              </h4>
              <p className="mt-1 text-xs text-stone-500">
                ปกติ {stats.okCount} รายการ • ชำรุด {stats.damagedCount} รายการ
                {streak >= 3 ? ` • คอมโบสูงสุด ${streak} ชิ้นติด` : ''}
              </p>

              {editable && (
                <div className="mt-5 space-y-2.5">
                  {!hasSignedOff ? (
                    <button
                      type="button"
                      disabled={signing}
                      onClick={() => void handleSignOff()}
                      className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-stone-900 text-sm font-bold text-white shadow-[0_6px_18px_rgba(28,25,23,0.2)] active:scale-[0.985] dark:bg-stone-100 dark:text-stone-900"
                    >
                      <ShieldCheck size={19} weight="fill" />
                      {signing
                        ? 'กำลังบันทึก IP...'
                        : `ยืนยันหลักฐาน (${currentUser.name.split(' ')[0]} • บันทึก IP)`}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleFinishAndShare()}
                      className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 text-sm font-bold text-white shadow-[0_6px_18px_rgba(4,120,87,0.26)] active:scale-[0.985]"
                    >
                      <Copy size={18} weight="bold" />
                      ปิดรอบ & คัดลอกส่ง LINE
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : currentStageObj && !currentChallengeItem ? (
            /* STAGE CLEAR CARD */
            <div className="animate-stage-celebrate rounded-3xl bg-white p-6 text-center shadow-[0_6px_24px_rgba(0,0,0,0.06)] ring-1 ring-stone-200/80 dark:bg-zinc-900 dark:ring-zinc-800">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                <CheckCircle size={28} weight="fill" />
              </div>
              <h4 className="mt-3 text-base font-bold text-stone-900 dark:text-stone-50">
                ผ่านด่าน "{currentStageObj.label}" แล้ว!
              </h4>
              <p className="mt-1 text-xs text-stone-500">
                ตรวจครบ {currentStageObj.total}/{currentStageObj.total} รายการ
                {currentStageObj.damaged > 0
                  ? ` (พบชำรุด ${currentStageObj.damaged} รายการ)`
                  : ''}
              </p>

              {nextIncompleteStage && (
                <button
                  type="button"
                  onClick={() => setActiveStage(nextIncompleteStage.category)}
                  className="mt-5 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-stone-900 text-sm font-bold text-white shadow-[0_6px_18px_rgba(28,25,23,0.2)] active:scale-[0.985] dark:bg-stone-100 dark:text-stone-900"
                >
                  ไปด่านถัดไป: {nextIncompleteStage.label} (
                  {nextIncompleteStage.total - nextIncompleteStage.checked} ชิ้น)
                  <ArrowRight size={17} weight="bold" />
                </button>
              )}
            </div>
          ) : (
            currentChallengeItem &&
            currentStageObj && (
              /* SINGLE ITEM FOCUS CHALLENGE CARD */
              <div
                key={currentChallengeItem.id}
                className="animate-card-deal rounded-3xl bg-white p-5 shadow-[0_6px_24px_rgba(0,0,0,0.05)] ring-1 ring-stone-200/80 dark:bg-zinc-900 dark:ring-zinc-800"
              >
                {/* Stage Mini Segmented Dots */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-stone-500">
                    ด่าน {currentStageIndex + 1}/{stages.length} ·{' '}
                    {currentStageObj.label}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {editable && (
                      <button
                        type="button"
                        onClick={() => {
                          ensureActive();
                          setQrOpen(true);
                        }}
                        className="inline-flex h-7 items-center gap-1 rounded-full bg-stone-100 px-2.5 text-[11px] font-semibold text-stone-700 active:scale-95 dark:bg-zinc-800 dark:text-stone-200"
                      >
                        <QrCode size={13} weight="bold" />
                        สแกน QR
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleChallengeSkip(currentChallengeItem)}
                      className="inline-flex h-7 items-center gap-1 rounded-full px-2 text-[11px] font-medium text-stone-400 hover:text-stone-700"
                    >
                      ข้าม
                      <SkipForward size={12} />
                    </button>
                  </div>
                </div>

                {/* Stage Progress Segments */}
                <div className="mt-2.5 flex gap-1">
                  {currentStageObj.items.map((it) => {
                    const st = session.entries[it.id]?.status;
                    const isCurrentCard = it.id === currentChallengeItem.id;
                    return (
                      <div
                        key={it.id}
                        className={`h-1.5 flex-1 rounded-full transition-all ${
                          st === 'ok'
                            ? 'bg-emerald-600'
                            : st === 'damaged'
                            ? 'bg-rose-500'
                            : st === 'partial'
                            ? 'bg-amber-500'
                            : isCurrentCard
                            ? 'bg-stone-900 dark:bg-stone-100'
                            : 'bg-stone-200 dark:bg-zinc-800'
                        }`}
                      />
                    );
                  })}
                </div>

                {/* Hero Equipment Focal Area */}
                <div className="py-4 text-center">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold tabular-nums text-stone-600 dark:bg-zinc-800 dark:text-stone-300">
                    <span>#{currentChallengeItem.itemNo}</span>
                    <span>•</span>
                    <span className="font-mono text-[11px]">
                      {currentChallengeItem.qrCode}
                    </span>
                    {currentChallengeItem.ownerTag && (
                      <>
                        <span>•</span>
                        <span>{currentChallengeItem.ownerTag}</span>
                      </>
                    )}
                  </div>

                  <h4 className="mt-2.5 text-lg font-bold tracking-tight text-stone-900 dark:text-stone-50">
                    {currentChallengeItem.name}
                  </h4>

                  <div className="mt-2 inline-flex items-baseline gap-1 rounded-2xl bg-stone-50 px-4 py-1.5 ring-1 ring-stone-200/70 dark:bg-zinc-800/60 dark:ring-zinc-700">
                    <span className="text-xs text-stone-500">ต้องมีครบ</span>
                    <span className="text-xl font-bold tabular-nums text-stone-900 dark:text-stone-50">
                      {currentChallengeItem.expectedQty}
                    </span>
                    <span className="text-xs text-stone-500">ชิ้น</span>
                  </div>

                  {currentChallengeItem.defaultDamagedQty > 0 && (
                    <p className="mt-2.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                      ประวัติเดิม: ชำรุด {currentChallengeItem.defaultDamagedQty}{' '}
                      ชิ้น
                    </p>
                  )}
                </div>

                {/* Big One-Handed Challenge Action Buttons */}
                {editable ? (
                  <div className="grid grid-cols-5 gap-2.5">
                    <button
                      type="button"
                      onClick={() => openItemEditor(currentChallengeItem, true)}
                      className="col-span-2 flex min-h-[54px] items-center justify-center gap-1.5 rounded-2xl bg-rose-50 text-xs font-bold text-rose-700 ring-1 ring-rose-200/80 active:scale-[0.97] dark:bg-rose-950/50 dark:text-rose-300 dark:ring-rose-900"
                    >
                      <WarningCircle size={17} weight="fill" />
                      ชำรุด / ขาด
                    </button>

                    <button
                      type="button"
                      onClick={() => handleChallengeOk(currentChallengeItem)}
                      className="col-span-3 flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-stone-900 text-sm font-bold text-white shadow-[0_6px_18px_rgba(28,25,23,0.22)] transition-transform active:scale-[0.97] dark:bg-stone-100 dark:text-stone-900"
                    >
                      <Check size={19} weight="bold" />
                      ครบปกติ ({currentChallengeItem.expectedQty})
                    </button>
                  </div>
                ) : (
                  <div className="rounded-xl bg-stone-50 py-2.5 text-center text-xs text-stone-500 dark:bg-zinc-800">
                    โหมดดูอย่างเดียว (Viewer)
                  </div>
                )}

                {/* Quick "Check whole stage" escape hatch for fast crews */}
                {editable && currentStageObj.total - currentStageObj.checked > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      ensureActive();
                      markCategoryOk(currentStageObj.items.map((i) => i.id));
                      setStreak(
                        (s) =>
                          s + (currentStageObj.total - currentStageObj.checked)
                      );
                    }}
                    className="mt-3 flex w-full items-center justify-center gap-1 py-1 text-xs font-semibold text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
                  >
                    <Checks size={14} />
                    เช็คครบทั้งด่าน "{currentStageObj.label}" ในครั้งเดียว
                  </button>
                )}
              </div>
            )
          )}

          {/* Persistent Sign-Off / Close CTA below Challenge Deck when partially done */}
          {editable && !allMissionDone && (
            <div className="flex gap-2">
              {!hasSignedOff ? (
                <button
                  type="button"
                  disabled={signing}
                  onClick={() => void handleSignOff()}
                  className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-white text-xs font-bold text-stone-800 ring-1 ring-stone-200/90 active:scale-[0.985] dark:bg-zinc-900 dark:text-stone-100 dark:ring-zinc-800"
                >
                  <ShieldCheck size={17} weight="fill" />
                  {signing
                    ? 'กำลังบันทึก IP...'
                    : `ยืนยันหลักฐาน (${currentUser.name.split(' ')[0]} • บันทึก IP)`}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setDetailsOpen(true)}
                    className="flex min-h-[50px] items-center justify-center gap-1 rounded-2xl bg-emerald-50 px-3.5 text-xs font-bold text-emerald-800 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800"
                  >
                    <ShieldCheck size={16} weight="fill" />
                    {session.signOffs.length} คน
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleFinishAndShare()}
                    className="flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-700 text-sm font-bold text-white shadow-[0_6px_18px_rgba(4,120,87,0.25)] active:scale-[0.985]"
                  >
                    <Copy size={17} weight="bold" />
                    ปิดรอบ & ส่ง LINE
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* ============================================================
          MODE B: CLASSIC FULL LIST VIEW (Optional Toggle)
         ============================================================ */}
      {viewMode === 'list' && (
        <div className="space-y-3.5">
          {editable && (
            <div className="flex gap-2">
              {!hasSignedOff ? (
                <button
                  type="button"
                  disabled={signing}
                  onClick={() => void handleSignOff()}
                  className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-stone-900 px-4 text-sm font-bold text-white shadow-[0_6px_18px_rgba(28,25,23,0.2)] active:scale-[0.985] disabled:opacity-50 dark:bg-stone-100 dark:text-stone-900"
                >
                  <ShieldCheck size={19} weight="fill" />
                  {signing
                    ? 'กำลังบันทึก IP...'
                    : `ยืนยันหลักฐาน (${currentUser.name.split(' ')[0]} • บันทึก IP)`}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setDetailsOpen(true)}
                    className="flex min-h-[52px] items-center justify-center gap-1 rounded-2xl bg-emerald-50 px-3.5 text-xs font-bold text-emerald-800 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800"
                  >
                    <ShieldCheck size={16} weight="fill" />
                    {session.signOffs.length} คน
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleFinishAndShare()}
                    className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-4 text-sm font-bold text-white shadow-[0_6px_18px_rgba(4,120,87,0.26)] active:scale-[0.985]"
                  >
                    <Copy size={17} weight="bold" />
                    ปิดรอบ & ส่ง LINE
                  </button>
                </>
              )}
            </div>
          )}

          <div className="space-y-2">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <MagnifyingGlass
                  size={16}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="ค้นหาอุปกรณ์..."
                  className="h-11 w-full rounded-xl bg-white pl-9 pr-3 text-sm text-stone-900 placeholder:text-stone-400 ring-1 ring-stone-200/80 outline-none focus:ring-stone-900 dark:bg-zinc-900 dark:text-stone-50 dark:ring-zinc-800"
                />
              </div>
              <button
                type="button"
                disabled={!editable}
                onClick={() => {
                  ensureActive();
                  setQrOpen(true);
                }}
                className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-stone-900 px-4 text-xs font-bold text-white shadow-[0_3px_10px_rgba(28,25,23,0.16)] active:scale-95 disabled:opacity-40 dark:bg-stone-100 dark:text-stone-900"
              >
                <QrCode size={17} weight="bold" />
                สแกน QR
              </button>
            </div>

            <div className="no-scrollbar -mx-5 flex gap-1.5 overflow-x-auto px-5 pb-0.5">
              {[
                { id: 'all' as const, label: `ทั้งหมด (${stats.totalItems})` },
                { id: 'pending' as const, label: `รอตรวจ (${stats.pendingCount})` },
                { id: 'damaged' as const, label: `ชำรุด (${stats.damagedCount})` },
                ...CATEGORY_ORDER.map((c) => ({
                  id: c,
                  label: CATEGORY_LABELS[c],
                })),
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilter(pill.id)}
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
                    filter === pill.id
                      ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'
                      : 'bg-white text-stone-600 ring-1 ring-stone-200/80 dark:bg-zinc-900 dark:text-stone-400 dark:ring-zinc-800'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            {Array.from(groupedByCategory.entries()).map(([cat, items]) => {
              const catChecked = items.filter((i) => {
                const st = session.entries[i.id]?.status;
                return st && st !== 'pending';
              }).length;
              const catAllDone = catChecked === items.length;

              return (
                <section key={cat} className="space-y-1.5">
                  <div className="flex items-center justify-between px-1">
                    <h4 className="text-xs font-semibold text-stone-500">
                      {CATEGORY_LABELS[cat]}{' '}
                      <span className="tabular-nums font-normal">
                        ({catChecked}/{items.length})
                      </span>
                    </h4>
                    {editable && !catAllDone && (
                      <button
                        type="button"
                        onClick={() => {
                          ensureActive();
                          markCategoryOk(items.map((i) => i.id));
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400"
                      >
                        <Checks size={14} weight="bold" />
                        ติ๊กครบหมวด
                      </button>
                    )}
                  </div>

                  <div className="divide-y divide-stone-100 overflow-hidden rounded-2xl bg-white ring-1 ring-stone-200/70 dark:divide-zinc-800/80 dark:bg-zinc-900 dark:ring-zinc-800">
                    {items.map((item) => {
                      const entry = session.entries[item.id];
                      const status = entry?.status ?? 'pending';
                      const isOk = status === 'ok';
                      const isDamaged =
                        status === 'damaged' || (entry?.damagedQty ?? 0) > 0;
                      const isPartial = status === 'partial';
                      const foundQty = entry?.foundQty ?? item.expectedQty;

                      return (
                        <div
                          key={item.id}
                          className="flex items-center gap-3 px-3 py-2.5"
                        >
                          <button
                            type="button"
                            disabled={!editable}
                            onClick={() => {
                              ensureActive();
                              quickToggleOk(item.id);
                            }}
                            aria-label={`ติ๊กตรวจเช็ค ${item.name}`}
                            aria-pressed={isOk}
                            className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-all active:scale-90 disabled:opacity-45 ${
                              isOk
                                ? 'animate-check-pop bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'
                                : isDamaged
                                ? 'bg-rose-100 text-rose-600 dark:bg-rose-950 dark:text-rose-400'
                                : isPartial
                                ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400'
                                : 'bg-stone-100 text-stone-500 dark:bg-zinc-800 dark:text-zinc-400'
                            }`}
                          >
                            {isOk && (
                              <span
                                aria-hidden="true"
                                className="animate-ring-ping pointer-events-none absolute inset-0 rounded-full border border-stone-400 dark:border-stone-500"
                              />
                            )}
                            {isOk ? (
                              <Check size={19} weight="bold" />
                            ) : isDamaged ? (
                              <WarningCircle size={19} weight="fill" />
                            ) : (
                              <span className="text-xs font-semibold tabular-nums">
                                {item.itemNo}
                              </span>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => openItemEditor(item)}
                            className="flex min-w-0 flex-1 items-center justify-between gap-2 py-0.5 text-left"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`truncate text-[15px] font-medium ${
                                    isOk
                                      ? 'text-stone-400 line-through decoration-stone-300 dark:text-zinc-500'
                                      : 'text-stone-900 dark:text-stone-50'
                                  }`}
                                >
                                  {item.name}
                                </span>
                                {item.ownerTag && (
                                  <span className="shrink-0 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-500 dark:bg-zinc-800 dark:text-zinc-400">
                                    {item.ownerTag}
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
                                <span className="tabular-nums text-stone-500">
                                  {foundQty}/{item.expectedQty} ชิ้น
                                </span>
                                {isDamaged && (
                                  <span className="font-semibold text-rose-600 dark:text-rose-400">
                                    • ชำรุด {entry?.damagedQty ?? item.defaultDamagedQty}
                                  </span>
                                )}
                                {isPartial && !isDamaged && (
                                  <span className="font-semibold text-amber-600">
                                    • ไม่ครบ
                                  </span>
                                )}
                              </div>
                            </div>
                            <CaretRight
                              size={16}
                              className="shrink-0 text-stone-300 dark:text-zinc-600"
                            />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}

      {/* Drawers (Fixed Height) */}
      <QrScannerSheet
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        onScanCode={handleScanCode}
      />

      <BottomSheet
        open={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        title="หลักฐานการยืนยัน & สั่งเพิ่ม"
        subtitle={`ตรวจแล้ว ${stats.checkedCount}/${stats.totalItems} • ชำรุด ${stats.damagedCount} รายการ`}
        size="lg"
      >
        <div className="space-y-5">
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-stone-700 dark:text-stone-300">
              ผู้ยืนยันหลักฐาน ({session.signOffs.length} คน)
            </h4>
            {session.signOffs.length === 0 ? (
              <p className="rounded-xl bg-stone-50 py-4 text-center text-xs text-stone-400 dark:bg-zinc-800/50">
                ยังไม่มีผู้กดยืนยันในรอบนี้
              </p>
            ) : (
              session.signOffs.map((so, i) => (
                <div
                  key={so.userId}
                  className="rounded-xl bg-stone-50 p-3 dark:bg-zinc-800/60"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-900 dark:text-stone-100">
                      <CheckCircle
                        size={15}
                        weight="fill"
                        className="text-emerald-600"
                      />
                      {i + 1}. {so.userName}
                    </span>
                    <span className="font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                      #{so.verificationHash.slice(0, 8)}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 pl-5 text-[11px] text-stone-500">
                    <span className="inline-flex items-center gap-1 font-mono">
                      <GlobeHemisphereWest size={12} />
                      IP: {so.ipAddress}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <DeviceMobile size={12} />
                      {so.deviceInfo}
                    </span>
                    <span className="tabular-nums">
                      {new Date(so.signedAt).toLocaleString('th-TH')}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-2.5 border-t border-stone-100 pt-4 dark:border-zinc-800">
            <h4 className="text-xs font-bold text-stone-700 dark:text-stone-300">
              รายการสั่งเพิ่ม ({session.extraOrders.length})
            </h4>
            {editable && (
              <form onSubmit={handleAddExtra} className="flex gap-2">
                <input
                  type="text"
                  value={extraName}
                  onChange={(e) => setExtraName(e.target.value)}
                  placeholder="ชื่ออุปกรณ์ที่สั่งเพิ่ม..."
                  className="h-10 flex-1 rounded-xl border border-stone-200 bg-stone-50 px-3 text-xs outline-none dark:border-zinc-700 dark:bg-zinc-800"
                />
                <input
                  type="number"
                  min={1}
                  value={extraQty}
                  onChange={(e) => setExtraQty(Number(e.target.value) || 1)}
                  className="h-10 w-14 rounded-xl border border-stone-200 bg-stone-50 px-2 text-center text-xs tabular-nums outline-none dark:border-zinc-700 dark:bg-zinc-800"
                />
                <button
                  type="submit"
                  className="h-10 rounded-xl bg-stone-900 px-3.5 text-xs font-semibold text-white dark:bg-stone-100 dark:text-stone-900"
                >
                  เพิ่ม
                </button>
              </form>
            )}
            {session.extraOrders.map((ord, idx) => (
              <div
                key={ord.id}
                className="flex items-center justify-between rounded-xl bg-stone-50 px-3 py-2 text-xs dark:bg-zinc-800/60"
              >
                <span>
                  {idx + 1}. {ord.name} x{ord.qty}
                </span>
                {editable && (
                  <button
                    type="button"
                    onClick={() => {
                      ensureActive();
                      removeExtraOrder(ord.id);
                    }}
                    className="text-stone-400 hover:text-rose-600"
                  >
                    <Trash size={14} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </BottomSheet>

      <BottomSheet
        open={Boolean(editingItem)}
        onClose={() => setEditingItem(null)}
        title={editingItem ? `#${editingItem.itemNo} ${editingItem.name}` : ''}
        subtitle={
          editingItem
            ? `รหัส ${editingItem.qrCode} • ยอดมาตรฐาน ${editingItem.expectedQty} ชิ้น`
            : undefined
        }
        size="lg"
        footer={
          editable && editingItem ? (
            <button
              type="button"
              onClick={handleSaveItemEdit}
              className="min-h-[52px] w-full rounded-2xl bg-stone-900 text-sm font-bold text-white shadow-[0_6px_16px_rgba(28,25,23,0.18)] active:scale-[0.985] dark:bg-stone-100 dark:text-stone-900"
            >
              บันทึกสถานะอุปกรณ์
            </button>
          ) : undefined
        }
      >
        {editingItem && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'ok', label: 'ครบปกติ' },
                  { id: 'partial', label: 'ไม่ครบ' },
                  { id: 'damaged', label: 'ชำรุด' },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  disabled={!editable}
                  onClick={() => {
                    setEditStatus(st.id);
                    if (st.id === 'ok') {
                      setEditFoundQty(editingItem.expectedQty);
                      setEditDamagedQty(0);
                    } else if (st.id === 'damaged' && editDamagedQty === 0) {
                      setEditDamagedQty(1);
                    }
                  }}
                  className={`min-h-[44px] rounded-xl text-xs font-semibold transition-colors ${
                    editStatus === st.id
                      ? st.id === 'ok'
                        ? 'bg-emerald-700 text-white'
                        : st.id === 'damaged'
                        ? 'bg-rose-600 text-white'
                        : 'bg-amber-500 text-white'
                      : 'border border-stone-200 bg-stone-50 text-stone-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-stone-200 p-3 dark:border-zinc-800">
                <div className="text-[11px] text-stone-500">จำนวนที่พบจริง</div>
                <div className="mt-2 flex items-center justify-between">
                  <button
                    type="button"
                    disabled={!editable || editFoundQty <= 0}
                    onClick={() => setEditFoundQty((v) => Math.max(0, v - 1))}
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-stone-100 text-stone-800 disabled:opacity-40 dark:bg-zinc-800 dark:text-zinc-200"
                  >
                    <Minus size={16} weight="bold" />
                  </button>
                  <span className="text-lg font-bold tabular-nums">
                    {editFoundQty}
                  </span>
                  <button
                    type="button"
                    disabled={!editable}
                    onClick={() => setEditFoundQty((v) => v + 1)}
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-stone-100 text-stone-800 disabled:opacity-40 dark:bg-zinc-800 dark:text-zinc-200"
                  >
                    <Plus size={16} weight="bold" />
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-stone-200 p-3 dark:border-zinc-800">
                <div className="text-[11px] text-stone-500">จำนวนที่ชำรุด</div>
                <div className="mt-2 flex items-center justify-between">
                  <button
                    type="button"
                    disabled={!editable || editDamagedQty <= 0}
                    onClick={() => setEditDamagedQty((v) => Math.max(0, v - 1))}
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-stone-100 text-stone-800 disabled:opacity-40 dark:bg-zinc-800 dark:text-zinc-200"
                  >
                    <Minus size={16} weight="bold" />
                  </button>
                  <span className="text-lg font-bold tabular-nums text-rose-600 dark:text-rose-400">
                    {editDamagedQty}
                  </span>
                  <button
                    type="button"
                    disabled={!editable}
                    onClick={() => {
                      setEditDamagedQty((v) => v + 1);
                      setEditStatus('damaged');
                    }}
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-stone-100 text-stone-800 disabled:opacity-40 dark:bg-zinc-800 dark:text-zinc-200"
                  >
                    <Plus size={16} weight="bold" />
                  </button>
                </div>
              </div>
            </div>

            <textarea
              rows={2}
              disabled={!editable}
              value={editNote}
              onChange={(e) => setEditNote(e.target.value)}
              placeholder="หมายเหตุ / อาการชำรุด..."
              className="w-full rounded-xl border border-stone-200 bg-stone-50 p-3 text-sm text-stone-900 outline-none focus:border-stone-900 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-stone-50"
            />

            {editPhoto ? (
              <div className="relative overflow-hidden rounded-2xl border border-stone-200 dark:border-zinc-700">
                <img
                  src={editPhoto}
                  alt="หลักฐานอุปกรณ์"
                  className="max-h-44 w-full object-cover"
                />
                {editable && (
                  <button
                    type="button"
                    onClick={() => setEditPhoto(undefined)}
                    className="absolute right-2 top-2 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-medium text-white"
                  >
                    ลบรูป
                  </button>
                )}
              </div>
            ) : (
              editable && (
                <label className="flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-stone-300 bg-stone-50 text-xs font-medium text-stone-600 dark:border-zinc-700 dark:bg-zinc-800/60 dark:text-zinc-300">
                  <Camera size={17} />
                  ถ่ายรูปหลักฐาน (ไม่บังคับ)
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={handlePhotoUpload}
                  />
                </label>
              )
            )}
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
