import {
  EquipmentItem,
  EquipmentUnit,
  InspectionEntry,
  InspectionItemStatus,
  InspectionSession,
  UnitCheckResult,
} from '../types/inventory';

export interface ItemBalance {
  expectedQty: number;
  foundQty: number;
  damagedQty: number;
  usableQty: number;
  missingQty: number;
  derivedStatus: Exclude<InspectionItemStatus, 'pending'>;
}

/**
 * Core Inventory Accounting Equation:
 *   expectedQty = usableQty + damagedQty + missingQty  (when foundQty <= expectedQty)
 * Constraints:
 *   - foundQty >= 0
 *   - 0 <= damagedQty <= foundQty
 */
export function calculateItemBalance(params: {
  expectedQty: number;
  foundQty: number;
  damagedQty: number;
}): ItemBalance {
  const expectedQty = Math.max(0, Math.floor(params.expectedQty));
  const foundQty = Math.max(0, Math.floor(params.foundQty));
  const damagedQty = Math.min(Math.max(0, Math.floor(params.damagedQty)), foundQty);
  const usableQty = Math.max(0, foundQty - damagedQty);
  const missingQty = Math.max(0, expectedQty - foundQty);

  let derivedStatus: Exclude<InspectionItemStatus, 'pending'> = 'ok';
  if (damagedQty > 0) {
    derivedStatus = 'damaged';
  } else if (foundQty < expectedQty) {
    derivedStatus = 'partial';
  }

  return {
    expectedQty,
    foundQty,
    damagedQty,
    usableQty,
    missingQty,
    derivedStatus,
  };
}

/**
 * Target quantity for a given session:
 * - Annual audit: full expectedQty (including known damaged units so everything is audited)
 * - Event check-out: usable stock only (expectedQty - defaultDamagedQty - missingQty)
 * - Event check-in: what was actually taken out in the linked check-out (if available), otherwise usable stock
 */
export function getTargetQtyForSession(
  item: EquipmentItem,
  session: InspectionSession,
  linkedCheckout?: InspectionSession
): number {
  if (session.inspectionType === 'annual') {
    return item.expectedQty;
  }
  const unitFilter =
    session.includedUnitIds?.[item.id] ??
    (session.phase === 'checkin'
      ? linkedCheckout?.includedUnitIds?.[item.id]
      : undefined);
  if (unitFilter && unitFilter.length > 0) {
    return unitFilter.length;
  }
  if (session.phase === 'checkin' && linkedCheckout) {
    const outEntry = linkedCheckout.entries[item.id];
    if (outEntry) {
      return Math.max(0, outEntry.foundQty);
    }
  }
  const missing = item.missingQty ?? 0;
  return Math.max(0, item.expectedQty - item.defaultDamagedQty - missing);
}

/**
 * Returns the exact list of EquipmentUnit records for a session.
 * Respects `session.includedUnitIds` (or `linkedCheckout.includedUnitIds` on Check-In)
 * so if only Unit #2 of a 2-unit item was picked, ONLY Unit #2 is tracked & checked!
 */
export function getSessionUnitsForItem(
  item: EquipmentItem,
  session: InspectionSession,
  linkedCheckout?: InspectionSession
): EquipmentUnit[] {
  const unitFilter =
    session.includedUnitIds?.[item.id] ??
    (session.phase === 'checkin'
      ? linkedCheckout?.includedUnitIds?.[item.id]
      : undefined);
  if (unitFilter && unitFilter.length > 0) {
    const allUnits = getEquipmentUnits(item, item.expectedQty);
    const filterSet = new Set(unitFilter);
    const matched = allUnits.filter((u) => filterSet.has(u.unitId));
    if (matched.length > 0) return matched;
  }
  const targetQty = getTargetQtyForSession(item, session, linkedCheckout);
  return getEquipmentUnits(item, targetQty);
}

/**
 * Returns deterministic per-unit serial tracking records for an item.
 * Always aligns count to `targetQty` (or `item.expectedQty`) and preserves any saved serial numbers.
 */
export function getEquipmentUnits(
  item: EquipmentItem,
  count?: number
): EquipmentUnit[] {
  const total = Math.max(1, Math.floor(count ?? item.expectedQty));
  const saved = item.units ?? [];
  const list: EquipmentUnit[] = [];
  for (let i = 0; i < total; i++) {
    const existing = saved[i];
    list.push({
      unitId: existing?.unitId || `${item.id}-u${i + 1}`,
      label: existing?.label || `ตัวที่ ${i + 1}`,
      serialNumber: existing?.serialNumber || `${item.qrCode}-${i + 1}`,
    });
  }
  return list;
}

/**
 * Computes foundQty, damagedQty, missingQty and concise Thai issue summary from per-unit checks.
 */
export function summarizeUnitChecks(
  units: EquipmentUnit[],
  checks: Record<string, UnitCheckResult>
): {
  foundQty: number;
  damagedQty: number;
  missingQty: number;
  issueSummary: string;
} {
  let foundQty = 0;
  let damagedQty = 0;
  let missingQty = 0;
  const parts: string[] = [];

  units.forEach((u, idx) => {
    const res = checks[u.unitId] ?? { status: 'ok' };
    const sn = u.serialNumber ? ` (${u.serialNumber})` : '';
    if (res.status === 'missing') {
      missingQty += 1;
      parts.push(`#${idx + 1}${sn} หาย${res.note ? `: ${res.note}` : ''}`);
    } else if (res.status === 'damaged') {
      foundQty += 1;
      damagedQty += 1;
      parts.push(`#${idx + 1}${sn} ชำรุด${res.note ? `: ${res.note}` : ''}`);
    } else {
      foundQty += 1;
    }
  });

  return {
    foundQty,
    damagedQty,
    missingQty,
    issueSummary: parts.join(' · '),
  };
}

/**
 * Computes per-unit photo verification progress for an item.
 * - Single-unit item (targetQty <= 1): verified when status != 'pending' and (photoDataUrl exists OR foundQty === 0).
 * - Multi-unit item (targetQty > 1): every present unit ('ok' | 'damaged') must have its own individual photoDataUrl;
 *   units marked 'missing' count as verified without a photo.
 */
export function getUnitPhotoProgress(
  item: EquipmentItem,
  targetQty: number,
  entry?: InspectionEntry,
  unitsOverride?: EquipmentUnit[]
): { verifiedUnits: number; totalUnits: number; allVerified: boolean } {
  const units = unitsOverride ?? getEquipmentUnits(item, targetQty);
  if (units.length <= 1) {
    const ok = Boolean(
      entry &&
        entry.status !== 'pending' &&
        (entry.photoDataUrl || entry.foundQty === 0)
    );
    return { verifiedUnits: ok ? 1 : 0, totalUnits: 1, allVerified: ok };
  }

  let verifiedUnits = 0;
  for (const u of units) {
    const res = entry?.unitChecks?.[u.unitId];
    if (!res) continue;
    if (res.status === 'missing' || Boolean(res.photoDataUrl)) {
      verifiedUnits += 1;
    }
  }
  return {
    verifiedUnits,
    totalUnits: units.length,
    allVerified: verifiedUnits === units.length,
  };
}
