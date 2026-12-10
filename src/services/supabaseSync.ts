import { RealtimeChannel } from '@supabase/supabase-js';
import {
  EquipmentItem,
  ExtraOrderItem,
  InspectionEntry,
  InspectionSession,
  InspectorSignOff,
  Role,
  UserProfile,
} from '../types/inventory';
import { supabase } from './supabaseClient';

export interface CloudSnapshot {
  users: UserProfile[];
  equipment: EquipmentItem[];
  sessions: InspectionSession[];
}

function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
  }
  return name.trim().slice(0, 2).toUpperCase() || 'US';
}

export async function fetchCloudSnapshot(): Promise<CloudSnapshot | null> {
  if (!supabase) return null;

  const [profRes, eqRes, sessRes, entryRes, extraRes, signRes] =
    await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: true }),
      supabase.from('equipment').select('*').order('item_no', { ascending: true }),
      supabase
        .from('inspection_sessions')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase.from('inspection_entries').select('*'),
      supabase.from('extra_orders').select('*'),
      supabase
        .from('inspection_signoffs')
        .select('*')
        .order('signed_at', { ascending: true }),
    ]);

  if (profRes.error || eqRes.error || sessRes.error) {
    console.warn('Supabase snapshot fetch error:', profRes.error || eqRes.error || sessRes.error);
    return null;
  }

  const users: UserProfile[] = (profRes.data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    email: p.email,
    role: p.role as Role,
    active: p.active,
    avatarInitials: makeInitials(p.name),
  }));

  const userNameById = new Map(users.map((u) => [u.id, u.name]));
  const userById = new Map(users.map((u) => [u.id, u]));

  const equipment: EquipmentItem[] = (eqRes.data ?? []).map((e) => ({
    id: e.id,
    itemNo: e.item_no,
    qrCode: e.qr_code,
    name: e.name,
    category: e.category,
    expectedQty: e.expected_qty,
    ownerTag: e.owner_tag ?? undefined,
    defaultDamagedQty: e.default_damaged_qty,
    missingQty: e.missing_qty ?? 0,
    defaultNote: e.default_note ?? undefined,
    active: e.active,
  }));

  const entriesBySession = new Map<string, Record<string, InspectionEntry>>();
  for (const row of entryRes.data ?? []) {
    const map = entriesBySession.get(row.session_id) ?? {};
    map[row.equipment_id] = {
      equipmentId: row.equipment_id,
      status: row.status,
      foundQty: row.found_qty,
      damagedQty: row.damaged_qty,
      note: row.note ?? undefined,
      photoDataUrl: row.photo_url ?? undefined,
      checkedBy: row.checked_by ? userNameById.get(row.checked_by) : undefined,
      checkedAt: row.checked_at,
    };
    entriesBySession.set(row.session_id, map);
  }

  const extrasBySession = new Map<string, ExtraOrderItem[]>();
  for (const row of extraRes.data ?? []) {
    const list = extrasBySession.get(row.session_id) ?? [];
    list.push({
      id: row.id,
      name: row.name,
      qty: row.qty,
      note: row.note ?? undefined,
      addedBy: (row.added_by && userNameById.get(row.added_by)) || 'ทีมงาน',
      addedAt: row.added_at,
    });
    extrasBySession.set(row.session_id, list);
  }

  const signoffsBySession = new Map<string, InspectorSignOff[]>();
  for (const row of signRes.data ?? []) {
    const u = userById.get(row.user_id);
    const list = signoffsBySession.get(row.session_id) ?? [];
    list.push({
      userId: row.user_id,
      userName: u?.name ?? 'ทีมงาน',
      userEmail: u?.email ?? '',
      userRole: u?.role ?? 'inspector',
      signedAt: row.signed_at,
      ipAddress: row.ip_address ?? 'unknown',
      deviceInfo: row.device_info ?? 'Mobile • Browser',
      verificationHash: row.verification_hash ?? '',
    });
    signoffsBySession.set(row.session_id, list);
  }

  const sessions: InspectionSession[] = (sessRes.data ?? []).map((s) => ({
    id: s.id,
    title: s.title,
    shootDate: s.shoot_date,
    inspectionType: s.inspection_type,
    phase: s.phase,
    status: s.status,
    linkedCheckoutId: s.linked_checkout_id ?? undefined,
    includedEquipmentIds: s.included_equipment_ids ?? undefined,
    entries: entriesBySession.get(s.id) ?? {},
    extraOrders: extrasBySession.get(s.id) ?? [],
    signOffs: signoffsBySession.get(s.id) ?? [],
    createdBy: (s.created_by && userNameById.get(s.created_by)) || 'Admin',
    createdAt: s.created_at,
    completedAt: s.completed_at ?? undefined,
  }));

  return { users, equipment, sessions };
}

export async function seedCloudEquipmentIfEmpty(items: EquipmentItem[]) {
  if (!supabase) return;
  const { count } = await supabase
    .from('equipment')
    .select('id', { count: 'exact', head: true });
  if ((count ?? 0) > 0) return;

  const rows = items.map((e) => ({
    id: e.id,
    item_no: e.itemNo,
    qr_code: e.qrCode,
    name: e.name,
    category: e.category,
    expected_qty: e.expectedQty,
    owner_tag: e.ownerTag ?? null,
    default_damaged_qty: e.defaultDamagedQty,
    missing_qty: e.missingQty ?? 0,
    default_note: e.defaultNote ?? null,
    active: e.active,
  }));
  await supabase.from('equipment').upsert(rows);
}

export async function pushEquipmentToCloud(item: EquipmentItem) {
  if (!supabase) return;
  await supabase.from('equipment').upsert({
    id: item.id,
    item_no: item.itemNo,
    qr_code: item.qrCode,
    name: item.name,
    category: item.category,
    expected_qty: item.expectedQty,
    owner_tag: item.ownerTag ?? null,
    default_damaged_qty: item.defaultDamagedQty,
    missing_qty: item.missingQty ?? 0,
    default_note: item.defaultNote ?? null,
    active: item.active,
    updated_at: new Date().toISOString(),
  });
}

export async function pushSessionToCloud(
  session: InspectionSession,
  createdByUuid?: string
) {
  if (!supabase) return;
  await supabase.from('inspection_sessions').upsert({
    id: session.id,
    title: session.title,
    shoot_date: session.shootDate,
    inspection_type: session.inspectionType,
    phase: session.phase,
    status: session.status,
    linked_checkout_id: session.linkedCheckoutId ?? null,
    included_equipment_ids: session.includedEquipmentIds ?? null,
    created_by: createdByUuid ?? null,
    created_at: session.createdAt,
    completed_at: session.completedAt ?? null,
  });
}

export async function deleteSessionFromCloud(sessionId: string) {
  if (!supabase) return;
  await supabase.from('inspection_sessions').delete().eq('id', sessionId);
}

export async function pushEntryToCloud(
  sessionId: string,
  entry: InspectionEntry,
  checkedByUuid?: string
) {
  if (!supabase) return;
  await supabase.from('inspection_entries').upsert(
    {
      session_id: sessionId,
      equipment_id: entry.equipmentId,
      status: entry.status,
      found_qty: entry.foundQty,
      damaged_qty: entry.damagedQty,
      note: entry.note ?? null,
      photo_url: entry.photoDataUrl ?? null,
      checked_by: checkedByUuid ?? null,
      checked_at: entry.checkedAt ?? new Date().toISOString(),
    },
    { onConflict: 'session_id,equipment_id' }
  );
}

export async function pushExtraOrderToCloud(
  sessionId: string,
  order: ExtraOrderItem,
  addedByUuid?: string
) {
  if (!supabase) return;
  await supabase.from('extra_orders').upsert({
    id: order.id,
    session_id: sessionId,
    name: order.name,
    qty: order.qty,
    note: order.note ?? null,
    added_by: addedByUuid ?? null,
    added_at: order.addedAt,
  });
}

export async function deleteExtraOrderFromCloud(orderId: string) {
  if (!supabase) return;
  await supabase.from('extra_orders').delete().eq('id', orderId);
}

export async function pushSignOffToCloud(
  sessionId: string,
  signOff: InspectorSignOff
) {
  if (!supabase) return;
  await supabase.from('inspection_signoffs').upsert(
    {
      session_id: sessionId,
      user_id: signOff.userId,
      signed_at: signOff.signedAt,
      ip_address: signOff.ipAddress,
      device_info: signOff.deviceInfo,
      verification_hash: signOff.verificationHash,
    },
    { onConflict: 'session_id,user_id' }
  );
}

export async function pushUserRoleToCloud(
  userId: string,
  patch: Partial<Pick<UserProfile, 'role' | 'active'>>
) {
  if (!supabase) return;
  await supabase.from('profiles').update(patch).eq('id', userId);
}

export function subscribeToStudioRealtime(
  onUpdate: () => void
): RealtimeChannel | null {
  if (!supabase) return null;

  let timer: ReturnType<typeof setTimeout> | null = null;
  const trigger = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(onUpdate, 250);
  };

  return supabase
    .channel('gearcheck-studio-realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'equipment' },
      trigger
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'inspection_sessions' },
      trigger
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'inspection_entries' },
      trigger
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'inspection_signoffs' },
      trigger
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'profiles' },
      trigger
    )
    .subscribe();
}
