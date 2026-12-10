import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CaretDown,
  CheckCircle,
  QrCode,
  Sparkle,
} from '@phosphor-icons/react';
import { Html5Qrcode } from 'html5-qrcode';
import { BottomSheet } from '../ui/BottomSheet';
import { EquipmentItem, InspectionEntry } from '../../types/inventory';
import { GearImage } from '../ui/GearImage';

interface QrScannerSheetProps {
  open: boolean;
  onClose: () => void;
  onScanCode: (code: string) => { ok: boolean; message: string };
  stageLabel?: string;
  stageItems?: EquipmentItem[];
  entries?: Record<string, InspectionEntry>;
  pendingItems?: EquipmentItem[];
  checkedCount?: number;
  totalCount?: number;
}

export function QrScannerSheet({
  open,
  onClose,
  onScanCode,
  stageLabel,
  stageItems,
  entries = {},
  pendingItems = [],
  checkedCount = 0,
  totalCount = 0,
}: QrScannerSheetProps) {
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [lastResult, setLastResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const [canScrollDown, setCanScrollDown] = useState(false);
  const [canScrollUp, setCanScrollUp] = useState(false);
  const lastScannedRef = useRef<{ code: string; time: number }>({
    code: '',
    time: 0,
  });

  const updateScrollHints = () => {
    const el = listScrollRef.current;
    if (!el) {
      setCanScrollDown(false);
      setCanScrollUp(false);
      return;
    }
    setCanScrollUp(el.scrollTop > 6);
    setCanScrollDown(el.scrollTop + el.clientHeight < el.scrollHeight - 6);
  };

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
      } catch {
        // ignore cleanup errors
      }
      scannerRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!open) {
      void stopCamera();
      setLastResult(null);
      setCameraError(null);
    }
    return () => {
      void stopCamera();
    };
  }, [open]);

  const startCamera = async () => {
    setCameraError(null);
    try {
      const scanner = new Html5Qrcode('gearcheck-qr-reader');
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 200, height: 200 } },
        (decodedText) => {
          const now = Date.now();
          if (
            lastScannedRef.current.code === decodedText &&
            now - lastScannedRef.current.time < 1800
          ) {
            return;
          }
          lastScannedRef.current = { code: decodedText, time: now };
          const res = onScanCode(decodedText);
          setLastResult(res);
        },
        () => {
          // ignore per-frame scan misses
        }
      );
      setCameraActive(true);
    } catch {
      setCameraError(
        'ไม่สามารถเปิดกล้องได้ สามารถแตะรายการแนะนำด้านล่างหรือพิมพ์รหัส QR ได้ทันที'
      );
      setCameraActive(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    const res = onScanCode(manualCode);
    setLastResult(res);
    if (res.ok) setManualCode('');
  };

  const listItems = stageItems ?? pendingItems;
  const displayItems = listItems.slice(0, 9);

  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(updateScrollHints);
    return () => cancelAnimationFrame(raf);
  }, [open, displayItems.length, lastResult]);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="สแกน QR อุปกรณ์"
      subtitle={
        stageLabel
          ? `กำลังตรวจหมวด: ${stageLabel} • ตรวจแล้ว ${checkedCount}/${totalCount} ชิ้น`
          : 'สแกนสติกเกอร์รหัส GC-001 ถึง GC-050 เพื่อติ๊กตรวจเช็คอัตโนมัติ'
      }
      size="lg"
      scrollable={false}
      footer={
        /* SECTION 3: Manual QR Input (Pinned Footer) */
        <form onSubmit={handleManualSubmit} className="space-y-1.5">
          <label
            htmlFor="manual-qr"
            className="block text-[11px] font-semibold text-stone-500 dark:text-stone-400"
          >
            หรือพิมพ์รหัส QR ด้วยตนเอง
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <QrCode
                size={17}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
              />
              <input
                id="manual-qr"
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="เช่น GC-001"
                className="h-11 w-full rounded-xl border border-stone-200 bg-stone-50 pl-9 pr-3 text-sm uppercase text-stone-900 outline-none focus:border-stone-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-stone-50"
              />
            </div>
            <button
              type="submit"
              className="h-11 shrink-0 rounded-xl bg-stone-900 px-4 text-xs font-bold text-white active:scale-95 dark:bg-stone-100 dark:text-stone-900"
            >
              ติ๊กเช็ค
            </button>
          </div>
        </form>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        {/* SECTION 1: Fixed-Height Camera Viewfinder */}
        <section className="shrink-0 space-y-2">
          <div className="overflow-hidden rounded-2xl border border-stone-200 bg-stone-950 dark:border-zinc-800">
            <div
              id="gearcheck-qr-reader"
              className={cameraActive ? 'h-[190px] w-full' : 'hidden'}
            />
            {!cameraActive && (
              <div className="flex h-[152px] flex-col items-center justify-center gap-2 px-4 text-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-stone-800 text-stone-200">
                  <Camera size={20} />
                </div>
                <p className="text-[11.5px] text-stone-400">
                  เปิดกล้องเพื่อสแกน QR บนกล่องหรือตัวอุปกรณ์
                </p>
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="min-h-[38px] rounded-xl bg-white px-4 text-xs font-bold text-stone-900 active:scale-95"
                >
                  เปิดกล้องสแกน QR
                </button>
              </div>
            )}
          </div>

          {cameraError && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
              {cameraError}
            </p>
          )}

          {lastResult && (
            <div
              className={`animate-fade-down flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${
                lastResult.ok
                  ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
              }`}
            >
              <CheckCircle size={16} weight="fill" className="shrink-0" />
              <span className="truncate">{lastResult.message}</span>
            </div>
          )}
        </section>

        {/* SECTION 2: Bounded Independent-Scroll Stage Items List */}
        <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl bg-stone-50/80 p-3 ring-1 ring-stone-200/75 dark:bg-zinc-800/35 dark:ring-zinc-800">
          <div className="mb-2 flex shrink-0 items-center justify-between">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-stone-700 dark:text-stone-300">
              <Sparkle size={13} weight="fill" className="text-amber-500" />
              {stageLabel
                ? `รายการในหมวด "${stageLabel}"`
                : 'รายการแนะนำ'}
            </span>
            <span className="rounded-full bg-white px-2 py-0.5 text-[10.5px] font-bold tabular-nums text-stone-600 ring-1 ring-stone-200/70 dark:bg-zinc-900 dark:text-stone-300 dark:ring-zinc-700">
              {checkedCount}/{totalCount}
            </span>
          </div>

          {displayItems.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-xl bg-emerald-50/80 px-3.5 py-3 text-center text-xs font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
              สแกนครบทุกรายการในหมวดนี้แล้ว ✓
            </div>
          ) : (
            <div className="relative flex min-h-0 flex-1 flex-col">
              {/* Top fade sign when scrolled down */}
              {canScrollUp && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 z-10 h-4 bg-gradient-to-b from-stone-50/95 to-transparent dark:from-zinc-900/90"
                />
              )}

              <div
                ref={listScrollRef}
                onScroll={updateScrollHints}
                className="subtle-scrollbar flex-1 space-y-1.5 overflow-y-auto pr-1"
              >
                {displayItems.map((item) => {
                  const entry = entries[item.id];
                  const isChecked = Boolean(entry && entry.status !== 'pending');
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={isChecked}
                      onClick={() => setLastResult(onScanCode(item.qrCode))}
                      className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left ring-1 transition-colors ${
                        isChecked
                          ? 'bg-emerald-50/80 ring-emerald-200/80 dark:bg-emerald-950/30 dark:ring-emerald-900/50'
                          : 'bg-white ring-stone-200/80 hover:bg-stone-50 active:scale-[0.99] dark:bg-zinc-900 dark:ring-zinc-700/80 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <GearImage item={item} size="sm" className="shrink-0" />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-stone-900 dark:text-stone-100">
                            {item.name}
                          </div>
                          <div className="text-[10.5px] text-stone-500">
                            <span className="font-mono font-semibold">
                              {item.qrCode}
                            </span>{' '}
                            • จำนวน ×{item.expectedQty}
                          </div>
                        </div>
                      </div>
                      {isChecked ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[10.5px] font-bold text-white">
                          <CheckCircle size={12} weight="fill" />
                          ตรวจแล้ว
                        </span>
                      ) : (
                        <span className="shrink-0 rounded-lg bg-stone-900 px-2.5 py-1 text-[10.5px] font-bold text-white dark:bg-stone-100 dark:text-stone-900">
                          ติ๊กเลย
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Bottom fade + animated scroll sign when more items exist below */}
              {canScrollDown && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-end justify-center bg-gradient-to-t from-stone-50 via-stone-50/85 to-transparent pb-0.5 pt-5 dark:from-zinc-900 dark:via-zinc-900/80">
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-semibold text-stone-500 shadow-xs ring-1 ring-stone-200/80 dark:bg-zinc-800 dark:text-stone-300 dark:ring-zinc-700">
                    เลื่อนดูเพิ่ม
                    <CaretDown size={10} weight="bold" className="animate-bounce" />
                  </span>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </BottomSheet>
  );
}
