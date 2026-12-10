import {
  EquipmentItem,
  InspectionEntry,
  InspectionSession,
  InspectionType,
  SessionPhase,
} from '../types/inventory';

export interface SessionStats {
  totalItems: number;
  checkedCount: number;
  okCount: number;
  partialCount: number;
  damagedCount: number;
  pendingCount: number;
  totalDamagedUnits: number;
  progressPercent: number;
}

export function getSessionEquipment(
  equipment: EquipmentItem[],
  session: InspectionSession
): EquipmentItem[] {
  const active = equipment.filter((e) => e.active);
  if (!session.includedEquipmentIds || session.includedEquipmentIds.length === 0) {
    return active;
  }
  const idSet = new Set(session.includedEquipmentIds);
  return active.filter((e) => idSet.has(e.id));
}

export function getSessionModeLabel(session: InspectionSession): string {
  if (session.inspectionType === 'annual') {
    return 'ตรวจประจำปี (ตรวจใหญ่)';
  }
  if (session.phase === 'checkin') {
    return 'ออกงาน · รับคืน (Check-In)';
  }
  return 'ออกงาน · เบิกออก (Check-Out)';
}

export function computeSessionStats(
  equipment: EquipmentItem[],
  session: InspectionSession
): SessionStats {
  const scopedItems = getSessionEquipment(equipment, session);
  let okCount = 0;
  let partialCount = 0;
  let damagedCount = 0;
  let pendingCount = 0;
  let totalDamagedUnits = 0;

  for (const item of scopedItems) {
    const entry = session.entries[item.id];
    if (!entry || entry.status === 'pending') {
      pendingCount += 1;
    } else if (entry.status === 'ok') {
      okCount += 1;
    } else if (entry.status === 'partial') {
      partialCount += 1;
      totalDamagedUnits += entry.damagedQty;
    } else if (entry.status === 'damaged') {
      damagedCount += 1;
      totalDamagedUnits += entry.damagedQty;
    }
  }

  const totalItems = scopedItems.length;
  const checkedCount = totalItems - pendingCount;
  const progressPercent =
    totalItems === 0 ? 0 : Math.round((checkedCount / totalItems) * 100);

  return {
    totalItems,
    checkedCount,
    okCount,
    partialCount,
    damagedCount,
    pendingCount,
    totalDamagedUnits,
    progressPercent,
  };
}

export interface SessionDiffItem {
  equipmentId: string;
  itemNo: number;
  name: string;
  checkoutFound: number;
  checkinFound: number;
  checkoutDamaged: number;
  checkinDamaged: number;
  missingDelta: number;
  newDamageDelta: number;
}

export function compareCheckoutAndCheckin(
  equipment: EquipmentItem[],
  checkoutSession: InspectionSession,
  checkinSession: InspectionSession
): SessionDiffItem[] {
  const scopedItems = getSessionEquipment(equipment, checkinSession);
  const diffs: SessionDiffItem[] = [];

  for (const item of scopedItems) {
    const outEntry = checkoutSession.entries[item.id];
    const inEntry = checkinSession.entries[item.id];
    if (!outEntry || !inEntry) continue;

    const checkoutFound = outEntry.foundQty;
    const checkinFound = inEntry.foundQty;
    const checkoutDamaged = outEntry.damagedQty;
    const checkinDamaged = inEntry.damagedQty;

    const missingDelta = Math.max(0, checkoutFound - checkinFound);
    const newDamageDelta = Math.max(0, checkinDamaged - checkoutDamaged);

    if (missingDelta > 0 || newDamageDelta > 0) {
      diffs.push({
        equipmentId: item.id,
        itemNo: item.itemNo,
        name: item.name,
        checkoutFound,
        checkinFound,
        checkoutDamaged,
        checkinDamaged,
        missingDelta,
        newDamageDelta,
      });
    }
  }

  return diffs;
}

export function createSessionFromEquipment(params: {
  title: string;
  shootDate: string;
  inspectionType: InspectionType;
  phase: SessionPhase;
  createdBy: string;
  equipment: EquipmentItem[];
  linkedCheckoutId?: string;
  includedEquipmentIds?: string[];
  includedUnitIds?: Record<string, string[]>;
  prefillBaselineDamage?: boolean;
}): InspectionSession {
  const active = params.equipment.filter((e) => e.active);
  const scoped =
    params.includedEquipmentIds && params.includedEquipmentIds.length > 0
      ? active.filter((e) => params.includedEquipmentIds!.includes(e.id))
      : active;

  const entries: Record<string, InspectionEntry> = {};

  for (const item of scoped) {
    const selectedUnitCount = params.includedUnitIds?.[item.id]?.length;
    const usableQty =
      selectedUnitCount && selectedUnitCount > 0
        ? selectedUnitCount
        : Math.max(
            0,
            item.expectedQty - item.defaultDamagedQty - (item.missingQty ?? 0)
          );

    if (params.prefillBaselineDamage && item.defaultDamagedQty > 0) {
      entries[item.id] = {
        equipmentId: item.id,
        status: 'damaged',
        foundQty: item.expectedQty,
        damagedQty: item.defaultDamagedQty,
        note: item.defaultNote,
        checkedBy: params.createdBy,
        checkedAt: new Date().toISOString(),
      };
    } else if (params.inspectionType === 'event') {
      // Event dispatch packs usable stock (automatically excludes known broken/missing units)
      entries[item.id] = {
        equipmentId: item.id,
        status: 'pending',
        foundQty: usableQty,
        damagedQty: 0,
        note: item.defaultDamagedQty > 0 ? `คลังเดิมชำรุด ${item.defaultDamagedQty}` : undefined,
      };
    } else {
      entries[item.id] = {
        equipmentId: item.id,
        status: 'pending',
        foundQty: item.expectedQty,
        damagedQty: item.defaultDamagedQty,
        note: item.defaultNote,
      };
    }
  }

  const sessionId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `sess-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  return {
    id: sessionId,
    title: params.title,
    shootDate: params.shootDate,
    inspectionType: params.inspectionType,
    phase: params.phase,
    status: 'in_progress',
    linkedCheckoutId: params.linkedCheckoutId,
    includedEquipmentIds:
      params.inspectionType === 'event' &&
      params.includedEquipmentIds &&
      params.includedEquipmentIds.length > 0
        ? params.includedEquipmentIds
        : undefined,
    includedUnitIds:
      params.inspectionType === 'event' &&
      params.includedUnitIds &&
      Object.keys(params.includedUnitIds).length > 0
        ? params.includedUnitIds
        : undefined,
    entries,
    extraOrders: [],
    signOffs: [],
    createdBy: params.createdBy,
    createdAt: new Date().toISOString(),
  };
}

export function exportSessionAsCsv(
  equipment: EquipmentItem[],
  session: InspectionSession
): string {
  const headers = [
    'เลขที่',
    'รหัส QR',
    'ชื่ออุปกรณ์',
    'จำนวนทั้งหมด',
    'พบจริง',
    'ชำรุด',
    'สถานะ',
    'หมายเหตุ',
    'ผู้ตรวจ',
  ];

  const rows = getSessionEquipment(equipment, session)
    .sort((a, b) => a.itemNo - b.itemNo)
    .map((item) => {
      const entry = session.entries[item.id];
      const statusMap = {
        pending: 'ยังไม่ตรวจ',
        ok: 'ครบปกติ',
        partial: 'ไม่ครบ',
        damaged: 'ชำรุด',
      };
      return [
        item.itemNo,
        item.qrCode,
        `"${item.name.replace(/"/g, '""')}"`,
        item.expectedQty,
        entry?.foundQty ?? 0,
        entry?.damagedQty ?? 0,
        statusMap[entry?.status ?? 'pending'],
        `"${(entry?.note ?? '').replace(/"/g, '""')}"`,
        `"${(entry?.checkedBy ?? '').replace(/"/g, '""')}"`,
      ].join(',');
    });

  return '\uFEFF' + [headers.join(','), ...rows].join('\n');
}

export function formatLineSummary(
  equipment: EquipmentItem[],
  session: InspectionSession
): string {
  const scopedItems = getSessionEquipment(equipment, session);
  const stats = computeSessionStats(equipment, session);
  const modeLabel = getSessionModeLabel(session);

  const damagedLines = scopedItems
    .filter((item) => {
      const entry = session.entries[item.id];
      return entry && (entry.status === 'damaged' || entry.damagedQty > 0);
    })
    .map((item) => {
      const entry = session.entries[item.id];
      return `- #${item.itemNo} ${item.name} (ชำรุด ${entry.damagedQty}${
        entry.note ? ` — ${entry.note}` : ''
      })`;
    });

  const partialLines = scopedItems
    .filter((item) => {
      const entry = session.entries[item.id];
      return entry && entry.status === 'partial';
    })
    .map((item) => {
      const entry = session.entries[item.id];
      return `- #${item.itemNo} ${item.name} (พบ ${entry.foundQty}/${item.expectedQty})`;
    });

  const lines: string[] = [
    `[GearCheck] ${session.title}`,
    `ประเภท: ${modeLabel}`,
    `วันที่: ${session.shootDate}`,
    `ตรวจแล้ว: ${stats.checkedCount}/${stats.totalItems} (${stats.progressPercent}%)`,
    `ปกติ: ${stats.okCount} | รอตรวจ: ${stats.pendingCount} | ชำรุด: ${stats.damagedCount}`,
  ];

  if (damagedLines.length > 0) {
    lines.push('', 'รายการชำรุด:', ...damagedLines);
  }
  if (partialLines.length > 0) {
    lines.push('', 'รายการไม่ครบ:', ...partialLines);
  }
  if (session.extraOrders.length > 0) {
    lines.push(
      '',
      'อุปกรณ์ที่สั่งเพิ่ม:',
      ...session.extraOrders.map((o, i) => `${i + 1}. ${o.name} x${o.qty}`)
    );
  }
  if (session.signOffs.length > 0) {
    lines.push(
      '',
      'ผู้ยืนยันการตรวจเช็ค (หลักฐานระบุตัวตน):',
      ...session.signOffs.map(
        (s, i) =>
          `${i + 1}. ${s.userName} | IP: ${s.ipAddress} | #${s.verificationHash}`
      )
    );
  }

  return lines.join('\n');
}
