import { useState } from 'react';
import { Package, ShieldCheck } from '@phosphor-icons/react';
import { EquipmentPage } from './EquipmentPage';
import { AccessPage } from './AccessPage';

export function ManagePage() {
  const [subTab, setSubTab] = useState<'equipment' | 'access'>('equipment');

  return (
    <div className="space-y-5">
      {/* GearDex Sliding Segmented Control */}
      <div
        role="tablist"
        aria-label="หมวดการจัดการ"
        className="relative grid grid-cols-2 rounded-full bg-white/30 p-1 ring-1 ring-white/40 backdrop-blur-md dark:bg-black/25 dark:ring-white/15"
      >
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-1 top-1 w-[calc(50%-4px)] rounded-full bg-white shadow-sm transition-transform duration-250 ease-out dark:bg-[#1A7E86] ${
            subTab === 'access'
              ? 'translate-x-[calc(100%+2px)]'
              : 'translate-x-0'
          }`}
        />
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'equipment'}
          onClick={() => setSubTab('equipment')}
          className={`relative z-10 flex min-h-[40px] items-center justify-center gap-1.5 rounded-full text-xs font-bold transition-colors ${
            subTab === 'equipment'
              ? 'text-[#187A82] dark:text-white'
              : 'text-white/95'
          }`}
        >
          <Package
            size={16}
            weight={subTab === 'equipment' ? 'fill' : 'regular'}
          />
          คลังอุปกรณ์ & QR
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'access'}
          onClick={() => setSubTab('access')}
          className={`relative z-10 flex min-h-[40px] items-center justify-center gap-1.5 rounded-full text-xs font-bold transition-colors ${
            subTab === 'access'
              ? 'text-[#187A82] dark:text-white'
              : 'text-white/95'
          }`}
        >
          <ShieldCheck
            size={16}
            weight={subTab === 'access' ? 'fill' : 'regular'}
          />
          สิทธิ์ & บัญชี
        </button>
      </div>

      <div
        key={subTab}
        className={
          subTab === 'access' ? 'animate-slide-right' : 'animate-slide-left'
        }
      >
        {subTab === 'equipment' ? <EquipmentPage /> : <AccessPage />}
      </div>
    </div>
  );
}
