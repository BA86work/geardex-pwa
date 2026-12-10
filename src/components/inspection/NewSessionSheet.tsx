import { useMemo, useState } from 'react';
import { ClipboardText, Truck, ArrowUUpLeft } from '@phosphor-icons/react';
import { useAppStore } from '../../store/useAppStore';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  EquipmentCategory,
} from '../../types/inventory';
import { BottomSheet } from '../ui/BottomSheet';
import { DatePickerField } from '../ui/DatePickerField';
import { ScrollSection } from '../ui/ScrollSection';

type NewSessionChoice = 'annual' | 'event_out' | 'event_in';

interface NewSessionSheetProps {
  open: boolean;
  onClose: () => void;
  onCreated?: () => void;
}

export function NewSessionSheet({
  open,
  onClose,
  onCreated,
}: NewSessionSheetProps) {
  const { equipment, sessions, startNewSession, startCheckinFromSession } =
    useAppStore();

  const [newChoice, setNewChoice] = useState<NewSessionChoice>('event_out');
  const [newTitle, setNewTitle] = useState('');
  const [newDate, setNewDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [pickCustomCats, setPickCustomCats] = useState(false);
  const [selectedEventCats, setSelectedEventCats] = useState<
    EquipmentCategory[]
  >([
    'cameras',
    'lenses',
    'flash_triggers',
    'power_cables',
    'stands_bags',
    'storage_filters',
  ]);

  const JOB_PRESETS: {
    id: string;
    label: string;
    cats: EquipmentCategory[];
    custom: boolean;
  }[] = [
    {
      id: 'all',
      label: 'ครบทุกหมวด (งานพิธีใหญ่)',
      cats: CATEGORY_ORDER,
      custom: false,
    },
    {
      id: 'photo',
      label: 'ชุดภาพนิ่งคล่องตัว',
      cats: ['cameras', 'lenses', 'flash_triggers', 'power_cables', 'storage_filters'],
      custom: true,
    },
    {
      id: 'studio',
      label: 'ชุดไฟสตูดิโอ',
      cats: ['cameras', 'lenses', 'studio_lighting', 'stands_bags', 'power_cables'],
      custom: true,
    },
  ];

  const allActiveEquipment = useMemo(
    () => equipment.filter((e) => e.active).sort((a, b) => a.itemNo - b.itemNo),
    [equipment]
  );

  const customSelectedCount = useMemo(
    () =>
      allActiveEquipment.filter((i) => selectedEventCats.includes(i.category))
        .length,
    [allActiveEquipment, selectedEventCats]
  );

  const toggleEventCat = (cat: EquipmentCategory) => {
    setSelectedEventCats((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (newChoice === 'event_in') {
      const latestEventCheckout =
        sessions.find(
          (s) =>
            s.inspectionType === 'event' &&
            s.phase === 'checkout' &&
            s.status === 'completed'
        ) ??
        sessions.find(
          (s) => s.inspectionType === 'event' && s.phase === 'checkout'
        );
      if (latestEventCheckout) {
        startCheckinFromSession(latestEventCheckout.id, newDate);
      } else {
        startNewSession({
          title: newTitle.trim() || `ตรวจรับคืนหลังจบงาน (${newDate})`,
          shootDate: newDate,
          inspectionType: 'event',
          phase: 'checkin',
        });
      }
      setNewTitle('');
      onClose();
      onCreated?.();
      return;
    }

    const isAnnual = newChoice === 'annual';
    const title =
      newTitle.trim() ||
      (isAnnual ? `ตรวจประจำปี (${newDate})` : `เบิกของออกงาน (${newDate})`);

    const includedIds =
      !isAnnual && pickCustomCats
        ? allActiveEquipment
            .filter((item) => selectedEventCats.includes(item.category))
            .map((item) => item.id)
        : undefined;

    startNewSession({
      title,
      shootDate: newDate,
      inspectionType: isAnnual ? 'annual' : 'event',
      phase: isAnnual ? 'audit' : 'checkout',
      includedEquipmentIds: includedIds,
    });
    setNewTitle('');
    onClose();
    onCreated?.();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="เปิดรอบตรวจเช็คใหม่"
      subtitle="ขั้นที่ 1 — เลือกรูปแบบการตรวจที่ต้องการ"
      size="lg"
      scrollable={false}
      footer={
        <button
          type="submit"
          form="new-session-form"
          disabled={
            newChoice === 'event_out' &&
            pickCustomCats &&
            customSelectedCount === 0
          }
          className="pogo-btn-primary min-h-[52px] w-full rounded-full text-sm font-extrabold active:scale-[0.985] disabled:opacity-40"
        >
          {newChoice === 'annual'
            ? `เริ่มตรวจประจำปี (${allActiveEquipment.length} รายการ)`
            : newChoice === 'event_in'
            ? 'เริ่มตรวจรับคืน (Check-In)'
            : `เริ่มเบิกของออกงาน (${
                pickCustomCats
                  ? customSelectedCount
                  : allActiveEquipment.length
              } รายการ)`}
        </button>
      }
    >
      <form
        id="new-session-form"
        onSubmit={handleSubmit}
        className="flex min-h-0 flex-1 flex-col gap-3"
      >
        {/* SECTION 1: Mode Selector (Fixed) */}
        <section className="grid shrink-0 grid-cols-3 gap-1.5">
          {(
            [
              {
                id: 'annual' as const,
                icon: ClipboardText,
                title: 'ตรวจประจำปี',
                sub: `${allActiveEquipment.length} ชิ้น`,
              },
              {
                id: 'event_out' as const,
                icon: Truck,
                title: 'เบิกออกงาน',
                sub: 'ขาออก',
              },
              {
                id: 'event_in' as const,
                icon: ArrowUUpLeft,
                title: 'รับของคืน',
                sub: 'ขาเข้า',
              },
            ]
          ).map((opt) => {
            const Icon = opt.icon;
            const selected = newChoice === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setNewChoice(opt.id)}
                className={`flex flex-col items-center justify-center gap-1 rounded-2xl p-2.5 text-center transition-colors ${
                  selected
                    ? 'bg-[#EEF9F2] text-[#187A82] ring-2 ring-[#24C49B] dark:bg-teal-950/60 dark:text-white'
                    : 'bg-white text-slate-600 ring-1 ring-emerald-100 hover:bg-[#F4FBF7] dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-800'
                }`}
              >
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                    selected
                      ? 'bg-gradient-to-br from-[#9BE285] to-[#24C49B] text-white'
                      : 'bg-[#EEF9F2] text-[#187A82] dark:bg-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  <Icon size={17} weight="duotone" />
                </div>
                <div className="text-[11.5px] font-extrabold leading-tight">
                  {opt.title}
                </div>
                <div className="text-[10px] font-semibold opacity-75">
                  {opt.sub}
                </div>
              </button>
            );
          })}
        </section>

        {/* SECTION 2: Bounded Scrollable Details */}
        <ScrollSection
          deps={[newChoice, pickCustomCats, selectedEventCats.length]}
          header={
            <div className="text-xs font-extrabold text-[#187A82] dark:text-teal-300">
              {newChoice === 'event_in'
                ? 'รายละเอียดรอบรับคืน'
                : 'ตั้งค่างาน & วันที่'}
            </div>
          }
        >
          {newChoice !== 'event_in' ? (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-zinc-400">
                  {newChoice === 'annual'
                    ? 'ชื่อรอบตรวจประจำปี'
                    : 'ชื่องาน / วันพิธี'}
                </label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder={
                    newChoice === 'annual'
                      ? 'เช่น ตรวจประจำปี 2569'
                      : 'เช่น งานวันพิธีรับปริญญา / งานแต่งเช้า'
                  }
                  className="h-11 w-full rounded-xl border border-emerald-200/80 bg-white px-3 text-sm outline-none focus:border-[#187A82] dark:border-zinc-700 dark:bg-zinc-900"
                />
              </div>

              {newChoice === 'event_out' && (
                <div className="space-y-2.5 rounded-xl bg-white p-3 ring-1 ring-emerald-100 dark:bg-zinc-900 dark:ring-teal-900/60">
                  <div className="text-[11px] font-bold text-[#187A82] dark:text-teal-300">
                    ชุดออกงานสำเร็จรูป (Preset)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {JOB_PRESETS.map((preset) => {
                      const activePreset =
                        (!preset.custom && !pickCustomCats) ||
                        (preset.custom &&
                          pickCustomCats &&
                          preset.cats.length === selectedEventCats.length &&
                          preset.cats.every((c) =>
                            selectedEventCats.includes(c)
                          ));
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setPickCustomCats(preset.custom);
                            setSelectedEventCats(preset.cats);
                          }}
                          className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                            activePreset
                              ? 'bg-[#187A82] text-white'
                              : 'bg-[#EEF9F2] text-slate-600 ring-1 ring-emerald-200/80 dark:bg-zinc-800 dark:text-slate-300'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  <label className="flex cursor-pointer items-center justify-between gap-2 pt-1 text-xs font-medium text-slate-700 dark:text-zinc-300">
                    <span>ปรับเลือกหมวดเอง</span>
                    <input
                      type="checkbox"
                      checked={pickCustomCats}
                      onChange={(e) => setPickCustomCats(e.target.checked)}
                      className="h-4 w-4 accent-[#187A82]"
                    />
                  </label>

                  {pickCustomCats && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {CATEGORY_ORDER.map((cat) => {
                        const checked = selectedEventCats.includes(cat);
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => toggleEventCat(cat)}
                            className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                              checked
                                ? 'bg-[#24C49B] text-white'
                                : 'bg-slate-50 text-slate-500 ring-1 ring-emerald-200/70 dark:bg-zinc-800 dark:text-zinc-400 dark:ring-zinc-700'
                            }`}
                          >
                            {CATEGORY_LABELS[cat]}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-zinc-400">
                  วันที่
                </label>
                <DatePickerField
                  variant="input"
                  value={newDate}
                  onChange={setNewDate}
                  sheetTitle="เลือกวันที่รอบตรวจ"
                  ariaLabel="เลือกวันที่รอบตรวจ"
                />
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-white p-4 text-xs leading-relaxed text-slate-600 ring-1 ring-emerald-100 dark:bg-zinc-900 dark:text-zinc-300">
              ระบบจะดึงรายการอุปกรณ์จากรอบเบิกออกล่าสุดมาเปิดเป็นรอบ{' '}
              <strong>รับของคืน (Check-In)</strong>{' '}
              และเปรียบเทียบยอดของหายหรือชำรุดเพิ่มให้อัตโนมัติ
            </div>
          )}
        </ScrollSection>
      </form>
    </BottomSheet>
  );
}
