import { lazy, Suspense, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle,
  Copy,
  DeviceMobile,
  GlobeHemisphereWest,
  LinkSimple,
  ListBullets,
  LockSimple,
  Minus,
  Plus,
  QrCode,
  ShareNetwork,
  ShieldCheck,
  ShoppingCartSimple,
  SquaresFour,
  Star,
  Trophy,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { useAppStore } from '../../store/useAppStore';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  EquipmentCategory,
  EquipmentItem,
  UnitCheckResult,
  UnitCheckStatus,
} from '../../types/inventory';
import {
  compareCheckoutAndCheckin,
  formatLineSummary,
  getSessionEquipment,
} from '../../utils/inspection';
import {
  calculateItemBalance,
  getSessionUnitsForItem,
  getTargetQtyForSession,
  getUnitPhotoProgress,
  summarizeUnitChecks,
} from '../../utils/inventoryMath';
import { canInspect } from '../../utils/rbac';
import { BottomSheet } from '../ui/BottomSheet';
import { ScrollSection } from '../ui/ScrollSection';
import { ExtraOrdersSheet } from './ExtraOrdersSheet';
import { CameraCaptureModal } from './CameraCaptureModal';

const QrScannerSheet = lazy(() =>
  import('../qr/QrScannerSheet').then((m) => ({ default: m.QrScannerSheet }))
);
import {
  MODE_THEMES,
  ThemeKey,
  detectBrand,
  getCategoryIcon,
} from '../ui/GearVisualBadge';
import { GearImage } from '../ui/GearImage';

interface FocusChallengeViewProps {
  initialCategory?: EquipmentCategory;
  onOpenSignPreview?: (sessionId: string, userId?: string) => void;
  onBack: () => void;
}

const STICKY_SURFACE: Record<ThemeKey, string> = {
  annual: 'bg-[#EEF8F5]/95 dark:bg-[#0B1414]/95',
  checkout: 'bg-[#F0FAF3]/95 dark:bg-[#0B1511]/95',
  checkin: 'bg-[#ECF9F4]/95 dark:bg-[#091513]/95',
};

export function FocusChallengeView({
  initialCategory,
  onOpenSignPreview,
  onBack,
}: FocusChallengeViewProps) {
  const {
    equipment,
    users,
    sessions,
    activeSession,
    currentUser,
    updateEntry,
    addExtraOrder,
    updateExtraOrderStatus,
    removeExtraOrder,
    resolveSessionDispute,
    signOffActiveSession,
    completeActiveSession,
    showToast,
  } = useAppStore();

  const linkedCheckout = useMemo(
    () =>
      activeSession.linkedCheckoutId
        ? sessions.find((s) => s.id === activeSession.linkedCheckoutId)
        : undefined,
    [sessions, activeSession.linkedCheckoutId]
  );

  const checkinDiffs = useMemo(
    () =>
      activeSession.phase === 'checkin' && linkedCheckout
        ? compareCheckoutAndCheckin(equipment, linkedCheckout, activeSession)
        : [],
    [equipment, linkedCheckout, activeSession]
  );

  const requiredSigners = useMemo(
    () =>
      users.filter(
        (u) => u.active && (u.role === 'admin' || u.role === 'inspector')
      ),
    [users]
  );

  const pendingSigners = useMemo(
    () =>
      requiredSigners.filter(
        (u) => !activeSession.signOffs.some((so) => so.userId === u.id)
      ),
    [requiredSigners, activeSession.signOffs]
  );

  const allSignedOff = pendingSigners.length === 0;

  const editable =
    canInspect(currentUser.role) && activeSession.status === 'in_progress';

  const [activeStage, setActiveStage] = useState<EquipmentCategory>(
    initialCategory ?? 'cameras'
  );
  const [slideDir, setSlideDir] = useState<'left' | 'right'>('right');
  const [signing, setSigning] = useState(false);

  // Focused Drawers
  const [qrOpen, setQrOpen] = useState(false);
  const [signOffOpen, setSignOffOpen] = useState(false);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [orderPrefill, setOrderPrefill] = useState<{
    name: string;
    qty: number;
    linkedEquipmentId?: string;
    note?: string;
  } | null>(null);
  const [editingItem, setEditingItem] = useState<EquipmentItem | null>(null);
  const [cameraTarget, setCameraTarget] = useState<{
    mode: 'card' | 'editor' | 'unit';
    item: EquipmentItem;
    unitId?: string;
    unitLabel?: string;
  } | null>(null);
  const [selectedTag, setSelectedTag] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const unresolvedDisputes = useMemo(
    () => (activeSession.disputes ?? []).filter((d) => !d.resolved),
    [activeSession.disputes]
  );

  const [editFoundQty, setEditFoundQty] = useState(1);
  const [editDamagedQty, setEditDamagedQty] = useState(1);
  const [editNote, setEditNote] = useState('');
  const [editPhoto, setEditPhoto] = useState<string | undefined>(undefined);
  const [editUnitChecks, setEditUnitChecks] = useState<
    Record<string, UnitCheckResult>
  >({});

  const scopedEquipment = useMemo(
    () =>
      getSessionEquipment(equipment, activeSession).sort(
        (a, b) => a.itemNo - b.itemNo
      ),
    [equipment, activeSession]
  );

  // Every item MUST have all its units individually photo-verified (or marked missing)
  const isItemPhotoVerified = (itemId: string): boolean => {
    const item = scopedEquipment.find((i) => i.id === itemId);
    if (!item) return false;
    const targetQty = getTargetQtyForSession(
      item,
      activeSession,
      linkedCheckout
    );
    const sessionUnits = getSessionUnitsForItem(
      item,
      activeSession,
      linkedCheckout
    );
    return getUnitPhotoProgress(
      item,
      targetQty,
      activeSession.entries[itemId],
      sessionUnits
    ).allVerified;
  };

  const totalVerifiedCount = useMemo(
    () => scopedEquipment.filter((i) => isItemPhotoVerified(i.id)).length,
    [scopedEquipment, activeSession.entries]
  );
  const totalVerifiedPercent =
    scopedEquipment.length > 0
      ? Math.round((totalVerifiedCount / scopedEquipment.length) * 100)
      : 0;

  const stages = useMemo(() => {
    return CATEGORY_ORDER.map((cat) => {
      const items = scopedEquipment.filter((i) => i.category === cat);
      const checked = items.filter((i) => isItemPhotoVerified(i.id)).length;
      return {
        category: cat,
        label: CATEGORY_LABELS[cat],
        items,
        checked,
        total: items.length,
        done: items.length > 0 && checked === items.length,
      };
    }).filter((s) => s.total > 0);
  }, [scopedEquipment, activeSession.entries]);

  const currentStage =
    stages.find((s) => s.category === activeStage) ?? stages[0];
  const currentStageIdx = stages.findIndex(
    (s) => s.category === currentStage?.category
  );

  // Clean Brand + Custom Tag filter options for current stage
  const getItemTags = (item: EquipmentItem): string[] => {
    const list: string[] = [];
    const brand = detectBrand(item.name);
    if (brand) list.push(brand.label);
    if (item.ownerTag) list.push(item.ownerTag);
    if (item.tags) {
      for (const t of item.tags) {
        if (t.trim() && !list.includes(t.trim())) list.push(t.trim());
      }
    }
    return list;
  };

  const stageTags = useMemo(() => {
    if (!currentStage) return [];
    const seen = new Set<string>();
    for (const item of currentStage.items) {
      for (const t of getItemTags(item)) seen.add(t);
    }
    return Array.from(seen);
  }, [currentStage]);

  const filteredStageItems = useMemo(() => {
    if (!currentStage) return [];
    if (selectedTag === 'all' || !stageTags.includes(selectedTag)) {
      return currentStage.items;
    }
    return currentStage.items.filter((item) =>
      getItemTags(item).includes(selectedTag)
    );
  }, [currentStage, selectedTag, stageTags]);

  const nextStage = useMemo(() => {
    for (let i = 1; i <= stages.length; i += 1) {
      const cand = stages[(currentStageIdx + i) % stages.length];
      if (!cand.done) return cand;
    }
    return null;
  }, [stages, currentStageIdx]);

  const allDone =
    scopedEquipment.length > 0 && totalVerifiedCount === scopedEquipment.length;
  const hasSignedOff = activeSession.signOffs.some(
    (s) => s.userId === currentUser.id
  );

  const jumpToStage = (cat: EquipmentCategory) => {
    const targetIdx = stages.findIndex((s) => s.category === cat);
    setSlideDir(targetIdx >= currentStageIdx ? 'right' : 'left');
    setActiveStage(cat);
    setSelectedTag('all');
  };

  const handleCameraCaptured = (photoDataUrl: string) => {
    if (!cameraTarget) return;
    const { mode, item, unitId, unitLabel } = cameraTarget;
    setCameraTarget(null);

    if (mode === 'unit' && unitId) {
      setEditUnitChecks((prev) => ({
        ...prev,
        [unitId]: {
          status: prev[unitId]?.status ?? 'ok',
          note: prev[unitId]?.note,
          photoDataUrl,
        },
      }));
      setEditPhoto(photoDataUrl);
      showToast(`ถ่ายรูปยืนยัน ${unitLabel || 'ชิ้นนี้'} แล้ว ✓`);
      return;
    }

    if (mode === 'editor') {
      setEditPhoto(photoDataUrl);
      showToast('ถ่ายรูปยืนยันแล้ว ✓ กดบันทึกได้เลย');
      return;
    }

    // Card 1-tap instant capture (single-unit item) -> mark checked immediately!
    const existing = activeSession.entries[item.id];
    const targetQty = getTargetQtyForSession(
      item,
      activeSession,
      linkedCheckout
    );
    const foundQty =
      existing && existing.status !== 'pending' ? existing.foundQty : targetQty;
    const damagedQty =
      existing && existing.status !== 'pending' ? existing.damagedQty : 0;
    const bal = calculateItemBalance({
      expectedQty: targetQty,
      foundQty,
      damagedQty,
    });
    updateEntry(item.id, {
      status: bal.derivedStatus,
      foundQty: bal.foundQty,
      damagedQty: bal.damagedQty,
      photoDataUrl,
    });
    showToast(`ถ่ายรูปยืนยัน #${item.itemNo} ${item.name} แล้ว ✓`);
  };

  const handleOpenNextUnverified = () => {
    if (!currentStage) return;
    const nextItem = currentStage.items.find((i) => !isItemPhotoVerified(i.id));
    if (nextItem) {
      openEditor(nextItem);
    }
  };

  const openEditor = (item: EquipmentItem) => {
    const entry = activeSession.entries[item.id];
    const targetQty = getTargetQtyForSession(item, activeSession, linkedCheckout);
    const initialFound = entry?.foundQty ?? targetQty;
    const initialDamaged = Math.min(
      entry?.damagedQty ??
        (activeSession.inspectionType === 'annual' ? item.defaultDamagedQty : 0),
      initialFound
    );
    const bal = calculateItemBalance({
      expectedQty: targetQty,
      foundQty: initialFound,
      damagedQty: initialDamaged,
    });

    // Hydrate per-unit serial checks (respecting exact units selected for this shoot!)
    const units = getSessionUnitsForItem(item, activeSession, linkedCheckout);
    const initialUnits: Record<string, UnitCheckResult> = {};
    if (entry?.unitChecks) {
      units.forEach((u) => {
        initialUnits[u.unitId] = entry.unitChecks?.[u.unitId] ?? { status: 'ok' };
      });
    } else {
      let remDamaged = bal.damagedQty;
      let remMissing = bal.missingQty;
      units.forEach((u) => {
        if (remDamaged > 0) {
          initialUnits[u.unitId] = {
            status: 'damaged',
            note: entry?.note || item.defaultNote || '',
          };
          remDamaged -= 1;
        } else if (remMissing > 0) {
          initialUnits[u.unitId] = { status: 'missing' };
          remMissing -= 1;
        } else {
          initialUnits[u.unitId] = { status: 'ok' };
        }
      });
    }

    setEditingItem(item);
    setEditFoundQty(bal.foundQty);
    setEditDamagedQty(bal.damagedQty);
    setEditUnitChecks(initialUnits);
    setEditNote(
      entry?.note ??
        (activeSession.inspectionType === 'annual' ? item.defaultNote ?? '' : '')
    );
    setEditPhoto(entry?.photoDataUrl);
  };

  const editingTargetQty = editingItem
    ? getTargetQtyForSession(editingItem, activeSession, linkedCheckout)
    : 0;

  const editingUnits = useMemo(
    () =>
      editingItem
        ? getSessionUnitsForItem(editingItem, activeSession, linkedCheckout)
        : [],
    [editingItem, activeSession, linkedCheckout]
  );

  const editingBalance = calculateItemBalance({
    expectedQty: editingTargetQty,
    foundQty: editFoundQty,
    damagedQty: editDamagedQty,
  });

  const handleUnitStatusChange = (unitId: string, status: UnitCheckStatus) => {
    setEditUnitChecks((prev) => {
      const next: Record<string, UnitCheckResult> = {
        ...prev,
        [unitId]: {
          ...prev[unitId],
          status,
          note: status === 'ok' ? undefined : prev[unitId]?.note,
        },
      };
      const summary = summarizeUnitChecks(editingUnits, next);
      setEditFoundQty(summary.foundQty);
      setEditDamagedQty(summary.damagedQty);
      return next;
    });
  };

  const handleUnitNoteChange = (unitId: string, note: string) => {
    setEditUnitChecks((prev) => ({
      ...prev,
      [unitId]: {
        status: prev[unitId]?.status ?? 'damaged',
        note,
      },
    }));
  };

  const editingMissingUnitPhotos = useMemo(() => {
    if (editingUnits.length <= 1) return 0;
    return editingUnits.filter((u) => {
      const res = editUnitChecks[u.unitId];
      if (res?.status === 'missing') return false;
      return !res?.photoDataUrl;
    }).length;
  }, [editingUnits, editUnitChecks]);

  const canSaveEdit =
    editingUnits.length > 1
      ? editingMissingUnitPhotos === 0
      : Boolean(editPhoto) || editingBalance.foundQty === 0;

  const handleSaveEdit = () => {
    if (!editingItem) return;
    if (!canSaveEdit) {
      showToast(
        editingUnits.length > 1
          ? `กรุณาถ่ายรูปยืนยันให้ครบทุกตัว (เหลืออีก ${editingMissingUnitPhotos} ตัว)`
          : 'กรุณาถ่ายรูปยืนยันอุปกรณ์ชิ้นนี้ก่อนบันทึก'
      );
      return;
    }
    const unitSummary =
      editingUnits.length > 1
        ? summarizeUnitChecks(editingUnits, editUnitChecks).issueSummary
        : '';
    const firstUnitPhoto =
      editingUnits.length > 1
        ? editingUnits
            .map((u) => editUnitChecks[u.unitId]?.photoDataUrl)
            .find(Boolean)
        : undefined;
    const finalNote = editNote.trim() || unitSummary || undefined;
    updateEntry(editingItem.id, {
      status: editingBalance.derivedStatus,
      foundQty: editingBalance.foundQty,
      damagedQty: editingBalance.damagedQty,
      unitChecks: editingUnits.length > 1 ? editUnitChecks : undefined,
      note: finalNote,
      photoDataUrl: editPhoto || firstUnitPhoto,
    });
    setEditingItem(null);
  };

  const handleResolveQrCode = (rawCode: string): EquipmentItem | null => {
    const clean = rawCode.trim().toUpperCase();
    if (!clean) return null;
    // Match exact item QR code (GC-001), item number, or per-unit Serial (GC-001-1 / custom SN)
    return (
      equipment.find((e) => {
        if (!e.active) return false;
        if (e.qrCode.toUpperCase() === clean) return true;
        if (`#${e.itemNo}` === clean || String(e.itemNo) === clean) return true;
        if (clean.startsWith(`${e.qrCode.toUpperCase()}-`)) return true;
        if (
          e.units?.some(
            (u) => u.serialNumber && u.serialNumber.toUpperCase() === clean
          )
        ) {
          return true;
        }
        return false;
      }) ?? null
    );
  };

  const handleScanSnapOk = (item: EquipmentItem, photoDataUrl: string) => {
    const targetQty = getTargetQtyForSession(
      item,
      activeSession,
      linkedCheckout
    );
    const units = getSessionUnitsForItem(item, activeSession, linkedCheckout);
    if (units.length > 1) {
      const existing = activeSession.entries[item.id];
      const nextChecks: Record<string, UnitCheckResult> = {
        ...(existing?.unitChecks ?? {}),
      };
      // Attach snapped photo to the first unphotographed unit (never lump all units into 1 photo!)
      const nextUnit =
        units.find(
          (u) =>
            nextChecks[u.unitId]?.status !== 'missing' &&
            !nextChecks[u.unitId]?.photoDataUrl
        ) ?? units[0];
      nextChecks[nextUnit.unitId] = {
        status: nextChecks[nextUnit.unitId]?.status ?? 'ok',
        note: nextChecks[nextUnit.unitId]?.note,
        photoDataUrl,
      };
      const summary = summarizeUnitChecks(units, nextChecks);
      const bal = calculateItemBalance({
        expectedQty: targetQty,
        foundQty: summary.foundQty,
        damagedQty: summary.damagedQty,
      });
      const verifiedCount = units.filter(
        (u) =>
          nextChecks[u.unitId]?.status === 'missing' ||
          Boolean(nextChecks[u.unitId]?.photoDataUrl)
      ).length;
      updateEntry(item.id, {
        status: bal.derivedStatus,
        foundQty: bal.foundQty,
        damagedQty: bal.damagedQty,
        unitChecks: nextChecks,
        photoDataUrl,
      });
      showToast(
        `บันทึกรูป ${nextUnit.label} ของ #${item.itemNo} ${item.name} แล้ว (${verifiedCount}/${units.length} ตัว)`
      );
      return;
    }

    updateEntry(item.id, {
      status: 'ok',
      foundQty: targetQty,
      damagedQty: 0,
      photoDataUrl,
    });
    showToast(`Scan & Snap ยืนยัน #${item.itemNo} ${item.name} แล้ว ✓`);
  };

  const handleScanSnapReportIssue = (
    item: EquipmentItem,
    photoDataUrl?: string
  ) => {
    openEditor(item);
    if (photoDataUrl) {
      setEditPhoto(photoDataUrl);
    }
  };

  const handleSignOff = async () => {
    setSigning(true);
    try {
      await signOffActiveSession();
    } finally {
      setSigning(false);
    }
  };

  const handleCopyPersonalSignLink = async (userId: string, name: string) => {
    const url = `${window.location.origin}${window.location.pathname}?sign=${encodeURIComponent(
      activeSession.id
    )}&u=${encodeURIComponent(userId)}`;
    const text = `รบกวน ${name.split(' ')[0]} กดยืนยันหลักฐานรอบ "${activeSession.title}" ที่ลิงก์นี้ครับ:\n${url}`;
    try {
      await navigator.clipboard.writeText(text);
      showToast(`คัดลอกลิงก์ยืนยันของ ${name.split(' ')[0]} แล้ว`);
    } catch {
      showToast('ไม่สามารถคัดลอกลิงก์ได้');
    }
  };

  const handleCopyGroupSignLink = async () => {
    const url = `${window.location.origin}${window.location.pathname}?sign=${encodeURIComponent(
      activeSession.id
    )}`;
    const names = pendingSigners.map((u) => u.name.split(' ')[0]).join(', ');
    const text = `📋 ตรวจเช็คอุปกรณ์ "${activeSession.title}" ครบแล้ว\nรบกวนทีมงาน (${names || 'ทุกคน'}) กดยืนยันหลักฐาน IP ที่ลิงก์นี้ครับ:\n${url}`;
    try {
      await navigator.clipboard.writeText(text);
      showToast('คัดลอกลิงก์กลุ่มส่ง LINE แล้ว');
    } catch {
      showToast('ไม่สามารถคัดลอกลิงก์ได้');
    }
  };

  const handleCompleteAndShare = async () => {
    completeActiveSession();
    try {
      await navigator.clipboard.writeText(
        formatLineSummary(equipment, activeSession)
      );
      showToast('ปิดรอบและคัดลอกสรุปส่ง LINE แล้ว');
    } catch {
      showToast('ปิดรอบเรียบร้อยแล้ว');
    }
    setSignOffOpen(false);
    onBack();
  };

  const stageRemaining = currentStage
    ? currentStage.total - currentStage.checked
    : 0;
  const stagePercent =
    currentStage && currentStage.total > 0
      ? Math.round((currentStage.checked / currentStage.total) * 100)
      : 0;

  const themeKey: ThemeKey =
    activeSession.inspectionType === 'annual'
      ? 'annual'
      : activeSession.phase === 'checkin'
      ? 'checkin'
      : 'checkout';
  const theme = MODE_THEMES[themeKey];

  return (
    <div className="space-y-4 pb-24">
      {/* 1. Native Centered Header: Back | Mode + Title | QR (scrolls naturally) */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <button
          type="button"
          onClick={onBack}
          aria-label="กลับหน้าแรก"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/95 text-[#187A82] shadow-sm ring-1 ring-white/60 active:scale-95 dark:bg-[#142523] dark:text-teal-300 dark:ring-teal-900"
        >
          <ArrowLeft size={19} weight="bold" />
        </button>

        <div className="min-w-0 flex-1 text-center">
          <span
            className={`inline-flex items-center whitespace-nowrap rounded-full px-3 py-0.5 text-[10.5px] font-extrabold leading-none ${theme.modePill}`}
          >
            {activeSession.inspectionType === 'annual'
              ? 'ตรวจประจำปี'
              : activeSession.phase === 'checkin'
              ? 'รับของคืน'
              : 'เบิกออกกอง'}
          </span>
          <h2 className="mt-1 truncate text-sm font-extrabold tracking-tight text-white drop-shadow-[0_1px_2px_rgba(12,68,62,0.28)]">
            {activeSession.title}
          </h2>
        </div>

        {editable ? (
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setOrderPrefill(null);
                setOrdersOpen(true);
              }}
              aria-label="ใบขอซื้อ / สั่งของเพิ่ม"
              title="ใบขอซื้อ / สั่งของเพิ่ม"
              className="relative flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-[#187A82] shadow-sm ring-1 ring-white/60 active:scale-95 dark:bg-[#142523] dark:text-teal-300 dark:ring-teal-900"
            >
              <ShoppingCartSimple size={19} weight="bold" />
              {activeSession.extraOrders.length > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-[#E0468F] px-1 text-[10px] font-black text-white">
                  {activeSession.extraOrders.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              aria-label="สแกน QR"
              className="pogo-orb flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-extrabold text-white active:scale-95"
            >
              <QrCode size={17} weight="bold" />
              QR
            </button>
          </div>
        ) : (
          <div className="h-10 w-10 shrink-0" />
        )}
      </div>

      {/* 2. Sticky Category Progress Node Track ONLY */}
      <div
        style={{ top: 'calc(62px + env(safe-area-inset-top))' }}
        className={`sticky z-20 -mx-5 space-y-1 border-b border-emerald-200/70 px-5 pb-2 pt-2 backdrop-blur-xl transition-colors duration-500 dark:border-teal-900/70 ${STICKY_SURFACE[themeKey]}`}
      >
        <div className="flex items-center justify-between gap-2 px-0.5 text-xs">
          <span className="truncate font-bold text-stone-700 dark:text-stone-200">
            หมวดที่ {currentStageIdx + 1}/{stages.length} · {currentStage?.label}
          </span>
          <div className="flex shrink-0 items-center gap-2">
            <span className="text-[11px] font-semibold tabular-nums text-[#187A82] dark:text-teal-300">
              รูปยืนยัน {totalVerifiedCount}/{scopedEquipment.length} ({totalVerifiedPercent}%)
            </span>
            <div className="flex items-center rounded-full bg-white p-0.5 ring-1 ring-emerald-200/90 dark:bg-zinc-900 dark:ring-teal-900">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="มุมมองแถว"
                className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
                  viewMode === 'list'
                    ? 'bg-[#187A82] text-white'
                    : 'text-slate-400'
                }`}
              >
                <ListBullets size={14} weight="bold" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="มุมมองกริด"
                className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-[#187A82] text-white'
                    : 'text-slate-400'
                }`}
              >
                <SquaresFour size={14} weight="bold" />
              </button>
            </div>
          </div>
        </div>

        <div className="no-scrollbar -mx-5 flex items-center overflow-x-auto px-5 py-1">
          {stages.map((st, idx) => {
            const isCurrent = st.category === currentStage?.category;
            const StageIcon = getCategoryIcon(st.category);
            const isPartialStage = st.checked > 0 && !st.done;

            return (
              <div key={st.category} className="flex shrink-0 items-center">
                <button
                  type="button"
                  onClick={() => jumpToStage(st.category)}
                  className="group flex flex-col items-center gap-1 px-1.5 active:scale-95"
                >
                  <span
                    className={`relative flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold transition-all duration-200 ${
                      st.done
                        ? theme.nodeDone
                        : isCurrent
                        ? theme.nodeActive
                        : `${theme.nodeIdle} ${isPartialStage ? theme.nodePartialRing : ''}`
                    }`}
                  >
                    {st.done ? (
                      <Check size={15} weight="bold" />
                    ) : (
                      <StageIcon
                        size={16}
                        weight={isCurrent ? 'fill' : 'duotone'}
                      />
                    )}
                  </span>
                  <span
                    className={`max-w-[64px] truncate text-[10px] leading-none transition-colors ${
                      isCurrent
                        ? 'font-bold text-stone-900 dark:text-stone-50'
                        : st.done
                        ? 'font-semibold text-stone-700 dark:text-stone-300'
                        : 'font-medium text-stone-500 dark:text-stone-400'
                    }`}
                  >
                    {st.label.split(' ')[0]}
                  </span>
                  <span className="text-[9px] tabular-nums leading-none text-stone-400">
                    {st.checked}/{st.total}
                  </span>
                </button>

                {/* Connecting Step Line */}
                {idx < stages.length - 1 && (
                  <span
                    aria-hidden="true"
                    className={`mb-5 h-[2px] w-4 rounded-full transition-colors duration-300 ${
                      st.done
                        ? theme.connectorDone
                        : 'bg-stone-200 dark:bg-zinc-800'
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* Clean 1-Row Brand / Custom Tag Filter (only shown when stage has 2+ tags) */}
        {stageTags.length >= 2 && (
          <div className="no-scrollbar -mx-5 flex items-center gap-1.5 overflow-x-auto px-5 pb-0.5 pt-1">
            <button
              type="button"
              onClick={() => setSelectedTag('all')}
              className={`min-h-[36px] shrink-0 rounded-full px-3 text-xs font-bold transition-colors active:scale-95 ${
                selectedTag === 'all'
                  ? 'bg-[#187A82] text-white dark:bg-[#24C49B] dark:text-[#082420]'
                  : 'bg-white/90 text-slate-600 ring-1 ring-emerald-200/80 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-teal-900'
              }`}
            >
              ทั้งหมด ({currentStage?.items.length ?? 0})
            </button>
            {stageTags.map((tag) => {
              const active = selectedTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSelectedTag(tag)}
                  className={`min-h-[36px] shrink-0 rounded-full px-3 text-xs font-bold transition-colors active:scale-95 ${
                    active
                      ? 'bg-[#187A82] text-white dark:bg-[#24C49B] dark:text-[#082420]'
                      : 'bg-white/90 text-slate-600 ring-1 ring-emerald-200/80 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-teal-900'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Unresolved Teammate Disputes Banner */}
      {unresolvedDisputes.length > 0 && (
        <div className="animate-fade-down space-y-2 rounded-2xl bg-pink-50/95 p-3.5 ring-1 ring-pink-300 dark:bg-pink-950/40 dark:ring-pink-800">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#D93B85]">
            <WarningCircle size={15} weight="fill" />
            เพื่อนร่วมทีมทักท้วงรายการ ({unresolvedDisputes.length})
          </div>
          {unresolvedDisputes.map((d) => (
            <div
              key={d.id}
              className="flex items-center justify-between gap-2 rounded-xl bg-white/90 px-3 py-2 text-xs dark:bg-zinc-900"
            >
              <span className="min-w-0 flex-1 text-slate-700 dark:text-slate-200">
                <strong>{d.userName.split(' ')[0]}:</strong> {d.message}
              </span>
              {editable && (
                <button
                  type="button"
                  onClick={() => resolveSessionDispute(activeSession.id, d.id)}
                  className="shrink-0 rounded-full bg-[#EEF9F2] px-2.5 py-1 text-[10.5px] font-bold text-[#187A82] active:scale-95"
                >
                  แก้ไขแล้ว ✓
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 3. Rapid-Tap Stage Deck (ALL 4-9 items of THIS stage visible at once — tap in ANY order!) */}
      {currentStage && (
        <div
          key={currentStage.category}
          className={`space-y-3 ${
            slideDir === 'right' ? 'animate-slide-right' : 'animate-slide-left'
          }`}
        >
          {/* Subtle Monochrome Stage Clear Banner */}
          {currentStage.done && (
            <div className="animate-stage-celebrate flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 shadow-xs ring-1 ring-stone-200/90 dark:bg-zinc-900 dark:ring-zinc-800">
              <div className="flex items-center gap-2.5">
                {allDone ? (
                  <Trophy
                    size={20}
                    weight="duotone"
                    className="shrink-0 text-emerald-600 dark:text-emerald-400"
                  />
                ) : (
                  <CheckCircle
                    size={20}
                    weight="fill"
                    className="shrink-0 text-emerald-600 dark:text-emerald-400"
                  />
                )}
                <div className="text-xs font-bold text-stone-900 dark:text-stone-100">
                  {allDone
                    ? 'ตรวจครบทุกหมวดแล้ว พร้อมยืนยันหลักฐาน'
                    : `หมวด "${currentStage.label}" ตรวจครบแล้ว`}
                </div>
              </div>
              {nextStage && (
                <button
                  type="button"
                  onClick={() => jumpToStage(nextStage.category)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-stone-900 px-3 py-1.5 text-xs font-bold text-white active:scale-95 dark:bg-stone-100 dark:text-stone-900"
                >
                  ถัดไป
                  <ArrowRight size={13} weight="bold" />
                </button>
              )}
            </div>
          )}

          {/* 2-Column Visual Gear Grid OR GrabMart/LINE MAN Horizontal Rows */}
          <div
            className={
              viewMode === 'list' ? 'space-y-2' : 'grid grid-cols-2 gap-2.5'
            }
          >
            {filteredStageItems.map((item) => {
              const entry = activeSession.entries[item.id];
              const status = entry?.status ?? 'pending';
              const targetQty = getTargetQtyForSession(
                item,
                activeSession,
                linkedCheckout
              );
              const units = getSessionUnitsForItem(
                item,
                activeSession,
                linkedCheckout
              );
              const unitProgress = getUnitPhotoProgress(
                item,
                targetQty,
                entry,
                units
              );
              const isMultiUnit = unitProgress.totalUnits > 1;
              const isVerified = unitProgress.allVerified;
              const isOk = status === 'ok' && isVerified;
              const isDamaged =
                status === 'damaged' || (entry?.damagedQty ?? 0) > 0;
              const isPartial = status === 'partial';
              const foundQty = entry?.foundQty ?? targetQty;
              const damagedQty = entry?.damagedQty ?? 0;
              const missingQty = Math.max(0, targetQty - foundQty);
              const brand = detectBrand(item.name);
              const unitSummary =
                units.length > 1 && entry?.unitChecks
                  ? summarizeUnitChecks(units, entry.unitChecks).issueSummary
                  : '';
              const displaySymptom = unitSummary || entry?.note || '';

              if (viewMode === 'list') {
                return (
                  <div
                    key={item.id}
                    className={`flex items-center gap-3 rounded-2xl p-2.5 transition-all ${
                      isOk
                        ? 'bg-[#F3FBF7] ring-2 ring-[#24C49B] dark:bg-teal-950/30 dark:ring-teal-500/70'
                        : isDamaged
                        ? 'bg-pink-50/80 ring-2 ring-[#EC4899]/80 dark:bg-pink-950/30 dark:ring-pink-700'
                        : isPartial
                        ? 'bg-amber-50/80 ring-2 ring-amber-400/80 dark:bg-amber-950/30 dark:ring-amber-700'
                        : 'bg-white shadow-2xs ring-1 ring-emerald-200/70 dark:bg-[#13201E] dark:ring-teal-900/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openEditor(item)}
                      className="relative shrink-0 active:scale-95"
                    >
                      <GearImage
                        item={item}
                        customPhotoUrl={entry?.photoDataUrl}
                        size="card"
                        className="!h-16 !w-16 !rounded-2xl"
                      />
                      <span
                        className={`absolute -right-1 -top-1 rounded-full px-1.5 py-0.5 text-[9.5px] font-black tabular-nums text-white ${
                          isDamaged
                            ? 'bg-[#E0468F]'
                            : isPartial || missingQty > 0
                            ? 'bg-amber-500'
                            : 'bg-[#187A82]'
                        }`}
                      >
                        ×{targetQty}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditor(item)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        {brand && (
                          <span className="rounded-full bg-[#EEF9F2] px-1.5 py-0.5 text-[9px] font-extrabold text-[#187A82] dark:bg-teal-950/70 dark:text-teal-300">
                            {brand.label}
                          </span>
                        )}
                        <span className="font-mono text-[10px] font-semibold text-slate-400">
                          #{item.itemNo}
                        </span>
                      </div>
                      <div className="mt-0.5 line-clamp-1 text-sm font-extrabold text-[#1E3A3A] dark:text-slate-100">
                        {item.name}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px]">
                        {isDamaged ? (
                          <span className="font-extrabold text-[#E0468F]">
                            ชำรุด {damagedQty}
                          </span>
                        ) : missingQty > 0 ? (
                          <span className="font-extrabold text-amber-600">
                            หาย {missingQty}
                          </span>
                        ) : isVerified ? (
                          <span className="font-extrabold text-[#188F7A] dark:text-teal-400">
                            {isMultiUnit
                              ? `ครบ ${unitProgress.totalUnits} ตัว ✓`
                              : 'ครบปกติ ✓'}
                          </span>
                        ) : (
                          <span className="font-semibold text-slate-400">
                            {isMultiUnit
                              ? `ถ่าย ${unitProgress.verifiedUnits}/${unitProgress.totalUnits} ตัว`
                              : 'รอถ่ายรูปยืนยัน'}
                          </span>
                        )}
                      </div>
                    </button>

                    {editable && (
                      <button
                        type="button"
                        onClick={() =>
                          isMultiUnit
                            ? openEditor(item)
                            : setCameraTarget({ mode: 'card', item })
                        }
                        className={`flex min-h-[40px] shrink-0 items-center gap-1 rounded-full px-3 text-xs font-extrabold active:scale-95 ${
                          isVerified
                            ? 'bg-[#EEF9F2] text-[#187A82] ring-1 ring-[#8EE0B9]/80 dark:bg-teal-950/60 dark:text-teal-300'
                            : 'pogo-btn-pink'
                        }`}
                      >
                        <Camera size={15} weight="fill" />
                        <span>
                          {isMultiUnit
                            ? `${unitProgress.verifiedUnits}/${unitProgress.totalUnits}`
                            : isVerified
                            ? 'มีรูป'
                            : 'ถ่าย'}
                        </span>
                      </button>
                    )}
                  </div>
                );
              }

              return (
                <div
                  key={item.id}
                  className={`relative flex flex-col justify-between overflow-hidden rounded-[22px] p-2.5 transition-all duration-200 ${
                    isOk
                      ? 'bg-[#F3FBF7] ring-2 ring-[#24C49B] dark:bg-teal-950/30 dark:ring-teal-500/70'
                      : isDamaged
                      ? 'bg-pink-50/80 ring-2 ring-[#EC4899]/80 dark:bg-pink-950/30 dark:ring-pink-700'
                      : isPartial
                      ? 'bg-amber-50/80 ring-2 ring-amber-400/80 dark:bg-amber-950/30 dark:ring-amber-700'
                      : 'bg-white shadow-[0_6px_18px_rgba(22,101,95,0.07)] ring-1 ring-emerald-200/70 dark:bg-[#13201E] dark:ring-teal-900/70'
                  }`}
                >
                  {/* Top Visual Product Thumbnail */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => openEditor(item)}
                      className="block w-full overflow-hidden rounded-2xl active:scale-[0.98]"
                    >
                      <GearImage
                        item={item}
                        customPhotoUrl={entry?.photoDataUrl}
                        size="card"
                      />
                    </button>

                    {/* Top-Left Photo-Verified Badge */}
                    {isVerified ? (
                      <span
                        title="ถ่ายรูปยืนยันแล้ว"
                        className={`animate-check-pop pointer-events-none absolute left-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full text-white shadow-sm ${
                          isDamaged
                            ? 'bg-[#E0468F]'
                            : isPartial
                            ? 'bg-amber-500'
                            : 'bg-gradient-to-br from-[#9BE285] to-[#24C49B]'
                        }`}
                      >
                        {isDamaged ? (
                          <WarningCircle size={14} weight="fill" />
                        ) : (
                          <Check size={13} weight="bold" />
                        )}
                      </span>
                    ) : (
                      <span className="pointer-events-none absolute left-1.5 top-1.5 rounded-full bg-white/90 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-slate-500 ring-1 ring-slate-200/80 dark:bg-zinc-900/90 dark:text-zinc-300">
                        #{item.itemNo}
                      </span>
                    )}

                    {/* Top-Right Prominent Quantity Callout Pill */}
                    <button
                      type="button"
                      onClick={() => openEditor(item)}
                      aria-label={`แก้ไขรายละเอียด ${item.name}`}
                      className={`absolute right-1.5 top-1.5 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-black tabular-nums text-white shadow-xs active:scale-95 ${
                        isDamaged
                          ? 'bg-[#E0468F]'
                          : isPartial || missingQty > 0
                          ? 'bg-amber-500'
                          : 'bg-[#187A82]'
                      }`}
                    >
                      {foundQty < targetQty
                        ? `${foundQty}/${targetQty} ชิ้น`
                        : `${targetQty} ชิ้น`}
                    </button>
                  </div>

                  {/* Callout Body: 1. Brand/Tag -> 2. Item Name -> 3. Unit Serial Dots & Symptom */}
                  <button
                    type="button"
                    onClick={() => openEditor(item)}
                    className="mt-2 flex flex-1 flex-col justify-start px-0.5 text-left active:opacity-80"
                  >
                    <div className="flex flex-wrap items-center gap-1">
                      {brand && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF9F2] px-1.5 py-0.5 text-[9px] font-extrabold tracking-wider text-[#187A82] dark:bg-teal-950/70 dark:text-teal-300">
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${brand.dotClass}`}
                          />
                          {brand.label}
                        </span>
                      )}
                      {item.ownerTag && (
                        <span className="rounded-full bg-amber-100/80 px-1.5 py-0.5 text-[9px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          {item.ownerTag}
                        </span>
                      )}
                      {(item.tags ?? []).slice(0, 1).map((t) => (
                        <span
                          key={t}
                          className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-600 dark:bg-zinc-800 dark:text-zinc-300"
                        >
                          {t}
                        </span>
                      ))}
                    </div>

                    <div className="mt-1 line-clamp-2 text-[13px] font-extrabold leading-snug text-[#1E3A3A] dark:text-slate-100">
                      {item.name}
                    </div>

                    {/* Multi-unit Serial Dots + Clear Status Summary */}
                    <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[10.5px]">
                      {units.length === 1 &&
                        activeSession.includedUnitIds?.[item.id]?.length === 1 && (
                          <span className="rounded-full bg-[#EEF9F2] px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#187A82] dark:bg-teal-950/60 dark:text-teal-300">
                            {units[0].serialNumber || units[0].label}
                          </span>
                        )}
                      {units.length > 1 && (
                        <div className="flex items-center gap-0.5">
                          {units.slice(0, 6).map((u, idx) => {
                            const uCheck = entry?.unitChecks?.[u.unitId];
                            const uSt = uCheck?.status;
                            const uHasPhoto = Boolean(uCheck?.photoDataUrl);
                            const dotColor =
                              uSt === 'damaged'
                                ? 'bg-[#E0468F]'
                                : uSt === 'missing'
                                ? 'bg-amber-400'
                                : uHasPhoto
                                ? 'bg-[#24C49B]'
                                : 'bg-slate-300 dark:bg-zinc-600';
                            return (
                              <span
                                key={u.unitId}
                                title={`#${idx + 1} ${u.serialNumber ?? ''}`}
                                className={`h-2.5 w-2.5 rounded-full ${dotColor}`}
                              />
                            );
                          })}
                          {units.length > 6 && (
                            <span className="text-[9.5px] font-bold text-slate-400">
                              +{units.length - 6}
                            </span>
                          )}
                        </div>
                      )}

                      {isDamaged ? (
                        <span className="font-extrabold text-[#E0468F]">
                          ชำรุด {damagedQty}
                          {missingQty > 0 ? ` · หาย ${missingQty}` : ''}
                        </span>
                      ) : missingQty > 0 ? (
                        <span className="font-extrabold text-amber-600">
                          หาย {missingQty}
                        </span>
                      ) : isVerified ? (
                        <span className="font-extrabold text-[#188F7A] dark:text-teal-400">
                          {isMultiUnit
                            ? `ครบ ${unitProgress.totalUnits} ตัว`
                            : 'ครบปกติ'}
                        </span>
                      ) : isMultiUnit ? (
                        <span className="font-bold text-[#187A82] dark:text-teal-300">
                          ถ่าย {unitProgress.verifiedUnits}/{unitProgress.totalUnits} ตัว
                        </span>
                      ) : (
                        <span className="font-semibold text-slate-400">
                          รอถ่ายรูปยืนยัน
                        </span>
                      )}
                    </div>

                    {/* Micro Symptom Line if damaged/missing/noted */}
                    {displaySymptom && (isDamaged || isPartial || missingQty > 0) && (
                      <p className="mt-1 line-clamp-1 text-[10px] font-medium text-[#C82874] dark:text-pink-300">
                        {displaySymptom}
                      </p>
                    )}
                  </button>

                  {/* Bottom Full-Width Roomy Action Pill (No Cramped Split Buttons!) */}
                  {editable && (
                    <div className="mt-2.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          isMultiUnit
                            ? openEditor(item)
                            : setCameraTarget({ mode: 'card', item })
                        }
                        className={`flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 text-xs font-extrabold whitespace-nowrap transition-transform active:scale-95 ${
                          isVerified
                            ? 'bg-[#EEF9F2] text-[#187A82] ring-1 ring-[#8EE0B9]/80 dark:bg-teal-950/60 dark:text-teal-300'
                            : 'pogo-btn-pink'
                        }`}
                      >
                        <Camera size={16} weight="fill" className="shrink-0" />
                        <span>
                          {isMultiUnit
                            ? isVerified
                              ? `ครบ ${unitProgress.totalUnits} ตัว ✓`
                              : `ถ่าย ${unitProgress.verifiedUnits}/${unitProgress.totalUnits} ตัว`
                            : isVerified
                            ? 'มีรูปแล้ว ✓'
                            : 'ถ่ายยืนยัน'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. Sticky Bottom Action Bar (Pokémon GO Pill Dock) */}
      {editable && (
        <div className="no-print pb-safe-dock fixed bottom-0 left-1/2 z-40 w-full max-w-md -translate-x-1/2 border-t border-emerald-200/75 bg-white/95 px-5 pt-3 backdrop-blur-xl dark:border-teal-900/70 dark:bg-[#0D1A18]/95">
          <div className="flex gap-2">
            {/* Locked until ALL items are checked WITH photo proof */}
            <button
              type="button"
              disabled={!allDone}
              onClick={() => setSignOffOpen(true)}
              title={
                allDone
                  ? 'ถ่ายรูปยืนยันครบทุกชิ้นแล้ว กดยืนยันหลักฐานและปิดรอบ'
                  : `ต้องถ่ายรูปยืนยันให้ครบทุกชิ้นก่อน (เหลืออีก ${scopedEquipment.length - totalVerifiedCount} ชิ้น)`
              }
              className={`flex min-h-[50px] items-center justify-center gap-1.5 rounded-full px-4 text-xs font-extrabold transition-all ${
                allDone
                  ? 'animate-check-pop pogo-btn-primary flex-1 text-sm active:scale-[0.985]'
                  : 'cursor-not-allowed bg-slate-100 text-slate-400 dark:bg-zinc-800/70 dark:text-zinc-500'
              }`}
            >
              {allDone ? (
                <>
                  <ShieldCheck size={19} weight="fill" />
                  ยืนยันหลักฐาน (IP) & ปิดรอบ
                </>
              ) : (
                <>
                  <LockSimple size={15} weight="bold" />
                  <span>ยืนยัน</span>
                </>
              )}
            </button>

            {/* Stage Primary Action */}
            {!allDone && currentStage && (
              stageRemaining > 0 ? (
                <button
                  type="button"
                  onClick={handleOpenNextUnverified}
                  className="pogo-btn-primary relative flex min-h-[50px] flex-1 items-center justify-center overflow-hidden rounded-full px-4 text-sm font-extrabold active:scale-[0.985]"
                >
                  <span className="relative z-10 flex items-center gap-2">
                    <Camera size={18} weight="fill" />
                    <span>ถ่ายยืนยันถัดไป (เหลือ {stageRemaining})</span>
                    {stagePercent > 0 && (
                      <span className="rounded-full bg-white/25 px-2 py-0.5 text-[10.5px] font-bold tabular-nums">
                        {stagePercent}%
                      </span>
                    )}
                  </span>
                </button>
              ) : (
                nextStage && (
                  <button
                    type="button"
                    onClick={() => jumpToStage(nextStage.category)}
                    className="pogo-btn-primary flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-full px-4 text-sm font-extrabold active:scale-[0.985]"
                  >
                    หมวดถัดไป: {nextStage.label}
                    <ArrowRight size={17} weight="bold" />
                  </button>
                )
              )
            )}
          </div>
        </div>
      )}

      {/* Unified Scan & Snap QR + Auto-Photo Drawer (Lazy Loaded) */}
      {qrOpen && (
        <Suspense fallback={null}>
          <QrScannerSheet
            open={qrOpen}
            onClose={() => setQrOpen(false)}
            onResolveCode={handleResolveQrCode}
            onConfirmOk={handleScanSnapOk}
            onReportIssue={handleScanSnapReportIssue}
            onOpenCameraForItem={(item) =>
              setCameraTarget({ mode: 'card', item })
            }
            stageLabel={currentStage?.label}
            stageItems={currentStage?.items ?? []}
            entries={activeSession.entries}
            pendingItems={(currentStage?.items ?? []).filter(
              (it) => !isItemPhotoVerified(it.id)
            )}
            checkedCount={currentStage?.checked ?? 0}
            totalCount={currentStage?.total ?? 0}
          />
        </Suspense>
      )}

      {/* Forensic IP Sign-Off & Close Drawer */}
      <BottomSheet
        open={signOffOpen}
        onClose={() => setSignOffOpen(false)}
        title="ยืนยันหลักฐาน & ส่งลิงก์ให้ทีม"
        subtitle={`ยืนยันแล้ว ${activeSession.signOffs.length}/${requiredSigners.length} คน · แยกลิงก์หน้าใครหน้ามัน`}
        size="lg"
        scrollable={false}
        footer={
          editable ? (
            !hasSignedOff ? (
              <button
                type="button"
                disabled={signing}
                onClick={() => void handleSignOff()}
                className="pogo-btn-primary flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full text-sm font-extrabold disabled:opacity-50"
              >
                <ShieldCheck size={18} weight="fill" />
                {signing
                  ? 'กำลังบันทึก IP...'
                  : `กดยืนยันหลักฐาน (${currentUser.name.split(' ')[0]})`}
              </button>
            ) : (
              <div className="space-y-2">
                {!allSignedOff && (
                  <button
                    type="button"
                    onClick={() => void handleCopyGroupSignLink()}
                    className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-[#EEF9F2] text-xs font-extrabold text-[#187A82] ring-1 ring-[#6AD8AE] active:scale-[0.985] dark:bg-teal-950/60 dark:text-teal-300"
                  >
                    <ShareNetwork size={16} weight="bold" />
                    คัดลอกลิงก์ส่งกลุ่ม LINE ({pendingSigners.length} คนที่เหลือ)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleCompleteAndShare()}
                  className="pogo-btn-primary flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full text-sm font-extrabold active:scale-[0.985]"
                >
                  <Copy size={18} weight="bold" />
                  ปิดรอบ & คัดลอกสรุปส่ง LINE
                </button>
              </div>
            )
          ) : undefined
        }
      >
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          {/* SECTION 1 (Fixed): Group Link Share Banner + Diffs */}
          {(!allSignedOff || checkinDiffs.length > 0) && (
            <div className="shrink-0 space-y-2">
              {!allSignedOff && (
                <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#EEF9F2] px-3.5 py-2.5 ring-1 ring-[#8EE0B9]/80 dark:bg-teal-950/40 dark:ring-teal-900">
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-[#187A82] dark:text-teal-300">
                      ส่งลิงก์ให้เพื่อนกดยืนยันเอง
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                      เด้งเข้าหน้ายืนยันของแต่ละคน + เก็บ IP เครื่องใครเครื่องมัน
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyGroupSignLink()}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[11px] font-bold text-[#187A82] shadow-2xs ring-1 ring-emerald-200 active:scale-95 dark:bg-zinc-900 dark:text-teal-300"
                  >
                    <LinkSimple size={13} weight="bold" />
                    ลิงก์กลุ่ม
                  </button>
                </div>
              )}

              {checkinDiffs.length > 0 && (
                <div className="rounded-2xl bg-pink-50/90 p-3 ring-1 ring-pink-200 dark:bg-pink-950/40 dark:ring-pink-900">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#D93B85] dark:text-pink-300">
                    <WarningCircle size={15} weight="fill" />
                    สรุปยอดต่างจากตอนเบิกออก ({checkinDiffs.length} รายการ)
                  </div>
                  <ul className="mt-1 space-y-0.5 text-xs text-slate-700 dark:text-pink-200">
                    {checkinDiffs.map((d) => (
                      <li key={d.equipmentId}>
                        #{d.itemNo} {d.name}:{' '}
                        {d.missingDelta > 0 && `หาย ${d.missingDelta} ชิ้น `}
                        {d.newDamageDelta > 0 &&
                          `ชำรุดเพิ่ม ${d.newDamageDelta} ชิ้น`}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* SECTION 2 (Bounded Independent Scroll): Team Roster + Extra Orders */}
          <ScrollSection
            deps={[
              signOffOpen,
              activeSession.signOffs.length,
              activeSession.extraOrders.length,
            ]}
            header={
              <div className="flex items-center justify-between text-xs font-extrabold text-[#187A82] dark:text-teal-300">
                <span>รายชื่อผู้ยืนยัน ({activeSession.signOffs.length}/{requiredSigners.length} คน)</span>
                <span className="text-[10.5px] font-semibold text-slate-400">
                  สั่งเพิ่ม {activeSession.extraOrders.length}
                </span>
              </div>
            }
          >
            <div className="space-y-2">
              {requiredSigners.map((member) => {
                const proof = activeSession.signOffs.find(
                  (so) => so.userId === member.id
                );
                const isMe = member.id === currentUser.id;

                return (
                  <div
                    key={member.id}
                    className={`rounded-2xl p-3 ring-1 ${
                      proof
                        ? 'bg-white ring-[#8EE0B9] dark:bg-teal-950/35 dark:ring-teal-900'
                        : 'bg-white/90 ring-emerald-100 dark:bg-zinc-800/50 dark:ring-zinc-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${
                            proof
                              ? 'bg-gradient-to-br from-[#9BE285] to-[#24C49B] text-white'
                              : 'bg-[#EEF9F2] text-slate-500 ring-1 ring-emerald-200/70 dark:bg-zinc-900 dark:text-slate-300'
                          }`}
                        >
                          {member.avatarInitials}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-[#1E3A3A] dark:text-slate-100">
                            {member.name}
                            {isMe && (
                              <span className="ml-1 text-[10px] font-semibold text-[#188F7A]">
                                (คุณ)
                              </span>
                            )}
                          </div>
                          {proof ? (
                            <div className="mt-0.5 flex flex-wrap gap-x-2.5 text-[10.5px] text-slate-500">
                              <span className="inline-flex items-center gap-0.5 font-mono font-semibold text-[#188F7A]">
                                <GlobeHemisphereWest size={11} />
                                {proof.ipAddress}
                              </span>
                              <span className="inline-flex items-center gap-0.5">
                                <DeviceMobile size={11} />
                                {proof.deviceInfo}
                              </span>
                            </div>
                          ) : (
                            <div className="text-[10.5px] text-slate-400">
                              รอยืนยันหลักฐาน
                            </div>
                          )}
                        </div>
                      </div>

                      {proof ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-to-r from-[#9BE285] to-[#24C49B] px-2.5 py-1 text-[10.5px] font-extrabold text-white">
                          <CheckCircle size={12} weight="fill" />
                          ยืนยันแล้ว
                        </span>
                      ) : !isMe ? (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyPersonalSignLink(
                                member.id,
                                member.name
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-full bg-[#EEF9F2] px-2.5 py-1 text-[10.5px] font-bold text-[#187A82] ring-1 ring-emerald-200 active:scale-95 dark:bg-zinc-900 dark:text-teal-300"
                          >
                            <LinkSimple size={12} weight="bold" />
                            ส่งลิงก์
                          </button>
                          {onOpenSignPreview && (
                            <button
                              type="button"
                              onClick={() => {
                                setSignOffOpen(false);
                                onOpenSignPreview(activeSession.id, member.id);
                              }}
                              title={`ทดลองเปิดหน้ายืนยันของ ${member.name.split(' ')[0]}`}
                              className="rounded-full bg-[#187A82] px-2.5 py-1 text-[10.5px] font-bold text-white active:scale-95"
                            >
                              เปิดดู
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-800">
                          รอคุณกด
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Mini Procurement Trigger inside bounded scroll */}
            <div className="flex items-center justify-between gap-2 rounded-2xl bg-white p-3 ring-1 ring-emerald-100 dark:bg-zinc-900 dark:ring-teal-900">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#187A82] dark:text-teal-300">
                  <ShoppingCartSimple size={14} weight="fill" />
                  ใบขอซื้อ / สั่งของเพิ่ม ({activeSession.extraOrders.length})
                </div>
                <div className="text-[10.5px] text-slate-400">
                  ระบุงบประมาณ ความเร่งด่วน และติดตามสถานะรับเข้าคลัง
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOrderPrefill(null);
                  setOrdersOpen(true);
                }}
                className="shrink-0 rounded-full bg-[#EEF9F2] px-3 py-1.5 text-[11px] font-extrabold text-[#187A82] ring-1 ring-[#6AD8AE] active:scale-95 dark:bg-teal-950/60 dark:text-teal-300"
              >
                จัดการรายการ
              </button>
            </div>
          </ScrollSection>
        </div>
      </BottomSheet>

      {/* Upgraded Mini Procurement Drawer */}
      <ExtraOrdersSheet
        open={ordersOpen}
        onClose={() => setOrdersOpen(false)}
        orders={activeSession.extraOrders}
        editable={editable}
        prefill={orderPrefill}
        onAddOrder={addExtraOrder}
        onUpdateStatus={updateExtraOrderStatus}
        onRemoveOrder={removeExtraOrder}
      />

      {/* Pokémon GO Venusaur-Style Gear Detail & Inspection Modal (Compact 1-Screen) */}
      {editingItem &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingItem.name}
            className="fixed inset-0 z-[75] flex flex-col items-center justify-end bg-gradient-to-b from-[#35A99B] via-[#7FD9A2] to-[#B6E67A] sm:justify-center"
          >
            <div className="no-scrollbar relative flex h-full w-full max-w-md flex-col overflow-y-auto px-4 pb-20 pt-3.5">
              {/* Top CP-Style Header */}
              <div className="flex items-center justify-between text-white">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-extrabold ring-1 ring-white/35">
                  #{editingItem.itemNo}
                </span>
                <div className="flex items-baseline gap-1">
                  <span className="text-[11px] font-bold tracking-wider opacity-90">
                    QTY
                  </span>
                  <span className="text-2xl font-black tabular-nums drop-shadow-xs">
                    ×{editingTargetQty}
                  </span>
                </div>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-amber-300 ring-1 ring-white/30">
                  <Star size={16} weight="fill" />
                </span>
              </div>

              {/* Hero Product Photo Overlapping the White Card */}
              <div className="relative z-10 mx-auto -mb-8 mt-1.5 flex h-28 w-40 items-center justify-center rounded-[24px] bg-white p-2.5 shadow-[0_12px_26px_rgba(14,84,74,0.2)] ring-4 ring-white/80">
                <GearImage
                  item={editingItem}
                  customPhotoUrl={editPhoto}
                  size="card"
                  className="!h-full !w-full !ring-0"
                />
              </div>

              {/* Main White Pokémon Detail Card */}
              <div className="pogo-card space-y-2.5 px-4 pb-4 pt-10 text-center">
                <div>
                  <h3 className="text-lg font-black leading-snug tracking-tight text-[#1E3A3A] dark:text-white">
                    {editingItem.name}
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5">
                    {detectBrand(editingItem.name) && (
                      <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-[10.5px] font-extrabold text-white">
                        {detectBrand(editingItem.name)?.label}
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold text-white ${
                        editingBalance.damagedQty > 0
                          ? 'bg-[#E0468F]'
                          : editingBalance.missingQty > 0
                          ? 'bg-amber-500'
                          : 'bg-[#36C98C]'
                      }`}
                    >
                      {editingBalance.damagedQty > 0
                        ? `ชำรุด ${editingBalance.damagedQty}`
                        : editingBalance.missingQty > 0
                        ? `หาย ${editingBalance.missingQty}`
                        : `พร้อมใช้ ${editingBalance.usableQty}/${editingTargetQty}`}
                    </span>
                  </div>
                </div>

                {/* 3-Column Compact Metadata Strip */}
                <div className="grid grid-cols-3 border-y border-emerald-100 py-2 text-center dark:border-teal-900/60">
                  <div>
                    <div className="font-mono text-[11.5px] font-extrabold text-[#1E3A3A] dark:text-slate-100">
                      {editingItem.qrCode}
                    </div>
                    <div className="text-[9.5px] font-semibold uppercase text-slate-400">
                      QR CODE
                    </div>
                  </div>
                  <div className="border-x border-emerald-100 px-1 dark:border-teal-900/60">
                    <div className="truncate text-[11.5px] font-extrabold text-[#187A82] dark:text-teal-300">
                      {CATEGORY_LABELS[editingItem.category].split(' ')[0]}
                    </div>
                    <div className="text-[9.5px] font-semibold uppercase text-slate-400">
                      CATEGORY
                    </div>
                  </div>
                  <div>
                    <div className="text-[11.5px] font-extrabold tabular-nums text-[#1E3A3A] dark:text-slate-100">
                      {editingItem.expectedQty} ชิ้น
                    </div>
                    <div className="text-[9.5px] font-semibold uppercase text-slate-400">
                      STOCK
                    </div>
                  </div>
                </div>

                {/* Live HP-Style Readiness Bar */}
                <div className="space-y-1 text-left">
                  <div className="flex items-center justify-between text-[11.5px] font-bold">
                    <span className="text-[#187A82] dark:text-teal-300">
                      {editingBalance.usableQty} / {editingTargetQty} ใช้งานได้
                    </span>
                    <span className="tabular-nums text-slate-400">
                      ชำรุด {editingBalance.damagedQty} · หาย{' '}
                      {editingBalance.missingQty}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#E3F4EC] dark:bg-teal-950">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        editingBalance.damagedQty > 0
                          ? 'bg-[#E0468F]'
                          : 'bg-gradient-to-r from-[#9BE285] to-[#24C49B]'
                      }`}
                      style={{
                        width: `${
                          editingTargetQty > 0
                            ? Math.round(
                                (editingBalance.usableQty / editingTargetQty) *
                                  100
                              )
                            : 100
                        }%`,
                      }}
                    />
                  </div>
                </div>

                {/* Per-Unit Serial & Individual Photo Checklist (Multi-Unit) OR Quick Status Pills (Single-Unit) */}
                {editingUnits.length > 1 ? (
                  <div className="space-y-2 text-left">
                    <div className="flex items-center justify-between px-0.5 text-xs font-extrabold text-[#187A82] dark:text-teal-300">
                      <span>
                        เช็ค &amp; ถ่ายรูปแยกทีละตัว ({editingUnits.length - editingMissingUnitPhotos}/
                        {editingUnits.length})
                      </span>
                      <span className="text-[11px] font-semibold text-slate-400">
                        แยก 1 รูปต่อ 1 ตัว
                      </span>
                    </div>
                    <div className="subtle-scrollbar max-h-64 space-y-2.5 overflow-y-auto px-0.5 py-0.5">
                      {editingUnits.map((u, idx) => {
                        const res = editUnitChecks[u.unitId] ?? { status: 'ok' };
                        const uPhoto = res.photoDataUrl;
                        return (
                          <div
                            key={u.unitId}
                            className={`space-y-2.5 rounded-2xl p-3 ring-1 transition-colors ${
                              res.status === 'damaged'
                                ? 'bg-pink-50/75 ring-pink-200 dark:bg-pink-950/30 dark:ring-pink-900'
                                : res.status === 'missing'
                                ? 'bg-amber-50/75 ring-amber-200 dark:bg-amber-950/30 dark:ring-amber-900'
                                : uPhoto
                                ? 'bg-[#EEF9F2] ring-[#6AD8AE] dark:bg-teal-950/50 dark:ring-teal-700'
                                : 'bg-[#F4FBF7] ring-emerald-100 dark:bg-teal-950/40 dark:ring-teal-900'
                            }`}
                          >
                            {/* Row 1: Unit Identity + Roomy Photo Action */}
                            <div className="flex items-center justify-between gap-2.5">
                              <div className="min-w-0">
                                <div className="text-sm font-extrabold text-[#1E3A3A] dark:text-slate-100">
                                  ตัวที่ {idx + 1}
                                </div>
                                <div className="truncate font-mono text-xs font-semibold text-slate-500 dark:text-slate-400">
                                  {u.serialNumber || u.label}
                                </div>
                              </div>

                              {res.status !== 'missing' &&
                                (uPhoto ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCameraTarget({
                                        mode: 'unit',
                                        item: editingItem,
                                        unitId: u.unitId,
                                        unitLabel: `ตัวที่ ${idx + 1} (${u.serialNumber || u.label})`,
                                      })
                                    }
                                    className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-full bg-white py-1 pl-1.5 pr-3 text-xs font-extrabold text-[#187A82] ring-1 ring-[#6AD8AE] active:scale-95 dark:bg-zinc-900 dark:text-teal-300"
                                  >
                                    <img
                                      src={uPhoto}
                                      alt={`ตัวที่ ${idx + 1}`}
                                      className="h-8 w-8 rounded-full object-cover"
                                    />
                                    <span>ถ่ายใหม่</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCameraTarget({
                                        mode: 'unit',
                                        item: editingItem,
                                        unitId: u.unitId,
                                        unitLabel: `ตัวที่ ${idx + 1} (${u.serialNumber || u.label})`,
                                      })
                                    }
                                    className="pogo-btn-pink inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-extrabold active:scale-95"
                                  >
                                    <Camera size={16} weight="fill" />
                                    ถ่ายรูปตัวที่ {idx + 1}
                                  </button>
                                ))}
                            </div>

                            {/* Row 2: Clean Full-Width 3-Col Status Bar */}
                            <div className="grid grid-cols-3 gap-1.5">
                              {(
                                [
                                  { id: 'ok', label: 'ปกติ' },
                                  { id: 'damaged', label: 'ชำรุด' },
                                  { id: 'missing', label: 'หาย' },
                                ] as const
                              ).map((opt) => (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() =>
                                    handleUnitStatusChange(u.unitId, opt.id)
                                  }
                                  className={`min-h-[38px] rounded-full text-xs font-extrabold transition-colors active:scale-95 ${
                                    res.status === opt.id
                                      ? opt.id === 'ok'
                                        ? 'bg-[#24C49B] text-white'
                                        : opt.id === 'damaged'
                                        ? 'bg-[#E0468F] text-white'
                                        : 'bg-amber-500 text-white'
                                      : 'bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-700'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>

                            {res.status !== 'ok' && (
                              <input
                                type="text"
                                value={res.note ?? ''}
                                onChange={(e) =>
                                  handleUnitNoteChange(u.unitId, e.target.value)
                                }
                                placeholder={`ระบุอาการ/สาเหตุของตัวที่ ${idx + 1}...`}
                                className="h-10 w-full rounded-xl bg-white px-3 text-xs text-[#1E3A3A] ring-1 ring-pink-200/80 outline-none focus:ring-[#E0468F] dark:bg-zinc-900 dark:text-white"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Single-Unit Quick Status Pills */}
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'ok', label: 'ครบปกติ' },
                          { id: 'partial', label: 'หาย' },
                          { id: 'damaged', label: 'ชำรุด' },
                        ] as const
                      ).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            if (st.id === 'ok') {
                              setEditFoundQty(editingTargetQty);
                              setEditDamagedQty(0);
                            } else if (st.id === 'partial') {
                              setEditFoundQty(0);
                              setEditDamagedQty(0);
                            } else {
                              setEditFoundQty(Math.max(1, editingTargetQty));
                              setEditDamagedQty(Math.max(1, editingTargetQty));
                            }
                          }}
                          className={`min-h-[38px] rounded-full text-xs font-extrabold transition-all active:scale-95 ${
                            editingBalance.derivedStatus === st.id
                              ? st.id === 'ok'
                                ? 'pogo-btn-primary'
                                : st.id === 'damaged'
                                ? 'pogo-btn-pink'
                                : 'bg-amber-400 text-white shadow-sm'
                              : 'bg-[#EEF9F2] text-[#187A82] dark:bg-teal-950/60 dark:text-teal-300'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>

                    {/* Compact Steppers */}
                    <div className="grid grid-cols-2 gap-2 text-left">
                      <div className="rounded-2xl bg-[#F3FBF7] p-2.5 ring-1 ring-emerald-100 dark:bg-teal-950/40 dark:ring-teal-900">
                        <div className="text-[10.5px] font-bold text-[#187A82] dark:text-teal-300">
                          พบจริง
                        </div>
                        <div className="mt-1.5 flex items-center justify-between">
                          <button
                            type="button"
                            disabled={editFoundQty <= 0}
                            onClick={() => {
                              const nextFound = Math.max(0, editFoundQty - 1);
                              setEditFoundQty(nextFound);
                              if (editDamagedQty > nextFound) {
                                setEditDamagedQty(nextFound);
                              }
                            }}
                            className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#187A82] shadow-2xs ring-1 ring-emerald-200 active:scale-90 disabled:opacity-35 dark:bg-zinc-900 dark:text-teal-300"
                          >
                            <Minus size={14} weight="bold" />
                          </button>
                          <span className="text-base font-black tabular-nums text-[#1E3A3A] dark:text-white">
                            {editingBalance.foundQty}
                          </span>
                          <button
                            type="button"
                            onClick={() => setEditFoundQty((v) => v + 1)}
                            className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#187A82] shadow-2xs ring-1 ring-emerald-200 active:scale-90 dark:bg-zinc-900 dark:text-teal-300"
                          >
                            <Plus size={14} weight="bold" />
                          </button>
                        </div>
                      </div>

                      <div className="rounded-2xl bg-pink-50/70 p-2.5 ring-1 ring-pink-100 dark:bg-pink-950/30 dark:ring-pink-900/50">
                        <div className="text-[10.5px] font-bold text-[#D93B85] dark:text-pink-300">
                          ชำรุด
                        </div>
                        <div className="mt-1.5 flex items-center justify-between">
                          <button
                            type="button"
                            disabled={editingBalance.damagedQty <= 0}
                            onClick={() =>
                              setEditDamagedQty((v) => Math.max(0, v - 1))
                            }
                            className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#D93B85] shadow-2xs ring-1 ring-pink-200 active:scale-90 disabled:opacity-35 dark:bg-zinc-900 dark:text-pink-300"
                          >
                            <Minus size={14} weight="bold" />
                          </button>
                          <span className="text-base font-black tabular-nums text-[#E0468F]">
                            {editingBalance.damagedQty}
                          </span>
                          <button
                            type="button"
                            disabled={
                              editingBalance.damagedQty >= editingBalance.foundQty
                            }
                            onClick={() =>
                              setEditDamagedQty((v) =>
                                Math.min(editingBalance.foundQty, v + 1)
                              )
                            }
                            className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#D93B85] shadow-2xs ring-1 ring-pink-200 active:scale-90 disabled:opacity-35 dark:bg-zinc-900 dark:text-pink-300"
                          >
                            <Plus size={14} weight="bold" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {/* Compact 1-Line Note + Optional Quick Replacement Order */}
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    placeholder="หมายเหตุรวม / อาการชำรุด..."
                    className="h-9.5 min-w-0 flex-1 rounded-2xl bg-[#F4FBF7] px-3 text-xs text-[#1E3A3A] ring-1 ring-emerald-200/80 outline-none focus:ring-2 focus:ring-[#24C49B] dark:bg-zinc-900 dark:text-white dark:ring-teal-900"
                  />
                  {editable &&
                    (editingBalance.damagedQty > 0 ||
                      editingBalance.missingQty > 0) && (
                      <button
                        type="button"
                        onClick={() => {
                          setOrderPrefill({
                            name: editingItem.name,
                            qty: Math.max(
                              1,
                              editingBalance.damagedQty +
                                editingBalance.missingQty
                            ),
                            linkedEquipmentId: editingItem.id,
                            note:
                              editNote.trim() ||
                              `ทดแทนรายการ #${editingItem.itemNo}`,
                          });
                          setOrdersOpen(true);
                        }}
                        className="inline-flex h-9.5 shrink-0 items-center gap-1 rounded-2xl bg-pink-50 px-2.5 text-[10.5px] font-extrabold text-[#D93B85] ring-1 ring-pink-200 active:scale-95"
                      >
                        <ShoppingCartSimple size={13} weight="bold" />
                        ขอซื้อทดแทน
                      </button>
                    )}
                </div>

                {/* Mandatory Photo Evidence + Save CTA (Per-Unit aware!) */}
                <div className="flex items-center gap-2">
                  {editingUnits.length <= 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setCameraTarget({ mode: 'editor', item: editingItem })
                      }
                      className={`flex min-h-[46px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full px-4 text-xs font-extrabold active:scale-95 ${
                        editPhoto
                          ? 'bg-[#EEF9F2] text-[#187A82] ring-1 ring-[#6AD8AE] dark:bg-teal-950/60 dark:text-teal-300'
                          : 'pogo-btn-pink'
                      }`}
                    >
                      <Camera size={16} weight="fill" />
                      {editPhoto ? 'ถ่ายใหม่' : 'ถ่ายรูปยืนยัน *'}
                    </button>
                  )}

                  {editable && (
                    <button
                      type="button"
                      disabled={!canSaveEdit}
                      onClick={handleSaveEdit}
                      className={`flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-full text-xs font-extrabold transition-all active:scale-[0.98] ${
                        canSaveEdit
                          ? 'pogo-btn-primary text-sm'
                          : 'cursor-not-allowed bg-slate-100 text-slate-400 dark:bg-zinc-800 dark:text-zinc-500'
                      }`}
                    >
                      {!canSaveEdit && <LockSimple size={15} weight="bold" />}
                      {canSaveEdit
                        ? editingUnits.length > 1
                          ? `บันทึกครบทั้ง ${editingUnits.length} ตัว ✓`
                          : 'บันทึกสถานะอุปกรณ์'
                        : editingUnits.length > 1
                        ? `เหลือถ่ายรูปอีก ${editingMissingUnitPhotos} ตัว`
                        : 'ถ่ายรูปยืนยันก่อนบันทึก'}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Iconic Pokémon GO Floating Circular Teal Close Button */}
            <button
              type="button"
              onClick={() => setEditingItem(null)}
              aria-label="ปิดหน้าต่างรายละเอียด"
              className="pogo-orb fixed bottom-4 left-1/2 z-20 flex h-12 w-12 -translate-x-1/2 items-center justify-center rounded-full text-white transition-transform active:scale-90"
            >
              <X size={22} weight="bold" />
            </button>
          </div>,
          document.body
        )}

      {/* Instant In-App Live Camera Shutter (Per-Unit aware!) */}
      <CameraCaptureModal
        open={Boolean(cameraTarget)}
        title={
          cameraTarget
            ? cameraTarget.unitLabel
              ? `#${cameraTarget.item.itemNo} ${cameraTarget.item.name} · ${cameraTarget.unitLabel}`
              : `#${cameraTarget.item.itemNo} ${cameraTarget.item.name}`
            : ''
        }
        subtitle={
          cameraTarget
            ? cameraTarget.unitLabel
              ? 'ถ่ายรูปยืนยันเฉพาะตัวนี้ · แตะปุ่มสีเขียวเพื่อบันทึก'
              : `จำนวน ${getTargetQtyForSession(
                  cameraTarget.item,
                  activeSession,
                  linkedCheckout
                )} ชิ้น · แตะปุ่มสีเขียวเพื่อถ่ายยืนยันทันที`
            : undefined
        }
        onCapture={handleCameraCaptured}
        onClose={() => setCameraTarget(null)}
      />
    </div>
  );
}
