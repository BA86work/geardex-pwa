export type Role = 'admin' | 'inspector' | 'viewer';

export type EquipmentCategory =
  | 'cameras'
  | 'lenses'
  | 'flash_triggers'
  | 'studio_lighting'
  | 'power_cables'
  | 'stands_bags'
  | 'storage_filters';

export const CATEGORY_LABELS: Record<EquipmentCategory, string> = {
  cameras: 'กล้อง',
  lenses: 'เลนส์',
  flash_triggers: 'ทิกเกอร์ & แฟลช',
  studio_lighting: 'ไฟสตูดิโอ & ซอฟต์บ็อกซ์',
  power_cables: 'แบตเตอรี่ & สายไฟ',
  stands_bags: 'ขาตั้ง & กระเป๋า',
  storage_filters: 'เมมโมรี & อุปกรณ์เสริม',
};

export const CATEGORY_ORDER: EquipmentCategory[] = [
  'cameras',
  'lenses',
  'flash_triggers',
  'studio_lighting',
  'power_cables',
  'stands_bags',
  'storage_filters',
];

export type InspectionItemStatus = 'pending' | 'ok' | 'partial' | 'damaged';

export interface EquipmentUnit {
  unitId: string;
  label: string;
  serialNumber?: string;
}

export type UnitCheckStatus = 'ok' | 'damaged' | 'missing';

export interface UnitCheckResult {
  status: UnitCheckStatus;
  note?: string;
  photoDataUrl?: string;
}

export interface EquipmentItem {
  id: string;
  itemNo: number;
  qrCode: string;
  name: string;
  category: EquipmentCategory;
  expectedQty: number;
  ownerTag?: string;
  tags?: string[];
  units?: EquipmentUnit[];
  defaultDamagedQty: number;
  missingQty?: number;
  defaultNote?: string;
  imageUrl?: string;
  active: boolean;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  avatarInitials: string;
}

export interface InspectionEntry {
  equipmentId: string;
  status: InspectionItemStatus;
  foundQty: number;
  damagedQty: number;
  unitChecks?: Record<string, UnitCheckResult>;
  note?: string;
  photoDataUrl?: string;
  checkedBy?: string;
  checkedAt?: string;
}

export type OrderUrgency = 'urgent' | 'normal';
export type OrderStatus = 'pending' | 'ordered' | 'received';

export interface ExtraOrderItem {
  id: string;
  name: string;
  qty: number;
  urgency?: OrderUrgency;
  status?: OrderStatus;
  estimatedPrice?: number;
  purchaseUrl?: string;
  linkedEquipmentId?: string;
  note?: string;
  addedBy: string;
  addedAt: string;
}

export interface InspectorSignOff {
  userId: string;
  userName: string;
  userEmail?: string;
  userRole?: Role;
  signedAt: string;
  ipAddress: string;
  deviceInfo: string;
  verificationHash: string;
}

export interface SessionDispute {
  id: string;
  userId: string;
  userName: string;
  equipmentId?: string;
  message: string;
  createdAt: string;
  resolved: boolean;
}

export type InspectionType = 'annual' | 'event';

export type SessionPhase = 'audit' | 'checkout' | 'checkin';

export interface InspectionSession {
  id: string;
  title: string;
  shootDate: string;
  inspectionType: InspectionType;
  phase: SessionPhase;
  status: 'in_progress' | 'completed';
  linkedCheckoutId?: string;
  /** Optional subset of equipment IDs for event dispatch; omitted means all active equipment */
  includedEquipmentIds?: string[];
  /** Optional per-item list of specific unitIds selected for event dispatch (e.g. only Unit #2 of Sony A7 IV) */
  includedUnitIds?: Record<string, string[]>;
  entries: Record<string, InspectionEntry>;
  extraOrders: ExtraOrderItem[];
  signOffs: InspectorSignOff[];
  disputes?: SessionDispute[];
  createdBy: string;
  createdAt: string;
  completedAt?: string;
}
