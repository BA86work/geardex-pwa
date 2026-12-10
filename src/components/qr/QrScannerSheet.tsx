import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CaretDown,
  Check,
  CheckCircle,
  QrCode,
  Sparkle,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { Html5Qrcode } from 'html5-qrcode';
import { BottomSheet } from '../ui/BottomSheet';
import { EquipmentItem, InspectionEntry } from '../../types/inventory';
import { GearImage } from '../ui/GearImage';

interface QrScannerSheetProps {
  open: boolean;
  onClose: () => void;
  onScanCode?: (code: string) => { ok: boolean; message: string };
  onResolveCode?: (code: string) => EquipmentItem | null;
  onConfirmOk?: (item: EquipmentItem, photoDataUrl: string) => void;
  onReportIssue?: (item: EquipmentItem, photoDataUrl?: string) => void;
  onOpenCameraForItem?: (item: EquipmentItem) => void;
  stageLabel?: string;
  stageItems?: EquipmentItem[];
  entries?: Record<string, InspectionEntry>;
  pendingItems?: EquipmentItem[];
  checkedCount?: number;
  totalCount?: number;
}

/**
 * Captures the current frame directly from html5-qrcode's live <video> element
 * at 720px JPEG (~35-50 KB) in ~30ms — unifying QR Scan + Photo Proof in 1 pass!
 */
function captureLiveQrFrame(): string | null {
  const video = document.querySelector(
    '#gearcheck-qr-reader video'
  ) as HTMLVideoElement | null;
  if (!video || !video.videoWidth || !video.videoHeight) return null;

  const maxDim = 720;
  const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
  const targetW = Math.max(1, Math.round(video.videoWidth * scale));
  const targetH = Math.max(1, Math.round(video.videoHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(video, 0, 0, targetW, targetH);
  return canvas.toDataURL('image/jpeg', 0.72);
}

export function QrScannerSheet({
  open,
  onClose,
  onScanCode,
  onResolveCode,
  onConfirmOk,
  onReportIssue,
  onOpenCameraForItem,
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
  const [pendingSnap, setPendingSnap] = useState<{
    item: EquipmentItem;
    photoDataUrl: string;
    rawCode: string;
  } | null>(null);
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
      setPendingSnap(null);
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
            now - lastScannedRef.current.time < 2200
          ) {
            return;
          }
          lastScannedRef.current = { code: decodedText, time: now };

          if (!onResolveCode && onScanCode) {
            setLastResult(onScanCode(decodedText));
            return;
          }

          const matched = onResolveCode?.(decodedText) ?? null;
          if (!matched) {
            setLastResult({
              ok: false,
              message: `ไม่พบรหัส "${decodedText}" ในคลังอุปกรณ์`,
            });
            return;
          }

          const snapped = captureLiveQrFrame();
          if (snapped) {
            setPendingSnap({
              item: matched,
              photoDataUrl: snapped,
              rawCode: decodedText,
            });
            setLastResult(null);
          } else {
            void stopCamera();
            onClose();
            onOpenCameraForItem?.(matched);
          }
        },
        () => {
          // ignore per-frame scan misses
        }
      );
      setCameraActive(true);
    } catch {
      setCameraError(
        'ไม่สามารถเปิดกล้องสแกนได้ แตะรายการด้านล่างเพื่อถ่ายรูปยืนยัน หรือพิมพ์รหัส QR ได้ทันที'
      );
      setCameraActive(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    if (!onResolveCode && onScanCode) {
      const res = onScanCode(manualCode);
      setLastResult(res);
      if (res.ok) setManualCode('');
      return;
    }
    const matched = onResolveCode?.(manualCode) ?? null;
    if (!matched) {
      setLastResult({
        ok: false,
        message: `ไม่พบรหัส "${manualCode.trim()}"`,
      });
      return;
    }
    setManualCode('');
    const snapped = cameraActive ? captureLiveQrFrame() : null;
    if (snapped) {
      setPendingSnap({
        item: matched,
        photoDataUrl: snapped,
        rawCode: matched.qrCode,
      });
    } else {
      void stopCamera();
      onClose();
      onOpenCameraForItem?.(matched);
    }
  };

  const listItems = stageItems ?? pendingItems;
  const displayItems = listItems.slice(0, 9);

  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(updateScrollHints);
    return () => cancelAnimationFrame(raf);
  }, [open, displayItems.length, lastResult, pendingSnap]);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Scan & Snap (QR + ถ่ายรูปยืนยัน)"
      subtitle={
        stageLabel
          ? `หมวด: ${stageLabel} • แคปรูปยืนยันอัตโนมัติเมื่อสแกนเจอ (${checkedCount}/${totalCount})`
          : 'ส่อง QR บนอุปกรณ์ ระบบจะแคปรูปยืนยันให้อัตโนมัติในครั้งเดียว'
      }
      size="full"
      scrollable={false}
      footer={
        /* SECTION 3: Manual QR Input (Pinned Footer) */
        <form onSubmit={handleManualSubmit} className="space-y-1.5">
          <label
            htmlFor="manual-qr"
            className="block text-[11px] font-bold text-[#187A82] dark:text-teal-300"
          >
            หรือพิมพ์รหัส QR / Serial เพื่อเปิดกล้องถ่ายยืนยันทันที
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <QrCode
                size={17}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                id="manual-qr"
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="เช่น GC-001 หรือ GC-001-1"
                className="h-10 w-full rounded-full border border-emerald-200/80 bg-[#F4FBF7] pl-9 pr-3 text-sm uppercase text-[#1E3A3A] outline-none focus:border-[#187A82] dark:border-zinc-700 dark:bg-zinc-800 dark:text-stone-50"
              />
            </div>
            <button
              type="submit"
              className="pogo-btn-primary h-10 shrink-0 rounded-full px-4 text-xs font-extrabold active:scale-95"
            >
              เปิดถ่ายรูป
            </button>
          </div>
        </form>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        {/* SECTION 1: Fixed-Height Scan & Snap Camera Viewfinder */}
        <section className="shrink-0 space-y-2">
          <div className="overflow-hidden rounded-2xl border border-emerald-200/80 bg-stone-950 dark:border-zinc-800">
            <div
              id="gearcheck-qr-reader"
              className={cameraActive ? 'h-[190px] w-full' : 'hidden'}
            />
            {!cameraActive && (
              <div className="flex h-[146px] flex-col items-center justify-center gap-2 px-4 text-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#187A82] text-white">
                  <Camera size={20} weight="fill" />
                </div>
                <p className="text-[11.5px] text-emerald-100/80">
                  ส่อง QR บนอุปกรณ์ ระบบจะสแกน + แคปรูปยืนยันให้จบในกล้องเดียว
                </p>
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="pogo-btn-primary min-h-[38px] rounded-full px-5 text-xs font-extrabold active:scale-95"
                >
                  เปิดกล้อง Scan &amp; Snap
                </button>
              </div>
            )}
          </div>

          {/* Instant Scan & Snap Confirmation Card (1-Pass Photo + QR!) */}
          {pendingSnap && (
            <div className="animate-fade-down space-y-2 rounded-2xl bg-[#EEF9F2] p-2.5 ring-2 ring-[#24C49B] dark:bg-teal-950/60 dark:ring-teal-500">
              <div className="flex items-center gap-2.5">
                <img
                  src={pendingSnap.photoDataUrl}
                  alt={pendingSnap.item.name}
                  className="h-12 w-12 shrink-0 rounded-xl object-cover ring-2 ring-white"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-extrabold text-[#1E3A3A] dark:text-white">
                    #{pendingSnap.item.itemNo} {pendingSnap.item.name}
                  </div>
                  <div className="text-[10.5px] font-semibold text-[#187A82] dark:text-teal-300">
                    แคปรูปยืนยันแล้ว ({pendingSnap.rawCode}) · ×
                    {pendingSnap.item.expectedQty} ชิ้น
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingSnap(null)}
                  aria-label="ยกเลิกและสแกนใหม่"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-slate-500 ring-1 ring-emerald-200"
                >
                  <X size={13} weight="bold" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onConfirmOk?.(pendingSnap.item, pendingSnap.photoDataUrl);
                    setLastResult({
                      ok: true,
                      message: `ยืนยันพร้อมรูปแล้ว: #${pendingSnap.item.itemNo} ${pendingSnap.item.name}`,
                    });
                    setPendingSnap(null);
                  }}
                  className="pogo-btn-primary inline-flex min-h-[36px] items-center justify-center gap-1 rounded-full text-xs font-extrabold active:scale-95"
                >
                  <Check size={14} weight="bold" />
                  ปกติ (บันทึกรูป)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const snap = pendingSnap;
                    setPendingSnap(null);
                    void stopCamera();
                    onClose();
                    onReportIssue?.(snap.item, snap.photoDataUrl);
                  }}
                  className="pogo-btn-pink inline-flex min-h-[36px] items-center justify-center gap-1 rounded-full text-xs font-extrabold active:scale-95"
                >
                  <WarningCircle size={14} weight="fill" />
                  แจ้งชำรุด / Serial
                </button>
              </div>
            </div>
          )}

          {cameraError && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
              {cameraError}
            </p>
          )}

          {lastResult && !pendingSnap && (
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
        <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl bg-[#F4FBF7] p-3 ring-1 ring-emerald-100/90 dark:bg-teal-950/30 dark:ring-teal-900/60">
          <div className="mb-2 flex shrink-0 items-center justify-between">
            <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#187A82] dark:text-teal-300">
              <Sparkle size={13} weight="fill" className="text-[#24C49B]" />
              {stageLabel
                ? `รายการในหมวด "${stageLabel}"`
                : 'รายการแนะนำ'}
            </span>
            <span className="rounded-full bg-white px-2 py-0.5 text-[10.5px] font-bold tabular-nums text-[#187A82] ring-1 ring-emerald-200/80 dark:bg-zinc-900 dark:text-teal-300 dark:ring-teal-900">
              {checkedCount}/{totalCount}
            </span>
          </div>

          {displayItems.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-xl bg-emerald-50/80 px-3.5 py-3 text-center text-xs font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
              ยืนยันรูปครบทุกรายการในหมวดนี้แล้ว ✓
            </div>
          ) : (
            <div className="relative flex min-h-0 flex-1 flex-col">
              {canScrollUp && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 z-10 h-4 bg-gradient-to-b from-[#F4FBF7] to-transparent dark:from-zinc-900/90"
                />
              )}

              <div
                ref={listScrollRef}
                onScroll={updateScrollHints}
                className="subtle-scrollbar flex-1 space-y-1.5 overflow-y-auto pr-1"
              >
                {displayItems.map((item) => {
                  const entry = entries[item.id];
                  const isVerified = Boolean(
                    entry && entry.status !== 'pending' && entry.photoDataUrl
                  );
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        void stopCamera();
                        onClose();
                        onOpenCameraForItem?.(item);
                      }}
                      className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left ring-1 transition-colors active:scale-[0.99] ${
                        isVerified
                          ? 'bg-[#EEF9F2] ring-[#8EE0B9]/80 dark:bg-teal-950/40 dark:ring-teal-800'
                          : 'bg-white ring-emerald-100 hover:bg-[#F5FBF8] dark:bg-zinc-900 dark:ring-zinc-700/80'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <GearImage
                          item={item}
                          customPhotoUrl={entry?.photoDataUrl}
                          size="sm"
                          className="shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-[#1E3A3A] dark:text-stone-100">
                            {item.name}
                          </div>
                          <div className="text-[10.5px] text-slate-500">
                            <span className="font-mono font-semibold">
                              {item.qrCode}
                            </span>{' '}
                            • {item.expectedQty} ชิ้น
                          </div>
                        </div>
                      </div>
                      {isVerified ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#24C49B] px-2.5 py-1 text-[10px] font-extrabold text-white">
                          <CheckCircle size={12} weight="fill" />
                          มีรูปแล้ว
                        </span>
                      ) : (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#187A82] px-2.5 py-1 text-[10px] font-extrabold text-white">
                          <Camera size={11} weight="fill" />
                          ถ่ายยืนยัน
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {canScrollDown && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-end justify-center bg-gradient-to-t from-[#F4FBF7] via-[#F4FBF7]/85 to-transparent pb-0.5 pt-5 dark:from-zinc-900 dark:via-zinc-900/80">
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-bold text-[#187A82] shadow-xs ring-1 ring-emerald-200/80 dark:bg-zinc-800 dark:text-teal-300">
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
