import { useMemo, useState } from 'react';
import { DayPicker } from 'react-day-picker';
import 'react-day-picker/style.css';
import { addDays, format, isSameDay, isValid, parseISO } from 'date-fns';
import { th } from 'date-fns/locale';
import { CalendarBlank, CaretDown } from '@phosphor-icons/react';
import { BottomSheet } from './BottomSheet';

interface DatePickerFieldProps {
  value: string; // YYYY-MM-DD
  onChange: (nextIsoDate: string) => void;
  label?: string;
  sheetTitle?: string;
  variant?: 'pill' | 'row' | 'input';
  ariaLabel?: string;
}

function formatThaiDate(date: Date, shortYear = false): string {
  const buddhistYear = date.getFullYear() + 543;
  const yearStr = shortYear
    ? String(buddhistYear).slice(-2)
    : String(buddhistYear);
  const dayMonth = format(date, 'd MMM', { locale: th });
  return `${dayMonth} ${yearStr}`;
}

export function DatePickerField({
  value,
  onChange,
  label,
  sheetTitle = 'เลือกวันที่',
  variant = 'row',
  ariaLabel = 'เลือกวันที่',
}: DatePickerFieldProps) {
  const [open, setOpen] = useState(false);

  const selectedDate = useMemo(() => {
    const parsed = parseISO(value);
    return isValid(parsed) ? parsed : new Date();
  }, [value]);

  const [month, setMonth] = useState<Date>(selectedDate);

  const today = useMemo(() => new Date(), []);
  const presets = useMemo(
    () => [
      { label: 'วันนี้', date: today },
      { label: 'พรุ่งนี้', date: addDays(today, 1) },
      { label: 'มะรืนนี้', date: addDays(today, 2) },
    ],
    [today]
  );

  const handleOpen = () => {
    setMonth(selectedDate);
    setOpen(true);
  };

  const handleSelect = (date: Date | undefined) => {
    if (!date) return;
    onChange(format(date, 'yyyy-MM-dd'));
    setOpen(false);
  };

  return (
    <>
      {variant === 'pill' && (
        <button
          type="button"
          onClick={handleOpen}
          aria-label={ariaLabel}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-stone-100 px-3 py-1.5 text-xs font-semibold tabular-nums text-stone-700 ring-1 ring-stone-200/80 transition-colors hover:bg-stone-200/70 active:scale-95 dark:bg-zinc-800 dark:text-stone-200 dark:ring-zinc-700"
        >
          <CalendarBlank
            size={14}
            weight="duotone"
            className="text-stone-500 dark:text-stone-400"
          />
          <span>{formatThaiDate(selectedDate, true)}</span>
          <CaretDown
            size={11}
            weight="bold"
            className="text-stone-400 dark:text-stone-500"
          />
        </button>
      )}

      {variant === 'row' && (
        <button
          type="button"
          onClick={handleOpen}
          aria-label={ariaLabel}
          className="flex w-full items-center justify-between gap-3 rounded-2xl bg-stone-50 px-3.5 py-3 text-left ring-1 ring-stone-200/80 transition-colors hover:bg-stone-100/80 active:scale-[0.99] dark:bg-zinc-800/60 dark:ring-zinc-700 dark:hover:bg-zinc-800"
        >
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-stone-600 dark:text-stone-300">
            <CalendarBlank
              size={16}
              weight="duotone"
              className="text-stone-500 dark:text-stone-400"
            />
            {label ?? 'วันที่'}
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold tabular-nums text-stone-900 dark:text-stone-50">
            {formatThaiDate(selectedDate, false)}
            <CaretDown size={12} weight="bold" className="text-stone-400" />
          </span>
        </button>
      )}

      {variant === 'input' && (
        <button
          type="button"
          onClick={handleOpen}
          aria-label={ariaLabel}
          className="flex h-11 w-full items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-left text-sm font-medium text-zinc-900 transition-colors hover:bg-zinc-100/80 active:scale-[0.99] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
        >
          <span className="inline-flex items-center gap-2 tabular-nums">
            <CalendarBlank
              size={16}
              weight="duotone"
              className="text-zinc-500 dark:text-zinc-400"
            />
            {formatThaiDate(selectedDate, false)}
          </span>
          <CaretDown size={13} weight="bold" className="text-zinc-400" />
        </button>
      )}

      <BottomSheet
        open={open}
        onClose={() => setOpen(false)}
        title={sheetTitle}
        subtitle={`วันที่เลือกไว้: ${formatThaiDate(selectedDate, false)}`}
        size="auto"
      >
        <div className="space-y-3">
          {/* Quick Presets */}
          <div className="grid grid-cols-3 gap-2">
            {presets.map((preset) => {
              const active = isSameDay(selectedDate, preset.date);
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => handleSelect(preset.date)}
                  className={`rounded-full py-2 text-xs font-bold transition-colors active:scale-95 ${
                    active
                      ? 'pogo-btn-primary'
                      : 'bg-[#EEF9F2] text-[#187A82] hover:bg-[#E0F5E9] dark:bg-teal-950/60 dark:text-teal-300'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {/* React DayPicker Calendar */}
          <div className="gearcheck-rdp flex justify-center rounded-2xl bg-stone-50/80 p-2.5 ring-1 ring-stone-200/70 dark:bg-zinc-800/40 dark:ring-zinc-800">
            <DayPicker
              mode="single"
              locale={th}
              month={month}
              onMonthChange={setMonth}
              selected={selectedDate}
              onSelect={handleSelect}
              showOutsideDays
              formatters={{
                formatCaption: (date) => {
                  const monthName = format(date, 'LLLL', { locale: th });
                  const beYear = date.getFullYear() + 543;
                  return `${monthName} ${beYear}`;
                },
              }}
            />
          </div>
        </div>
      </BottomSheet>
    </>
  );
}
