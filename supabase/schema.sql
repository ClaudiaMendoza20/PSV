-- ============================================================================
-- PSV FormOCR · Esquema de base de datos para Supabase
-- ----------------------------------------------------------------------------
-- Cómo usar:
-- 1. Crea un proyecto en https://supabase.com
-- 2. Ve a "SQL Editor" -> "New query"
-- 3. Pega TODO este archivo y dale "Run"
-- 4. Repite en un futuro solo si agregas nuevas migraciones
-- ============================================================================

-- Extensión necesaria para gen_random_uuid()
create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. PERFILES (rol de cada usuario: admin / user)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  name text not null default 'Usuario',
  role text not null default 'user' check (role in ('admin', 'user')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Cada quien puede ver su propio perfil; los admins ven todos
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  using (
    auth.uid() = id
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id);

-- Crea automáticamente un perfil cuando alguien se registra.
-- El rol llega desde metadata (raw_user_meta_data->>'role'), definido al hacer signUp().
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data->>'role', 'user')
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 2. ESTUDIOS SOCIOECONÓMICOS
-- ----------------------------------------------------------------------------
create table if not exists public.studies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  owner_name text not null default '',
  name text not null,
  document jsonb not null,
  images text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists studies_owner_idx on public.studies (owner_id);

alter table public.studies enable row level security;

-- Un evaluador ve/edita solo lo suyo; el admin ve/edita todo
create policy "studies_select_own_or_admin"
  on public.studies for select
  using (
    owner_id = auth.uid()
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

create policy "studies_insert_own"
  on public.studies for insert
  with check (owner_id = auth.uid());

create policy "studies_update_own_or_admin"
  on public.studies for update
  using (
    owner_id = auth.uid()
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

create policy "studies_delete_own_or_admin"
  on public.studies for delete
  using (
    owner_id = auth.uid()
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

-- Mantiene updated_at al día automáticamente
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists studies_set_updated_at on public.studies;
create trigger studies_set_updated_at
  before update on public.studies
  for each row execute procedure public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. BITÁCORA DE AUDITORÍA
-- ----------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  user_email text not null,
  user_role text not null,
  action text not null,
  file_name text not null default '',
  details text not null default '',
  created_at timestamptz not null default now()
);

alter table public.audit_logs enable row level security;

-- Cualquier usuario autenticado puede insertar SU propia bitácora
create policy "audit_logs_insert_own"
  on public.audit_logs for insert
  with check (user_id = auth.uid());

-- Solo administradores pueden leer la bitácora completa
create policy "audit_logs_select_admin"
  on public.audit_logs for select
  using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

-- ----------------------------------------------------------------------------
-- 4. ALMACENAMIENTO DE IMÁGENES (bucket privado)
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('study-images', 'study-images', false)
on conflict (id) do nothing;

create policy "study_images_owner_rw"
  on storage.objects for all
  using (bucket_id = 'study-images' and owner = auth.uid())
  with check (bucket_id = 'study-images' and owner = auth.uid());

create policy "study_images_admin_read"
  on storage.objects for select
  using (
    bucket_id = 'study-images'
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

-- ============================================================================
-- Fin del esquema. Para crear tu primer administrador:
-- 1. Regístrate normalmente desde la app (queda como "user").
-- 2. En el SQL Editor corre:
--    update public.profiles set role = 'admin' where email = 'tu-correo@dominio.com';
-- ============================================================================
