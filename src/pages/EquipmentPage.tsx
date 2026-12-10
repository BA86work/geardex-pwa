import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Camera,
  MagnifyingGlass,
  Minus,
  Plus,
  QrCode,
  PencilSimple,
  Trash,
  Printer,
  WarningCircle,
} from '@phosphor-icons/react';
import { useAppStore } from '../store/useAppStore';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  EquipmentCategory,
  EquipmentItem,
} from '../types/inventory';
import { canEditEquipment } from '../utils/rbac';
import { BottomSheet } from '../components/ui/BottomSheet';
import { ScrollSection } from '../components/ui/ScrollSection';
import { GearImage } from '../components/ui/GearImage';
import { getCategoryIcon } from '../components/ui/GearVisualBadge';
import { compressImageFile } from '../utils/imageCompression';

export function EquipmentPage() {
  const {
    equipment,
    currentUser,
    addEquipment,
    updateEquipment,
    deleteEquipment,
  } = useAppStore();

  const isAdmin = canEditEquipment(currentUser.role);
  const [query, setQuery] = useState('');
  const [selectedCat, setSelectedCat] = useState<'all' | EquipmentCategory>('all');
  const [qrItem, setQrItem] = useState<EquipmentItem | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [bulkQrOpen, setBulkQrOpen] = useState(false);
  const [bulkQrMap, setBulkQrMap] = useState<Record<string, string>>({});

  // Add/Edit sheet
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<EquipmentItem | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<EquipmentCategory>('cameras');
  const [expectedQty, setExpectedQty] = useState(1);
  const [ownerTag, setOwnerTag] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [unitSerials, setUnitSerials] = useState<string[]>(['']);
  const [defaultDamagedQty, setDefaultDamagedQty] = useState(0);
  const [defaultNote, setDefaultNote] = useState('');
  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined);
  const [showUrlInput, setShowUrlInput] = useState(false);

  const activeItems = useMemo(
    () => equipment.filter((e) => e.active).sort((a, b) => a.itemNo - b.itemNo),
    [equipment]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeItems.filter((item) => {
      if (selectedCat !== 'all' && item.category !== selectedCat) return false;
      if (!q) return true;
      return `${item.itemNo} ${item.qrCode} ${item.name} ${item.ownerTag ?? ''} ${CATEGORY_LABELS[item.category]}`
        .toLowerCase()
        .includes(q);
    });
  }, [activeItems, query, selectedCat]);

  useEffect(() => {
    if (!bulkQrOpen) return;
    let cancelled = false;
    Promise.all(
      filtered.map(async (item) => {
        const url = await QRCode.toDataURL(item.qrCode, {
          width: 140,
          margin: 1,
          color: { dark: '#18181B', light: '#FFFFFF' },
        });
        return [item.id, url] as const;
      })
    ).then((pairs) => {
      if (!cancelled) setBulkQrMap(Object.fromEntries(pairs));
    });
    return () => {
      cancelled = true;
    };
  }, [bulkQrOpen, filtered]);

  useEffect(() => {
    if (!qrItem) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(qrItem.qrCode, {
      width: 240,
      margin: 2,
      color: { dark: '#18181B', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [qrItem]);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setCategory('cameras');
    setExpectedQty(1);
    setOwnerTag('');
    setTagsInput('');
    setUnitSerials(['']);
    setDefaultDamagedQty(0);
    setDefaultNote('');
    setImageUrl(undefined);
    setShowUrlInput(false);
    setFormOpen(true);
  };

  const openEdit = (item: EquipmentItem) => {
    setEditing(item);
    setName(item.name);
    setCategory(item.category);
    setExpectedQty(item.expectedQty);
    setOwnerTag(item.ownerTag ?? '');
    setTagsInput((item.tags ?? []).join(', '));
    const serials: string[] = [];
    for (let i = 0; i < Math.max(1, item.expectedQty); i++) {
      serials.push(item.units?.[i]?.serialNumber ?? '');
    }
    setUnitSerials(serials);
    setDefaultDamagedQty(item.defaultDamagedQty);
    setDefaultNote(item.defaultNote ?? '');
    setImageUrl(item.imageUrl);
    setShowUrlInput(false);
    setFormOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 600, 0.8);
      setImageUrl(compressed);
    } catch {
      // ignore invalid image
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const qty = Math.max(1, expectedQty);
    const parsedTags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const parsedUnits = Array.from({ length: qty }, (_, idx) => ({
      unitId: editing?.units?.[idx]?.unitId || `${editing?.id ?? 'new'}-u${idx + 1}`,
      label: `ตัวที่ ${idx + 1}`,
      serialNumber: unitSerials[idx]?.trim() || undefined,
    }));
    const hasCustomSerial = parsedUnits.some((u) => Boolean(u.serialNumber));

    if (editing) {
      updateEquipment(editing.id, {
        name: name.trim(),
        category,
        expectedQty: qty,
        ownerTag: ownerTag.trim() || undefined,
        tags: parsedTags.length > 0 ? parsedTags : undefined,
        units: hasCustomSerial ? parsedUnits : undefined,
        defaultDamagedQty: Math.max(0, defaultDamagedQty),
        defaultNote: defaultNote.trim() || undefined,
        imageUrl: imageUrl || undefined,
      });
    } else {
      addEquipment({
        name: name.trim(),
        category,
        expectedQty: qty,
        ownerTag: ownerTag.trim() || undefined,
        tags: parsedTags.length > 0 ? parsedTags : undefined,
        units: hasCustomSerial ? parsedUnits : undefined,
        defaultDamagedQty: Math.max(0, defaultDamagedQty),
        defaultNote: defaultNote.trim() || undefined,
        imageUrl: imageUrl || undefined,
      });
    }
    setFormOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            คลังอุปกรณ์หลัก
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            ทั้งหมด {activeItems.length} รายการ (อ้างอิงเอกสารสตูดิโอ)
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setBulkQrOpen(true)}
            className="flex min-h-[40px] items-center gap-1 whitespace-nowrap rounded-xl border border-zinc-200 bg-white px-2.5 text-xs font-semibold text-zinc-800 shadow-xs active:scale-95 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <Printer size={15} />
            QR ทั้งชุด
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={openAdd}
              className="pogo-btn-primary flex min-h-[40px] items-center gap-1 whitespace-nowrap rounded-full px-3 text-xs font-extrabold active:scale-95"
            >
              <Plus size={15} weight="bold" />
              เพิ่ม
            </button>
          )}
        </div>
      </div>

      {!isAdmin && (
        <div className="rounded-xl border border-zinc-200 bg-zinc-100/80 px-3.5 py-2.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
          เฉพาะสิทธิ์ <strong>Admin</strong> เท่านั้นที่เพิ่ม แก้ไข หรือลบรายการอุปกรณ์หลักได้ (คุณสามารถดูรายการและปริ้นท์ QR ได้)
        </div>
      )}

      <div className="space-y-2.5">
        <div className="relative">
          <MagnifyingGlass
            size={17}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ค้นหาอุปกรณ์ หรือรหัส GC-001..."
            className="h-11 w-full rounded-2xl border border-zinc-200/90 bg-white pl-10 pr-3 text-sm shadow-xs outline-none focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:focus:border-zinc-400"
          />
        </div>
        <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 pb-0.5">
          {[
            { id: 'all' as const, label: `ทั้งหมด (${activeItems.length})` },
            ...CATEGORY_ORDER.map((c) => ({ id: c, label: CATEGORY_LABELS[c] })),
          ].map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setSelectedCat(pill.id)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-all ${
                selectedCat === pill.id
                  ? 'bg-[#187A82] text-white shadow-xs dark:bg-[#24C49B] dark:text-[#082420]'
                  : 'bg-white text-slate-600 ring-1 ring-emerald-200/80 dark:bg-zinc-900 dark:text-zinc-400 dark:ring-zinc-800'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2.5">
        {filtered.map((item) => (
          <div
            key={item.id}
            className="pogo-card flex items-center justify-between gap-2.5 p-2.5"
          >
            <GearImage item={item} size="md" className="shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="shrink-0 rounded-full bg-[#EEF9F2] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#187A82] dark:bg-teal-950 dark:text-teal-300">
                  #{item.itemNo}
                </span>
                <span className="truncate text-[13px] font-bold text-[#1E3A3A] dark:text-zinc-50">
                  {item.name}
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 truncate text-[10.5px] text-slate-500 dark:text-zinc-400">
                <span className="font-mono font-semibold">{item.qrCode}</span>
                <span>•</span>
                <span className="tabular-nums">×{item.expectedQty}</span>
                {item.ownerTag && (
                  <>
                    <span>•</span>
                    <span className="font-semibold text-[#187A82] dark:text-teal-300">
                      {item.ownerTag}
                    </span>
                  </>
                )}
                {item.defaultDamagedQty > 0 && (
                  <span className="inline-flex items-center gap-0.5 font-bold text-[#E0468F]">
                    <WarningCircle size={11} weight="fill" />
                    ชำรุด {item.defaultDamagedQty}
                  </span>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                onClick={() => setQrItem(item)}
                aria-label={`ดู QR Code ของ ${item.name}`}
                className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-[#EEF9F2] hover:text-[#187A82] active:scale-95 dark:hover:bg-teal-950 dark:hover:text-teal-300"
              >
                <QrCode size={16} />
              </button>
              {isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    aria-label={`แก้ไข ${item.name}`}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-[#EEF9F2] hover:text-[#187A82] active:scale-95 dark:hover:bg-teal-950 dark:hover:text-teal-300"
                  >
                    <PencilSimple size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteEquipment(item.id)}
                    aria-label={`ลบ ${item.name}`}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-pink-50 hover:text-[#E0468F] active:scale-95 dark:hover:bg-pink-950"
                  >
                    <Trash size={16} />
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* QR Label Preview & Print Sheet */}
      <BottomSheet
        open={Boolean(qrItem)}
        onClose={() => setQrItem(null)}
        title="สติกเกอร์ QR อุปกรณ์"
        subtitle="ปริ้นท์ติดกล่องหรือตัวอุปกรณ์เพื่อสแกนตรวจเช็ค"
        size="md"
        footer={
          <button
            type="button"
            onClick={() => window.print()}
            className="no-print flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-zinc-900 text-sm font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900"
          >
            <Printer size={18} />
            พิมพ์สติกเกอร์ QR
          </button>
        }
      >
        {qrItem && (
          <div className="flex flex-col items-center py-2">
            <div className="flex flex-col items-center rounded-2xl border border-zinc-200 bg-white p-5 text-center shadow-sm">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`QR Code ${qrItem.qrCode}`}
                  className="h-44 w-44"
                />
              ) : (
                <div className="h-44 w-44 animate-pulse rounded-xl bg-zinc-100" />
              )}
              <div className="mt-2 font-mono text-sm font-bold tracking-wider text-zinc-900">
                {qrItem.qrCode}
              </div>
              <div className="mt-0.5 text-xs font-medium text-zinc-700">
                #{qrItem.itemNo} {qrItem.name}
              </div>
              <div className="text-[11px] text-zinc-500">
                ยอดมาตรฐาน: {qrItem.expectedQty} ชิ้น
                {qrItem.ownerTag ? ` • ${qrItem.ownerTag}` : ''}
              </div>
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Bulk QR Print Sheet */}
      <BottomSheet
        open={bulkQrOpen}
        onClose={() => setBulkQrOpen(false)}
        title={`ชุดสติกเกอร์ QR (${filtered.length} รายการ)`}
        subtitle="กดพิมพ์เพื่อสั่งปริ้นท์สติกเกอร์ติดอุปกรณ์ทั้งหมดในครั้งเดียว"
        size="lg"
        scrollable={false}
        footer={
          <button
            type="button"
            onClick={() => window.print()}
            className="no-print pogo-btn-primary flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full text-sm font-extrabold"
          >
            <Printer size={17} />
            พิมพ์สติกเกอร์ทั้งหมด ({filtered.length} ดวง)
          </button>
        }
      >
        <ScrollSection deps={[bulkQrOpen, filtered.length]}>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="flex flex-col items-center rounded-xl border border-emerald-100 bg-white p-2.5 text-center"
              >
                {bulkQrMap[item.id] ? (
                  <img
                    src={bulkQrMap[item.id]}
                    alt={item.qrCode}
                    className="h-24 w-24"
                  />
                ) : (
                  <div className="h-24 w-24 animate-pulse rounded-lg bg-zinc-100" />
                )}
                <div className="mt-1 font-mono text-[11px] font-bold text-zinc-900">
                  {item.qrCode}
                </div>
                <div className="line-clamp-1 text-[10px] font-medium text-zinc-600">
                  #{item.itemNo} {item.name}
                </div>
              </div>
            ))}
          </div>
        </ScrollSection>
      </BottomSheet>

      {/* Admin Add/Edit Equipment Sheet */}
      <BottomSheet
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `แก้ไขอุปกรณ์ #${editing.itemNo}` : 'เพิ่มอุปกรณ์ใหม่'}
        subtitle={
          editing
            ? `รหัส ${editing.qrCode} · พร้อมใช้ ${Math.max(
                0,
                expectedQty - defaultDamagedQty
              )}/${expectedQty} ชิ้น`
            : 'กรอกรายละเอียดอุปกรณ์เพื่อเพิ่มเข้าคลังสตูดิโอ'
        }
        size="lg"
        scrollable={false}
        footer={
          <button
            type="submit"
            form="equipment-form"
            className="pogo-btn-primary min-h-[52px] w-full rounded-full text-sm font-extrabold active:scale-[0.985]"
          >
            {editing ? 'บันทึกการแก้ไข' : 'เพิ่มลงคลังอุปกรณ์'}
          </button>
        }
      >
        <form
          id="equipment-form"
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col gap-3"
        >
          {/* SECTION 1 (Fixed): Compact Visual Header + Photo Controls (No Duplicate!) */}
          <div className="shrink-0 space-y-2 rounded-2xl bg-[#EEF9F2] p-2.5 ring-1 ring-emerald-200/70 dark:bg-teal-950/40 dark:ring-teal-900">
            <div className="flex items-center gap-2.5">
              <label className="relative shrink-0 cursor-pointer active:scale-95">
                <GearImage
                  item={
                    editing ?? {
                      id: 'new-item',
                      name: name || 'อุปกรณ์ใหม่',
                      category,
                      imageUrl,
                    }
                  }
                  customPhotoUrl={imageUrl}
                  size="md"
                />
                <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#187A82] text-white shadow-xs ring-2 ring-white">
                  <Camera size={10} weight="fill" />
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleImageUpload(e)}
                />
              </label>

              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-extrabold text-[#1E3A3A] dark:text-stone-50">
                  {name || editing?.name || 'อุปกรณ์ใหม่'}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1 text-[10.5px]">
                  {editing && (
                    <span className="rounded-full bg-white px-2 py-0.5 font-mono font-semibold text-[#187A82] ring-1 ring-emerald-200/80 dark:bg-zinc-900 dark:text-teal-300">
                      {editing.qrCode}
                    </span>
                  )}
                  <span
                    className={`rounded-full px-2 py-0.5 font-bold tabular-nums ${
                      defaultDamagedQty > 0
                        ? 'bg-pink-100 text-[#D93B85]'
                        : 'bg-white text-[#188F7A] ring-1 ring-emerald-200/80'
                    }`}
                  >
                    พร้อม {Math.max(0, expectedQty - defaultDamagedQty)}/
                    {expectedQty}
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <label className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-white px-2.5 text-[11px] font-bold text-[#187A82] shadow-2xs ring-1 ring-emerald-200 active:scale-95 dark:bg-zinc-900 dark:text-teal-300">
                  <Camera size={12} weight="fill" />
                  รูป
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleImageUpload(e)}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setShowUrlInput((v) => !v)}
                  className={`h-8 rounded-full px-2.5 text-[11px] font-bold ring-1 transition-colors active:scale-95 ${
                    showUrlInput
                      ? 'bg-[#187A82] text-white ring-[#187A82]'
                      : 'bg-white text-slate-600 ring-emerald-200 dark:bg-zinc-900 dark:text-slate-300'
                  }`}
                >
                  URL
                </button>
              </div>
            </div>

            {showUrlInput && (
              <div className="flex items-center gap-1.5">
                <input
                  type="url"
                  value={imageUrl?.startsWith('data:') ? '' : imageUrl ?? ''}
                  onChange={(e) =>
                    setImageUrl(e.target.value.trim() || undefined)
                  }
                  placeholder="วางลิงก์รูปภาพ https://..."
                  className="h-8 min-w-0 flex-1 rounded-full bg-white px-3 text-xs text-slate-800 ring-1 ring-emerald-200 outline-none focus:ring-2 focus:ring-[#187A82] dark:bg-zinc-900 dark:text-slate-100"
                />
                {imageUrl && (
                  <button
                    type="button"
                    onClick={() => setImageUrl(undefined)}
                    className="h-8 shrink-0 rounded-full bg-pink-50 px-2.5 text-[10.5px] font-bold text-[#D93B85] ring-1 ring-pink-200"
                  >
                    รีเซ็ต
                  </button>
                )}
              </div>
            )}
          </div>

          {/* SECTION 2 (Bounded Independent Scroll): Ultra-Compact Form Controls */}
          <ScrollSection
            deps={[formOpen, editing?.id, category, showUrlInput]}
          >
            <div className="space-y-3">
              {/* Name Input */}
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#187A82] dark:text-teal-300">
                  ชื่ออุปกรณ์
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="เช่น กล้อง Sony FX3"
                  className="h-10 w-full rounded-xl bg-white px-3 text-sm font-semibold text-[#1E3A3A] ring-1 ring-emerald-200/80 outline-none focus:ring-2 focus:ring-[#187A82] dark:bg-zinc-900 dark:text-stone-50 dark:ring-zinc-700"
                />
              </div>

              {/* Compact 2-Col Steppers right above the fold! */}
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-white p-2.5 ring-1 ring-emerald-200/75 dark:bg-zinc-900 dark:ring-zinc-700/80">
                  <div className="text-[10.5px] font-bold text-slate-500">
                    จำนวนมาตรฐาน
                  </div>
                  <div className="mt-1.5 flex items-center justify-between">
                    <button
                      type="button"
                      aria-label="ลดจำนวนมาตรฐาน"
                      disabled={expectedQty <= 1}
                      onClick={() => {
                        const next = Math.max(1, expectedQty - 1);
                        setExpectedQty(next);
                        if (defaultDamagedQty > next)
                          setDefaultDamagedQty(next);
                      }}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EEF9F2] text-[#187A82] active:scale-95 disabled:opacity-35 dark:bg-teal-950 dark:text-teal-300"
                    >
                      <Minus size={14} weight="bold" />
                    </button>
                    <span className="text-base font-black tabular-nums text-[#1E3A3A] dark:text-stone-50">
                      {expectedQty}
                    </span>
                    <button
                      type="button"
                      aria-label="เพิ่มจำนวนมาตรฐาน"
                      onClick={() => setExpectedQty((v) => v + 1)}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EEF9F2] text-[#187A82] active:scale-95 dark:bg-teal-950 dark:text-teal-300"
                    >
                      <Plus size={14} weight="bold" />
                    </button>
                  </div>
                </div>

                <div className="rounded-xl bg-white p-2.5 ring-1 ring-pink-200/75 dark:bg-zinc-900 dark:ring-pink-900/50">
                  <div className="text-[10.5px] font-bold text-slate-500">
                    จำนวนชำรุดเดิม
                  </div>
                  <div className="mt-1.5 flex items-center justify-between">
                    <button
                      type="button"
                      aria-label="ลดจำนวนชำรุด"
                      disabled={defaultDamagedQty <= 0}
                      onClick={() =>
                        setDefaultDamagedQty((v) => Math.max(0, v - 1))
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-pink-50 text-[#D93B85] active:scale-95 disabled:opacity-35 dark:bg-pink-950/60 dark:text-pink-300"
                    >
                      <Minus size={14} weight="bold" />
                    </button>
                    <span
                      className={`text-base font-black tabular-nums ${
                        defaultDamagedQty > 0
                          ? 'text-[#E0468F]'
                          : 'text-[#1E3A3A] dark:text-stone-50'
                      }`}
                    >
                      {defaultDamagedQty}
                    </span>
                    <button
                      type="button"
                      aria-label="เพิ่มจำนวนชำรุด"
                      disabled={defaultDamagedQty >= expectedQty}
                      onClick={() =>
                        setDefaultDamagedQty((v) =>
                          Math.min(expectedQty, v + 1)
                        )
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-pink-50 text-[#D93B85] active:scale-95 disabled:opacity-35 dark:bg-pink-950/60 dark:text-pink-300"
                    >
                      <Plus size={14} weight="bold" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Compact GearDex Category Pills */}
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#187A82] dark:text-teal-300">
                  หมวดหมู่
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORY_ORDER.map((cat) => {
                    const active = category === cat;
                    const CatIcon = getCategoryIcon(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-bold transition-all active:scale-95 ${
                          active
                            ? 'bg-[#187A82] text-white shadow-xs dark:bg-[#24C49B] dark:text-[#082420]'
                            : 'bg-white text-slate-600 ring-1 ring-emerald-200/75 dark:bg-zinc-900 dark:text-slate-300 dark:ring-zinc-700'
                        }`}
                      >
                        <CatIcon
                          size={13}
                          weight={active ? 'fill' : 'duotone'}
                        />
                        {CATEGORY_LABELS[cat].split(' ')[0]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Compact 2-Column Owner Tag + Custom Tags */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">
                    เจ้าของ / ผู้ดูแล
                  </label>
                  <input
                    type="text"
                    value={ownerTag}
                    onChange={(e) => setOwnerTag(e.target.value)}
                    placeholder="เช่น อาร์ต, ต๋อง"
                    className="h-9 w-full rounded-xl bg-white px-2.5 text-xs text-[#1E3A3A] ring-1 ring-emerald-200/80 outline-none focus:ring-2 focus:ring-[#187A82] dark:bg-zinc-900 dark:text-stone-50"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">
                    แท็กเพิ่มเติม (คั่นด้วย ,)
                  </label>
                  <input
                    type="text"
                    value={tagsInput}
                    onChange={(e) => setTagsInput(e.target.value)}
                    placeholder="เช่น งานพิธี, กล้องหลัก"
                    className="h-9 w-full rounded-xl bg-white px-2.5 text-xs text-[#1E3A3A] ring-1 ring-emerald-200/80 outline-none focus:ring-2 focus:ring-[#187A82] dark:bg-zinc-900 dark:text-stone-50"
                  />
                </div>
              </div>

              {/* Per-Unit Serial Numbers (Compact 2-col inputs) */}
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#187A82] dark:text-teal-300">
                  หมายเลข Serial รายชิ้น ({expectedQty} ตัว)
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {Array.from({ length: Math.min(expectedQty, 12) }, (_, idx) => (
                    <input
                      key={idx}
                      type="text"
                      value={unitSerials[idx] ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setUnitSerials((prev) => {
                          const next = [...prev];
                          next[idx] = val;
                          return next;
                        });
                      }}
                      placeholder={`#${idx + 1} S/N (${editing?.qrCode ?? 'GC'}-${idx + 1})`}
                      className="h-8.5 w-full rounded-xl bg-white px-2.5 font-mono text-[11px] text-[#1E3A3A] ring-1 ring-emerald-200/80 outline-none focus:ring-2 focus:ring-[#187A82] dark:bg-zinc-900 dark:text-stone-50"
                    />
                  ))}
                </div>
              </div>

              {/* Default Note */}
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-500">
                  หมายเหตุเริ่มต้น
                </label>
                <input
                  type="text"
                  value={defaultNote}
                  onChange={(e) => setDefaultNote(e.target.value)}
                  placeholder="เช่น รอซ่อม, ฮอตชูหลวม"
                  className="h-9 w-full rounded-xl bg-white px-2.5 text-xs text-[#1E3A3A] ring-1 ring-emerald-200/80 outline-none focus:ring-2 focus:ring-[#187A82] dark:bg-zinc-900 dark:text-stone-50"
                />
              </div>
            </div>
          </ScrollSection>
        </form>
      </BottomSheet>
    </div>
  );
}
