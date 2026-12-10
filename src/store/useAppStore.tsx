import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  EquipmentItem,
  ExtraOrderItem,
  InspectionEntry,
  InspectionSession,
  InspectionType,
  OrderStatus,
  OrderUrgency,
  Role,
  SessionDispute,
  SessionPhase,
  UserProfile,
} from '../types/inventory';
import { SEED_EQUIPMENT, SEED_USERS } from '../data/seedEquipment';
import { createSessionFromEquipment, computeSessionStats } from '../utils/inspection';
import { getTargetQtyForSession } from '../utils/inventoryMath';
import {
  createSignOffProof,
  serializeEntriesDigest,
} from '../utils/verification';
import { canEditEquipment, canInspect, canManageRoles } from '../utils/rbac';
import { isSupabaseConfigured, supabase } from '../services/supabaseClient';
import {
  dispatchRealNotification,
  loadNotificationSettings,
} from '../services/notifications';
import {
  deleteExtraOrderFromCloud,
  deleteSessionFromCloud,
  fetchCloudSnapshot,
  pushEntryToCloud,
  pushEquipmentToCloud,
  pushExtraOrderToCloud,
  pushSessionToCloud,
  pushSignOffToCloud,
  pushUserRoleToCloud,
  seedCloudEquipmentIfEmpty,
  subscribeToStudioRealtime,
} from '../services/supabaseSync';

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'offline';

const STORAGE_KEY = 'gearcheck_pwa_state_v1';

interface PersistedState {
  equipment: EquipmentItem[];
  users: UserProfile[];
  currentUserId: string;
  sessions: InspectionSession[];
  activeSessionId: string;
  theme: 'light' | 'dark';
}

function buildInitialState(): PersistedState {
  // Baseline completed session matching the Google Doc (10 April 2569 / 2026)
  const baselineEntries: Record<string, InspectionEntry> = {};
  for (const item of SEED_EQUIPMENT) {
    baselineEntries[item.id] = {
      equipmentId: item.id,
      status: item.defaultDamagedQty > 0 ? 'damaged' : 'ok',
      foundQty: item.expectedQty,
      damagedQty: item.defaultDamagedQty,
      note: item.defaultNote,
      checkedBy: 'อาร์ต (ผู้ตรวจเช็ค)',
      checkedAt: '2026-04-10T08:30:00.000Z',
    };
  }

  const baselineSession: InspectionSession = {
    id: 'sess-baseline-20260410',
    title: 'ตรวจประจำปี 2569 (อ้างอิงเอกสาร 10 เม.ย. 69)',
    shootDate: '2026-04-10',
    inspectionType: 'annual',
    phase: 'audit',
    status: 'completed',
    entries: baselineEntries,
    extraOrders: [],
    signOffs: [
      {
        userId: 'usr-admin',
        userName: 'ธนาธิป (หัวหน้าทีม)',
        userEmail: 'admin@studio.local',
        userRole: 'admin',
        signedAt: '2026-04-10T09:00:00.000Z',
        ipAddress: '203.154.82.14',
        deviceInfo: 'iOS • Safari',
        verificationHash: 'A7F3C91E40B2D865',
      },
      {
        userId: 'usr-art',
        userName: 'อาร์ต (ผู้ตรวจเช็ค)',
        userEmail: 'art@studio.local',
        userRole: 'inspector',
        signedAt: '2026-04-10T09:05:00.000Z',
        ipAddress: '203.154.82.19',
        deviceInfo: 'Android • Chrome',
        verificationHash: '91C4E2B078FA310D',
      },
    ],
    createdBy: 'ธนาธิป (หัวหน้าทีม)',
    createdAt: '2026-04-10T08:00:00.000Z',
    completedAt: '2026-04-10T09:10:00.000Z',
  };

  const today = new Date().toISOString().slice(0, 10);
  const activeSession = createSessionFromEquipment({
    title: 'เบิกอุปกรณ์ถ่ายงานวันพิธี',
    shootDate: today,
    inspectionType: 'event',
    phase: 'checkout',
    createdBy: SEED_USERS[0].name,
    equipment: SEED_EQUIPMENT,
    prefillBaselineDamage: true,
  });

  return {
    equipment: SEED_EQUIPMENT,
    users: SEED_USERS,
    currentUserId: SEED_USERS[0].id,
    sessions: [activeSession, baselineSession],
    activeSessionId: activeSession.id,
    theme: 'light',
  };
}

function loadState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return buildInitialState();
    const parsed = JSON.parse(raw) as PersistedState;
    if (!parsed.equipment?.length || !parsed.users?.length) {
      return buildInitialState();
    }
    // Migrate legacy sessions without inspectionType or IP signoff proof
    parsed.sessions = parsed.sessions.map((s) => ({
      ...s,
      inspectionType:
        s.inspectionType ??
        (s.id === 'sess-baseline-20260410' ? 'annual' : 'event'),
      phase:
        s.id === 'sess-baseline-20260410' && !s.inspectionType
          ? 'audit'
          : s.phase,
      signOffs: (s.signOffs ?? []).map((so) => ({
        ...so,
        ipAddress: so.ipAddress ?? '203.154.82.14',
        deviceInfo: so.deviceInfo ?? 'Mobile • Browser',
        verificationHash: so.verificationHash ?? 'LEGACY-VERIFIED',
      })),
    }));
    return parsed;
  } catch {
    return buildInitialState();
  }
}

interface AppContextValue {
  equipment: EquipmentItem[];
  users: UserProfile[];
  currentUser: UserProfile;
  sessions: InspectionSession[];
  activeSession: InspectionSession;
  theme: 'light' | 'dark';
  isOnline: boolean;
  syncStatus: SyncStatus;
  cloudUserEmail: string | null;
  lastSavedAt: string;
  toastMessage: string | null;
  syncNow: () => Promise<void>;
  showToast: (msg: string) => void;
  toggleTheme: () => void;
  switchDemoUser: (userId: string) => void;
  setActiveSession: (sessionId: string) => void;
  updateSessionDate: (sessionId: string, shootDate: string) => void;
  startNewSession: (params: {
    title: string;
    shootDate: string;
    inspectionType: InspectionType;
    phase: SessionPhase;
    linkedCheckoutId?: string;
    includedEquipmentIds?: string[];
    includedUnitIds?: Record<string, string[]>;
  }) => void;
  startCheckinFromSession: (checkoutSessionId: string, shootDate?: string) => void;
  cancelSession: (sessionId: string) => void;
  updateEntry: (equipmentId: string, patch: Partial<InspectionEntry>) => void;
  quickToggleOk: (equipmentId: string) => void;
  markCategoryOk: (equipmentIds: string[]) => void;
  markByQrCode: (qrCode: string) => EquipmentItem | null;
  addExtraOrder: (item: {
    name: string;
    qty: number;
    urgency?: OrderUrgency;
    estimatedPrice?: number;
    purchaseUrl?: string;
    linkedEquipmentId?: string;
    note?: string;
  }) => void;
  updateExtraOrderStatus: (orderId: string, status: OrderStatus) => void;
  removeExtraOrder: (orderId: string) => void;
  addSessionDispute: (params: {
    sessionId: string;
    userId: string;
    message: string;
    equipmentId?: string;
  }) => void;
  resolveSessionDispute: (sessionId: string, disputeId: string) => void;
  signOffActiveSession: () => Promise<void>;
  signOffSessionByUser: (sessionId: string, userId: string) => Promise<void>;
  completeActiveSession: () => void;
  addEquipment: (
    item: Omit<EquipmentItem, 'id' | 'itemNo' | 'qrCode' | 'active'>
  ) => void;
  updateEquipment: (id: string, patch: Partial<EquipmentItem>) => void;
  deleteEquipment: (id: string) => void;
  markItemRepaired: (id: string) => void;
  markItemFound: (id: string) => void;
  inviteUser: (params: { name: string; email: string; role: Role }) => void;
  updateUserRole: (userId: string, role: Role) => void;
  toggleUserActive: (userId: string) => void;
  resetDemoData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PersistedState>(() => loadState());
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [lastSavedAt, setLastSavedAt] = useState<string>(() =>
    new Date().toISOString()
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [cloudUserId, setCloudUserId] = useState<string | null>(null);
  const [cloudUserEmail, setCloudUserEmail] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(
    isSupabaseConfigured ? 'syncing' : 'local'
  );

  const syncFromCloud = async (authUid?: string | null) => {
    if (!supabase) {
      setSyncStatus('local');
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSyncStatus('offline');
      return;
    }
    setSyncStatus('syncing');
    try {
      await seedCloudEquipmentIfEmpty(SEED_EQUIPMENT);
      const snap = await fetchCloudSnapshot();
      if (snap) {
        setState((prev) => ({
          ...prev,
          users: snap.users.length > 0 ? snap.users : prev.users,
          equipment: snap.equipment.length > 0 ? snap.equipment : prev.equipment,
          sessions: snap.sessions.length > 0 ? snap.sessions : prev.sessions,
          currentUserId:
            authUid && snap.users.some((u) => u.id === authUid)
              ? authUid
              : prev.currentUserId,
          activeSessionId: snap.sessions[0]?.id ?? prev.activeSessionId,
        }));
        setSyncStatus('synced');
      } else {
        setSyncStatus('offline');
      }
    } catch {
      setSyncStatus('offline');
    }
  };

  useEffect(() => {
    if (!supabase) return;
    let channel: ReturnType<typeof subscribeToStudioRealtime> = null;

    supabase.auth.getSession().then(({ data }) => {
      const user = data.session?.user ?? null;
      setCloudUserId(user?.id ?? null);
      setCloudUserEmail(user?.email ?? null);
      if (user) {
        void syncFromCloud(user.id);
        channel = subscribeToStudioRealtime(() => {
          void syncFromCloud(user.id);
        });
      } else {
        setSyncStatus('local');
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user ?? null;
      setCloudUserId(user?.id ?? null);
      setCloudUserEmail(user?.email ?? null);
      if (user) {
        void syncFromCloud(user.id);
        channel?.unsubscribe();
        channel = subscribeToStudioRealtime(() => {
          void syncFromCloud(user.id);
        });
      } else {
        channel?.unsubscribe();
        channel = null;
        setSyncStatus('local');
      }
    });

    return () => {
      subscription.unsubscribe();
      channel?.unsubscribe();
    };
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
  };

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 2400);
    return () => clearTimeout(t);
  }, [toastMessage]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      setLastSavedAt(new Date().toISOString());
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  useEffect(() => {
    const root = document.documentElement;
    if (state.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.theme]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const currentUser =
    state.users.find((u) => u.id === state.currentUserId) ?? state.users[0];

  const activeSession =
    state.sessions.find((s) => s.id === state.activeSessionId) ??
    state.sessions[0];

  const toggleTheme = () => {
    setState((prev) => ({
      ...prev,
      theme: prev.theme === 'light' ? 'dark' : 'light',
    }));
  };

  const switchDemoUser = (userId: string) => {
    const target = state.users.find((u) => u.id === userId);
    if (!target) return;
    setState((prev) => ({ ...prev, currentUserId: userId }));
    showToast(`สลับบัญชีเป็น ${target.name}`);
  };

  const setActiveSession = (sessionId: string) => {
    setState((prev) => ({ ...prev, activeSessionId: sessionId }));
  };

  const updateSessionDate = (sessionId: string, shootDate: string) => {
    if (!canInspect(currentUser.role) || !shootDate) return;
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) => {
        if (s.id !== sessionId) return s;
        const updatedTitle = s.title.replace(
          /\(\d{4}-\d{2}-\d{2}\)$/,
          `(${shootDate})`
        );
        const updated = { ...s, shootDate, title: updatedTitle };
        if (cloudUserId) void pushSessionToCloud(updated, cloudUserId);
        return updated;
      }),
    }));
    showToast(`อัปเดตวันที่เป็น ${shootDate} แล้ว`);
  };

  const startNewSession = (params: {
    title: string;
    shootDate: string;
    inspectionType: InspectionType;
    phase: SessionPhase;
    linkedCheckoutId?: string;
    includedEquipmentIds?: string[];
    includedUnitIds?: Record<string, string[]>;
  }) => {
    if (!canInspect(currentUser.role)) {
      showToast('สิทธิ์ Viewer ไม่สามารถสร้างรอบตรวจเช็คได้');
      return;
    }
    const next = createSessionFromEquipment({
      ...params,
      createdBy: currentUser.name,
      equipment: state.equipment,
      prefillBaselineDamage: params.inspectionType === 'annual',
    });
    setState((prev) => ({
      ...prev,
      sessions: [next, ...prev.sessions],
      activeSessionId: next.id,
    }));
    if (cloudUserId) void pushSessionToCloud(next, cloudUserId);
    const notifSettings = loadNotificationSettings();
    if (notifSettings.notifyOnRoundStart) {
      void dispatchRealNotification({
        title:
          params.inspectionType === 'annual'
            ? '📋 เปิดรอบตรวจประจำปีแล้ว'
            : '🚚 เปิดรอบเบิกของออกงานแล้ว',
        body: `${next.title} โดย ${currentUser.name.split(' ')[0]}`,
        url: '/',
        tag: `round-${next.id}`,
      });
    }
    showToast(
      params.inspectionType === 'annual'
        ? 'เริ่มรอบตรวจประจำปี (ตรวจใหญ่) แล้ว'
        : 'เริ่มรอบเบิกของออกงานแล้ว'
    );
  };

  const startCheckinFromSession = (
    checkoutSessionId: string,
    shootDate?: string
  ) => {
    if (!canInspect(currentUser.role)) {
      showToast('สิทธิ์ Viewer ไม่สามารถสร้างรอบตรวจรับคืนได้');
      return;
    }
    const source = state.sessions.find((s) => s.id === checkoutSessionId);
    if (!source) return;
    const chosenDate = shootDate || new Date().toISOString().slice(0, 10);
    const next = createSessionFromEquipment({
      title: `ตรวจรับคืน: ${source.title}`,
      shootDate: chosenDate,
      inspectionType: 'event',
      phase: 'checkin',
      linkedCheckoutId: source.id,
      includedEquipmentIds: source.includedEquipmentIds,
      includedUnitIds: source.includedUnitIds,
      createdBy: currentUser.name,
      equipment: state.equipment,
      prefillBaselineDamage: false,
    });
    setState((prev) => ({
      ...prev,
      sessions: [next, ...prev.sessions],
      activeSessionId: next.id,
    }));
    if (cloudUserId) void pushSessionToCloud(next, cloudUserId);
    showToast('เริ่มรอบตรวจรับคืน (Check-In) แล้ว');
  };

  const cancelSession = (sessionId: string) => {
    if (!canInspect(currentUser.role)) {
      showToast('สิทธิ์ Viewer ไม่สามารถยกเลิกรอบได้');
      return;
    }
    setState((prev) => {
      const target = prev.sessions.find((s) => s.id === sessionId);
      if (!target || target.status !== 'in_progress') return prev;
      const remaining = prev.sessions.filter((s) => s.id !== sessionId);
      const nextActiveId =
        prev.activeSessionId === sessionId
          ? remaining[0]?.id ?? ''
          : prev.activeSessionId;
      return {
        ...prev,
        sessions: remaining,
        activeSessionId: nextActiveId,
      };
    });
    if (cloudUserId) void deleteSessionFromCloud(sessionId);
    showToast('ยกเลิกรอบตรวจเช็คแล้ว');
  };

  const updateEntry = (
    equipmentId: string,
    patch: Partial<InspectionEntry>
  ) => {
    if (!canInspect(currentUser.role)) {
      showToast('โหมดดูอย่างเดียว (Viewer) ไม่สามารถแก้ไขได้');
      return;
    }
    const hadSignOffs = activeSession.signOffs.length > 0;
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) => {
        if (s.id !== prev.activeSessionId) return s;
        const existing = s.entries[equipmentId] ?? {
          equipmentId,
          status: 'pending' as const,
          foundQty: 0,
          damagedQty: 0,
        };
        const updatedEntry: InspectionEntry = {
          ...existing,
          ...patch,
          checkedBy: currentUser.name,
          checkedAt: new Date().toISOString(),
        };
        if (cloudUserId) {
          void pushEntryToCloud(s.id, updatedEntry, cloudUserId);
        }
        return {
          ...s,
          // Tamper-evident: modifying items after someone signed invalidates prior sign-offs
          signOffs: s.signOffs.length > 0 ? [] : s.signOffs,
          entries: {
            ...s.entries,
            [equipmentId]: updatedEntry,
          },
        };
      }),
    }));
    if (hadSignOffs) {
      showToast('มีการแก้ไขรายการหลังลงนาม — กรุณากดยืนยันหลักฐานใหม่');
    }
  };

  const quickToggleOk = (equipmentId: string) => {
    if (!canInspect(currentUser.role)) {
      showToast('สิทธิ์ Viewer ไม่สามารถติ๊กตรวจเช็คได้');
      return;
    }
    const item = state.equipment.find((e) => e.id === equipmentId);
    if (!item) return;
    const current = activeSession.entries[equipmentId];
    const isCurrentlyOk = current?.status === 'ok';

    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(12);
      } catch {
        // ignore
      }
    }

    const linkedCheckout = activeSession.linkedCheckoutId
      ? state.sessions.find((s) => s.id === activeSession.linkedCheckoutId)
      : undefined;
    const targetQty = getTargetQtyForSession(item, activeSession, linkedCheckout);

    updateEntry(equipmentId, {
      status: isCurrentlyOk ? 'pending' : 'ok',
      foundQty: targetQty,
      damagedQty: isCurrentlyOk
        ? activeSession.inspectionType === 'annual'
          ? item.defaultDamagedQty
          : 0
        : 0,
    });
  };

  const markCategoryOk = (equipmentIds: string[]) => {
    if (!canInspect(currentUser.role)) {
      showToast('สิทธิ์ Viewer ไม่สามารถติ๊กตรวจเช็คได้');
      return;
    }
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) => {
        if (s.id !== prev.activeSessionId) return s;
        const linkedCheckout = s.linkedCheckoutId
          ? prev.sessions.find((x) => x.id === s.linkedCheckoutId)
          : undefined;
        const nextEntries = { ...s.entries };
        for (const id of equipmentIds) {
          const item = prev.equipment.find((e) => e.id === id);
          if (!item) continue;
          const existing = nextEntries[id];
          // Don't overwrite items explicitly flagged as damaged
          if (existing?.status === 'damaged') continue;
          const targetQty = getTargetQtyForSession(item, s, linkedCheckout);
          const entryObj: InspectionEntry = {
            ...(existing ?? { equipmentId: id }),
            equipmentId: id,
            status: 'ok',
            foundQty: targetQty,
            damagedQty: 0,
            checkedBy: currentUser.name,
            checkedAt: now,
          };
          nextEntries[id] = entryObj;
          if (cloudUserId) void pushEntryToCloud(s.id, entryObj, cloudUserId);
        }
        return { ...s, entries: nextEntries };
      }),
    }));
    showToast(`ติ๊กครบทั้งหมวด (${equipmentIds.length} รายการ) แล้ว`);
  };

  const markByQrCode = (qrCode: string): EquipmentItem | null => {
    const normalized = qrCode.trim().toUpperCase();
    const item = state.equipment.find(
      (e) =>
        e.active &&
        (e.qrCode.toUpperCase() === normalized ||
          e.id.toUpperCase() === normalized)
    );
    if (!item) return null;

    if (canInspect(currentUser.role)) {
      const linkedCheckout = activeSession.linkedCheckoutId
        ? state.sessions.find((s) => s.id === activeSession.linkedCheckoutId)
        : undefined;
      const targetQty = getTargetQtyForSession(item, activeSession, linkedCheckout);
      updateEntry(item.id, {
        status: 'ok',
        foundQty: targetQty,
        damagedQty: 0,
      });
    }
    return item;
  };

  const addExtraOrder = (item: {
    name: string;
    qty: number;
    urgency?: OrderUrgency;
    estimatedPrice?: number;
    purchaseUrl?: string;
    linkedEquipmentId?: string;
    note?: string;
  }) => {
    if (!canInspect(currentUser.role)) {
      showToast('สิทธิ์ Viewer ไม่สามารถเพิ่มรายการได้');
      return;
    }
    const newOrder: ExtraOrderItem = {
      id: `ord-${Date.now()}`,
      name: item.name.trim(),
      qty: Math.max(1, item.qty),
      urgency: item.urgency ?? 'normal',
      status: 'pending',
      estimatedPrice:
        item.estimatedPrice && item.estimatedPrice > 0
          ? item.estimatedPrice
          : undefined,
      purchaseUrl: item.purchaseUrl?.trim() || undefined,
      linkedEquipmentId: item.linkedEquipmentId || undefined,
      note: item.note?.trim() || undefined,
      addedBy: currentUser.name,
      addedAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) => {
        if (s.id !== prev.activeSessionId) return s;
        if (cloudUserId) void pushExtraOrderToCloud(s.id, newOrder, cloudUserId);
        return { ...s, extraOrders: [...s.extraOrders, newOrder] };
      }),
    }));
    showToast(`เพิ่มใบขอซื้อ "${newOrder.name}" แล้ว`);
  };

  const updateExtraOrderStatus = (orderId: string, status: OrderStatus) => {
    if (!canInspect(currentUser.role)) return;
    setState((prev) => {
      const targetSession = prev.sessions.find(
        (s) => s.id === prev.activeSessionId
      );
      const order = targetSession?.extraOrders.find((o) => o.id === orderId);
      let nextEquipment = prev.equipment;

      // When marked received and linked to damaged/missing gear, restore ready stock!
      if (status === 'received' && order?.linkedEquipmentId) {
        nextEquipment = prev.equipment.map((eq) => {
          if (eq.id !== order.linkedEquipmentId) return eq;
          const nextDamaged = Math.max(0, eq.defaultDamagedQty - order.qty);
          const nextMissing = Math.max(0, (eq.missingQty ?? 0) - order.qty);
          const updated = {
            ...eq,
            defaultDamagedQty: nextDamaged,
            missingQty: nextMissing,
          };
          if (cloudUserId) void pushEquipmentToCloud(updated);
          return updated;
        });
      }

      return {
        ...prev,
        equipment: nextEquipment,
        sessions: prev.sessions.map((s) =>
          s.id === prev.activeSessionId
            ? {
                ...s,
                extraOrders: s.extraOrders.map((o) =>
                  o.id === orderId ? { ...o, status } : o
                ),
              }
            : s
        ),
      };
    });

    const label =
      status === 'pending'
        ? 'รออนุมัติ'
        : status === 'ordered'
        ? 'สั่งซื้อแล้ว'
        : 'รับของเข้าคลังแล้ว ✓';
    showToast(`อัปเดตสถานะจัดซื้อเป็น "${label}"`);
  };

  const removeExtraOrder = (orderId: string) => {
    if (!canInspect(currentUser.role)) return;
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) =>
        s.id === prev.activeSessionId
          ? { ...s, extraOrders: s.extraOrders.filter((o) => o.id !== orderId) }
          : s
      ),
    }));
    if (cloudUserId) void deleteExtraOrderFromCloud(orderId);
  };

  const addSessionDispute = (params: {
    sessionId: string;
    userId: string;
    message: string;
    equipmentId?: string;
  }) => {
    const author = state.users.find((u) => u.id === params.userId);
    if (!author || !params.message.trim()) return;
    const dispute: SessionDispute = {
      id: `disp-${Date.now()}`,
      userId: author.id,
      userName: author.name,
      equipmentId: params.equipmentId || undefined,
      message: params.message.trim(),
      createdAt: new Date().toISOString(),
      resolved: false,
    };
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) =>
        s.id === params.sessionId
          ? { ...s, disputes: [dispute, ...(s.disputes ?? [])] }
          : s
      ),
    }));
    const notifSettings = loadNotificationSettings();
    if (notifSettings.notifyOnDispute) {
      void dispatchRealNotification({
        title: `⚠️ มีคำทักท้วงจาก ${author.name.split(' ')[0]}`,
        body: dispute.message,
        url: '/',
        priority: 'high',
        tag: `dispute-${dispute.id}`,
      });
    }
    showToast(`ส่งคำทักท้วงจาก ${author.name.split(' ')[0]} แล้ว`);
  };

  const resolveSessionDispute = (sessionId: string, disputeId: string) => {
    if (!canInspect(currentUser.role)) return;
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) =>
        s.id === sessionId
          ? {
              ...s,
              disputes: (s.disputes ?? []).map((d) =>
                d.id === disputeId ? { ...d, resolved: true } : d
              ),
            }
          : s
      ),
    }));
    showToast('ปิดรายการทักท้วงแล้ว ✓');
  };

  const signOffSessionByUser = async (sessionId: string, userId: string) => {
    const signer = state.users.find((u) => u.id === userId);
    if (!signer || !canInspect(signer.role)) {
      showToast('บัญชีนี้ไม่มีสิทธิ์ลงชื่อรับรอง');
      return;
    }
    const targetSession = state.sessions.find((s) => s.id === sessionId);
    if (!targetSession) return;
    if (targetSession.signOffs.some((so) => so.userId === signer.id)) {
      showToast(`${signer.name.split(' ')[0]} ยืนยันหลักฐานในรอบนี้แล้ว`);
      return;
    }

    const stats = computeSessionStats(state.equipment, targetSession);
    const entriesDigest = serializeEntriesDigest(targetSession.entries);
    const proof = await createSignOffProof({
      sessionId: targetSession.id,
      userId: signer.id,
      checkedCount: stats.checkedCount,
      entriesDigest,
    });

    const newSignOff = {
      userId: signer.id,
      userName: signer.name,
      userEmail: signer.email,
      userRole: signer.role,
      signedAt: proof.signedAt,
      ipAddress: proof.ipAddress,
      deviceInfo: proof.deviceInfo,
      verificationHash: proof.verificationHash,
    };

    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) => {
        if (s.id !== targetSession.id) return s;
        if (s.signOffs.some((so) => so.userId === signer.id)) return s;
        return {
          ...s,
          signOffs: [...s.signOffs, newSignOff],
        };
      }),
    }));

    if (cloudUserId) {
      void pushSignOffToCloud(targetSession.id, newSignOff);
    }
    const notifSettings = loadNotificationSettings();
    if (notifSettings.notifyOnComplete) {
      void dispatchRealNotification({
        title: `🛡️ ${signer.name.split(' ')[0]} ยืนยันหลักฐานแล้ว`,
        body: `${targetSession.title} · IP ${proof.ipAddress}`,
        url: `/?sign=${encodeURIComponent(targetSession.id)}`,
        tag: `signoff-${targetSession.id}`,
      });
    }
    showToast(`${signer.name.split(' ')[0]} ยืนยันหลักฐานแล้ว (IP: ${proof.ipAddress})`);
  };

  const signOffActiveSession = async () => {
    await signOffSessionByUser(activeSession.id, currentUser.id);
  };

  const completeActiveSession = () => {
    if (!canInspect(currentUser.role)) return;
    setState((prev) => {
      const target = prev.sessions.find((s) => s.id === prev.activeSessionId);
      if (!target) return prev;

      const linkedCheckout = target.linkedCheckoutId
        ? prev.sessions.find((s) => s.id === target.linkedCheckoutId)
        : undefined;

      // Layer 3: Auto-sync master stock when closing Annual Audit or Event Check-In
      const shouldSyncMaster =
        target.inspectionType === 'annual' || target.phase === 'checkin';

      const nextEquipment = shouldSyncMaster
        ? prev.equipment.map((item) => {
            const entry = target.entries[item.id];
            if (!entry || entry.status === 'pending') return item;

            if (target.inspectionType === 'annual') {
              const missing = Math.max(0, item.expectedQty - entry.foundQty);
              return {
                ...item,
                defaultDamagedQty: entry.damagedQty,
                missingQty: missing,
                defaultNote: entry.note ?? (entry.damagedQty === 0 ? undefined : item.defaultNote),
              };
            }

            // Event Check-In: add any new damage / missing delta to master stock
            const outEntry = linkedCheckout?.entries[item.id];
            const outFound = outEntry ? outEntry.foundQty : Math.max(0, item.expectedQty - item.defaultDamagedQty);
            const outDamaged = outEntry ? outEntry.damagedQty : 0;
            const missingDelta = Math.max(0, outFound - entry.foundQty);
            const newDamageDelta = Math.max(0, entry.damagedQty - outDamaged);

            return {
              ...item,
              defaultDamagedQty: Math.min(
                item.expectedQty,
                item.defaultDamagedQty + newDamageDelta
              ),
              missingQty: Math.min(
                item.expectedQty,
                (item.missingQty ?? 0) + missingDelta
              ),
              defaultNote:
                newDamageDelta > 0 || missingDelta > 0
                  ? entry.note ?? `อัปเดตจากรอบ ${target.title}`
                  : item.defaultNote,
            };
          })
        : prev.equipment;

      const completedSession: InspectionSession = {
        ...target,
        status: 'completed',
        completedAt: new Date().toISOString(),
      };
      if (cloudUserId) {
        void pushSessionToCloud(completedSession, cloudUserId);
        if (shouldSyncMaster) {
          for (const eq of nextEquipment) {
            void pushEquipmentToCloud(eq);
          }
        }
      }

      return {
        ...prev,
        equipment: nextEquipment,
        sessions: prev.sessions.map((s) =>
          s.id === prev.activeSessionId ? completedSession : s
        ),
      };
    });
    const notifSettings = loadNotificationSettings();
    if (notifSettings.notifyOnComplete) {
      void dispatchRealNotification({
        title: '✅ ปิดรอบตรวจเช็คเรียบร้อย',
        body: `${activeSession.title} · อัปเดตยอดคลังอัตโนมัติแล้ว`,
        url: '/',
        tag: `complete-${activeSession.id}`,
      });
    }
    showToast('ปิดรอบและอัปเดตยอดคลังอัตโนมัติแล้ว');
  };

  const markItemRepaired = (id: string) => {
    if (!canEditEquipment(currentUser.role)) {
      showToast('เฉพาะ Admin เท่านั้นที่อัปเดตสถานะซ่อมได้');
      return;
    }
    setState((prev) => ({
      ...prev,
      equipment: prev.equipment.map((e) => {
        if (e.id !== id) return e;
        const nextDamaged = Math.max(0, e.defaultDamagedQty - 1);
        const updated = {
          ...e,
          defaultDamagedQty: nextDamaged,
          defaultNote: nextDamaged === 0 ? undefined : e.defaultNote,
        };
        if (cloudUserId) void pushEquipmentToCloud(updated);
        return updated;
      }),
    }));
    showToast('อัปเดตซ่อมเสร็จแล้ว — บวกกลับเข้ายอดพร้อมใช้');
  };

  const markItemFound = (id: string) => {
    if (!canEditEquipment(currentUser.role)) {
      showToast('เฉพาะ Admin เท่านั้นที่อัปเดตสถานะของหายได้');
      return;
    }
    setState((prev) => ({
      ...prev,
      equipment: prev.equipment.map((e) => {
        if (e.id !== id) return e;
        const updated = { ...e, missingQty: 0 };
        if (cloudUserId) void pushEquipmentToCloud(updated);
        return updated;
      }),
    }));
    showToast('บันทึกว่าพบของแล้ว — บวกกลับเข้ายอดพร้อมใช้');
  };

  const addEquipment = (
    item: Omit<EquipmentItem, 'id' | 'itemNo' | 'qrCode' | 'active'>
  ) => {
    if (!canEditEquipment(currentUser.role)) {
      showToast('เฉพาะ Admin เท่านั้นที่เพิ่มอุปกรณ์ได้');
      return;
    }
    const maxNo = state.equipment.reduce((m, e) => Math.max(m, e.itemNo), 0);
    const nextNo = maxNo + 1;
    const newItem: EquipmentItem = {
      ...item,
      id: `eq-${String(nextNo).padStart(2, '0')}-${Date.now().toString(36).slice(-3)}`,
      itemNo: nextNo,
      qrCode: `GC-${String(nextNo).padStart(3, '0')}`,
      active: true,
    };
    setState((prev) => ({
      ...prev,
      equipment: [...prev.equipment, newItem],
      sessions: prev.sessions.map((s) =>
        s.id === prev.activeSessionId && s.status === 'in_progress'
          ? {
              ...s,
              entries: {
                ...s.entries,
                [newItem.id]: {
                  equipmentId: newItem.id,
                  status: 'pending',
                  foundQty: newItem.expectedQty,
                  damagedQty: newItem.defaultDamagedQty,
                  note: newItem.defaultNote,
                },
              },
            }
          : s
      ),
    }));
    if (cloudUserId) void pushEquipmentToCloud(newItem);
    showToast(`เพิ่มอุปกรณ์ #${nextNo} ${newItem.name} แล้ว`);
  };

  const updateEquipment = (id: string, patch: Partial<EquipmentItem>) => {
    if (!canEditEquipment(currentUser.role)) {
      showToast('เฉพาะ Admin เท่านั้นที่แก้ไขอุปกรณ์ได้');
      return;
    }
    setState((prev) => ({
      ...prev,
      equipment: prev.equipment.map((e) => {
        if (e.id !== id) return e;
        const updated = { ...e, ...patch };
        if (cloudUserId) void pushEquipmentToCloud(updated);
        return updated;
      }),
    }));
    showToast('บันทึกการแก้ไขอุปกรณ์แล้ว');
  };

  const deleteEquipment = (id: string) => {
    if (!canEditEquipment(currentUser.role)) {
      showToast('เฉพาะ Admin เท่านั้นที่ลบอุปกรณ์ได้');
      return;
    }
    setState((prev) => ({
      ...prev,
      equipment: prev.equipment.map((e) => {
        if (e.id !== id) return e;
        const updated = { ...e, active: false };
        if (cloudUserId) void pushEquipmentToCloud(updated);
        return updated;
      }),
    }));
    showToast('ซ่อน/ลบรายการอุปกรณ์แล้ว');
  };

  const inviteUser = (params: { name: string; email: string; role: Role }) => {
    if (!canManageRoles(currentUser.role)) {
      showToast('เฉพาะ Admin เท่านั้นที่เชิญผู้ใช้ได้');
      return;
    }
    const initials = params.name.trim().slice(0, 2);
    const newUser: UserProfile = {
      id: `usr-${Date.now()}`,
      name: params.name.trim(),
      email: params.email.trim().toLowerCase(),
      role: params.role,
      active: true,
      avatarInitials: initials || 'US',
    };
    setState((prev) => ({ ...prev, users: [...prev.users, newUser] }));
    showToast(`เชิญ ${newUser.name} เรียบร้อยแล้ว`);
  };

  const updateUserRole = (userId: string, role: Role) => {
    if (!canManageRoles(currentUser.role)) {
      showToast('เฉพาะ Admin เท่านั้นที่เปลี่ยนสิทธิ์ได้');
      return;
    }
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => {
        if (u.id !== userId) return u;
        if (cloudUserId) void pushUserRoleToCloud(userId, { role });
        return { ...u, role };
      }),
    }));
    showToast('อัปเดตสิทธิ์ผู้ใช้งานแล้ว');
  };

  const toggleUserActive = (userId: string) => {
    if (!canManageRoles(currentUser.role)) return;
    if (userId === currentUser.id) {
      showToast('ไม่สามารถระงับบัญชีของตัวเองได้');
      return;
    }
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === userId ? { ...u, active: !u.active } : u
      ),
    }));
  };

  const resetDemoData = () => {
    const fresh = buildInitialState();
    setState(fresh);
    showToast('รีเซ็ตข้อมูลกลับเป็นค่าเริ่มต้น (50 รายการ) แล้ว');
  };

  return (
    <AppContext.Provider
      value={{
        equipment: state.equipment,
        users: state.users,
        currentUser,
        sessions: state.sessions,
        activeSession,
        theme: state.theme,
        isOnline,
        syncStatus,
        cloudUserEmail,
        lastSavedAt,
        toastMessage,
        syncNow: () => syncFromCloud(cloudUserId),
        showToast,
        toggleTheme,
        switchDemoUser,
        setActiveSession,
        updateSessionDate,
        startNewSession,
        startCheckinFromSession,
        cancelSession,
        updateEntry,
        quickToggleOk,
        markCategoryOk,
        markByQrCode,
        addExtraOrder,
        updateExtraOrderStatus,
        removeExtraOrder,
        addSessionDispute,
        resolveSessionDispute,
        signOffActiveSession,
        signOffSessionByUser,
        completeActiveSession,
        addEquipment,
        updateEquipment,
        deleteEquipment,
        markItemRepaired,
        markItemFound,
        inviteUser,
        updateUserRole,
        toggleUserActive,
        resetDemoData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppStore() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppStore must be used inside AppProvider');
  return ctx;
}
