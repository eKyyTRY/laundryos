-- LaundryOS — helper otorisasi untuk RLS.
-- Semua fungsi security definer dengan search_path kosong agar tidak dapat dibajak.

create or replace function private.current_profile_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id
  from public.profiles p
  where p.id = (select auth.uid())
  limit 1;
$$;

create or replace function private.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
  );
$$;

create or replace function private.has_permission(p_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join public.role_permissions rp on rp.role_id = p.role_id
    join public.permissions perm on perm.id = rp.permission_id
    where p.id = (select auth.uid())
      and p.is_active = true
      and perm.code = p_code
  );
$$;

-- Helper hanya untuk role aplikasi yang terautentikasi; anon tidak boleh memanggil.
revoke all on function private.current_profile_id() from public;
revoke all on function private.is_active_user() from public;
revoke all on function private.has_permission(text) from public;
revoke all on function private.set_updated_at() from public;

grant usage on schema private to authenticated, service_role;
grant execute on function private.current_profile_id() to authenticated, service_role;
grant execute on function private.is_active_user() to authenticated, service_role;
grant execute on function private.has_permission(text) to authenticated, service_role;
grant execute on function private.set_updated_at() to authenticated, service_role;
