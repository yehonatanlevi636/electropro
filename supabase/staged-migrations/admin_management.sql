-- Additive migration: no deletions, no role changes, no calculation/quotation tables.
alter table public.electropro_members
  add column if not exists first_name text not null default '' check (char_length(first_name)<=80),
  add column if not exists last_name text not null default '' check (char_length(last_name)<=80),
  add column if not exists last_activity_at timestamptz,
  add column if not exists last_synced_at timestamptz;

-- Preserve the original invitation-only check and owner-role assignment.
create or replace function electropro_internal.electropro_add_invited_member()
returns trigger language plpgsql security definer set search_path to '' as $function$
declare
  account_email text;
  account_metadata jsonb;
begin
  select users.email,users.raw_app_meta_data into account_email,account_metadata
  from auth.users where users.id=new.id;
  if account_metadata ->> 'electropro_member' is distinct from 'true' or account_email is null then
    raise exception 'ElectroPro accounts are invitation-only';
  end if;
  insert into public.electropro_members(id,email,role,first_name,last_name)
  values(new.id,account_email,
    case when account_metadata ->> 'electropro_owner'='true' then 'admin' else 'member' end,
    coalesce(account_metadata ->> 'electropro_first_name',''),
    coalesce(account_metadata ->> 'electropro_last_name',''));
  return new;
end;
$function$;

-- Keep account email and server-managed names consistent in the same Auth transaction.
-- Never change id, role, active or needs_password here.
create or replace function electropro_internal.electropro_sync_member_identity()
returns trigger language plpgsql security definer set search_path to '' as $function$
begin
  update public.electropro_members set
    email=coalesce(new.email,email),
    first_name=case when new.raw_app_meta_data ? 'electropro_first_name' then coalesce(new.raw_app_meta_data ->> 'electropro_first_name','') else first_name end,
    last_name=case when new.raw_app_meta_data ? 'electropro_last_name' then coalesce(new.raw_app_meta_data ->> 'electropro_last_name','') else last_name end
  where id=new.id;
  return new;
end;
$function$;
revoke execute on function electropro_internal.electropro_sync_member_identity() from public,anon,authenticated;
create trigger electropro_sync_member_identity
after update of email,raw_app_meta_data on auth.users
for each row when (old.email is distinct from new.email or old.raw_app_meta_data is distinct from new.raw_app_meta_data)
execute function electropro_internal.electropro_sync_member_identity();

-- Existing RLS remains unchanged; ordinary clients cannot write member rows.
