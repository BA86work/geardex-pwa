import { useState } from 'react';
import {
  UserPlus,
  GoogleLogo,
  CloudCheck,
  DeviceMobile,
  ArrowCounterClockwise,
  Check,
  SignOut,
  ArrowsClockwise,
} from '@phosphor-icons/react';
import { useAppStore } from '../store/useAppStore';
import { Role } from '../types/inventory';
import { canManageRoles, ROLE_META } from '../utils/rbac';
import {
  isSupabaseConfigured,
  signInWithGoogle,
  signOutSupabase,
} from '../services/supabaseClient';
import { BottomSheet } from '../components/ui/BottomSheet';
import { ScrollSection } from '../components/ui/ScrollSection';
import { NotificationSettingsCard } from '../components/settings/NotificationSettingsCard';

export function AccessPage() {
  const {
    users,
    currentUser,
    syncStatus,
    cloudUserEmail,
    syncNow,
    switchDemoUser,
    inviteUser,
    updateUserRole,
    toggleUserActive,
    resetDemoData,
    showToast,
  } = useAppStore();

  const isAdmin = canManageRoles(currentUser.role);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<Role>('inspector');

  const handleGoogleLogin = async () => {
    const { error } = await signInWithGoogle();
    if (error) {
      showToast(error.message);
    }
  };

  const handleInviteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim()) return;
    inviteUser({ name: newName, email: newEmail, role: newRole });
    setNewName('');
    setNewEmail('');
    setNewRole('inspector');
    setInviteOpen(false);
  };

  return (
    <div className="space-y-3.5">
      {/* Connection & Google Auth Card (Compact) */}
      <section className="pogo-card p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                isSupabaseConfigured
                  ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400'
                  : 'bg-[#EEF9F2] text-[#187A82] dark:bg-teal-950/60 dark:text-teal-300'
              }`}
            >
              {isSupabaseConfigured ? (
                <CloudCheck size={17} weight="fill" />
              ) : (
                <DeviceMobile size={17} weight="fill" />
              )}
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-[13px] font-extrabold text-[#1E3A3A] dark:text-zinc-50">
                {cloudUserEmail
                  ? 'ซิงค์ข้ามเครื่อง (Realtime)'
                  : isSupabaseConfigured
                  ? 'เชื่อมต่อ Supabase Cloud แล้ว'
                  : 'โหมด Local Demo (Offline-First)'}
              </h2>
              <p className="truncate text-[11px] text-slate-500 dark:text-zinc-400">
                {cloudUserEmail
                  ? `${cloudUserEmail} · ${
                      syncStatus === 'synced'
                        ? 'ซิงค์แล้ว'
                        : syncStatus === 'syncing'
                        ? 'กำลังซิงค์...'
                        : 'ออฟไลน์'
                    }`
                  : isSupabaseConfigured
                  ? 'Google Login ฟรี + ซิงค์ข้อมูลอัตโนมัติ'
                  : 'ทดสอบสลับสิทธิ์ได้ทันที · ใส่คีย์ .env เพื่อเปิด Cloud'}
              </p>
            </div>
          </div>
        </div>

        {cloudUserEmail ? (
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void syncNow()}
              className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-full bg-[#EEF9F2] text-xs font-bold text-[#187A82] active:scale-[0.98] dark:bg-teal-950/60 dark:text-teal-300"
            >
              <ArrowsClockwise size={14} weight="bold" />
              ซิงค์ทันที
            </button>
            <button
              type="button"
              onClick={() => void signOutSupabase()}
              className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-full bg-pink-50 text-xs font-bold text-[#D93B85] ring-1 ring-pink-200 active:scale-[0.98] dark:bg-pink-950/40 dark:text-pink-300 dark:ring-pink-900"
            >
              <SignOut size={14} weight="bold" />
              ออกจากระบบ
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void handleGoogleLogin()}
            className="pogo-btn-primary mt-2.5 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full text-xs font-extrabold transition-transform active:scale-[0.985]"
          >
            <GoogleLogo size={16} weight="bold" />
            เข้าสู่ระบบด้วย Google (Supabase Free)
          </button>
        )}
      </section>

      {/* Real Free Notifications (PWA Web Push + ntfy.sh) */}
      <NotificationSettingsCard />

      {/* Instant Demo Role Switcher — Compact Pill Bar */}
      <section className="pogo-card p-3.5">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-[11px] font-extrabold tracking-wide text-[#187A82] dark:text-teal-300">
            สลับบัญชีทดสอบสิทธิ์ (1 แตะ)
          </h3>
          <span className="rounded-full bg-[#EEF9F2] px-2 py-0.5 text-[10px] font-bold text-[#187A82] dark:bg-teal-950/60 dark:text-teal-300">
            กำลังใช้: {currentUser.name.split(' ')[0]}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {users
            .filter((u) => u.active)
            .map((user) => {
              const selected = user.id === currentUser.id;
              const meta = ROLE_META[user.role];
              const firstName = user.name.split(' ')[0];
              return (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => switchDemoUser(user.id)}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition-all active:scale-95 ${
                    selected
                      ? 'bg-[#187A82] text-white shadow-xs dark:bg-[#24C49B] dark:text-[#082420]'
                      : 'bg-[#F4FBF7] text-[#1E3A3A] ring-1 ring-emerald-200/80 hover:bg-[#E7F7EE] dark:bg-zinc-900 dark:text-zinc-200 dark:ring-teal-900/60'
                  }`}
                >
                  {selected ? (
                    <Check size={13} weight="bold" />
                  ) : (
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white text-[9px] font-extrabold text-[#187A82] dark:bg-zinc-800 dark:text-teal-300">
                      {user.avatarInitials}
                    </span>
                  )}
                  <span>{firstName}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[9px] font-extrabold ${
                      selected
                        ? 'bg-white/20 text-white dark:bg-black/15 dark:text-[#082420]'
                        : meta.badgeClass
                    }`}
                  >
                    {meta.shortLabel}
                  </span>
                </button>
              );
            })}
        </div>
      </section>

      {/* Admin Role Management — Compact GearDex Cards */}
      <section className="space-y-2">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="text-xs font-extrabold text-[#1E3A3A] dark:text-zinc-200">
            จัดการสิทธิ์สมาชิก ({users.length})
          </h3>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              className="pogo-btn-primary flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-extrabold active:scale-95"
            >
              <UserPlus size={13} weight="bold" />
              เชิญสมาชิก
            </button>
          )}
        </div>

        {!isAdmin ? (
          <div className="pogo-card p-3 text-xs text-slate-600 dark:text-zinc-400">
            เฉพาะสิทธิ์ <strong className="text-[#187A82] dark:text-teal-300">Admin</strong> เท่านั้นที่ปรับเปลี่ยน Role หรือระงับสิทธิ์ผู้ใช้งานได้
          </div>
        ) : (
          <div className="space-y-2">
            {users.map((u) => (
              <div
                key={u.id}
                className={`pogo-card p-3 transition-opacity ${
                  !u.active ? 'opacity-60' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#EEF9F2] text-[10px] font-extrabold text-[#187A82] dark:bg-teal-950/60 dark:text-teal-300">
                      {u.avatarInitials}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-bold text-[#1E3A3A] dark:text-zinc-50">
                        {u.name}
                      </div>
                      <div className="truncate text-[10.5px] text-slate-400">
                        {u.email}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={u.id === currentUser.id}
                    onClick={() => toggleUserActive(u.id)}
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-bold transition-colors disabled:opacity-40 ${
                      u.active
                        ? 'bg-[#EEF9F2] text-[#187A82] ring-1 ring-[#8EE0B9]/80 dark:bg-teal-950/60 dark:text-teal-300'
                        : 'bg-pink-50 text-[#D93B85] ring-1 ring-pink-200 dark:bg-pink-950/40 dark:text-pink-300'
                    }`}
                  >
                    {u.active ? 'เปิดใช้' : 'ระงับ'}
                  </button>
                </div>

                {/* Compact Segmented Role Pills */}
                <div className="mt-2 grid grid-cols-3 gap-1 rounded-full bg-[#EEF9F2] p-0.5 dark:bg-teal-950/50">
                  {(['admin', 'inspector', 'viewer'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => updateUserRole(u.id, r)}
                      className={`min-h-[32px] rounded-full text-[11px] font-bold transition-all active:scale-95 ${
                        u.role === r
                          ? 'bg-[#187A82] text-white shadow-2xs dark:bg-[#24C49B] dark:text-[#082420]'
                          : 'text-slate-600 hover:text-[#187A82] dark:text-zinc-400 dark:hover:text-teal-300'
                      }`}
                    >
                      {ROLE_META[r].shortLabel}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Compact Role Permissions Legend */}
      <section className="pogo-card p-3">
        <h3 className="text-[11px] font-extrabold text-[#187A82] dark:text-teal-300">
          สรุประดับสิทธิ์ (RBAC)
        </h3>
        <div className="mt-2 space-y-1.5 text-[11.5px] text-slate-600 dark:text-zinc-400">
          {(['admin', 'inspector', 'viewer'] as const).map((r) => (
            <div key={r} className="flex items-start gap-2">
              <span
                className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[9.5px] font-bold ${ROLE_META[r].badgeClass}`}
              >
                {ROLE_META[r].shortLabel}
              </span>
              <span className="leading-snug">{ROLE_META[r].description}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Reset Demo Data */}
      <button
        type="button"
        onClick={resetDemoData}
        className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-full bg-white/80 text-xs font-semibold text-slate-500 ring-1 ring-emerald-200/70 transition-colors hover:bg-[#F4FBF7] active:scale-[0.99] dark:bg-zinc-900 dark:text-zinc-400 dark:ring-teal-900/60"
      >
        <ArrowCounterClockwise size={14} weight="bold" />
        รีเซ็ตข้อมูลทดสอบกลับเป็น 50 รายการตั้งต้น
      </button>

      {/* Invite User Sheet */}
      <BottomSheet
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="เชิญสมาชิกเข้าใช้งาน"
        subtitle="กำหนดสิทธิ์เริ่มต้นให้กับอีเมล Google ของทีมงาน"
        size="md"
        scrollable={false}
        footer={
          <button
            type="submit"
            form="invite-user-form"
            className="pogo-btn-primary min-h-[46px] w-full rounded-full text-sm font-extrabold"
          >
            เพิ่มสมาชิก
          </button>
        }
      >
        <form
          id="invite-user-form"
          onSubmit={handleInviteSubmit}
          className="flex min-h-0 flex-1 flex-col"
        >
          <ScrollSection deps={[inviteOpen, newRole]}>
            <div className="space-y-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#187A82] dark:text-teal-300">
                  ชื่อที่แสดง
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="เช่น นนท์ (ช่างไฟ)"
                  className="h-10 w-full rounded-xl border border-emerald-200/80 bg-white px-3 text-sm outline-none focus:border-[#187A82] dark:border-zinc-700 dark:bg-zinc-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#187A82] dark:text-teal-300">
                  อีเมล Google
                </label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="name@gmail.com"
                  className="h-10 w-full rounded-xl border border-emerald-200/80 bg-white px-3 text-sm outline-none focus:border-[#187A82] dark:border-zinc-700 dark:bg-zinc-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#187A82] dark:text-teal-300">
                  สิทธิ์การใช้งาน
                </label>
                <div className="grid grid-cols-3 gap-1.5 rounded-full bg-[#EEF9F2] p-1 dark:bg-teal-950/50">
                  {(['admin', 'inspector', 'viewer'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setNewRole(r)}
                      className={`min-h-[36px] rounded-full text-xs font-bold transition-colors ${
                        newRole === r
                          ? 'bg-[#187A82] text-white shadow-xs dark:bg-[#24C49B] dark:text-[#082420]'
                          : 'text-slate-600 dark:text-zinc-300'
                      }`}
                    >
                      {ROLE_META[r].shortLabel}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </ScrollSection>
        </form>
      </BottomSheet>
    </div>
  );
}
