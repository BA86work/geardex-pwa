import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  CameraRotate,
  Images,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { compressImageFile } from '../../utils/imageCompression';

interface CameraCaptureModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onCapture: (photoDataUrl: string) => void;
  onClose: () => void;
}

/**
 * In-App Live Camera Shutter using getUserMedia.
 * Solves two major Android PWA issues:
 * 1. Never launches the external Android Camera app (prevents Android OS from killing/reloading Chrome tab!).
 * 2. Captures directly from the live video frame at 720px in ~40ms (vs 5-15s decoding a 50MP file!).
 */
export function CameraCaptureModal({
  open,
  title,
  subtitle,
  onCapture,
  onClose,
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(
    'environment'
  );
  const [ready, setReady] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setReady(false);
  };

  useEffect(() => {
    if (!open) {
      stopStream();
      return;
    }

    let cancelled = false;
    setErrorMsg(null);
    setReady(false);

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorMsg(
          'เบราว์เซอร์ไม่รองรับกล้องในแอป กรุณาใช้ปุ่ม "เลือกรูป / กล้องเครื่อง" ด้านล่าง'
        );
        return;
      }

      try {
        stopStream();
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
          if (!cancelled) setReady(true);
        }
      } catch {
        if (!cancelled) {
          setErrorMsg(
            'ไม่สามารถเปิดกล้องได้ (อาจยังไม่อนุญาตสิทธิ์กล้อง) — ใช้ปุ่มเลือกรูปด้านล่างแทนได้ครับ'
          );
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [open, facingMode]);

  if (!open) return null;

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || !ready || busy) return;
    setBusy(true);
    try {
      const vw = video.videoWidth || 720;
      const vh = video.videoHeight || 540;
      const maxDim = 720;
      const scale = Math.min(1, maxDim / Math.max(vw, vh));
      const targetW = Math.max(1, Math.round(vw * scale));
      const targetH = Math.max(1, Math.round(vh * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      ctx.drawImage(video, 0, 0, targetW, targetH);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
      stopStream();
      onCapture(dataUrl);
    } finally {
      setBusy(false);
    }
  };

  const handleFallbackFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const compressed = await compressImageFile(file, 720, 0.7);
      stopStream();
      onCapture(compressed);
    } catch {
      setErrorMsg('ไม่สามารถอ่านไฟล์รูปภาพได้ ลองใหม่อีกครั้ง');
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`ถ่ายรูปยืนยัน ${title}`}
      className="fixed inset-0 z-[90] flex flex-col bg-[#071514] text-white"
    >
      {/* Top Overlay Header */}
      <div className="pt-safe-header flex items-center justify-between gap-2 bg-gradient-to-b from-black/75 to-transparent px-4 pb-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-extrabold">{title}</div>
          {subtitle && (
            <div className="truncate text-[11px] text-emerald-200/90">
              {subtitle}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            stopStream();
            onClose();
          }}
          aria-label="ปิดกล้อง"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white active:scale-90"
        >
          <X size={20} weight="bold" />
        </button>
      </div>

      {/* Live Video Viewfinder */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-black">
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className="h-full w-full object-cover"
        />

        {/* Subtle Gear Frame Guide */}
        {ready && (
          <div className="pointer-events-none absolute inset-8 rounded-3xl border-2 border-white/35 shadow-[0_0_0_9999px_rgba(0,0,0,0.22)]" />
        )}

        {!ready && !errorMsg && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/75 text-xs font-semibold text-emerald-200">
            <Camera size={28} weight="duotone" className="animate-pulse" />
            <span>กำลังเปิดกล้อง...</span>
          </div>
        )}

        {errorMsg && (
          <div className="absolute inset-x-6 rounded-2xl bg-black/80 p-4 text-center ring-1 ring-white/20">
            <WarningCircle
              size={28}
              weight="fill"
              className="mx-auto text-amber-400"
            />
            <p className="mt-2 text-xs leading-relaxed text-white/90">
              {errorMsg}
            </p>
          </div>
        )}

        {busy && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-xs font-extrabold text-emerald-200">
            กำลังบันทึกรูป...
          </div>
        )}
      </div>

      {/* Bottom Shutter Dock */}
      <div className="pb-safe-dock flex items-center justify-between gap-4 bg-black/90 px-8 pt-5">
        {/* Gallery / System Picker Fallback */}
        <label className="flex h-12 w-12 cursor-pointer flex-col items-center justify-center rounded-full bg-white/15 text-white active:scale-90">
          <Images size={20} weight="bold" />
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => void handleFallbackFile(e)}
          />
        </label>

        {/* Big Instant Shutter Button */}
        <button
          type="button"
          disabled={!ready || busy}
          onClick={handleSnap}
          aria-label="กดถ่ายรูปยืนยัน"
          className="flex h-[74px] w-[74px] items-center justify-center rounded-full border-4 border-white bg-[#24C49B] shadow-[0_0_24px_rgba(36,196,155,0.5)] transition-transform active:scale-90 disabled:opacity-40"
        >
          <Camera size={28} weight="fill" className="text-white" />
        </button>

        {/* Switch Front/Back Camera */}
        <button
          type="button"
          onClick={() =>
            setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
          }
          aria-label="สลับกล้องหน้า/หลัง"
          className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-white active:scale-90"
        >
          <CameraRotate size={20} weight="bold" />
        </button>
      </div>
    </div>,
    document.body
  );
}
