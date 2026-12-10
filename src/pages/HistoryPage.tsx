import { useState } from 'react';
import {
  DownloadSimple,
  Printer,
  CheckCircle,
  Clock,
  WarningCircle,
  ArrowRight,
  Copy,
} from '@phosphor-icons/react';
import { useAppStore } from '../store/useAppStore';
import {
  compareCheckoutAndCheckin,
  computeSessionStats,
  exportSessionAsCsv,
  formatLineSummary,
  getSessionModeLabel,
} from '../utils/inspection';
import { InspectionSession, InspectionType } from '../types/inventory';
import { canInspect } from '../utils/rbac';

interface HistoryPageProps {
  onOpenSessionInInspect: () => void;
}

export function HistoryPage({ onOpenSessionInInspect }: HistoryPageProps) {
  const {
    equipment,
    sessions,
    activeSession,
    currentUser,
    setActiveSession,
    startCheckinFromSession,
    showToast,
  } = useAppStore();
  const [expandedId, setExpandedId] = useState<string | null>(
    sessions[0]?.id ?? null
  );
  const [typeFilter, setTypeFilter] = useState<'all' | InspectionType>('all');

  const visibleSessions = sessions.filter((s) =>
    typeFilter === 'all' ? true : s.inspectionType === typeFilter
  );

  const handleDownloadCsv = (session: InspectionSession) => {
    const csv = exportSessionAsCsv(equipment, session);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gearcheck-${session.shootDate}-${session.phase}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('ส่งออกไฟล์ CSV เรียบร้อยแล้ว');
  };

  const handleCopySummary = async (session: InspectionSession) => {
    const text = formatLineSummary(equipment, session);
    try {
      await navigator.clipboard.writeText(text);
      showToast('คัดลอกสรุปส่ง LINE แล้ว');
    } catch {
      showToast('ไม่สามารถคัดลอกได้');
    }
  };

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            ประวัติรอบตรวจเช็ค
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            แยกดูระหว่างรอบตรวจประจำปี และรอบเบิกของออกงาน
          </p>
        </div>

        <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-zinc-200/70 p-1 dark:bg-zinc-800/80">
          {(
            [
              { id: 'all', label: `ทั้งหมด (${sessions.length})` },
              {
                id: 'annual',
                label: `ตรวจประจำปี (${
                  sessions.filter((s) => s.inspectionType === 'annual').length
                })`,
              },
              {
                id: 'event',
                label: `ออกงาน (${
                  sessions.filter((s) => s.inspectionType === 'event').length
                })`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTypeFilter(tab.id)}
              className={`min-h-[36px] rounded-xl text-[11px] font-semibold transition-all ${
                typeFilter === tab.id
                  ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-50'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {visibleSessions.map((session) => {
          const stats = computeSessionStats(equipment, session);
          const isCurrent = session.id === activeSession.id;
          const isExpanded = expandedId === session.id;
          const linkedCheckout = session.linkedCheckoutId
            ? sessions.find((s) => s.id === session.linkedCheckoutId)
            : undefined;
          const diffs = linkedCheckout
            ? compareCheckoutAndCheckin(equipment, linkedCheckout, session)
            : [];

          return (
            <article
              key={session.id}
              className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-white dark:border-zinc-800 dark:bg-zinc-900"
            >
              <button
                type="button"
                onClick={() => setExpandedId(isExpanded ? null : session.id)}
                className="w-full p-4 text-left"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          session.inspectionType === 'annual'
                            ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                            : session.phase === 'checkin'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-amber-500 text-white'
                        }`}
                      >
                        {getSessionModeLabel(session)}
                      </span>
                      <span className="text-[11px] tabular-nums text-zinc-500">
                        {session.shootDate}
                      </span>
                      {session.status === 'completed' ? (
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                          <CheckCircle size={13} weight="fill" />
                          เสร็จสิ้น
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                          <Clock size={13} weight="fill" />
                          กำลังตรวจ
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1 truncate text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                      {session.title}
                    </h3>
                  </div>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                    {stats.progressPercent}%
                  </span>
                </div>

                <div className="mt-2.5 flex items-center gap-3 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <span className="tabular-nums">
                    ตรวจแล้ว {stats.checkedCount}/{stats.totalItems}
                  </span>
                  <span>•</span>
                  <span className="tabular-nums text-rose-600 dark:text-rose-400">
                    ชำรุด {stats.damagedCount} รายการ
                  </span>
                  <span>•</span>
                  <span className="tabular-nums">
                    ลงชื่อ {session.signOffs.length} คน
                  </span>
                </div>
              </button>

              {isExpanded && (
                <div className="space-y-3 border-t border-zinc-100 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/50">
                  {diffs.length > 0 && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 dark:border-rose-900 dark:bg-rose-950/40">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                        <WarningCircle size={15} weight="fill" />
                        พบความต่างจากรอบ Check-Out ({diffs.length} รายการ)
                      </div>
                      <ul className="mt-1.5 space-y-1 text-xs text-rose-800 dark:text-rose-200">
                        {diffs.map((d) => (
                          <li key={d.equipmentId}>
                            #{d.itemNo} {d.name}:{' '}
                            {d.missingDelta > 0 && `หาย ${d.missingDelta} ชิ้น `}
                            {d.newDamageDelta > 0 &&
                              `ชำรุดเพิ่ม ${d.newDamageDelta} ชิ้น`}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {session.signOffs.length > 0 && (
                    <div>
                      <div className="text-[11px] font-medium text-zinc-500">
                        หลักฐานผู้ยืนยัน ({session.signOffs.length} คน)
                      </div>
                      <div className="mt-1.5 space-y-1.5">
                        {session.signOffs.map((so) => (
                          <div
                            key={so.userId}
                            className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-[11px] ring-1 ring-zinc-200 dark:bg-zinc-900 dark:ring-zinc-800"
                          >
                            <span className="truncate font-semibold text-zinc-800 dark:text-zinc-200">
                              {so.userName}
                            </span>
                            <span className="shrink-0 font-mono text-[10px] text-zinc-500">
                              IP {so.ipAddress} • #{so.verificationHash.slice(0, 8)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {session.extraOrders.length > 0 && (
                    <div>
                      <div className="text-[11px] font-medium text-zinc-500">
                        รายการสั่งเพิ่ม ({session.extraOrders.length})
                      </div>
                      <ul className="mt-1 space-y-0.5 text-xs text-zinc-700 dark:text-zinc-300">
                        {session.extraOrders.map((o, i) => (
                          <li key={o.id}>
                            {i + 1}. {o.name} x{o.qty}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    {!isCurrent && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSession(session.id);
                          onOpenSessionInInspect();
                        }}
                        className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-zinc-900 px-3 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900"
                      >
                        เปิดดูรอบนี้
                        <ArrowRight size={14} weight="bold" />
                      </button>
                    )}
                    {session.inspectionType === 'event' &&
                      session.phase === 'checkout' &&
                      canInspect(currentUser.role) && (
                        <button
                          type="button"
                          onClick={() => {
                            startCheckinFromSession(session.id);
                            onOpenSessionInInspect();
                          }}
                          className="flex min-h-[40px] items-center justify-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white"
                        >
                          ตรวจรับคืน
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={() => void handleCopySummary(session)}
                      className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                    >
                      <Copy size={15} />
                      ส่ง LINE
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadCsv(session)}
                      className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                    >
                      <DownloadSimple size={15} />
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                    >
                      <Printer size={15} />
                      พิมพ์
                    </button>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
