-- Additive analytics only. No user/project/quotation deletion, no retention job.
create table if not exists public.electropro_usage_monthly (
 user_id uuid not null references public.electropro_members(id) on delete cascade,
 source_id uuid not null,
 month text not null check (month ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$'),
 days integer not null check(days between 1 and 2147483647),
 counts jsonb not null default '{}'::jsonb check(jsonb_typeof(counts)='object'),
 primary key(user_id,source_id,month)
);
create index if not exists electropro_usage_month_idx on public.electropro_usage_monthly(month,user_id);
alter table public.electropro_usage_monthly enable row level security;
revoke all on public.electropro_usage_monthly from public,anon,authenticated;
grant select,insert,update on public.electropro_usage_monthly to service_role;

create table if not exists public.electropro_storage_monthly (
 month text primary key check(month ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$'),
 bytes bigint not null check(bytes>=0),
 measured_at timestamptz not null default now()
);
alter table public.electropro_storage_monthly enable row level security;
revoke all on public.electropro_storage_monthly from public,anon,authenticated;
grant select,insert on public.electropro_storage_monthly to service_role;

-- Only server role may call these invoker functions. Actual user identity comes from validated Auth token.
create or replace function public.electropro_record_usage(p_user uuid,p_source uuid,p_rows jsonb)
returns void language plpgsql security invoker set search_path='' as $$
declare r jsonb; current_month text:=to_char(now() at time zone 'Asia/Jerusalem','YYYY-MM');
begin
 if not exists(select 1 from public.electropro_members where id=p_user and active and not needs_password) then raise exception 'inactive'; end if;
 if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows)>12 then raise exception 'invalid batch'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 for r in select value from jsonb_array_elements(p_rows) loop
   if not exists(select 1 from public.electropro_usage_monthly where user_id=p_user and source_id=p_source and month=r->>'month') and (select count(*) from public.electropro_usage_monthly where user_id=p_user and month=r->>'month')>=20 then raise exception 'source limit'; end if;
   insert into public.electropro_usage_monthly as t(user_id,source_id,month,days,counts)
   values(p_user,p_source,r->>'month',(r->>'days')::integer,r->'counts')
   on conflict(user_id,source_id,month) do update set
   days=t.days|excluded.days,
   counts=(select coalesce(jsonb_object_agg(k,greatest(coalesce((t.counts->>k)::bigint,0),coalesce((excluded.counts->>k)::bigint,0))),'{}'::jsonb)
           from (select jsonb_object_keys(t.counts) as k union select jsonb_object_keys(excluded.counts)) x);
 end loop;
 if not exists(select 1 from public.electropro_storage_monthly where month=current_month) then
   insert into public.electropro_storage_monthly(month,bytes) values(current_month,pg_database_size(current_database())) on conflict do nothing;
 end if;
end;
$$;
revoke all on function public.electropro_record_usage(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.electropro_record_usage(uuid,uuid,jsonb) to service_role;

create or replace function public.electropro_usage_rows(p_month text)
returns jsonb language sql stable security invoker set search_path='' as $$
 with per_user as (
   select user_id, bit_count(bit_or(days)::bit(32))::int as days_active from public.electropro_usage_monthly where month=p_month group by user_id
 ), counters as (
   select u.user_id,e.key,sum(e.value::bigint) as total from public.electropro_usage_monthly u cross join lateral jsonb_each_text(u.counts)e where u.month=p_month group by u.user_id,e.key
 ), packed as (
   select user_id,jsonb_object_agg(key,total) as counts from counters group by user_id
 )
 select coalesce(jsonb_agg(jsonb_build_object(
  'month',p_month,'user_id',m.id,'email',m.email,'first_name',m.first_name,'last_name',m.last_name,
  'active',m.active,'created_at',m.created_at,'last_activity_at',m.last_activity_at,'last_synced_at',m.last_synced_at,
  'days_active',coalesce(u.days_active,0))||coalesce(c.counts,'{}'::jsonb) order by m.email),'[]'::jsonb)
 from public.electropro_members m left join per_user u on u.user_id=m.id left join packed c on c.user_id=m.id
 where m.created_at < (((p_month||'-01')::date+interval '1 month') at time zone 'Asia/Jerusalem')
$$;

revoke all on function public.electropro_usage_rows(text) from public,anon,authenticated;
grant execute on function public.electropro_usage_rows(text) to service_role;

create or replace function public.electropro_usage_report(p_month text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare current_month text:=to_char(now() at time zone 'Asia/Jerusalem','YYYY-MM');
 prev text:=to_char((p_month||'-01')::date-interval '1 month','YYYY-MM');
 db_bytes bigint:=pg_database_size(current_database());
begin
 insert into public.electropro_storage_monthly(month,bytes) values(current_month,db_bytes) on conflict do nothing;
 return jsonb_build_object(
 'rows',public.electropro_usage_rows(p_month),
 'previous',public.electropro_usage_rows(prev),
 'new_users',(select count(*) from public.electropro_members where to_char(created_at at time zone 'Asia/Jerusalem','YYYY-MM')=p_month),
 'inactive_users',(select count(*) from public.electropro_members where active and last_activity_at<now()-interval '30 days'),
 'storage',jsonb_build_object('bytes',db_bytes,'measured_at',now(),
  'tables',(select coalesce(jsonb_agg(jsonb_build_object('name',relname,'bytes',pg_total_relation_size(oid)) order by pg_total_relation_size(oid) desc),'[]'::jsonb) from pg_class where relnamespace='public'::regnamespace and relkind='r' and relname like 'electropro_%')),
 'storage_history',(select coalesce(jsonb_agg(to_jsonb(t) order by month),'[]'::jsonb) from public.electropro_storage_monthly t));
end;
$$;
revoke all on function public.electropro_usage_report(text) from public,anon,authenticated;
grant execute on function public.electropro_usage_report(text) to service_role;
