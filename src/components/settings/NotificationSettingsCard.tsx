import { useState } from 'react';
import {
  BellRinging,
  BellSlash,
  Check,
  Copy,
  DeviceMobile,
  PaperPlaneTilt,
  Sparkle,
} from '@phosphor-icons/react';
import {
  dispatchRealNotification,
  enableBrowserNotifications,
  getBrowserNotificationPermission,
  isVapidConfigured,
  loadNotificationSettings,
  NotificationSettings,
  saveNotificationSettings,
} from '../../services/notifications';
import { useAppStore } from '../../store/useAppStore';

export function NotificationSettingsCard() {
  const { currentUser, showToast } = useAppStore();
  const [settings, setSettings] = useState<NotificationSettings>(() =>
    loadNotificationSettings()
  );
  const [permission, setPermission] = useState(() =>
    getBrowserNotificationPermission()
  );
  const [sendingTest, setSendingTest] = useState(false);
  const [copiedTopic, setCopiedTopic] = useState(false);

  const updateSettings = (patch: Partial<NotificationSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveNotificationSettings(next);
      return next;
    });
  };

  const handleToggleBrowser = async () => {
    if (settings.browserEnabled) {
      updateSettings({ browserEnabled: false });
      showToast('ปิดการแจ้งเตือนบนเครื่องนี้ชั่วคราว');
      return;
    }

    const res = await enableBrowserNotifications(currentUser.id);
    setPermission(getBrowserNotificationPermission());
    if (res.granted) {
      updateSettings({ browserEnabled: true });
    }
    showToast(res.message);
  };

  const handleCopyTopic = async () => {
    const topic = settings.ntfyTopic.trim();
    if (!topic) return;
    try {
      await navigator.clipboard.writeText(topic);
      setCopiedTopic(true);
      showToast(`คัดลอกหัวข้อ "${topic}" แล้ว`);
      setTimeout(() => setCopiedTopic(false), 1800);
    } catch {
      showToast('คัดลอกไม่สำเร็จ');
    }
  };

  const handleSendTest = async () => {
    if (!settings.browserEnabled && !settings.ntfyEnabled) {
      showToast('กรุณาเปิดอย่างน้อย 1 ช่องทางก่อนทดสอบ');
      return;
    }
    setSendingTest(true);
    try {
      const res = await dispatchRealNotification(
        {
          title: '🔔 ทดสอบแจ้งเตือน GearDex',
          body: `ส่งจาก ${currentUser.name.split(' ')[0]} · ระบบแจ้งเตือนจริงพร้อมใช้งานแล้ว`,
          url: '/',
          priority: 'default',
          tag: 'geardex-test',
        },
        settings
      );

      const channels: string[] = [];
      if (res.browserSent) channels.push('เครื่องนี้');
      if (res.ntfySent) channels.push('ntfy.sh');
      if (res.cloudPushSent) channels.push('Web Push');

      if (channels.length > 0) {
        showToast(`ส่งแจ้งเตือนจริงแล้ว (${channels.join(' + ')}) ✓`);
      } else if (res.errors.length > 0) {
        showToast(res.errors[0]);
      } else {
        showToast('ยังไม่ได้รับสิทธิ์แจ้งเตือนจากเบราว์เซอร์');
      }
    } finally {
      setSendingTest(false);
    }
  };

  const hasAnyChannel = settings.browserEnabled || settings.ntfyEnabled;

  return (
    <section className="pogo-card p-3.5 space-y-2.5">
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EEF9F2] text-[#187A82] dark:bg-teal-950/60 dark:text-teal-300">
            {hasAnyChannel ? (
              <BellRinging size={17} weight="fill" />
            ) : (
              <BellSlash size={17} weight="duotone" />
            )}
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-[13px] font-extrabold text-[#1E3A3A] dark:text-zinc-50">
              แจ้งเตือนจริง (ฟรี 100%)
            </h3>
            <p className="truncate text-[10.5px] text-slate-500 dark:text-zinc-400">
              PWA Web Push + ntfy.sh มือถือ iOS/Android
            </p>
          </div>
        </div>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
            hasAnyChannel
              ? 'bg-[#EEF9F2] text-[#187A82] ring-1 ring-[#8EE0B9]/80 dark:bg-teal-950/60 dark:text-teal-300'
              : 'bg-slate-100 text-slate-500 dark:bg-zinc-800 dark:text-zinc-400'
          }`}
        >
          {hasAnyChannel ? 'เปิดใช้งาน' : 'ปิดอยู่'}
        </span>
      </div>

      {/* Channel 1: Native Browser / PWA Web Push */}
      <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#F4FBF7] px-3 py-2 ring-1 ring-emerald-100/90 dark:bg-teal-950/35 dark:ring-teal-900/50">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#1E3A3A] dark:text-zinc-100">
            <DeviceMobile size={14} weight="duotone" className="text-[#187A82]" />
            <span>แจ้งเตือนบนเครื่องนี้ (PWA)</span>
          </div>
          <div className="text-[10px] text-slate-500 dark:text-zinc-400">
            {permission === 'denied'
              ? 'ถูกบล็อกไว้ — เปิดสิทธิ์ที่การตั้งค่าเบราว์เซอร์'
              : isVapidConfigured()
              ? 'เชื่อมต่อ W3C Web Push (VAPID) แล้ว'
              : 'แจ้งเตือน OS ทันที (iOS ต้องเพิ่มลงหน้าจอโฮม)'}
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleToggleBrowser()}
          className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-extrabold transition-all active:scale-95 ${
            settings.browserEnabled
              ? 'bg-[#187A82] text-white dark:bg-[#24C49B] dark:text-[#082420]'
              : 'bg-white text-[#187A82] ring-1 ring-emerald-200 dark:bg-zinc-900 dark:text-teal-300'
          }`}
        >
          {settings.browserEnabled ? 'เปิดแล้ว ✓' : 'เปิดสิทธิ์'}
        </button>
      </div>

      {/* Channel 2: ntfy.sh Free Mobile Push (No API key!) */}
      <div className="space-y-2 rounded-2xl bg-[#F4FBF7] p-3 ring-1 ring-emerald-100/90 dark:bg-teal-950/35 dark:ring-teal-900/50">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#1E3A3A] dark:text-zinc-100">
              <Sparkle size={13} weight="fill" className="text-[#24C49B]" />
              <span>Push เข้ามือถือทั้งทีม (ntfy.sh ฟรี)</span>
            </div>
            <div className="text-[10px] text-slate-500 dark:text-zinc-400">
              โหลดแอป <strong>ntfy</strong> ฟรีบน iOS/Android แล้วกด Subscribe ชื่อหัวข้อนี้
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              updateSettings({ ntfyEnabled: !settings.ntfyEnabled })
            }
            className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-extrabold transition-all active:scale-95 ${
              settings.ntfyEnabled
                ? 'bg-[#187A82] text-white dark:bg-[#24C49B] dark:text-[#082420]'
                : 'bg-white text-[#187A82] ring-1 ring-emerald-200 dark:bg-zinc-900 dark:text-teal-300'
            }`}
          >
            {settings.ntfyEnabled ? 'เปิดแล้ว ✓' : 'เปิดใช้'}
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={settings.ntfyTopic}
            onChange={(e) =>
              updateSettings({
                ntfyTopic: e.target.value.replace(/[^a-zA-Z0-9_-]/g, ''),
              })
            }
            placeholder="geardex-studio-xxx"
            aria-label="ชื่อหัวข้อ ntfy.sh"
            className="h-9 min-w-0 flex-1 rounded-xl border border-emerald-200/80 bg-white px-2.5 font-mono text-xs font-semibold text-[#1E3A3A] outline-none focus:border-[#187A82] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
          <button
            type="button"
            onClick={() => void handleCopyTopic()}
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl bg-white px-2.5 text-[11px] font-bold text-[#187A82] ring-1 ring-emerald-200/80 active:scale-95 dark:bg-zinc-900 dark:text-teal-300 dark:ring-teal-900"
          >
            {copiedTopic ? (
              <Check size={13} weight="bold" />
            ) : (
              <Copy size={13} weight="bold" />
            )}
            {copiedTopic ? 'คัดลอกแล้ว' : 'คัดลอก'}
          </button>
        </div>
      </div>

      {/* Compact Event Trigger Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { key: 'notifyOnRoundStart', label: 'เปิดรอบใหม่' },
            { key: 'notifyOnDispute', label: 'มีทักท้วงด่วน' },
            { key: 'notifyOnComplete', label: 'ยืนยัน/ปิดรอบ' },
          ] as const
        ).map((ev) => {
          const on = settings[ev.key];
          return (
            <button
              key={ev.key}
              type="button"
              onClick={() => updateSettings({ [ev.key]: !on })}
              className={`rounded-full px-2.5 py-1 text-[10.5px] font-bold transition-colors active:scale-95 ${
                on
                  ? 'bg-[#EEF9F2] text-[#187A82] ring-1 ring-[#6AD8AE] dark:bg-teal-950/60 dark:text-teal-300'
                  : 'bg-slate-100 text-slate-400 dark:bg-zinc-800 dark:text-zinc-500'
              }`}
            >
              {on ? '✓ ' : ''}
              {ev.label}
            </button>
          );
        })}
      </div>

      {/* Test Real Notification CTA */}
      <button
        type="button"
        disabled={sendingTest || !hasAnyChannel}
        onClick={() => void handleSendTest()}
        className="pogo-btn-primary flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-full text-xs font-extrabold transition-transform active:scale-[0.985] disabled:opacity-45"
      >
        <PaperPlaneTilt size={15} weight="fill" />
        {sendingTest ? 'กำลังส่งแจ้งเตือน...' : 'ทดสอบส่งแจ้งเตือนจริง'}
      </button>
    </section>
  );
}
