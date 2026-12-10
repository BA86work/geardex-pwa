import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Backpack,
  Check,
  ListBullets,
  MagnifyingGlass,
  Plus,
  Sparkle,
  SquaresFour,
  Trash,
} from '@phosphor-icons/react';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  EquipmentCategory,
  EquipmentItem,
} from '../types/inventory';
import { useAppStore } from '../store/useAppStore';
import { getEquipmentUnits } from '../utils/inventoryMath';
import { DatePickerField } from '../components/ui/DatePickerField';
import { GearImage } from '../components/ui/GearImage';
import { BottomSheet } from '../components/ui/BottomSheet';
import { ScrollSection } from '../components/ui/ScrollSection';
import { detectBrand } from '../components/ui/GearVisualBadge';

interface EventDispatchPickerPageProps {
  onCancel: () => void;
  onConfirmDispatch: (params: {
    title: string;
    shootDate: string;
    includedEquipmentIds: string[];
    includedUnitIds?: Record<string, string[]>;
  }) => void;
}

type ViewMode = 'list' | 'grid';

const PRESETS: {
  id: string;
  label: string;
  categories: EquipmentCategory[];
}[] = [
  {
    id: 'portrait',
    label: 'ชุดภาพนิ่ง',
    categories: [
      'cameras',
      'lenses',
      'flash_triggers',
      'power_cables',
      'storage_filters',
    ],
  },
  {
    id: 'studio_light',
    label: 'ชุดไฟนอกสถานที่',
    categories: [
      'cameras',
      'lenses',
      'studio_lighting',
      'power_cables',
      'stands_bags',
    ],
  },
  {
    id: 'ceremony',
    label: 'งานพิธีใหญ่ (ทั้งหมด)',
    categories: CATEGORY_ORDER,
  },
];

export function EventDispatchPickerPage({
  onCancel,
  onConfirmDispatch,
}: EventDispatchPickerPageProps) {
  const { equipment } = useAppStore();

  const activeItems = useMemo(
    () => equipment.filter((e) => e.active).sort((a, b) => a.itemNo - b.itemNo),
    [equipment]
  );

  const [title, setTitle] = useState('');
  const [shootDate, setShootDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | EquipmentCategory>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedUnitIds, setSelectedUnitIds] = useState<
    Record<string, string[]>
  >({});

  // Single-layer Bottom Sheets (never stacked!)
  const [variantItem, setVariantItem] = useState<EquipmentItem | null>(null);
  const [cartOpen, setCartOpen] = useState(false);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeItems.filter((item) => {
      if (catFilter !== 'all' && item.category !== catFilter) return false;
      if (!q) return true;
      return `${item.itemNo} ${item.name} ${item.qrCode} ${CATEGORY_LABELS[item.category]}`
        .toLowerCase()
        .includes(q);
    });
  }, [activeItems, search, catFilter]);

  const totalSelectedUnits = useMemo(() => {
    let count = 0;
    for (const id of selectedIds) {
      const item = activeItems.find((e) => e.id === id);
      if (!item) continue;
      const units = getEquipmentUnits(item, item.expectedQty);
      if (units.length > 1) {
        count += (selectedUnitIds[id] ?? []).length;
      } else {
        count += 1;
      }
    }
    return count;
  }, [selectedIds, selectedUnitIds, activeItems]);

  const applyPreset = (categories: EquipmentCategory[]) => {
    const matched = activeItems.filter((item) =>
      categories.includes(item.category)
    );
    setSelectedIds(matched.map((item) => item.id));
    const unitMap: Record<string, string[]> = {};
    for (const item of matched) {
      const units = getEquipmentUnits(item, item.expectedQty);
      if (units.length > 1) {
        unitMap[item.id] = units.map((u) => u.unitId);
      }
    }
    setSelectedUnitIds(unitMap);
  };

  const handleCardAction = (item: EquipmentItem) => {
    const units = getEquipmentUnits(item, item.expectedQty);
    const isMulti = units.length > 1;
    if (isMulti) {
      // Pre-select all units if opening for the first time
      if (!selectedIds.includes(item.id)) {
        setSelectedIds((prev) => [...prev, item.id]);
        setSelectedUnitIds((prev) => ({
          ...prev,
          [item.id]: units.map((u) => u.unitId),
        }));
      }
      setVariantItem(item);
      return;
    }

    // Single-unit item: instant 1-tap toggle (Grab/LINE MAN style)
    setSelectedIds((prev) =>
      prev.includes(item.id)
        ? prev.filter((x) => x !== item.id)
        : [...prev, item.id]
    );
  };

  const toggleVariantUnit = (item: EquipmentItem, unitId: string) => {
    const current = selectedUnitIds[item.id] ?? [];
    const exists = current.includes(unitId);
    if (exists) {
      const next = current.filter((x) => x !== unitId);
      if (next.length === 0) {
        setSelectedIds((prev) => prev.filter((x) => x !== item.id));
        setSelectedUnitIds((prev) => {
          const copy = { ...prev };
          delete copy[item.id];
          return copy;
        });
      } else {
        setSelectedUnitIds((prev) => ({ ...prev, [item.id]: next }));
      }
    } else {
      if (!selectedIds.includes(item.id)) {
        setSelectedIds((prev) => [...prev, item.id]);
      }
      setSelectedUnitIds((prev) => ({ ...prev, [item.id]: [...current, unitId] }));
    }
  };

  const removeFromCart = (itemId: string) => {
    setSelectedIds((prev) => prev.filter((x) => x !== itemId));
    setSelectedUnitIds((prev) => {
      const copy = { ...prev };
      delete copy[itemId];
      return copy;
    });
  };

  const handleStart = () => {
    if (selectedIds.length === 0) return;
    onConfirmDispatch({
      title: title.trim() || `ออกกองถ่ายงาน (${shootDate})`,
      shootDate,
      includedEquipmentIds: selectedIds,
      includedUnitIds: selectedUnitIds,
    });
  };

  return (
    <div className="space-y-3 pb-28">
      {/* 1. Top Navigation & Job Setup Bar */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <button
          type="button"
          onClick={onCancel}
          aria-label="กลับหน้าแรก"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/95 text-[#187A82] shadow-sm ring-1 ring-white/60 active:scale-95 dark:bg-[#142523] dark:text-teal-300 dark:ring-teal-900"
        >
          <ArrowLeft size={19} weight="bold" />
        </button>

        <div className="min-w-0 flex-1 text-center">
          <h2 className="truncate text-sm font-extrabold tracking-tight text-white drop-shadow-[0_1px_2px_rgba(12,68,62,0.28)]">
            เบิกของออกกอง
          </h2>
          <p className="text-[11px] font-semibold text-white/90">
            แตะ + เพื่อหยิบใส่กระเป๋าเบิก
          </p>
        </div>

        <DatePickerField
          variant="pill"
          value={shootDate}
          onChange={setShootDate}
          sheetTitle="เลือกวันเบิกออกกอง"
          ariaLabel="เลือกวันเบิกออกกอง"
        />
      </div>

      {/* 2. Job Title + Quick Presets Card */}
      <section className="pogo-card space-y-2.5 p-3.5">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="ชื่องานออกกอง เช่น งานพิธีรับปริญญา..."
          className="h-11 w-full rounded-2xl border border-emerald-200/85 bg-[#F4FBF7] px-3.5 text-sm font-semibold text-[#1E3A3A] outline-none focus:border-[#187A82] dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
        />
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-[#187A82] dark:text-teal-300">
            <Sparkle size={13} weight="fill" className="text-[#24C49B]" />
            ชุดด่วน:
          </span>
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.categories)}
              className="min-h-[32px] shrink-0 rounded-full bg-[#EEF9F2] px-3 text-[11px] font-bold text-[#187A82] ring-1 ring-[#8EE0B9]/70 active:scale-95 dark:bg-teal-950/60 dark:text-teal-300"
            >
              + {p.label}
            </button>
          ))}
        </div>
      </section>

      {/* 3. Sticky GrabMart / LINE MAN Search + View Toggle + Category Tabs */}
      <div
        style={{ top: 'calc(62px + env(safe-area-inset-top))' }}
        className="sticky z-20 -mx-5 space-y-2 border-b border-emerald-200/70 bg-[#F0FAF3]/95 px-5 pb-2.5 pt-2 backdrop-blur-xl dark:border-teal-900/70 dark:bg-[#0B1511]/95"
      >
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <MagnifyingGlass
              size={17}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหากล้อง, เลนส์, ไฟ..."
              className="h-10 w-full rounded-full border border-emerald-200/90 bg-white pl-9 pr-4 text-sm outline-none focus:border-[#187A82] dark:border-zinc-700 dark:bg-zinc-900"
            />
          </div>

          {/* Grab/Shopee List vs Grid Toggle */}
          <div className="flex shrink-0 items-center rounded-full bg-white p-0.5 ring-1 ring-emerald-200/90 dark:bg-zinc-900 dark:ring-teal-900">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="มุมมองแถว"
              className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                viewMode === 'list'
                  ? 'bg-[#187A82] text-white'
                  : 'text-slate-400'
              }`}
            >
              <ListBullets size={17} weight="bold" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="มุมมองกริด"
              className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                viewMode === 'grid'
                  ? 'bg-[#187A82] text-white'
                  : 'text-slate-400'
              }`}
            >
              <SquaresFour size={17} weight="bold" />
            </button>
          </div>
        </div>

        <div className="no-scrollbar -mx-5 flex items-center gap-1.5 overflow-x-auto px-5">
          <button
            type="button"
            onClick={() => setCatFilter('all')}
            className={`min-h-[34px] shrink-0 rounded-full px-3.5 text-xs font-bold active:scale-95 ${
              catFilter === 'all'
                ? 'bg-[#187A82] text-white'
                : 'bg-white text-[#187A82] ring-1 ring-emerald-200/80 dark:bg-zinc-900 dark:text-teal-300'
            }`}
          >
            ทั้งหมด ({activeItems.length})
          </button>
          {CATEGORY_ORDER.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCatFilter(cat)}
              className={`min-h-[34px] shrink-0 rounded-full px-3.5 text-xs font-bold active:scale-95 ${
                catFilter === cat
                  ? 'bg-[#187A82] text-white'
                  : 'bg-white text-[#187A82] ring-1 ring-emerald-200/80 dark:bg-zinc-900 dark:text-teal-300'
              }`}
            >
              {CATEGORY_LABELS[cat].split(' ')[0]}
            </button>
          ))}
        </div>
      </div>

      {/* 4. GrabMart / LINE MAN Menu Rows OR Shopee 2-Col Grid */}
      {viewMode === 'list' ? (
        <div className="space-y-2">
          {filteredItems.map((item) => {
            const isSelected = selectedIds.includes(item.id);
            const units = getEquipmentUnits(item, item.expectedQty);
            const isMulti = units.length > 1;
            const pickedCount = (selectedUnitIds[item.id] ?? []).length;
            const usable = Math.max(
              0,
              item.expectedQty - item.defaultDamagedQty - (item.missingQty ?? 0)
            );
            const brand = detectBrand(item.name);

            return (
              <div
                key={item.id}
                onClick={() => handleCardAction(item)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleCardAction(item);
                  }
                }}
                className={`flex cursor-pointer items-center gap-3 rounded-2xl p-3 transition-all active:scale-[0.99] ${
                  isSelected
                    ? 'bg-[#EEF9F2] ring-2 ring-[#24C49B] dark:bg-teal-950/40 dark:ring-teal-500'
                    : 'bg-white shadow-2xs ring-1 ring-emerald-100/90 dark:bg-[#13201E] dark:ring-teal-900/60'
                }`}
              >
                <GearImage
                  item={item}
                  size="card"
                  className="!h-18 !w-18 shrink-0 !rounded-2xl"
                />

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    {brand && (
                      <span className="rounded-full bg-[#EEF9F2] px-2 py-0.5 text-[9.5px] font-extrabold text-[#187A82] dark:bg-teal-950 dark:text-teal-300">
                        {brand.label}
                      </span>
                    )}
                    <span className="font-mono text-[10px] font-semibold text-slate-400">
                      #{item.itemNo}
                    </span>
                  </div>
                  <div className="mt-0.5 line-clamp-2 text-sm font-extrabold leading-snug text-[#1E3A3A] dark:text-white">
                    {item.name}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-[#187A82] dark:text-teal-300">
                      พร้อมใช้ {usable} ชิ้น
                    </span>
                    {isMulti && (
                      <span className="text-[11px] font-semibold text-slate-400">
                        · เลือกตัวได้
                      </span>
                    )}
                    {item.defaultDamagedQty > 0 && (
                      <span className="font-bold text-[#E0468F]">
                        · ชำรุด {item.defaultDamagedQty}
                      </span>
                    )}
                  </div>
                </div>

                {/* Grab / LINE MAN Signature Circular + / Count Action Button */}
                {isSelected ? (
                  isMulti ? (
                    <span className="flex h-10 min-w-[48px] shrink-0 items-center justify-center rounded-full bg-[#187A82] px-3 text-xs font-black text-white shadow-xs dark:bg-[#24C49B] dark:text-[#082420]">
                      {pickedCount}/{units.length}
                    </span>
                  ) : (
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#24C49B] text-white shadow-xs">
                      <Check size={18} weight="bold" />
                    </span>
                  )
                ) : (
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EEF9F2] text-[#187A82] ring-1 ring-[#6AD8AE] dark:bg-teal-950/60 dark:text-teal-300">
                    <Plus size={18} weight="bold" />
                  </span>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          {filteredItems.map((item) => {
            const isSelected = selectedIds.includes(item.id);
            const units = getEquipmentUnits(item, item.expectedQty);
            const isMulti = units.length > 1;
            const pickedCount = (selectedUnitIds[item.id] ?? []).length;
            const usable = Math.max(
              0,
              item.expectedQty - item.defaultDamagedQty - (item.missingQty ?? 0)
            );
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleCardAction(item)}
                className={`flex flex-col justify-between rounded-2xl p-2.5 text-left transition-all active:scale-[0.98] ${
                  isSelected
                    ? 'bg-[#EEF9F2] ring-2 ring-[#24C49B] dark:bg-teal-950/40 dark:ring-teal-500'
                    : 'bg-white shadow-2xs ring-1 ring-emerald-100/90 dark:bg-[#13201E] dark:ring-teal-900/60'
                }`}
              >
                <div className="relative w-full">
                  <GearImage item={item} size="card" className="!h-22" />
                  <span className="absolute left-1.5 top-1.5 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-black text-[#187A82] ring-1 ring-emerald-200/80">
                    ×{usable}
                  </span>
                  {isSelected ? (
                    <span className="absolute bottom-1.5 right-1.5 flex h-8 min-w-[32px] items-center justify-center rounded-full bg-[#24C49B] px-2 text-xs font-black text-white shadow-sm">
                      {isMulti ? `${pickedCount}/${units.length}` : <Check size={15} weight="bold" />}
                    </span>
                  ) : (
                    <span className="absolute bottom-1.5 right-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-[#187A82] shadow-sm ring-1 ring-[#6AD8AE]">
                      <Plus size={15} weight="bold" />
                    </span>
                  )}
                </div>
                <div className="mt-2 px-0.5">
                  <div className="line-clamp-2 text-xs font-extrabold leading-snug text-[#1E3A3A] dark:text-white">
                    {item.name}
                  </div>
                  <div className="mt-0.5 text-[11px] font-semibold text-[#187A82] dark:text-teal-300">
                    {isMulti ? 'เลือก Serial ได้' : `พร้อมใช้ ${usable} ชิ้น`}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* 5. GrabMart / LINE MAN Floating Cart Dock */}
      <div className="pb-safe-dock fixed bottom-0 left-1/2 z-40 w-full max-w-md -translate-x-1/2 border-t border-emerald-200/80 bg-white/95 px-4 pt-3 backdrop-blur-xl dark:border-teal-900/70 dark:bg-[#0D1A18]/95">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={() => setCartOpen(true)}
            className="flex min-h-[50px] items-center gap-2 rounded-full bg-[#EEF9F2] px-4 text-left ring-1 ring-[#6AD8AE] active:scale-95 disabled:opacity-50 dark:bg-teal-950/60"
          >
            <Backpack size={20} weight="fill" className="text-[#187A82] dark:text-teal-300" />
            <div className="leading-tight">
              <div className="text-xs font-black tabular-nums text-[#1E3A3A] dark:text-white">
                {selectedIds.length} รายการ
              </div>
              <div className="text-[10.5px] font-bold tabular-nums text-[#187A82] dark:text-teal-300">
                {totalSelectedUnits} ตัว · ดูทั้งหมด
              </div>
            </div>
          </button>

          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={handleStart}
            className="pogo-btn-primary flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-full text-sm font-extrabold active:scale-[0.98] disabled:opacity-40"
          >
            <span>เริ่มเบิกออก</span>
            <ArrowRight size={17} weight="bold" />
          </button>
        </div>
      </div>

      {/* Single-Layer Variant / Serial Picker Sheet (Shopee / GrabFood style!) */}
      <BottomSheet
        open={Boolean(variantItem)}
        onClose={() => setVariantItem(null)}
        title={variantItem ? variantItem.name : ''}
        subtitle="เลือกตัว (Serial) ที่จะหยิบใส่กระเป๋าเบิกออกกอง"
        size="auto"
        footer={
          <button
            type="button"
            onClick={() => setVariantItem(null)}
            className="pogo-btn-primary min-h-[50px] w-full rounded-full text-sm font-extrabold active:scale-[0.98]"
          >
            เพิ่มลงกระเป๋าเบิก (
            {variantItem ? (selectedUnitIds[variantItem.id] ?? []).length : 0}{' '}
            ตัว)
          </button>
        }
      >
        {variantItem &&
          (() => {
            const units = getEquipmentUnits(
              variantItem,
              variantItem.expectedQty
            );
            const picked = selectedUnitIds[variantItem.id] ?? [];
            return (
              <div className="space-y-3">
                <div className="flex items-center gap-3 rounded-2xl bg-[#F4FBF7] p-2.5 ring-1 ring-emerald-100 dark:bg-teal-950/40 dark:ring-teal-900">
                  <GearImage
                    item={variantItem}
                    size="card"
                    className="!h-14 !w-14 shrink-0 !rounded-xl"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-extrabold text-[#187A82] dark:text-teal-300">
                      มีทั้งหมด {units.length} ตัว (เลือกได้หลายตัว)
                    </div>
                    <div className="mt-1 flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!selectedIds.includes(variantItem.id)) {
                            setSelectedIds((prev) => [...prev, variantItem.id]);
                          }
                          setSelectedUnitIds((prev) => ({
                            ...prev,
                            [variantItem.id]: units.map((u) => u.unitId),
                          }));
                        }}
                        className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-[#187A82] ring-1 ring-emerald-200 active:scale-95"
                      >
                        เลือกทั้งหมด
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          removeFromCart(variantItem.id);
                          setVariantItem(null);
                        }}
                        className="rounded-full bg-pink-50 px-2.5 py-1 text-[11px] font-bold text-[#D93B85] ring-1 ring-pink-200 active:scale-95"
                      >
                        ไม่เบิกรายการนี้
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {units.map((u, idx) => {
                    const on = picked.includes(u.unitId);
                    return (
                      <button
                        key={u.unitId}
                        type="button"
                        onClick={() => toggleVariantUnit(variantItem, u.unitId)}
                        className={`flex min-h-[52px] items-center justify-between gap-2 rounded-2xl px-3 py-2 text-left transition-all active:scale-95 ${
                          on
                            ? 'bg-[#EEF9F2] ring-2 ring-[#24C49B] dark:bg-teal-950/50 dark:ring-teal-500'
                            : 'bg-white ring-1 ring-emerald-100 dark:bg-zinc-900 dark:ring-zinc-700'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-[#1E3A3A] dark:text-white">
                            ตัวที่ {idx + 1}
                          </div>
                          <div className="truncate font-mono text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                            {u.serialNumber || u.label}
                          </div>
                        </div>
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                            on
                              ? 'bg-[#24C49B] text-white'
                              : 'bg-slate-100 text-transparent dark:bg-zinc-800'
                          }`}
                        >
                          <Check size={12} weight="bold" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}
      </BottomSheet>

      {/* Single-Layer Cart Summary Sheet */}
      <BottomSheet
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        title={`กระเป๋าเบิกออกกอง (${selectedIds.length} รายการ)`}
        subtitle={`รวมทั้งหมด ${totalSelectedUnits} ตัว · วันที่ ${shootDate}`}
        size="lg"
        scrollable={false}
        footer={
          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={() => {
              setCartOpen(false);
              handleStart();
            }}
            className="pogo-btn-primary flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full text-sm font-extrabold active:scale-[0.98] disabled:opacity-40"
          >
            <span>ยืนยัน &amp; เริ่มเช็คขาออก</span>
            <ArrowRight size={17} weight="bold" />
          </button>
        }
      >
        <ScrollSection deps={[selectedIds.length]}>
          <div className="space-y-2">
            {selectedIds.map((id) => {
              const item = activeItems.find((e) => e.id === id);
              if (!item) return null;
              const units = getEquipmentUnits(item, item.expectedQty);
              const isMulti = units.length > 1;
              const picked = selectedUnitIds[id] ?? [];
              return (
                <div
                  key={id}
                  className="flex items-center justify-between gap-2.5 rounded-2xl bg-white p-2.5 ring-1 ring-emerald-100 dark:bg-zinc-900 dark:ring-teal-900/60"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <GearImage item={item} size="sm" className="shrink-0" />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-extrabold text-[#1E3A3A] dark:text-white">
                        {item.name}
                      </div>
                      <div className="text-[11px] font-semibold text-[#187A82] dark:text-teal-300">
                        {isMulti
                          ? `เบิก ${picked.length}/${units.length} ตัว`
                          : '1 ชิ้น'}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {isMulti && (
                      <button
                        type="button"
                        onClick={() => {
                          setCartOpen(false);
                          setVariantItem(item);
                        }}
                        className="rounded-full bg-[#EEF9F2] px-2.5 py-1 text-[11px] font-bold text-[#187A82] ring-1 ring-[#8EE0B9]"
                      >
                        แก้ตัว
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => removeFromCart(id)}
                      aria-label={`ลบ ${item.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-pink-50 hover:text-[#E0468F]"
                    >
                      <Trash size={15} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </ScrollSection>
      </BottomSheet>
    </div>
  );
}
