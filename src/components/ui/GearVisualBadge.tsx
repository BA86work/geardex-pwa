import {
  Camera,
  Aperture,
  Lightning,
  SunHorizon,
  BatteryCharging,
  Plug,
  Bag,
  HardDrives,
  Memory,
  CirclesThree,
  Flashlight,
} from '@phosphor-icons/react';
import { EquipmentCategory, EquipmentItem } from '../../types/inventory';

export function detectBrand(
  name: string
): { label: string; dotClass: string } | null {
  const n = name.toLowerCase();
  if (n.includes('sony')) {
    return { label: 'SONY', dotClass: 'bg-orange-500' };
  }
  if (n.includes('nikon')) {
    return { label: 'NIKON', dotClass: 'bg-amber-400' };
  }
  if (n.includes('nanlite')) {
    return { label: 'NANLITE', dotClass: 'bg-sky-500' };
  }
  if (n.includes('godox') || n.includes('ad ') || n.includes('gd ') || n.includes('tt685')) {
    return { label: 'GODOX', dotClass: 'bg-stone-500' };
  }
  if (n.includes('sandisk') || n.includes('sandick')) {
    return { label: 'SANDISK', dotClass: 'bg-rose-500' };
  }
  if (n.includes('passport')) {
    return { label: 'WD 2TB', dotClass: 'bg-blue-500' };
  }
  return null;
}

export function getGearIcon(item: Pick<EquipmentItem, 'name' | 'category'>) {
  const n = item.name.toLowerCase();
  if (item.category === 'cameras') return Camera;
  if (item.category === 'lenses') return Aperture;
  if (item.category === 'flash_triggers') return Lightning;
  if (item.category === 'studio_lighting') {
    return n.includes('สปอร์ต') || n.includes('ไฟนำ') ? Flashlight : SunHorizon;
  }
  if (item.category === 'power_cables') {
    return n.includes('สาย') ? Plug : BatteryCharging;
  }
  if (item.category === 'stands_bags') {
    return n.includes('กระเป๋า') ? Bag : CirclesThree;
  }
  if (item.category === 'storage_filters') {
    return n.includes('เมม') ? Memory : HardDrives;
  }
  return Camera;
}

export function getCategoryIcon(category: EquipmentCategory) {
  switch (category) {
    case 'cameras':
      return Camera;
    case 'lenses':
      return Aperture;
    case 'flash_triggers':
      return Lightning;
    case 'studio_lighting':
      return SunHorizon;
    case 'power_cables':
      return BatteryCharging;
    case 'stands_bags':
      return Bag;
    case 'storage_filters':
      return HardDrives;
  }
}

export type ThemeKey = 'annual' | 'checkout' | 'checkin';

export interface ModeTheme {
  modePill: string;
  nodeIdle: string;
  nodeActive: string;
  nodePartialRing: string;
  nodeDone: string;
  connectorDone: string;
  tileIconBg: string;
  checkedIconBg: string;
  checkedRingPing: string;
  checkedText: string;
  progressGradient: string;
  unlockBtn: string;
}

const SHARED_POGO_ACCENT = {
  nodeIdle:
    'bg-white text-slate-400 ring-1 ring-emerald-200/80 dark:bg-[#132220] dark:text-slate-500 dark:ring-teal-900',
  nodeActive:
    'bg-[#187A82] text-white ring-4 ring-[#8CE0B8]/60 dark:bg-[#24C49B] dark:text-[#082420] dark:ring-teal-500/30',
  nodePartialRing:
    'ring-2 ring-[#24C49B] text-[#187A82] bg-[#EEF9F2] dark:bg-teal-950/60 dark:text-teal-300',
  nodeDone:
    'bg-gradient-to-br from-[#8CE08A] to-[#24C49B] text-white shadow-[0_3px_10px_rgba(36,196,155,0.35)]',
  connectorDone: 'bg-[#24C49B]',
  tileIconBg:
    'bg-[#EEF9F2] text-[#187A82] dark:bg-teal-950/60 dark:text-teal-300',
  checkedIconBg:
    'bg-gradient-to-br from-[#8CE08A] to-[#24C49B] text-white shadow-[0_3px_10px_rgba(36,196,155,0.32)]',
  checkedRingPing: 'border-[#24C49B]',
  checkedText: 'text-[#188F7A] dark:text-teal-400',
  progressGradient: 'from-[#A2E483] via-[#5CD493] to-[#24C49B]',
  unlockBtn:
    'bg-gradient-to-r from-[#A2E483] to-[#24C49B] text-white shadow-[0_6px_18px_rgba(36,196,155,0.34)]',
};

export const MODE_THEMES: Record<ThemeKey, ModeTheme> = {
  annual: {
    ...SHARED_POGO_ACCENT,
    modePill:
      'bg-white/95 text-[#187A82] ring-1 ring-white/50 shadow-2xs dark:bg-teal-950/90 dark:text-teal-200',
  },
  checkout: {
    ...SHARED_POGO_ACCENT,
    modePill:
      'bg-amber-100/95 text-amber-900 ring-1 ring-amber-200/80 shadow-2xs dark:bg-amber-950/80 dark:text-amber-200',
  },
  checkin: {
    ...SHARED_POGO_ACCENT,
    modePill:
      'bg-pink-100/95 text-[#C82874] ring-1 ring-pink-200/80 shadow-2xs dark:bg-pink-950/80 dark:text-pink-200',
  },
};
