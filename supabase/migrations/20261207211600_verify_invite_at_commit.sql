create or replace function electropro_internal.electropro_add_invited_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_email text;
  account_metadata jsonb;
begin
  -- GoTrue applies trusted admin app_metadata after INSERT in the same transaction.
  select users.email, users.raw_app_meta_data into account_email, account_metadata
  from auth.users where users.id = new.id;
  if account_metadata ->> 'electropro_member' is distinct from 'true' or account_email is null then
    raise exception 'ElectroPro accounts are invitation-only';
  end if;
  insert into public.electropro_members (id, email, role)
  values (new.id, account_email,
    case when account_metadata ->> 'electropro_owner' = 'true' then 'admin' else 'member' end);
  return new;
end;
$$;

drop trigger electropro_add_invited_member on auth.users;
create constraint trigger electropro_add_invited_member
after insert on auth.users
deferrable initially deferred
for each row execute function electropro_internal.electropro_add_invited_member();
