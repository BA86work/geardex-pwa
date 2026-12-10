-- GearCheck PWA — Supabase PostgreSQL Schema & Row Level Security (RLS)
-- Roles: admin | inspector | viewer

create type public.user_role as enum ('admin', 'inspector', 'viewer');
create type public.inspection_type as enum ('annual', 'event');
create type public.session_phase as enum ('audit', 'checkout', 'checkin');
create type public.inspection_status as enum ('pending', 'ok', 'partial', 'damaged');

-- 1. Profiles (extends auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text not null unique,
  role public.user_role not null default 'viewer',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Helper to get current user role safely
create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
as $$
  select role from public.profiles
  where id = auth.uid() and active = true
  limit 1;
$$;

-- 2. Master Equipment Inventory
create table if not exists public.equipment (
  id text primary key,
  item_no int not null unique,
  qr_code text not null unique,
  name text not null,
  category text not null,
  expected_qty int not null default 1 check (expected_qty >= 0),
  owner_tag text,
  default_damaged_qty int not null default 0 check (default_damaged_qty >= 0),
  missing_qty int not null default 0 check (missing_qty >= 0),
  default_note text,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

-- 3. Inspection Sessions (Check-Out / Check-In rounds)
create table if not exists public.inspection_sessions (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  shoot_date date not null default current_date,
  inspection_type public.inspection_type not null default 'event',
  phase public.session_phase not null default 'checkout',
  status text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  linked_checkout_id uuid references public.inspection_sessions(id),
  included_equipment_ids text[],
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

-- 4. Inspection Entries (Item-level check results + Audit Trail)
create table if not exists public.inspection_entries (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.inspection_sessions(id) on delete cascade,
  equipment_id text not null references public.equipment(id),
  status public.inspection_status not null default 'pending',
  found_qty int not null default 0,
  damaged_qty int not null default 0,
  note text,
  photo_url text,
  checked_by uuid references public.profiles(id),
  checked_at timestamptz not null default now(),
  unique (session_id, equipment_id)
);

-- 5. Extra Orders (รายการอุปกรณ์ที่สั่งเพิ่ม)
create table if not exists public.extra_orders (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.inspection_sessions(id) on delete cascade,
  name text not null,
  qty int not null default 1,
  note text,
  added_by uuid references public.profiles(id),
  added_at timestamptz not null default now()
);

-- 6. Multi-Inspector Digital Sign-Offs (ผู้ตรวจเช็ค + หลักฐาน IP & Hash)
create table if not exists public.inspection_signoffs (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.inspection_sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  signed_at timestamptz not null default now(),
  ip_address text not null default 'unknown',
  device_info text not null default 'unknown',
  verification_hash text not null default '',
  unique (session_id, user_id)
);

-- 7. Session Disputes (ทักท้วงรายการจากเพื่อนร่วมทีม)
create table if not exists public.inspection_disputes (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.inspection_sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  equipment_id text references public.equipment(id),
  message text not null,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

-- ==========================================
-- Enable Row Level Security (RLS)
-- ==========================================
alter table public.profiles enable row level security;
alter table public.equipment enable row level security;
alter table public.inspection_sessions enable row level security;
alter table public.inspection_entries enable row level security;
alter table public.extra_orders enable row level security;
alter table public.inspection_signoffs enable row level security;
alter table public.inspection_disputes enable row level security;

-- Profiles: All active users can read; only Admin can update roles/status
create policy "Active users can read profiles"
  on public.profiles for select
  using (public.current_user_role() is not null);

create policy "Only admins manage profiles"
  on public.profiles for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- Equipment: All roles can read; only Admin can insert/update/delete
create policy "All roles can view equipment"
  on public.equipment for select
  using (public.current_user_role() is not null);

create policy "Only admins manage equipment"
  on public.equipment for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- Inspection Sessions & Entries: All roles read; Admin & Inspector write
create policy "All roles view sessions"
  on public.inspection_sessions for select
  using (public.current_user_role() is not null);

create policy "Admins and inspectors manage sessions"
  on public.inspection_sessions for all
  using (public.current_user_role() in ('admin', 'inspector'))
  with check (public.current_user_role() in ('admin', 'inspector'));

create policy "All roles view entries"
  on public.inspection_entries for select
  using (public.current_user_role() is not null);

create policy "Admins and inspectors manage entries"
  on public.inspection_entries for all
  using (public.current_user_role() in ('admin', 'inspector'))
  with check (public.current_user_role() in ('admin', 'inspector'));

create policy "All roles view extra orders"
  on public.extra_orders for select
  using (public.current_user_role() is not null);

create policy "Admins and inspectors manage extra orders"
  on public.extra_orders for all
  using (public.current_user_role() in ('admin', 'inspector'))
  with check (public.current_user_role() in ('admin', 'inspector'));

create policy "All roles view signoffs"
  on public.inspection_signoffs for select
  using (public.current_user_role() is not null);

create policy "Admins and inspectors sign off"
  on public.inspection_signoffs for insert
  with check (public.current_user_role() in ('admin', 'inspector') and user_id = auth.uid());

create policy "All roles view disputes"
  on public.inspection_disputes for select
  using (public.current_user_role() is not null);

create policy "Admins and inspectors manage disputes"
  on public.inspection_disputes for all
  using (public.current_user_role() in ('admin', 'inspector'))
  with check (public.current_user_role() in ('admin', 'inspector'));

-- ==========================================
-- Auto-create Profile on Google OAuth Login
-- First user becomes 'admin'; subsequent users default to 'inspector'
-- ==========================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  existing_count int;
begin
  select count(*) into existing_count from public.profiles;
  insert into public.profiles (id, name, email, role, active)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    new.email,
    case when existing_count = 0 then 'admin'::public.user_role else 'inspector'::public.user_role end,
    true
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ==========================================
-- Enable Realtime Broadcast for Studio Tables
-- ==========================================
alter publication supabase_realtime add table public.equipment;
alter publication supabase_realtime add table public.inspection_sessions;
alter publication supabase_realtime add table public.inspection_entries;
alter publication supabase_realtime add table public.inspection_signoffs;
alter publication supabase_realtime add table public.profiles;
alter publication supabase_realtime add table public.extra_orders;
alter publication supabase_realtime add table public.inspection_disputes;

-- ==========================================
-- 8. Web Push Subscriptions (Free W3C VAPID Push)
-- ==========================================
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;

create policy "Users manage own push subscriptions"
  on public.push_subscriptions for all
  using (auth.uid() is not null and (user_id is null or user_id = auth.uid()))
  with check (auth.uid() is not null and (user_id is null or user_id = auth.uid()));
