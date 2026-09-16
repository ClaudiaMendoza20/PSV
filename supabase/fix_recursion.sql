-- ============================================================================
-- FIX: recursión infinita en las políticas de RLS de "profiles"
-- Causa: las políticas de profiles/studies/audit_logs preguntaban "¿es admin?"
-- haciendo un SELECT a la propia tabla profiles, y esa tabla vuelve a evaluar
-- su propia política -> bucle infinito -> Postgres responde error 500.
-- Solución: una función SECURITY DEFINER que revisa el rol SIN pasar por RLS.
-- ============================================================================

create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  );
$$;

-- profiles
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin());

-- studies
drop policy if exists "studies_select_own_or_admin" on public.studies;
create policy "studies_select_own_or_admin"
  on public.studies for select
  using (owner_id = auth.uid() or public.is_admin());

drop policy if exists "studies_update_own_or_admin" on public.studies;
create policy "studies_update_own_or_admin"
  on public.studies for update
  using (owner_id = auth.uid() or public.is_admin());

drop policy if exists "studies_delete_own_or_admin" on public.studies;
create policy "studies_delete_own_or_admin"
  on public.studies for delete
  using (owner_id = auth.uid() or public.is_admin());

-- audit_logs
drop policy if exists "audit_logs_select_admin" on public.audit_logs;
create policy "audit_logs_select_admin"
  on public.audit_logs for select
  using (public.is_admin());
