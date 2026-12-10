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
  ArrowLeft,
  ShieldCheck,
  GlobeHemisphereWest,
  DeviceMobile,
  ListBullets,
} from '@phosphor-icons/react';
import { useAppStore } from '../store/useAppStore';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  EquipmentCategory,
  EquipmentItem,
  InspectionItemStatus,
} from '../types/inventory';
import {
  computeSessionStats,
  formatLineSummary,
  getSessionEquipment,
  getSessionModeLabel,
} from '../utils/inspection';
import { canInspect } from '../utils/rbac';
import { BottomSheet } from '../components/ui/BottomSheet';
import { QrScannerSheet } from '../components/qr/QrScannerSheet';

type FilterChip = 'all' | 'pending' | 'damaged' | EquipmentCategory;

interface InspectionPageProps {
  onBack: () => void;
}

export function InspectionPage({ onBack }: InspectionPageProps) {
  const {
    equipment,
    activeSession,
    currentUser,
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
    canInspect(currentUser.role) && activeSession.status === 'in_progress';

  const [filter, setFilter] = useState<FilterChip>('all');
  const [query, setQuery] = useState('');
  const [signing, setSigning] = useState(false);

  // Only 3 focused drawers: QR Scanner, Item Detail, Optional Summary/Extras
  const [qrOpen, setQrOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<EquipmentItem | null>(null);

  // Item edit state
  const [editStatus, setEditStatus] = useState<InspectionItemStatus>('ok');
  const [editFoundQty, setEditFoundQty] = useState(1);
  const [editDamagedQty, setEditDamagedQty] = useState(0);
  const [editNote, setEditNote] = useState('');
  const [editPhoto, setEditPhoto] = useState<string | undefined>(undefined);

  // Extra order state
  const [extraName, setExtraName] = useState('');
  const [extraQty, setExtraQty] = useState(1);

  const activeEquipment = useMemo(
    () =>
      getSessionEquipment(equipment, activeSession).sort(
        (a, b) => a.itemNo - b.itemNo
      ),
    [equipment, activeSession]
  );

  const stats = useMemo(
    () => computeSessionStats(equipment, activeSession),
    [equipment, activeSession]
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeEquipment.filter((item) => {
      const entry = activeSession.entries[item.id];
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
  }, [activeEquipment, activeSession.entries, filter, query]);

  const groupedByCategory = useMemo(() => {
    const map = new Map<EquipmentCategory, EquipmentItem[]>();
    for (const cat of CATEGORY_ORDER) {
      const items = filteredItems.filter((i) => i.category === cat);
      if (items.length > 0) map.set(cat, items);
    }
    return map;
  }, [filteredItems]);

  const hasSignedOff = activeSession.signOffs.some(
    (s) => s.userId === currentUser.id
  );

  const openItemEditor = (item: EquipmentItem) => {
    const entry = activeSession.entries[item.id];
    setEditingItem(item);
    setEditStatus(entry?.status ?? 'pending');
    setEditFoundQty(entry?.foundQty ?? item.expectedQty);
    setEditDamagedQty(entry?.damagedQty ?? item.defaultDamagedQty);
    setEditNote(entry?.note ?? item.defaultNote ?? '');
    setEditPhoto(entry?.photoDataUrl);
  };

  const handleSaveItemEdit = () => {
    if (!editingItem) return;
    updateEntry(editingItem.id, {
      status: editStatus,
      foundQty: editFoundQty,
      damagedQty: editDamagedQty,
      note: editNote.trim() || undefined,
      photoDataUrl: editPhoto,
    });
    setEditingItem(null);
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
    const item = markByQrCode(code);
    if (!item) return { ok: false, message: `ไม่พบรหัส "${code}"` };
    return { ok: true, message: `ติ๊กครบแล้ว: #${item.itemNo} ${item.name}` };
  };

  const handleSignOff = async () => {
    setSigning(true);
    try {
      await signOffActiveSession();
    } finally {
      setSigning(false);
    }
  };

  const handleFinishAndShare = async () => {
    completeActiveSession();
    try {
      await navigator.clipboard.writeText(
        formatLineSummary(equipment, activeSession)
      );
      showToast('ปิดรอบและคัดลอกสรุปส่ง LINE แล้ว');
    } catch {
      showToast('ปิดรอบเรียบร้อยแล้ว');
    }
    onBack();
  };

  const handleAddExtra = (e: React.FormEvent) => {
    e.preventDefault();
    if (!extraName.trim()) return;
    addExtraOrder({ name: extraName, qty: extraQty });
    setExtraName('');
    setExtraQty(1);
  };

  return (
    <div className="space-y-4">
      {/* Slim Focused Header: Back + Title + Progress + Optional Details */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-9 items-center gap-1 rounded-full bg-white px-3 text-xs font-semibold text-zinc-800 ring-1 ring-zinc-200/80 active:scale-95 dark:bg-zinc-900 dark:text-zinc-200 dark:ring-zinc-800"
          >
            <ArrowLeft size={14} weight="bold" />
            หน้าแรก
          </button>

          <button
            type="button"
            onClick={() => setDetailsOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-semibold text-zinc-700 ring-1 ring-zinc-200/80 active:scale-95 dark:bg-zinc-900 dark:text-zinc-200 dark:ring-zinc-800"
          >
            <ListBullets size={15} />
            หลักฐาน ({activeSession.signOffs.length}) / สั่งเพิ่ม
          </button>
        </div>

        <div className="rounded-2xl bg-white p-3.5 ring-1 ring-zinc-200/80 dark:bg-zinc-900 dark:ring-zinc-800">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-zinc-500">
                {getSessionModeLabel(activeSession)} • {activeSession.shootDate}
              </div>
              <h2 className="truncate text-[15px] font-bold text-zinc-900 dark:text-zinc-50">
                {activeSession.title}
              </h2>
            </div>
            <span className="shrink-0 text-sm font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
              {stats.checkedCount}/{stats.totalItems}
            </span>
          </div>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${stats.progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Search + QR + Single Filter Row */}
      <div className="space-y-2.5">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <MagnifyingGlass
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ค้นหาอุปกรณ์..."
              className="h-11 w-full rounded-xl bg-white pl-9 pr-3 text-sm text-zinc-900 placeholder:text-zinc-400 ring-1 ring-zinc-200/80 outline-none focus:ring-zinc-900 dark:bg-zinc-900 dark:text-zinc-50 dark:ring-zinc-800"
            />
          </div>
          <button
            type="button"
            disabled={!editable}
            onClick={() => setQrOpen(true)}
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 text-xs font-semibold text-white active:scale-95 disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900"
          >
            <QrCode size={17} weight="bold" />
            QR
          </button>
        </div>

        <div className="no-scrollbar -mx-5 flex gap-1.5 overflow-x-auto px-5 pb-0.5">
          {[
            { id: 'all' as const, label: `ทั้งหมด (${stats.totalItems})` },
            { id: 'pending' as const, label: `รอตรวจ (${stats.pendingCount})` },
            { id: 'damaged' as const, label: `ชำรุด (${stats.damagedCount})` },
            ...CATEGORY_ORDER.map((c) => ({ id: c, label: CATEGORY_LABELS[c] })),
          ].map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilter(pill.id)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium ${
                filter === pill.id
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'bg-white text-zinc-600 ring-1 ring-zinc-200/80 dark:bg-zinc-900 dark:text-zinc-400 dark:ring-zinc-800'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {/* Equipment List */}
      <div className="space-y-4 pb-6">
        {Array.from(groupedByCategory.entries()).map(([cat, items]) => {
          const catChecked = items.filter((i) => {
            const st = activeSession.entries[i.id]?.status;
            return st && st !== 'pending';
          }).length;
          const catAllDone = catChecked === items.length;

          return (
            <section key={cat} className="space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-semibold text-zinc-500">
                  {CATEGORY_LABELS[cat]}{' '}
                  <span className="tabular-nums font-normal">
                    ({catChecked}/{items.length})
                  </span>
                </h3>
                {editable && !catAllDone && (
                  <button
                    type="button"
                    onClick={() => markCategoryOk(items.map((i) => i.id))}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400"
                  >
                    <Checks size={14} weight="bold" />
                    ติ๊กครบหมวด
                  </button>
                )}
              </div>

              <div className="divide-y divide-zinc-100 overflow-hidden rounded-2xl bg-white ring-1 ring-zinc-200/70 dark:divide-zinc-800/80 dark:bg-zinc-900 dark:ring-zinc-800">
                {items.map((item) => {
                  const entry = activeSession.entries[item.id];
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
                        onClick={() => quickToggleOk(item.id)}
                        aria-label={`ติ๊กตรวจเช็ค ${item.name}`}
                        aria-pressed={isOk}
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-all active:scale-90 disabled:opacity-45 ${
                          isOk
                            ? 'bg-emerald-600 text-white'
                            : isDamaged
                            ? 'bg-rose-100 text-rose-600 dark:bg-rose-950 dark:text-rose-400'
                            : isPartial
                            ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400'
                            : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400'
                        }`}
                      >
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
                                  ? 'text-zinc-400 line-through decoration-zinc-300 dark:text-zinc-500'
                                  : 'text-zinc-900 dark:text-zinc-50'
                              }`}
                            >
                              {item.name}
                            </span>
                            {item.ownerTag && (
                              <span className="shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                                {item.ownerTag}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="tabular-nums text-zinc-500">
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
                          className="shrink-0 text-zinc-300 dark:text-zinc-600"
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

      {/* Single Sticky Bottom Action Bar (Step 3 right at thumb reach — ZERO extra screen!) */}
      <div className="no-print pb-safe-dock fixed bottom-0 left-1/2 z-40 w-full max-w-md -translate-x-1/2 border-t border-zinc-200/80 bg-white/95 px-5 pt-3 backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-950/95">
        {!editable ? (
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(
                  formatLineSummary(equipment, activeSession)
                );
                showToast('คัดลอกสรุปส่ง LINE แล้ว');
              } catch {
                showToast('ไม่สามารถคัดลอกได้');
              }
            }}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-sm font-semibold text-white"
          >
            <Copy size={17} weight="bold" />
            คัดลอกสรุปส่ง LINE
          </button>
        ) : !hasSignedOff ? (
          <button
            type="button"
            disabled={signing}
            onClick={() => void handleSignOff()}
            className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-zinc-900 text-sm font-semibold text-white active:scale-[0.99] disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
          >
            <ShieldCheck size={18} weight="bold" />
            {signing
              ? 'กำลังบันทึก IP และยืนยันตัวตน...'
              : `ยืนยันหลักฐาน (${currentUser.name.split(' ')[0]} • บันทึก IP)`}
          </button>
        ) : (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setDetailsOpen(true)}
              className="flex min-h-[48px] items-center justify-center gap-1 rounded-2xl bg-zinc-100 px-3.5 text-xs font-semibold text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200"
            >
              <ShieldCheck size={16} weight="fill" className="text-emerald-600" />
              {activeSession.signOffs.length} คน
            </button>
            <button
              type="button"
              onClick={() => void handleFinishAndShare()}
              className="flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 text-sm font-semibold text-white active:scale-[0.99]"
            >
              ปิดรอบ & คัดลอกส่ง LINE
            </button>
          </div>
        )}
      </div>

      {/* QR Scanner Drawer */}
      <QrScannerSheet
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        onScanCode={handleScanCode}
      />

      {/* Optional Proof & Extra Orders Drawer */}
      <BottomSheet
        open={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        title="หลักฐานการยืนยัน & สั่งเพิ่ม"
        subtitle={`ตรวจแล้ว ${stats.checkedCount}/${stats.totalItems} • ชำรุด ${stats.damagedCount} รายการ`}
        size="lg"
      >
        <div className="space-y-5">
          {/* Verified Sign-Offs with IP + Device + Hash */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
              ผู้ยืนยันหลักฐาน ({activeSession.signOffs.length} คน)
            </h3>
            {activeSession.signOffs.length === 0 ? (
              <p className="rounded-xl bg-zinc-50 py-4 text-center text-xs text-zinc-400 dark:bg-zinc-800/50">
                ยังไม่มีผู้กดยืนยันในรอบนี้
              </p>
            ) : (
              activeSession.signOffs.map((so, i) => (
                <div
                  key={so.userId}
                  className="rounded-xl bg-zinc-50 p-3 dark:bg-zinc-800/60"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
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
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 pl-5 text-[11px] text-zinc-500">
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

          {/* Extra Orders */}
          <div className="space-y-2.5 border-t border-zinc-100 pt-4 dark:border-zinc-800">
            <h3 className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
              รายการสั่งเพิ่ม ({activeSession.extraOrders.length})
            </h3>
            {editable && (
              <form onSubmit={handleAddExtra} className="flex gap-2">
                <input
                  type="text"
                  value={extraName}
                  onChange={(e) => setExtraName(e.target.value)}
                  placeholder="ชื่ออุปกรณ์ที่สั่งเพิ่ม..."
                  className="h-10 flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-xs outline-none dark:border-zinc-700 dark:bg-zinc-800"
                />
                <input
                  type="number"
                  min={1}
                  value={extraQty}
                  onChange={(e) => setExtraQty(Number(e.target.value) || 1)}
                  className="h-10 w-14 rounded-xl border border-zinc-200 bg-zinc-50 px-2 text-center text-xs tabular-nums outline-none dark:border-zinc-700 dark:bg-zinc-800"
                />
                <button
                  type="submit"
                  className="h-10 rounded-xl bg-zinc-900 px-3.5 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900"
                >
                  เพิ่ม
                </button>
              </form>
            )}
            {activeSession.extraOrders.map((ord, idx) => (
              <div
                key={ord.id}
                className="flex items-center justify-between rounded-xl bg-zinc-50 px-3 py-2 text-xs dark:bg-zinc-800/60"
              >
                <span>
                  {idx + 1}. {ord.name} x{ord.qty}
                </span>
                {editable && (
                  <button
                    type="button"
                    onClick={() => removeExtraOrder(ord.id)}
                    className="text-zinc-400 hover:text-rose-600"
                  >
                    <Trash size={14} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </BottomSheet>

      {/* Item Detail & Damage Drawer */}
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
              className="min-h-[48px] w-full rounded-2xl bg-zinc-900 text-sm font-semibold text-white active:scale-[0.99] dark:bg-zinc-100 dark:text-zinc-900"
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
                        ? 'bg-emerald-600 text-white'
                        : st.id === 'damaged'
                        ? 'bg-rose-600 text-white'
                        : 'bg-amber-500 text-white'
                      : 'border border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-zinc-200 p-3 dark:border-zinc-800">
                <div className="text-[11px] text-zinc-500">จำนวนที่พบจริง</div>
                <div className="mt-2 flex items-center justify-between">
                  <button
                    type="button"
                    disabled={!editable || editFoundQty <= 0}
                    onClick={() => setEditFoundQty((v) => Math.max(0, v - 1))}
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-100 text-zinc-800 disabled:opacity-40 dark:bg-zinc-800 dark:text-zinc-200"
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
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-100 text-zinc-800 disabled:opacity-40 dark:bg-zinc-800 dark:text-zinc-200"
                  >
                    <Plus size={16} weight="bold" />
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-zinc-200 p-3 dark:border-zinc-800">
                <div className="text-[11px] text-zinc-500">จำนวนที่ชำรุด</div>
                <div className="mt-2 flex items-center justify-between">
                  <button
                    type="button"
                    disabled={!editable || editDamagedQty <= 0}
                    onClick={() => setEditDamagedQty((v) => Math.max(0, v - 1))}
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-100 text-zinc-800 disabled:opacity-40 dark:bg-zinc-800 dark:text-zinc-200"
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
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-100 text-zinc-800 disabled:opacity-40 dark:bg-zinc-800 dark:text-zinc-200"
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
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-sm text-zinc-900 outline-none focus:border-zinc-900 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
            />

            {editPhoto ? (
              <div className="relative overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-700">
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
                <label className="flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 text-xs font-medium text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800/60 dark:text-zinc-300">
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
