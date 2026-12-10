import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  MagnifyingGlass,
  Package,
  Truck,
} from '@phosphor-icons/react';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  EquipmentCategory,
  EquipmentItem,
} from '../../types/inventory';
import { BottomSheet } from '../ui/BottomSheet';
import { ScrollSection } from '../ui/ScrollSection';
import { DatePickerField } from '../ui/DatePickerField';
import { GearImage } from '../ui/GearImage';
import { getEquipmentUnits } from '../../utils/inventoryMath';

interface EventGearPickerSheetProps {
  open: boolean;
  onClose: () => void;
  equipment: EquipmentItem[];
  onCreateDispatch: (params: {
    title: string;
    shootDate: string;
    includedEquipmentIds: string[];
    includedUnitIds?: Record<string, string[]>;
  }) => void;
}

type PresetId = 'custom' | 'portrait' | 'studio_light' | 'ceremony';

const PRESETS: {
  id: PresetId;
  label: string;
  desc: string;
  categories: EquipmentCategory[];
}[] = [
  {
    id: 'custom',
    label: 'เลือกเองทีละชิ้น',
    desc: 'เริ่มจากรายการว่าง แล้วติ๊กเฉพาะของที่จะขนไป',
    categories: [],
  },
  {
    id: 'portrait',
    label: 'ชุดภาพนิ่งคล่องตัว',
    desc: 'กล้อง + เลนส์ + แฟลช + แบตเตอรี่ + เมมโมรี',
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
    label: 'ชุดไฟสตูดิโอนอกสถานที่',
    desc: 'กล้อง + เลนส์ + ไฟสตูดิโอ + แบตเตอรี่ + ขาตั้ง',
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
    label: 'งานพิธีใหญ่ (ครบทุกหมวด)',
    desc: 'เลือกอุปกรณ์พร้อมใช้ทั้งหมดไว้ก่อน แล้วค่อยเอาชิ้นไม่ใช้ออก',
    categories: CATEGORY_ORDER,
  },
];

export function EventGearPickerSheet({
  open,
  onClose,
  equipment,
  onCreateDispatch,
}: EventGearPickerSheetProps) {
  const activeItems = useMemo(
    () => equipment.filter((e) => e.active).sort((a, b) => a.itemNo - b.itemNo),
    [equipment]
  );

  const [step, setStep] = useState<1 | 2>(1);
  const [title, setTitle] = useState('');
  const [shootDate, setShootDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [preset, setPreset] = useState<PresetId>('custom');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedUnitIds, setSelectedUnitIds] = useState<
    Record<string, string[]>
  >({});
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | EquipmentCategory>('all');
  const [unitPickerItem, setUnitPickerItem] = useState<EquipmentItem | null>(
    null
  );

  useEffect(() => {
    if (open) {
      setStep(1);
      setTitle('');
      setShootDate(new Date().toISOString().slice(0, 10));
      setPreset('custom');
      setSelectedIds([]);
      setSelectedUnitIds({});
      setSearch('');
      setCatFilter('all');
      setUnitPickerItem(null);
    }
  }, [open]);

  const applyPreset = (id: PresetId) => {
    setPreset(id);
    const meta = PRESETS.find((p) => p.id === id);
    if (!meta || meta.categories.length === 0) {
      setSelectedIds([]);
      setSelectedUnitIds({});
      return;
    }
    const matched = activeItems.filter((item) =>
      meta.categories.includes(item.category)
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

  const toggleItem = (item: EquipmentItem) => {
    const isSelected = selectedIds.includes(item.id);
    if (isSelected) {
      setSelectedIds((prev) => prev.filter((x) => x !== item.id));
      setSelectedUnitIds((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
    } else {
      setSelectedIds((prev) => [...prev, item.id]);
      const units = getEquipmentUnits(item, item.expectedQty);
      if (units.length > 1) {
        setSelectedUnitIds((prev) => ({
          ...prev,
          [item.id]: units.map((u) => u.unitId),
        }));
      }
    }
  };

  const toggleUnit = (item: EquipmentItem, unitId: string) => {
    const current = selectedUnitIds[item.id] ?? [];
    const exists = current.includes(unitId);
    if (exists) {
      const next = current.filter((id) => id !== unitId);
      if (next.length === 0) {
        // Deselecting the last unit deselects the whole item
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
      setSelectedUnitIds((prev) => ({
        ...prev,
        [item.id]: [...current, unitId],
      }));
    }
  };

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

  const handleConfirm = () => {
    if (selectedIds.length === 0) return;
    const finalTitle = title.trim() || `ออกกองถ่ายงาน (${shootDate})`;
    onCreateDispatch({
      title: finalTitle,
      shootDate,
      includedEquipmentIds: selectedIds,
      includedUnitIds: selectedUnitIds,
    });
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={
        step === 1
          ? 'สร้างใบเบิกออกกอง (ขั้นที่ 1/2)'
          : `เลือกของที่จะเบิก (${selectedIds.length} รายการ)`
      }
      subtitle={
        step === 1
          ? 'ตั้งชื่องานและวันออกกองก่อนเลือกเฉพาะอุปกรณ์ที่จะขนไป'
          : 'ติ๊กเลือกเฉพาะชิ้นที่จะนำไปถ่ายงานนี้ (ขากลับเช็คตามรายการนี้)'
      }
      size="full"
      scrollable={false}
      footer={
        step === 1 ? (
          <button
            type="button"
            onClick={() => setStep(2)}
            className="pogo-btn-primary flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full text-[15px] font-extrabold transition-transform active:scale-[0.98]"
          >
            <span>ถัดไป: เลือกอุปกรณ์</span>
            <ArrowRight size={18} weight="bold" />
          </button>
        ) : (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="flex min-h-[50px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#EEF9F2] px-5 text-sm font-bold text-[#187A82] ring-1 ring-[#8EE0B9]/80 active:scale-95 dark:bg-teal-950/60 dark:text-teal-300"
            >
              <ArrowLeft size={17} weight="bold" />
              กลับ
            </button>
            <button
              type="button"
              disabled={selectedIds.length === 0}
              onClick={handleConfirm}
              className="pogo-btn-primary flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-full text-sm font-extrabold transition-transform active:scale-[0.98] disabled:opacity-40"
            >
              <Truck size={18} weight="fill" />
              <span>เริ่มเบิก ({selectedIds.length} รายการ)</span>
            </button>
          </div>
        )
      }
    >
      {step === 1 ? (
        <div key="step-1" className="animate-slide-left flex min-h-0 flex-1 flex-col">
          <ScrollSection deps={[step, preset]}>
            <div className="space-y-4">
              {/* Job Title */}
              <div>
                <label className="mb-1.5 block text-xs font-extrabold text-[#187A82] dark:text-teal-300">
                  ชื่องาน / สถานที่ออกกอง
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="เช่น งานพิธีรับปริญญา / ถ่ายนอกสถานที่"
                  className="h-12 w-full rounded-2xl border border-emerald-200 bg-white px-4 text-sm font-semibold text-[#1E3A3A] outline-none focus:border-[#187A82] dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                />
              </div>

              {/* Shoot Date */}
              <DatePickerField
                variant="row"
                label="วันเบิก / วันออกกอง"
                sheetTitle="เลือกวันเบิกออกกอง"
                value={shootDate}
                onChange={setShootDate}
                ariaLabel="เลือกวันเบิกออกกอง"
              />

              {/* Quick Starter Presets — Clean 2x2 Grid (All 4 visible without scrolling!) */}
              <div>
                <div className="mb-2 text-xs font-extrabold text-[#187A82] dark:text-teal-300">
                  ชุดเริ่มต้นแบบด่วน (ไปปรับเพิ่ม/ลดได้ในขั้นถัดไป)
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {PRESETS.map((p) => {
                    const active = preset === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => applyPreset(p.id)}
                        className={`flex min-h-[82px] flex-col justify-between rounded-2xl p-3 text-left transition-all active:scale-[0.98] ${
                          active
                            ? 'bg-[#EEF9F2] ring-2 ring-[#24C49B] dark:bg-teal-950/40 dark:ring-teal-500'
                            : 'bg-white ring-1 ring-emerald-100 hover:bg-[#F5FBF8] dark:bg-zinc-900 dark:ring-zinc-700'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <div className="text-xs font-extrabold leading-snug text-[#1E3A3A] dark:text-white">
                            {p.label}
                          </div>
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                              active
                                ? 'bg-[#24C49B] text-white'
                                : 'bg-[#EEF9F2] text-transparent dark:bg-zinc-800'
                            }`}
                          >
                            <Check size={12} weight="bold" />
                          </span>
                        </div>
                        <div className="mt-1 line-clamp-2 text-[10.5px] leading-snug text-slate-500 dark:text-slate-400">
                          {p.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </ScrollSection>
        </div>
      ) : (
        <div key="step-2" className="animate-slide-right flex min-h-0 flex-1 flex-col gap-2.5">
          {/* SECTION 1 (Fixed): Search + Category Filter Pills */}
          <div className="shrink-0 space-y-2">
            <div className="relative">
              <MagnifyingGlass
                size={18}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาชื่อกล้อง, เลนส์, ไฟ..."
                className="h-11 w-full rounded-full border border-emerald-200/90 bg-[#F4FBF7] pl-10 pr-4 text-sm outline-none focus:border-[#187A82] dark:border-zinc-700 dark:bg-zinc-900"
              />
            </div>

            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setCatFilter('all')}
                className={`min-h-[38px] shrink-0 rounded-full px-3.5 text-xs font-bold active:scale-95 ${
                  catFilter === 'all'
                    ? 'bg-[#187A82] text-white'
                    : 'bg-[#EEF9F2] text-[#187A82] dark:bg-zinc-800 dark:text-slate-300'
                }`}
              >
                ทั้งหมด ({activeItems.length})
              </button>
              {CATEGORY_ORDER.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCatFilter(cat)}
                  className={`min-h-[38px] shrink-0 rounded-full px-3.5 text-xs font-bold active:scale-95 ${
                    catFilter === cat
                      ? 'bg-[#187A82] text-white'
                      : 'bg-[#EEF9F2] text-[#187A82] dark:bg-zinc-800 dark:text-slate-300'
                  }`}
                >
                  {CATEGORY_LABELS[cat].split(' ')[0]}
                </button>
              ))}
            </div>
          </div>

          {/* SECTION 2 (Bounded Scroll): Big Comfortable Item Selection List */}
          <ScrollSection
            deps={[filteredItems.length, selectedIds.length, catFilter]}
            header={
              <div className="flex items-center justify-between text-xs font-extrabold text-[#187A82] dark:text-teal-300">
                <span className="inline-flex items-center gap-1.5">
                  <Package size={16} weight="fill" />
                  เลือกแล้ว {selectedIds.length} รายการ
                </span>
                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedIds([]);
                      setSelectedUnitIds({});
                    }}
                    className="min-h-[32px] rounded-full bg-white px-3 text-xs font-bold text-slate-500 ring-1 ring-emerald-200 active:scale-95"
                  >
                    ล้างที่เลือก
                  </button>
                )}
              </div>
            }
          >
            <div className="grid grid-cols-2 gap-2.5">
              {filteredItems.map((item) => {
                const checked = selectedIds.includes(item.id);
                const units = getEquipmentUnits(item, item.expectedQty);
                const isMulti = units.length > 1;
                const pickedUnits = selectedUnitIds[item.id] ?? [];
                const usable = Math.max(
                  0,
                  item.expectedQty -
                    item.defaultDamagedQty -
                    (item.missingQty ?? 0)
                );
                return (
                  <div
                    key={item.id}
                    className={`flex flex-col justify-between rounded-2xl p-2.5 transition-all ${
                      checked
                        ? 'bg-[#EEF9F2] ring-2 ring-[#24C49B] dark:bg-teal-950/40 dark:ring-teal-500'
                        : 'bg-white ring-1 ring-emerald-100/90 dark:bg-zinc-900 dark:ring-zinc-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleItem(item)}
                      className="flex w-full flex-col gap-2 text-left active:scale-[0.98]"
                    >
                      <div className="relative w-full">
                        <GearImage item={item} size="card" className="!h-20" />
                        <span
                          className={`absolute left-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 shadow-2xs transition-colors ${
                            checked
                              ? 'border-[#24C49B] bg-[#24C49B] text-white'
                              : 'border-emerald-300 bg-white/95 dark:border-zinc-600 dark:bg-zinc-800'
                          }`}
                        >
                          {checked && <Check size={13} weight="bold" />}
                        </span>
                        <span className="absolute right-1.5 top-1.5 rounded-full bg-[#187A82]/90 px-2 py-0.5 text-[10px] font-black tabular-nums text-white">
                          ×{usable}
                        </span>
                      </div>

                      <div className="min-w-0 px-0.5">
                        <div className="line-clamp-2 text-xs font-extrabold leading-snug text-[#1E3A3A] dark:text-white">
                          {item.name}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {checked && isMulti ? (
                            <strong className="tabular-nums text-[#187A82] dark:text-teal-300">
                              เบิก {pickedUnits.length}/{units.length} ตัว
                            </strong>
                          ) : (
                            <span className="font-semibold text-[#187A82] dark:text-teal-300">
                              พร้อมใช้ {usable} ชิ้น
                            </span>
                          )}
                          {item.defaultDamagedQty > 0 && (
                            <span className="font-bold text-[#E0468F]">
                              {' '}
                              · ชำรุด {item.defaultDamagedQty}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    {/* Uniform 1-Tap Serial Picker Trigger (keeps 2-col grid symmetric!) */}
                    {checked && isMulti && (
                      <button
                        type="button"
                        onClick={() => setUnitPickerItem(item)}
                        className="mt-2 flex min-h-[32px] w-full items-center justify-center gap-1 rounded-full bg-white px-2.5 text-[11px] font-extrabold text-[#187A82] ring-1 ring-[#6AD8AE] active:scale-95 dark:bg-zinc-900 dark:text-teal-300"
                      >
                        เลือก Serial ({pickedUnits.length}/{units.length}) ▾
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </ScrollSection>
        </div>
      )}

      {/* Clean Sub-Sheet for Picking Specific Serial Units */}
      <BottomSheet
        open={Boolean(unitPickerItem)}
        onClose={() => setUnitPickerItem(null)}
        title={unitPickerItem ? `เลือก Serial: ${unitPickerItem.name}` : ''}
        subtitle="แตะเลือกเฉพาะตัวที่จะขนไปออกกอง (ขากลับเช็คคืนตามตัวที่เลือก)"
        size="auto"
        footer={
          <button
            type="button"
            onClick={() => setUnitPickerItem(null)}
            className="pogo-btn-primary min-h-[48px] w-full rounded-full text-sm font-extrabold active:scale-[0.98]"
          >
            ยืนยัน ({unitPickerItem ? (selectedUnitIds[unitPickerItem.id] ?? []).length : 0} ตัว)
          </button>
        }
      >
        {unitPickerItem &&
          (() => {
            const units = getEquipmentUnits(
              unitPickerItem,
              unitPickerItem.expectedQty
            );
            const picked = selectedUnitIds[unitPickerItem.id] ?? [];
            return (
              <div className="grid grid-cols-2 gap-2">
                {units.map((u, idx) => {
                  const unitPicked = picked.includes(u.unitId);
                  return (
                    <button
                      key={u.unitId}
                      type="button"
                      onClick={() => toggleUnit(unitPickerItem, u.unitId)}
                      className={`flex min-h-[50px] items-center justify-between gap-2 rounded-2xl px-3 py-2 text-left transition-all active:scale-95 ${
                        unitPicked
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
                          unitPicked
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
            );
          })()}
      </BottomSheet>
    </BottomSheet>
  );
}
