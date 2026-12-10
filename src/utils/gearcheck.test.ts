import { describe, expect, it } from 'vitest';
import { SEED_EQUIPMENT } from '../data/seedEquipment';
import {
  canEditEquipment,
  canExportReport,
  canInspect,
  canManageRoles,
} from './rbac';
import {
  compareCheckoutAndCheckin,
  computeSessionStats,
  createSessionFromEquipment,
  exportSessionAsCsv,
  formatLineSummary,
} from './inspection';
import {
  calculateItemBalance,
  getEquipmentUnits,
  getSessionUnitsForItem,
  getTargetQtyForSession,
  getUnitPhotoProgress,
  summarizeUnitChecks,
} from './inventoryMath';
import { computeVerificationHash, serializeEntriesDigest } from './verification';

describe('Seed Equipment Integrity (Google Doc 10 เม.ย. 69)', () => {
  it('contains all 50 unique items numbered 1 to 50', () => {
    expect(SEED_EQUIPMENT).toHaveLength(50);
    const numbers = SEED_EQUIPMENT.map((e) => e.itemNo).sort((a, b) => a - b);
    expect(numbers[0]).toBe(1);
    expect(numbers[49]).toBe(50);
    expect(new Set(numbers).size).toBe(50);
  });

  it('preserves the exact 5 damaged items from the source document', () => {
    const damaged = SEED_EQUIPMENT.filter((e) => e.defaultDamagedQty > 0);
    expect(damaged.map((e) => e.itemNo).sort((a, b) => a - b)).toEqual([
      16, 18, 20, 38, 49,
    ]);
    const lightStands = SEED_EQUIPMENT.find((e) => e.itemNo === 38);
    expect(lightStands?.expectedQty).toBe(7);
    expect(lightStands?.defaultDamagedQty).toBe(2);
  });
});

describe('RBAC Permissions', () => {
  it('grants full permissions to admin', () => {
    expect(canInspect('admin')).toBe(true);
    expect(canEditEquipment('admin')).toBe(true);
    expect(canManageRoles('admin')).toBe(true);
    expect(canExportReport('admin')).toBe(true);
  });

  it('allows inspector to inspect & export but not edit master gear or manage roles', () => {
    expect(canInspect('inspector')).toBe(true);
    expect(canEditEquipment('inspector')).toBe(false);
    expect(canManageRoles('inspector')).toBe(false);
    expect(canExportReport('inspector')).toBe(true);
  });

  it('restricts viewer to read-only & export', () => {
    expect(canInspect('viewer')).toBe(false);
    expect(canEditEquipment('viewer')).toBe(false);
    expect(canManageRoles('viewer')).toBe(false);
    expect(canExportReport('viewer')).toBe(true);
  });
});

describe('Inspection Calculations: Annual Audit vs Event Dispatch', () => {
  it('computes full 50-item progress for Annual Audit and detects diffs on Event Check-In', () => {
    const annual = createSessionFromEquipment({
      title: 'ตรวจประจำปี 2569',
      shootDate: '2026-04-10',
      inspectionType: 'annual',
      phase: 'audit',
      createdBy: 'Admin',
      equipment: SEED_EQUIPMENT,
      prefillBaselineDamage: true,
    });

    const annualStats = computeSessionStats(SEED_EQUIPMENT, annual);
    expect(annualStats.totalItems).toBe(50);
    expect(annualStats.damagedCount).toBe(5);
    expect(annualStats.pendingCount).toBe(45);

    // Event dispatch with subset of gear (e.g., 2 cameras + 1 Nanlite)
    const eventSubset = ['eq-01', 'eq-02', 'eq-23'];
    const checkout = createSessionFromEquipment({
      title: 'งานวันพิธี',
      shootDate: '2026-04-12',
      inspectionType: 'event',
      phase: 'checkout',
      createdBy: 'Admin',
      equipment: SEED_EQUIPMENT,
      includedEquipmentIds: eventSubset,
      prefillBaselineDamage: false,
    });

    expect(computeSessionStats(SEED_EQUIPMENT, checkout).totalItems).toBe(3);

    const checkin = createSessionFromEquipment({
      title: 'ตรวจรับคืน: งานวันพิธี',
      shootDate: '2026-04-12',
      inspectionType: 'event',
      phase: 'checkin',
      createdBy: 'Admin',
      equipment: SEED_EQUIPMENT,
      linkedCheckoutId: checkout.id,
      includedEquipmentIds: eventSubset,
      prefillBaselineDamage: false,
    });

    // Simulate 1 Sony A7 IV missing and 1 Nanlite FS-300B newly damaged
    checkin.entries['eq-01'].foundQty = 1;
    checkin.entries['eq-23'].damagedQty = 1;

    const diffs = compareCheckoutAndCheckin(SEED_EQUIPMENT, checkout, checkin);
    expect(diffs).toHaveLength(2);
    expect(diffs.find((d) => d.equipmentId === 'eq-01')?.missingDelta).toBe(1);
    expect(diffs.find((d) => d.equipmentId === 'eq-23')?.newDamageDelta).toBe(1);

    const csv = exportSessionAsCsv(SEED_EQUIPMENT, checkout);
    expect(csv).toContain('กล้อง Sony A7 IV');
    expect(csv).not.toContain('กล้อง Nikon D3000');
  });
});

describe('Inventory Accounting & Auto-Calculation Engine', () => {
  it('enforces expected = usable + damaged + missing and clamps damaged <= found', () => {
    const b1 = calculateItemBalance({ expectedQty: 7, foundQty: 5, damagedQty: 2 });
    expect(b1.usableQty).toBe(3);
    expect(b1.missingQty).toBe(2);
    expect(b1.derivedStatus).toBe('damaged');

    // Damaged cannot exceed foundQty
    const b2 = calculateItemBalance({ expectedQty: 2, foundQty: 1, damagedQty: 5 });
    expect(b2.damagedQty).toBe(1);
    expect(b2.usableQty).toBe(0);
    expect(b2.missingQty).toBe(1);

    // Partial without damage
    const b3 = calculateItemBalance({ expectedQty: 2, foundQty: 1, damagedQty: 0 });
    expect(b3.derivedStatus).toBe('partial');
    expect(b3.missingQty).toBe(1);

    // Full OK
    const b4 = calculateItemBalance({ expectedQty: 2, foundQty: 2, damagedQty: 0 });
    expect(b4.derivedStatus).toBe('ok');
    expect(b4.usableQty).toBe(2);
    expect(b4.missingQty).toBe(0);
  });

  it('automatically subtracts known damaged stock on Event Check-Out but keeps full qty on Annual Audit', () => {
    const lightStand = SEED_EQUIPMENT.find((e) => e.itemNo === 38)!; // 7 total, 2 damaged
    const annual = createSessionFromEquipment({
      title: 'Annual',
      shootDate: '2026-04-10',
      inspectionType: 'annual',
      phase: 'audit',
      createdBy: 'Admin',
      equipment: SEED_EQUIPMENT,
    });
    const eventOut = createSessionFromEquipment({
      title: 'Event',
      shootDate: '2026-04-10',
      inspectionType: 'event',
      phase: 'checkout',
      createdBy: 'Admin',
      equipment: SEED_EQUIPMENT,
    });

    expect(getTargetQtyForSession(lightStand, annual)).toBe(7);
    expect(getTargetQtyForSession(lightStand, eventOut)).toBe(5);
  });

  it('produces tamper-evident entries digest and formats extraOrders in LINE summary', async () => {
    const session = createSessionFromEquipment({
      title: 'Digest Test',
      shootDate: '2026-12-10',
      inspectionType: 'annual',
      phase: 'audit',
      createdBy: 'Admin',
      equipment: SEED_EQUIPMENT,
    });
    session.extraOrders.push({
      id: 'ord-1',
      name: 'ถ่าน AA',
      qty: 4,
      addedBy: 'Admin',
      addedAt: '2026-12-10T00:00:00.000Z',
    });

    const d1 = serializeEntriesDigest(session.entries);
    const h1 = await computeVerificationHash(d1);

    session.entries['eq-01'].damagedQty = 1;
    const d2 = serializeEntriesDigest(session.entries);
    const h2 = await computeVerificationHash(d2);

    expect(d1).not.toBe(d2);
    expect(h1).not.toBe(h2);

    const lineText = formatLineSummary(SEED_EQUIPMENT, session);
    expect(lineText).toContain('อุปกรณ์ที่สั่งเพิ่ม:');
    expect(lineText).toContain('ถ่าน AA x4');
  });

  it('tracks per-unit serial numbers and auto-summarizes damaged/missing units', () => {
    const a7iv = SEED_EQUIPMENT.find((e) => e.itemNo === 1)!; // expectedQty: 2
    const units = getEquipmentUnits(a7iv);
    expect(units).toHaveLength(2);
    expect(units[0].serialNumber).toBe('GC-001-1');
    expect(units[1].serialNumber).toBe('GC-001-2');

    const summary = summarizeUnitChecks(units, {
      [units[0].unitId]: { status: 'ok' },
      [units[1].unitId]: { status: 'damaged', note: 'ฮอตชูหลวม' },
    });
    expect(summary.foundQty).toBe(2);
    expect(summary.damagedQty).toBe(1);
    expect(summary.missingQty).toBe(0);
    expect(summary.issueSummary).toContain('#2 (GC-001-2) ชำรุด: ฮอตชูหลวม');

    // Per-unit photo verification must require EVERY present unit to have its own photo
    const partialProgress = getUnitPhotoProgress(a7iv, 2, {
      equipmentId: a7iv.id,
      status: 'ok',
      foundQty: 2,
      damagedQty: 0,
      photoDataUrl: 'data:image/jpeg;base64,unit1',
      unitChecks: {
        [units[0].unitId]: { status: 'ok', photoDataUrl: 'data:image/jpeg;base64,unit1' },
        [units[1].unitId]: { status: 'ok' },
      },
    });
    expect(partialProgress.verifiedUnits).toBe(1);
    expect(partialProgress.allVerified).toBe(false);

    const fullProgress = getUnitPhotoProgress(a7iv, 2, {
      equipmentId: a7iv.id,
      status: 'damaged',
      foundQty: 2,
      damagedQty: 1,
      unitChecks: {
        [units[0].unitId]: { status: 'ok', photoDataUrl: 'data:image/jpeg;base64,unit1' },
        [units[1].unitId]: { status: 'damaged', photoDataUrl: 'data:image/jpeg;base64,unit2' },
      },
    });
    expect(fullProgress.verifiedUnits).toBe(2);
    expect(fullProgress.allVerified).toBe(true);
  });

  it('tracks ONLY the specific serial unit picked for Event Dispatch through Check-Out and Check-In', () => {
    const a7iv = SEED_EQUIPMENT.find((e) => e.itemNo === 1)!; // 2 units: eq-01-u1, eq-01-u2
    const checkout = createSessionFromEquipment({
      title: 'งานรับปริญญา',
      shootDate: '2026-12-10',
      inspectionType: 'event',
      phase: 'checkout',
      createdBy: 'Admin',
      equipment: SEED_EQUIPMENT,
      includedEquipmentIds: [a7iv.id],
      includedUnitIds: { [a7iv.id]: ['eq-01-u2'] },
    });

    expect(getTargetQtyForSession(a7iv, checkout)).toBe(1);
    const outUnits = getSessionUnitsForItem(a7iv, checkout);
    expect(outUnits).toHaveLength(1);
    expect(outUnits[0].serialNumber).toBe('GC-001-2');

    // Return Check-In inherits exact same unit #2
    const checkin = createSessionFromEquipment({
      title: 'ตรวจรับคืน: งานรับปริญญา',
      shootDate: '2026-12-11',
      inspectionType: 'event',
      phase: 'checkin',
      linkedCheckoutId: checkout.id,
      includedEquipmentIds: checkout.includedEquipmentIds,
      includedUnitIds: checkout.includedUnitIds,
      createdBy: 'Admin',
      equipment: SEED_EQUIPMENT,
    });
    const inUnits = getSessionUnitsForItem(a7iv, checkin, checkout);
    expect(inUnits).toHaveLength(1);
    expect(inUnits[0].serialNumber).toBe('GC-001-2');
  });
});
