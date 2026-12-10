import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle,
  ClipboardText,
  DeviceMobile,
  GlobeHemisphereWest,
  ShieldCheck,
  UserCircle,
  WarningCircle,
} from '@phosphor-icons/react';
import { useAppStore } from '../store/useAppStore';
import {
  computeSessionStats,
  getSessionEquipment,
  getSessionModeLabel,
} from '../utils/inspection';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  EquipmentCategory,
} from '../types/inventory';
import { GearImage } from '../components/ui/GearImage';

interface SignOffLinkPageProps {
  sessionId: string;
  targetUserId?: string;
  onExit: () => void;
}

export function SignOffLinkPage({
  sessionId,
  targetUserId,
  onExit,
}: SignOffLinkPageProps) {
  const {
    equipment,
    users,
    sessions,
    currentUser,
    signOffSessionByUser,
    addSessionDispute,
  } = useAppStore();

  const eligibleSigners = useMemo(
    () =>
      users.filter(
        (u) => u.active && (u.role === 'admin' || u.role === 'inspector')
      ),
    [users]
  );

  const [selectedUserId, setSelectedUserId] = useState<string>(
    () => targetUserId || currentUser.id
  );
  const [signing, setSigning] = useState(false);
  const [viewingChecklist, setViewingChecklist] = useState(false);
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'ok' | 'damaged' | 'partial'
  >('all');
  const [catFilter, setCatFilter] = useState<'all' | EquipmentCategory>('all');
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeText, setDisputeText] = useState('');

  const session = useMemo(
    () => sessions.find((s) => s.id === sessionId) ?? sessions[0],
    [sessions, sessionId]
  );

  const activeSigner =
    eligibleSigners.find((u) => u.id === selectedUserId) ??
    eligibleSigners[0] ??
    currentUser;

  if (!session) {
    return (
      <div className="pogo-card p-6 text-center">
        <p className="text-sm font-bold text-[#1E3A3A]">
          ไม่พบรอบตรวจเช็คจากลิงก์นี้
        </p>
        <button
          type="button"
          onClick={onExit}
          className="pogo-btn-primary mt-4 min-h-[46px] w-full rounded-full text-sm font-bold"
        >
          กลับหน้าแรก
        </button>
      </div>
    );
  }

  const stats = computeSessionStats(equipment, session);
  const scopedItems = getSessionEquipment(equipment, session);
  const issues = scopedItems.filter((item) => {
    const st = session.entries[item.id]?.status;
    return st === 'damaged' || st === 'partial';
  });

  const existingProof = session.signOffs.find(
    (so) => so.userId === activeSigner.id
  );

  const handleConfirmSignOff = async () => {
    setSigning(true);
    try {
      await signOffSessionByUser(session.id, activeSigner.id);
    } finally {
      setSigning(false);
    }
  };

  const handleSubmitDispute = (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeText.trim()) return;
    addSessionDispute({
      sessionId: session.id,
      userId: activeSigner.id,
      message: disputeText,
    });
    setDisputeText('');
    setDisputeOpen(false);
  };

  // Dedicated Read-Only Checklist Review View for the Signer
  if (viewingChecklist) {
    const filteredItems = scopedItems.filter((item) => {
      if (catFilter !== 'all' && item.category !== catFilter) return false;
      const st = session.entries[item.id]?.status ?? 'pending';
      if (statusFilter === 'ok') return st === 'ok';
      if (statusFilter === 'damaged') return st === 'damaged';
      if (statusFilter === 'partial') return st === 'partial';
      return true;
    });

    return (
      <div className="space-y-3.5 pb-28">
        {/* Sticky Header for Checklist Review */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setViewingChecklist(false)}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white/95 px-3.5 text-xs font-bold text-[#187A82] shadow-sm ring-1 ring-white/60 active:scale-95 dark:bg-[#142523] dark:text-teal-300"
          >
            <ArrowLeft size={15} weight="bold" />
            กลับหน้ายืนยัน
          </button>
          <span className="rounded-full bg-white/25 px-3 py-1 text-[11px] font-extrabold text-white ring-1 ring-white/35">
            แสดง {filteredItems.length}/{scopedItems.length} รายการ
          </span>
        </div>

        {/* Title & Filter Card */}
        <section className="pogo-card space-y-3 p-4">
          <div>
            <div className="text-[11px] font-bold text-[#188F7A] dark:text-teal-400">
              ตรวจสอบรายการก่อนยืนยัน ({activeSigner.name.split(' ')[0]})
            </div>
            <h2 className="mt-0.5 text-base font-extrabold text-[#1E3A3A] dark:text-white">
              {session.title}
            </h2>
          </div>

          {/* Status Filter Pills */}
          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                { id: 'all', label: `ทั้งหมด (${scopedItems.length})` },
                { id: 'ok', label: `ครบ (${stats.okCount})` },
                { id: 'damaged', label: `ชำรุด (${stats.damagedCount})` },
                { id: 'partial', label: `ไม่ครบ (${stats.partialCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-full py-1.5 text-[10.5px] font-bold transition-colors ${
                  statusFilter === tab.id
                    ? tab.id === 'damaged'
                      ? 'bg-[#E0468F] text-white'
                      : tab.id === 'partial'
                      ? 'bg-amber-500 text-white'
                      : 'bg-[#187A82] text-white'
                    : 'bg-[#EEF9F2] text-[#187A82] dark:bg-teal-950/60 dark:text-teal-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Category Filter Strip */}
          <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5">
            <button
              type="button"
              onClick={() => setCatFilter('all')}
              className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${
                catFilter === 'all'
                  ? 'bg-[#1E3A3A] text-white dark:bg-teal-300 dark:text-[#082420]'
                  : 'bg-slate-100 text-slate-500 dark:bg-zinc-800 dark:text-slate-300'
              }`}
            >
              ทุกหมวด
            </button>
            {CATEGORY_ORDER.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${
                  catFilter === cat
                    ? 'bg-[#1E3A3A] text-white dark:bg-teal-300 dark:text-[#082420]'
                    : 'bg-slate-100 text-slate-500 dark:bg-zinc-800 dark:text-slate-300'
                }`}
              >
                {CATEGORY_LABELS[cat].split(' ')[0]}
              </button>
            ))}
          </div>
        </section>

        {/* Read-Only Checked Items List */}
        {filteredItems.length === 0 ? (
          <div className="pogo-card p-6 text-center text-xs font-semibold text-slate-400">
            ไม่มีรายการในตัวกรองนี้
          </div>
        ) : (
          <div className="space-y-2">
            {filteredItems.map((item) => {
              const entry = session.entries[item.id];
              const st = entry?.status ?? 'pending';
              return (
                <div
                  key={item.id}
                  className={`pogo-card flex items-start gap-3 p-3 ${
                    st === 'damaged'
                      ? '!border-pink-300 !bg-pink-50/60 dark:!bg-pink-950/20'
                      : st === 'partial'
                      ? '!border-amber-300 !bg-amber-50/60 dark:!bg-amber-950/20'
                      : ''
                  }`}
                >
                  <GearImage
                    item={item}
                    customPhotoUrl={entry?.photoDataUrl}
                    size="md"
                    className="shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-extrabold text-[#1E3A3A] dark:text-slate-100">
                          #{item.itemNo} {item.name}
                        </div>
                        <div className="mt-0.5 text-[10.5px] text-slate-500">
                          <span className="font-mono font-semibold">
                            {item.qrCode}
                          </span>{' '}
                          • {CATEGORY_LABELS[item.category].split(' ')[0]}
                        </div>
                      </div>

                      {st === 'ok' ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-to-r from-[#9BE285] to-[#24C49B] px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                          <CheckCircle size={11} weight="fill" />
                          ครบ ×{entry?.foundQty ?? item.expectedQty}
                        </span>
                      ) : st === 'damaged' ? (
                        <span className="shrink-0 rounded-full bg-[#E0468F] px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                          ชำรุด {entry?.damagedQty ?? 1}
                        </span>
                      ) : st === 'partial' ? (
                        <span className="shrink-0 rounded-full bg-amber-500 px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                          พบ {entry?.foundQty ?? 0}/{item.expectedQty}
                        </span>
                      ) : (
                        <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-400">
                          รอตรวจ
                        </span>
                      )}
                    </div>

                    {entry?.note && (
                      <p className="mt-1.5 rounded-xl bg-white/80 px-2.5 py-1.5 text-[11px] text-slate-600 ring-1 ring-slate-200/70 dark:bg-zinc-900 dark:text-slate-300 dark:ring-zinc-700">
                        หมายเหตุ: {entry.note}
                      </p>
                    )}

                    {entry?.checkedBy && (
                      <div className="mt-1 text-[10px] text-slate-400">
                        ติ๊กโดย {entry.checkedBy}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Fixed Bottom Bar on Checklist View */}
        <div className="no-print pb-safe-dock fixed bottom-0 left-1/2 z-40 w-full max-w-md -translate-x-1/2 border-t border-emerald-200/75 bg-white/95 px-5 pt-3 backdrop-blur-xl dark:border-teal-900/70 dark:bg-[#0D1A18]/95">
          {existingProof ? (
            <button
              type="button"
              onClick={() => setViewingChecklist(false)}
              className="pogo-btn-primary flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full text-sm font-extrabold"
            >
              <CheckCircle size={18} weight="fill" />
              ยืนยันแล้ว · กลับหน้าใบรับรอง
            </button>
          ) : (
            <button
              type="button"
              disabled={signing || session.status === 'completed'}
              onClick={async () => {
                await handleConfirmSignOff();
                setViewingChecklist(false);
              }}
              className="pogo-btn-primary flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full text-sm font-extrabold active:scale-[0.98] disabled:opacity-50"
            >
              <ShieldCheck size={19} weight="fill" />
              {signing
                ? 'กำลังบันทึก IP จริง...'
                : `ตรวจรายการครบแล้ว · ยืนยันหลักฐาน (${activeSigner.name.split(' ')[0]})`}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-10">
      {/* Top Back Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white/95 px-3.5 text-xs font-bold text-[#187A82] shadow-sm ring-1 ring-white/60 active:scale-95 dark:bg-[#142523] dark:text-teal-300"
        >
          <ArrowLeft size={15} weight="bold" />
          กลับหน้าหลัก
        </button>
        <span className="rounded-full bg-white/25 px-3 py-1 text-[11px] font-extrabold text-white ring-1 ring-white/35">
          ยืนยันแล้ว {session.signOffs.length}/{eligibleSigners.length} คน
        </span>
      </div>

      {/* Personal Identity Card */}
      <section className="pogo-card p-5 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#9BE285] to-[#24C49B] text-lg font-black text-white shadow-md">
          {activeSigner.avatarInitials}
        </div>
        <div className="mt-2.5 text-[11px] font-bold uppercase tracking-wider text-[#188F7A] dark:text-teal-400">
          หน้ายืนยันหลักฐานรายบุคคล
        </div>
        <h2 className="mt-0.5 text-xl font-black tracking-tight text-[#1E3A3A] dark:text-white">
          {activeSigner.name}
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          กรุณาตรวจสอบสรุปยอดด้านล่าง แล้วกดยืนยันเพื่อบันทึก IP และอุปกรณ์ของคุณ
        </p>

        {/* If opened via generic group link (no ?u=), allow selecting who is signing */}
        {!targetUserId && (
          <div className="mt-3.5 rounded-2xl bg-[#F3FBF7] p-3 text-left ring-1 ring-emerald-100 dark:bg-teal-950/40 dark:ring-teal-900">
            <div className="mb-2 flex items-center gap-1 text-[11px] font-bold text-[#187A82] dark:text-teal-300">
              <UserCircle size={14} weight="fill" />
              เลือกชื่อของคุณเพื่อยืนยัน (ลิงก์กลุ่ม)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {eligibleSigners.map((u) => {
                const signed = session.signOffs.some(
                  (so) => so.userId === u.id
                );
                const selected = u.id === activeSigner.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => setSelectedUserId(u.id)}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold transition-all active:scale-95 ${
                      selected
                        ? 'bg-[#187A82] text-white shadow-xs'
                        : 'bg-white text-slate-600 ring-1 ring-emerald-200/80 dark:bg-zinc-900 dark:text-slate-300'
                    }`}
                  >
                    {signed && (
                      <CheckCircle
                        size={12}
                        weight="fill"
                        className={selected ? 'text-[#9BE285]' : 'text-[#24C49B]'}
                      />
                    )}
                    {u.name.split(' ')[0]}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Round Summary Card */}
      <section className="pogo-card space-y-4 p-5">
        <div>
          <span className="inline-flex rounded-full bg-[#EEF9F2] px-2.5 py-0.5 text-[10.5px] font-bold text-[#187A82] dark:bg-teal-950 dark:text-teal-300">
            {getSessionModeLabel(session)} • {session.shootDate}
          </span>
          <h3 className="mt-1.5 text-base font-extrabold text-[#1E3A3A] dark:text-white">
            {session.title}
          </h3>
        </div>

        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[#EEF9F2] p-3 text-center ring-1 ring-emerald-100 dark:bg-teal-950/40 dark:ring-teal-900">
          <button
            type="button"
            onClick={() => {
              setStatusFilter('ok');
              setCatFilter('all');
              setViewingChecklist(true);
            }}
            className="rounded-xl py-0.5 transition-colors hover:bg-white/70 active:scale-95"
          >
            <div className="text-[11px] font-semibold text-slate-500">
              ครบปกติ
            </div>
            <div className="mt-0.5 text-lg font-black tabular-nums text-[#188F7A] dark:text-teal-400">
              {stats.okCount}
            </div>
          </button>
          <button
            type="button"
            onClick={() => {
              setStatusFilter('damaged');
              setCatFilter('all');
              setViewingChecklist(true);
            }}
            className="border-x border-emerald-200/80 py-0.5 transition-colors hover:bg-white/70 active:scale-95 dark:border-teal-900"
          >
            <div className="text-[11px] font-semibold text-slate-500">ชำรุด</div>
            <div className="mt-0.5 text-lg font-black tabular-nums text-[#E0468F]">
              {stats.damagedCount}
            </div>
          </button>
          <button
            type="button"
            onClick={() => {
              setStatusFilter('partial');
              setCatFilter('all');
              setViewingChecklist(true);
            }}
            className="rounded-xl py-0.5 transition-colors hover:bg-white/70 active:scale-95"
          >
            <div className="text-[11px] font-semibold text-slate-500">
              ไม่ครบ
            </div>
            <div className="mt-0.5 text-lg font-black tabular-nums text-amber-600">
              {stats.partialCount}
            </div>
          </button>
        </div>

        {/* Dedicated Button to Inspect Full Checked List Before Signing */}
        <button
          type="button"
          onClick={() => {
            setStatusFilter('all');
            setCatFilter('all');
            setViewingChecklist(true);
          }}
          className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-[#EEF9F2] text-xs font-extrabold text-[#187A82] ring-1 ring-[#6AD8AE] transition-transform active:scale-[0.985] dark:bg-teal-950/60 dark:text-teal-300"
        >
          <ClipboardText size={16} weight="duotone" />
          ดูรายการที่ตรวจเช็คทั้งหมด ({scopedItems.length} รายการ)
        </button>

        {issues.length > 0 && (
          <div className="space-y-1.5 rounded-2xl bg-pink-50/75 p-3.5 ring-1 ring-pink-200/80 dark:bg-pink-950/30 dark:ring-pink-900/50">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#D93B85]">
              <WarningCircle size={15} weight="fill" />
              รายการที่พบชำรุด / ไม่ครบ ({issues.length} รายการ)
            </div>
            <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200">
              {issues.map((item) => {
                const entry = session.entries[item.id];
                return (
                  <li key={item.id} className="flex justify-between gap-2">
                    <span className="truncate">
                      #{item.itemNo} {item.name}
                    </span>
                    <span className="shrink-0 font-bold text-[#D93B85]">
                      {entry?.status === 'damaged'
                        ? `ชำรุด ${entry.damagedQty}`
                        : `พบ ${entry?.foundQty ?? 0}/${item.expectedQty}`}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Action or Verified Receipt */}
        {existingProof ? (
          <div className="rounded-2xl bg-[#EEF9F2] p-4 ring-2 ring-[#24C49B] dark:bg-teal-950/50">
            <div className="flex items-center gap-2 text-sm font-extrabold text-[#187A82] dark:text-teal-300">
              <CheckCircle size={20} weight="fill" className="text-[#24C49B]" />
              {activeSigner.name.split(' ')[0]} ยืนยันหลักฐานเรียบร้อยแล้ว ✓
            </div>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1 font-mono font-semibold">
                <GlobeHemisphereWest size={13} />
                IP: {existingProof.ipAddress}
              </span>
              <span className="inline-flex items-center gap-1">
                <DeviceMobile size={13} />
                {existingProof.deviceInfo}
              </span>
              <span className="font-mono font-bold text-[#188F7A]">
                #{existingProof.verificationHash.slice(0, 8)}
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <button
              type="button"
              disabled={signing || session.status === 'completed'}
              onClick={() => void handleConfirmSignOff()}
              className="pogo-btn-primary flex min-h-[54px] w-full items-center justify-center gap-2 rounded-full text-sm font-extrabold active:scale-[0.98] disabled:opacity-50"
            >
              <ShieldCheck size={20} weight="fill" />
              {signing
                ? 'กำลังบันทึก IP จริง...'
                : `กดยืนยันรับรองหลักฐาน (${activeSigner.name.split(' ')[0]})`}
            </button>
            <button
              type="button"
              onClick={() => setDisputeOpen((v) => !v)}
              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full bg-pink-50 text-xs font-extrabold text-[#D93B85] ring-1 ring-pink-200 active:scale-[0.985] dark:bg-pink-950/40 dark:text-pink-300 dark:ring-pink-900"
            >
              <WarningCircle size={15} weight="fill" />
              พบยอดไม่ตรง / ทักท้วงให้แก้ไข
            </button>
          </div>
        )}

        {disputeOpen && (
          <form
            onSubmit={handleSubmitDispute}
            className="animate-fade-down space-y-2 rounded-2xl bg-pink-50/80 p-3.5 ring-1 ring-pink-200 dark:bg-pink-950/30 dark:ring-pink-900"
          >
            <label className="block text-xs font-bold text-[#C82874] dark:text-pink-300">
              ระบุรายการหรือยอดที่ไม่ตรง (แจ้งผู้ตรวจหลัก)
            </label>
            <textarea
              rows={2}
              required
              value={disputeText}
              onChange={(e) => setDisputeText(e.target.value)}
              placeholder="เช่น #18 แฟลช Nikon ยังไม่ได้เช็ค / ขาตั้งไฟขาด 1 ตัว..."
              className="w-full rounded-xl bg-white p-2.5 text-xs text-slate-900 ring-1 ring-pink-200 outline-none dark:bg-zinc-900 dark:text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDisputeOpen(false)}
                className="rounded-full bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-500 ring-1 ring-slate-200"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                className="pogo-btn-pink rounded-full px-4 py-1.5 text-[11px] font-extrabold"
              >
                ส่งคำทักท้วง
              </button>
            </div>
          </form>
        )}

        {(session.disputes ?? []).filter((d) => !d.resolved).length > 0 && (
          <div className="space-y-1.5 rounded-2xl bg-amber-50/90 p-3 text-xs ring-1 ring-amber-200 dark:bg-amber-950/30 dark:ring-amber-900/60">
            <div className="font-bold text-amber-800 dark:text-amber-300">
              คำทักท้วงที่รอแก้ไข (
              {(session.disputes ?? []).filter((d) => !d.resolved).length})
            </div>
            {(session.disputes ?? [])
              .filter((d) => !d.resolved)
              .map((d) => (
                <div key={d.id} className="text-[11px] text-amber-900 dark:text-amber-200">
                  • <strong>{d.userName.split(' ')[0]}:</strong> {d.message}
                </div>
              ))}
          </div>
        )}

        {/* Team Sign-Off Roster */}
        <div className="space-y-2 border-t border-emerald-100 pt-3.5 dark:border-teal-900/60">
          <div className="text-xs font-bold text-slate-500">
            สถานะการยืนยันของทีม ({session.signOffs.length}/
            {eligibleSigners.length} คน)
          </div>
          <div className="space-y-1.5">
            {eligibleSigners.map((member) => {
              const proof = session.signOffs.find(
                (so) => so.userId === member.id
              );
              return (
                <div
                  key={member.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-zinc-800/50"
                >
                  <span className="font-semibold text-[#1E3A3A] dark:text-slate-200">
                    {member.name}
                  </span>
                  {proof ? (
                    <span className="inline-flex items-center gap-1 font-mono text-[10.5px] font-bold text-[#188F7A] dark:text-teal-400">
                      <CheckCircle size={13} weight="fill" />
                      {proof.ipAddress}
                    </span>
                  ) : (
                    <span className="text-[11px] font-semibold text-slate-400">
                      รอยืนยัน
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
