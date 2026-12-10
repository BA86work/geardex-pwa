import { supabase, isSupabaseConfigured } from './supabaseClient';

const SETTINGS_KEY = 'geardex_notification_settings_v1';

export interface NotificationSettings {
  browserEnabled: boolean;
  ntfyEnabled: boolean;
  ntfyTopic: string;
  ntfyServer: string;
  notifyOnRoundStart: boolean;
  notifyOnDispute: boolean;
  notifyOnComplete: boolean;
}

export interface NotificationPayload {
  title: string;
  body: string;
  url?: string;
  priority?: 'default' | 'high';
  tag?: string;
}

export interface NotificationDeliveryResult {
  browserSent: boolean;
  ntfySent: boolean;
  cloudPushSent: boolean;
  errors: string[];
}

const VAPID_PUBLIC_KEY =
  (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim() ?? '';

const DEFAULT_NTFY_TOPIC =
  (import.meta.env.VITE_NTFY_TOPIC as string | undefined)?.trim() ?? '';

function generateDefaultTopic(): string {
  const randomPart = Math.random().toString(36).slice(2, 8);
  return `geardex-studio-${randomPart}`;
}

export function loadNotificationSettings(): NotificationSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<NotificationSettings>;
      return {
        browserEnabled: Boolean(parsed.browserEnabled),
        ntfyEnabled: Boolean(parsed.ntfyEnabled),
        ntfyTopic: parsed.ntfyTopic || DEFAULT_NTFY_TOPIC || generateDefaultTopic(),
        ntfyServer: parsed.ntfyServer || 'https://ntfy.sh',
        notifyOnRoundStart: parsed.notifyOnRoundStart ?? true,
        notifyOnDispute: parsed.notifyOnDispute ?? true,
        notifyOnComplete: parsed.notifyOnComplete ?? true,
      };
    }
  } catch {
    // fallback to defaults
  }

  const initial: NotificationSettings = {
    browserEnabled:
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted',
    ntfyEnabled: Boolean(DEFAULT_NTFY_TOPIC),
    ntfyTopic: DEFAULT_NTFY_TOPIC || generateDefaultTopic(),
    ntfyServer: 'https://ntfy.sh',
    notifyOnRoundStart: true,
    notifyOnDispute: true,
    notifyOnComplete: true,
  };
  saveNotificationSettings(initial);
  return initial;
}

export function saveNotificationSettings(settings: NotificationSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function getBrowserNotificationPermission():
  | NotificationPermission
  | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function isVapidConfigured(): boolean {
  return Boolean(VAPID_PUBLIC_KEY);
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Request browser notification permission and, when VAPID + Supabase are configured,
 * subscribe to W3C Web Push and store the subscription in public.push_subscriptions.
 */
export async function enableBrowserNotifications(userId?: string): Promise<{
  granted: boolean;
  webPushSubscribed: boolean;
  message: string;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      granted: false,
      webPushSubscribed: false,
      message: 'เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือน (บน iOS ต้องกด "เพิ่มไปยังหน้าจอโฮม" ก่อน)',
    };
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }

  if (permission !== 'granted') {
    return {
      granted: false,
      webPushSubscribed: false,
      message: 'ไม่ได้รับอนุญาตแจ้งเตือน กรุณาเปิดสิทธิ์ในการตั้งค่าเบราว์เซอร์',
    };
  }

  let webPushSubscribed = false;
  if (isWebPushSupported() && VAPID_PUBLIC_KEY) {
    try {
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
        });
      }
      const json = sub.toJSON();
      if (supabase && isSupabaseConfigured && json.endpoint && json.keys) {
        await supabase.from('push_subscriptions').upsert(
          {
            user_id: userId ?? null,
            endpoint: json.endpoint,
            p256dh: json.keys.p256dh ?? '',
            auth: json.keys.auth ?? '',
            user_agent: navigator.userAgent.slice(0, 180),
          },
          { onConflict: 'endpoint' }
        );
      }
      webPushSubscribed = true;
    } catch {
      // Fall back to local browser notification seamlessly
    }
  }

  return {
    granted: true,
    webPushSubscribed,
    message: webPushSubscribed
      ? 'เปิดแจ้งเตือน PWA Web Push เรียบร้อยแล้ว'
      : 'เปิดแจ้งเตือนบนเครื่องนี้เรียบร้อยแล้ว',
  };
}

/**
 * Show an OS-level notification via Service Worker (preferred on mobile PWA) or Notification API.
 */
async function sendLocalBrowserNotification(
  payload: NotificationPayload
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') return false;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(payload.title, {
          body: payload.body,
          icon: '/icon.svg',
          badge: '/icon.svg',
          tag: payload.tag || 'geardex-update',
          data: { url: payload.url || '/' },
        });
        return true;
      }
    }
    new Notification(payload.title, {
      body: payload.body,
      icon: '/icon.svg',
      tag: payload.tag || 'geardex-update',
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Send a 100% free real mobile push notification via ntfy.sh (works on iOS/Android ntfy app with zero API keys).
 * Uses JSON publish endpoint so Thai UTF-8 titles & bodies work cleanly without HTTP header encoding issues.
 */
async function sendNtfyNotification(
  settings: NotificationSettings,
  payload: NotificationPayload
): Promise<boolean> {
  const topic = settings.ntfyTopic.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!topic) return false;

  const baseUrl = (settings.ntfyServer || 'https://ntfy.sh').replace(/\/+$/, '');
  const fullUrl = payload.url
    ? payload.url.startsWith('http')
      ? payload.url
      : `${window.location.origin}${payload.url}`
    : window.location.origin;

  const res = await fetch(baseUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      topic,
      title: payload.title,
      message: payload.body,
      priority: payload.priority === 'high' ? 4 : 3,
      tags: payload.priority === 'high' ? ['warning', 'camera'] : ['white_check_mark', 'camera'],
      click: fullUrl,
    }),
  });

  return res.ok;
}

/**
 * Trigger Supabase Edge Function `send-push` when Supabase Cloud + VAPID are configured.
 */
async function sendSupabaseWebPush(
  payload: NotificationPayload
): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured || !VAPID_PUBLIC_KEY) return false;
  try {
    const { error } = await supabase.functions.invoke('send-push', {
      body: payload,
    });
    return !error;
  } catch {
    return false;
  }
}

/**
 * Unified dispatcher: sends to all enabled free real notification channels in parallel.
 */
export async function dispatchRealNotification(
  payload: NotificationPayload,
  overrideSettings?: NotificationSettings
): Promise<NotificationDeliveryResult> {
  const settings = overrideSettings ?? loadNotificationSettings();
  const result: NotificationDeliveryResult = {
    browserSent: false,
    ntfySent: false,
    cloudPushSent: false,
    errors: [],
  };

  const tasks: Promise<void>[] = [];

  if (settings.browserEnabled) {
    tasks.push(
      sendLocalBrowserNotification(payload)
        .then((ok) => {
          result.browserSent = ok;
        })
        .catch(() => {
          result.errors.push('แจ้งเตือนบนเบราว์เซอร์ไม่สำเร็จ');
        })
    );
  }

  if (settings.ntfyEnabled && settings.ntfyTopic.trim()) {
    tasks.push(
      sendNtfyNotification(settings, payload)
        .then((ok) => {
          result.ntfySent = ok;
          if (!ok) result.errors.push('ส่งเข้า ntfy.sh ไม่สำเร็จ');
        })
        .catch(() => {
          result.errors.push('ไม่สามารถเชื่อมต่อ ntfy.sh (ตรวจสอบอินเทอร์เน็ต)');
        })
    );
  }

  if (isSupabaseConfigured && VAPID_PUBLIC_KEY) {
    tasks.push(
      sendSupabaseWebPush(payload)
        .then((ok) => {
          result.cloudPushSent = ok;
        })
        .catch(() => {
          // Non-fatal if Edge Function not deployed yet
        })
    );
  }

  await Promise.all(tasks);
  return result;
}
