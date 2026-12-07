create table public.electropro_members (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  role text not null default 'member' check (role in ('member', 'admin')),
  active boolean not null default true,
  needs_password boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.electropro_members enable row level security;
revoke all on public.electropro_members from public, anon, authenticated;
grant select on public.electropro_members to authenticated;
grant select, insert, update on public.electropro_members to service_role;

create policy "Members read their own account"
on public.electropro_members for select to authenticated
using ((select auth.uid()) = id);

create schema if not exists electropro_internal;
revoke all on schema electropro_internal from public, anon, authenticated;

create function electropro_internal.electropro_add_invited_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.raw_app_meta_data ->> 'electropro_member' is distinct from 'true' or new.email is null then
    raise exception 'ElectroPro accounts are invitation-only';
  end if;
  insert into public.electropro_members (id, email, role)
  values (new.id, new.email,
    case when new.raw_app_meta_data ->> 'electropro_owner' = 'true' then 'admin' else 'member' end);
  return new;
end;
$$;

revoke all on function electropro_internal.electropro_add_invited_member() from public, anon, authenticated;

create trigger electropro_add_invited_member
after insert on auth.users
for each row execute procedure electropro_internal.electropro_add_invited_member();

create table public.electropro_releases (
  id text primary key,
  source text not null check (octet_length(source) between 1 and 1048576)
);
alter table public.electropro_releases enable row level security;
revoke all on public.electropro_releases from public, anon, authenticated;
grant select on public.electropro_releases to authenticated;

create policy "Only active invited members can fetch ElectroPro"
on public.electropro_releases for select to authenticated
using (
  id = 'current'
  and exists (
    select 1 from public.electropro_members member
    where member.id = (select auth.uid()) and member.active and not member.needs_password
  )
);

create table public.electropro_setup (
  digest text primary key check (digest ~ '^[a-f0-9]{64}$'),
  email text not null,
  expires_at timestamptz not null
);
alter table public.electropro_setup enable row level security;
revoke all on public.electropro_setup from public, anon, authenticated;
grant select, delete on public.electropro_setup to service_role;
