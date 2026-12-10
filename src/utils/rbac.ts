import { Role } from '../types/inventory';

export interface RoleMeta {
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
}

export const ROLE_META: Record<Role, RoleMeta> = {
  admin: {
    label: 'Admin (หัวหน้าทีม)',
    shortLabel: 'Admin',
    description: 'จัดการอุปกรณ์ทั้งหมด กำหนดสิทธิ์ผู้ใช้ ตรวจเช็ค และส่งออกรายงาน',
    badgeClass:
      'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900',
  },
  inspector: {
    label: 'Inspector (ผู้ตรวจเช็ค)',
    shortLabel: 'Inspector',
    description: 'สร้างรอบตรวจเช็ค สแกน QR แจ้งชำรุด สั่งเพิ่ม และลงชื่อรับรอง',
    badgeClass:
      'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800',
  },
  viewer: {
    label: 'Viewer (ดูอย่างเดียว)',
    shortLabel: 'Viewer',
    description: 'ดูสถานะอุปกรณ์ล่าสุด ประวัติรอบตรวจเช็ค และส่งออกรายงานเท่านั้น',
    badgeClass:
      'bg-zinc-100 text-zinc-700 ring-1 ring-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-700',
  },
};

export function canInspect(role: Role): boolean {
  return role === 'admin' || role === 'inspector';
}

export function canEditEquipment(role: Role): boolean {
  return role === 'admin';
}

export function canManageRoles(role: Role): boolean {
  return role === 'admin';
}

export function canExportReport(_role: Role): boolean {
  return true;
}
