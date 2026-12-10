import { useEffect, useState } from 'react';
import {
  ArrowSquareOut,
  CheckCircle,
  Fire,
  Package,
  ShoppingCartSimple,
  Trash,
} from '@phosphor-icons/react';
import {
  ExtraOrderItem,
  OrderStatus,
  OrderUrgency,
} from '../../types/inventory';
import { BottomSheet } from '../ui/BottomSheet';
import { ScrollSection } from '../ui/ScrollSection';

interface ExtraOrdersSheetProps {
  open: boolean;
  onClose: () => void;
  orders: ExtraOrderItem[];
  editable: boolean;
  prefill?: {
    name: string;
    qty: number;
    linkedEquipmentId?: string;
    note?: string;
  } | null;
  onAddOrder: (item: {
    name: string;
    qty: number;
    urgency?: OrderUrgency;
    estimatedPrice?: number;
    purchaseUrl?: string;
    linkedEquipmentId?: string;
    note?: string;
  }) => void;
  onUpdateStatus: (orderId: string, status: OrderStatus) => void;
  onRemoveOrder: (orderId: string) => void;
}

const NEXT_STATUS: Record<OrderStatus, OrderStatus> = {
  pending: 'ordered',
  ordered: 'received',
  received: 'pending',
};

const STATUS_META: Record<
  OrderStatus,
  { label: string; className: string }
> = {
  pending: {
    label: 'รออนุมัติ',
    className:
      'bg-amber-50 text-amber-700 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300',
  },
  ordered: {
    label: 'สั่งซื้อแล้ว',
    className:
      'bg-sky-50 text-sky-700 ring-1 ring-sky-200 dark:bg-sky-950/40 dark:text-sky-300',
  },
  received: {
    label: 'เข้าคลังแล้ว ✓',
    className:
      'bg-[#EEF9F2] text-[#187A82] ring-1 ring-[#6AD8AE] dark:bg-teal-950/60 dark:text-teal-300',
  },
};

export function ExtraOrdersSheet({
  open,
  onClose,
  orders,
  editable,
  prefill,
  onAddOrder,
  onUpdateStatus,
  onRemoveOrder,
}: ExtraOrdersSheetProps) {
  const [name, setName] = useState('');
  const [qty, setQty] = useState(1);
  const [urgency, setUrgency] = useState<OrderUrgency>('normal');
  const [price, setPrice] = useState('');
  const [url, setUrl] = useState('');
  const [note, setNote] = useState('');
  const [linkedId, setLinkedId] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (open && prefill) {
      setName(prefill.name);
      setQty(Math.max(1, prefill.qty));
      setUrgency('urgent');
      setLinkedId(prefill.linkedEquipmentId);
      setNote(prefill.note ?? '');
    }
  }, [open, prefill]);

  const totalBudget = orders.reduce(
    (sum, o) => sum + (o.estimatedPrice ? o.estimatedPrice * o.qty : 0),
    0
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAddOrder({
      name: name.trim(),
      qty: Math.max(1, qty),
      urgency,
      estimatedPrice: price ? Number(price) : undefined,
      purchaseUrl: url.trim() || undefined,
      linkedEquipmentId: linkedId,
      note: note.trim() || undefined,
    });
    setName('');
    setQty(1);
    setUrgency('normal');
    setPrice('');
    setUrl('');
    setNote('');
    setLinkedId(undefined);
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="ใบขอซื้อ / สั่งของเพิ่ม"
      subtitle={`ทั้งหมด ${orders.length} รายการ${
        totalBudget > 0 ? ` · งบประมาณ ฿${totalBudget.toLocaleString()}` : ''
      }`}
      size="full"
      scrollable={false}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        {/* SECTION 1 (Fixed): Compact Add Order Form */}
        {editable && (
          <form
            onSubmit={handleSubmit}
            className="shrink-0 space-y-2 rounded-2xl bg-[#EEF9F2] p-3 ring-1 ring-[#8EE0B9]/80 dark:bg-teal-950/40 dark:ring-teal-900"
          >
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="ชื่ออุปกรณ์ / ของสิ้นเปลืองที่ต้องสั่งซื้อ..."
                className="h-9 min-w-0 flex-1 rounded-xl border border-emerald-200/80 bg-white px-2.5 text-xs font-semibold outline-none focus:border-[#187A82] dark:border-zinc-700 dark:bg-zinc-900"
              />
              <input
                type="number"
                min={1}
                value={qty}
                onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
                aria-label="จำนวน"
                className="h-9 w-14 shrink-0 rounded-xl border border-emerald-200/80 bg-white px-2 text-center text-xs font-extrabold tabular-nums outline-none focus:border-[#187A82] dark:border-zinc-700 dark:bg-zinc-900"
              />
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="number"
                min={0}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="ราคาประมาณ/ชิ้น (฿)"
                className="h-8.5 rounded-xl border border-emerald-200/80 bg-white px-2.5 text-[11.5px] tabular-nums outline-none focus:border-[#187A82] dark:border-zinc-700 dark:bg-zinc-900"
              />
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="ลิงก์ร้านค้า (ถ้ามี)"
                className="h-8.5 rounded-xl border border-emerald-200/80 bg-white px-2.5 text-[11.5px] outline-none focus:border-[#187A82] dark:border-zinc-700 dark:bg-zinc-900"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-full bg-white p-0.5 ring-1 ring-emerald-200/80 dark:bg-zinc-900 dark:ring-teal-900">
                <button
                  type="button"
                  onClick={() => setUrgency('normal')}
                  className={`rounded-full px-2.5 py-1 text-[10.5px] font-bold transition-colors ${
                    urgency === 'normal'
                      ? 'bg-[#187A82] text-white'
                      : 'text-slate-500'
                  }`}
                >
                  ปกติ
                </button>
                <button
                  type="button"
                  onClick={() => setUrgency('urgent')}
                  className={`inline-flex items-center gap-0.5 rounded-full px-2.5 py-1 text-[10.5px] font-bold transition-colors ${
                    urgency === 'urgent'
                      ? 'bg-[#E0468F] text-white'
                      : 'text-slate-500'
                  }`}
                >
                  <Fire size={11} weight="fill" />
                  ด่วน
                </button>
              </div>

              <button
                type="submit"
                className="pogo-btn-primary inline-flex h-8.5 items-center gap-1 rounded-full px-4 text-xs font-extrabold active:scale-95"
              >
                <ShoppingCartSimple size={14} weight="bold" />
                เพิ่มใบขอซื้อ
              </button>
            </div>
          </form>
        )}

        {/* SECTION 2 (Bounded Scroll): Order Items + 1-Tap Status Flow */}
        <ScrollSection
          deps={[orders.length]}
          header={
            <div className="flex items-center justify-between text-[11px] font-extrabold text-[#187A82] dark:text-teal-300">
              <span>รายการจัดซื้อ ({orders.length})</span>
              <span className="font-semibold text-slate-400">
                แตะป้ายสถานะเพื่ออัปเดต
              </span>
            </div>
          }
        >
          {orders.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-1.5 py-8 text-center text-slate-400">
              <Package size={26} weight="duotone" className="opacity-60" />
              <p className="text-xs font-semibold">
                ยังไม่มีรายการสั่งซื้อเพิ่มในรอบนี้
              </p>
              <p className="text-[10.5px]">
                กดปุ่ม &quot;+ ขอซื้อทดแทน&quot; จากอุปกรณ์ที่ชำรุด หรือเพิ่มด้านบนได้เลย
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {orders.map((ord) => {
                const st: OrderStatus = ord.status ?? 'pending';
                const meta = STATUS_META[st];
                return (
                  <div
                    key={ord.id}
                    className="rounded-2xl bg-white p-3 ring-1 ring-emerald-100 dark:bg-zinc-900 dark:ring-teal-900/60"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {ord.urgency === 'urgent' && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-pink-50 px-1.5 py-0.5 text-[9.5px] font-extrabold text-[#D93B85] ring-1 ring-pink-200">
                              <Fire size={10} weight="fill" />
                              ด่วน
                            </span>
                          )}
                          <span className="text-xs font-extrabold text-[#1E3A3A] dark:text-slate-100">
                            {ord.name}
                          </span>
                          <span className="rounded-full bg-[#EEF9F2] px-2 py-0.5 text-[10.5px] font-black tabular-nums text-[#187A82] dark:bg-teal-950/60 dark:text-teal-300">
                            ×{ord.qty}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10.5px] text-slate-500">
                          {ord.estimatedPrice && (
                            <span className="font-bold tabular-nums text-[#187A82] dark:text-teal-400">
                              ฿{(ord.estimatedPrice * ord.qty).toLocaleString()}
                            </span>
                          )}
                          {ord.note && <span>{ord.note}</span>}
                          {ord.purchaseUrl && (
                            <a
                              href={ord.purchaseUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-0.5 font-semibold text-[#187A82] underline"
                            >
                              ลิงก์ร้าน
                              <ArrowSquareOut size={11} />
                            </a>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          disabled={!editable}
                          onClick={() =>
                            onUpdateStatus(ord.id, NEXT_STATUS[st])
                          }
                          title="แตะเพื่อเลื่อนสถานะจัดซื้อ"
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-extrabold transition-transform active:scale-95 disabled:opacity-60 ${meta.className}`}
                        >
                          {st === 'received' && (
                            <CheckCircle size={12} weight="fill" />
                          )}
                          {meta.label}
                        </button>
                        {editable && (
                          <button
                            type="button"
                            onClick={() => onRemoveOrder(ord.id)}
                            aria-label={`ลบ ${ord.name}`}
                            className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-pink-50 hover:text-[#E0468F]"
                          >
                            <Trash size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </ScrollSection>
      </div>
    </BottomSheet>
  );
}
