-- Additive migration. Billing evidence is written only by the payment function.
set local lock_timeout='5s';
alter table public.business_subscriptions
 add column cadence text not null default 'monthly' check (cadence in ('monthly','yearly')),
 add column provider_state text not null default 'processing' check(provider_state in ('active','ending','attention','processing','ended','checkout')),
 add column paid_until timestamptz,
 add column checked_at timestamptz,
 add column paid_count int not null default 0 check(paid_count>=0);
grant update(provider_state,paid_until,checked_at,paid_count) on public.business_subscriptions to service_role;

create table zg_private.receipts (
 payment_id text primary key, org uuid references public.organizations not null,
 ref uuid references public.business_subscriptions not null, issued timestamptz not null,
 amount integer not null check(amount in(299900,2999000)), refunded integer not null check(refunded between 0 and amount),
 invoice_id text, provider_invoice text, updated timestamptz default now()
);
create table zg_private.tickets (
 id uuid primary key default gen_random_uuid(),created timestamptz default now() not null,
 email text not null, customer text not null, company text, topic text not null, body text not null,
 actor uuid, phase text not null default 'open' check(phase in ('open','in progress','won','closed')),
 reply text, changed timestamptz default now() not null
);
create index ticket_origin on zg_private.tickets(email,created);
create index ticket_actor on zg_private.tickets(actor,created);
create table zg_private.operations_log (
 event_id uuid primary key default gen_random_uuid(), actor uuid not null, action text not null, subject text, happened timestamptz default now()
);
create table zg_private.review_register (
 id uuid primary key default gen_random_uuid(), kind text not null check(kind in ('factor','methodology','consent','partner','interview')),
 subject text not null, source text not null, notes text not null, review_on date not null, actor uuid not null, created timestamptz default now()
);
create table zg_private.routines (
 org uuid primary key references public.organizations, reminder boolean not null, schedule boolean not null,
 actor uuid not null, changed timestamptz default now()
);
create table zg_private.archives (
 id uuid primary key default gen_random_uuid(), org uuid references public.organizations not null, fy int not null,
 saved timestamptz default now() not null, kind text not null check(kind in ('backup','monthly','manual')),
 run_date date not null, pack jsonb not null, unique(org,fy,kind,run_date)
);
create table zg_private.monthly_alerts(org uuid references public.organizations, period date, primary key(org,period));
create table zg_private.traffic (day date, event text, hits bigint default 1, primary key(day,event));
create table zg_private.owner_identity (singleton boolean primary key check(singleton), principal uuid not null, bound timestamptz default now());
do $$ declare t text; begin
 foreach t in array array['receipts','tickets','operations_log','review_register','routines','archives','monthly_alerts','traffic','owner_identity'] loop
 execute format('alter table zg_private.%I enable row level security',t);
 execute format('revoke all on table zg_private.%I from public,anon,authenticated,service_role',t);
 end loop;
end $$;

-- A trial is tied to the first organization created by the same administrator.
create function zg_private.access_state(o uuid) returns jsonb language plpgsql
stable security definer set search_path='' as $$
declare bill public.business_subscriptions; until_at timestamptz; now_state text;
begin
 select * into bill from public.business_subscriptions where org_id=o and closed_at is null;
 if bill.paid_until > now() and bill.provider_state in ('active','ending') then
   now_state:=bill.provider_state; until_at:=bill.paid_until;
 elsif exists(select from public.business_subscriptions where org_id=o and paid_count>0) then
   now_state:='expired'; until_at:=bill.paid_until;
 else
   select min(a.created_at)+interval '30 days' into until_at from public.organizations a
    join public.organization_members m on m.org_id=a.id and m.org_role='admin'
    where m.user_id in (select user_id from public.organization_members where org_id=o and org_role='admin');
   now_state:=case when until_at > now() then 'trial' else 'expired' end;
 end if;
 return jsonb_build_object('state',now_state,'until',until_at,'cadence',bill.cadence,'checked',bill.checked_at);
end $$;
create function zg_private.writable(o uuid) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(zg_private.access_state(o)->>'state' in ('active','ending','trial'),false)
$$;
-- Keep all existing read, export, revocation and recovery paths available.
create function zg_private.guard_business() returns trigger language plpgsql security definer set search_path='' as $$
declare o uuid;
begin
 if tg_table_name='emissions_records' then o:=coalesce(new.org_id,old.org_id);
         elsif tg_table_name in ('invites','organization_members') then o:=new.org_id; else o:=new.org; end if;
 if not zg_private.writable(o) then raise exception 'Plan expired. Existing records are read-only. Open Business billing.' using errcode='42501'; end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
create trigger business_write before insert or update or delete on public.emissions_records for each row execute function zg_private.guard_business();
create trigger business_member before insert on public.organization_members for each row when(new.org_role<>'admin') execute function zg_private.guard_business();
create trigger business_promotion before update on public.organization_members for each row when(new.is_active and (not old.is_active or (old.org_role='viewer' and new.org_role='editor'))) execute function zg_private.guard_business();
create trigger business_write before insert or update on zg_private.invites for each row execute function zg_private.guard_business();
create trigger business_write before insert or update on zg_private.report_setup for each row execute function zg_private.guard_business();
create trigger business_write before insert or update on zg_private.proof for each row execute function zg_private.guard_business();
create trigger business_write before insert on zg_private.exchanges for each row execute function zg_private.guard_business();
create trigger business_write before insert on zg_private.issues for each row execute function zg_private.guard_business();
create trigger business_issue before update of state on zg_private.issues for each row when(new.state='issued') execute function zg_private.guard_business();

create function public.zg_receipt(reference_id uuid, payment jsonb) returns void language plpgsql security definer set search_path='' as $$
declare b public.business_subscriptions;
begin
 select * into strict b from public.business_subscriptions where id=reference_id;
 if not coalesce(payment->>'payment_id' ~ '^pay_[a-zA-Z0-9]+$' and payment->>'subscription_id'=b.subscription_id
  and (payment->>'amount')::int=case when b.cadence='yearly' then 2999000 else 299900 end,false)
 then raise exception 'Invalid receipt'; end if;
 insert into zg_private.receipts(payment_id,org,ref,issued,amount,refunded,invoice_id,provider_invoice)
 values(payment->>'payment_id',b.org_id,b.id,to_timestamp((payment->>'issued')::bigint),(payment->>'amount')::int,
 (payment->>'refunded')::int,payment->>'invoice_id',payment->>'url')
 on conflict (payment_id) do update set refunded=greatest(excluded.refunded,zg_private.receipts.refunded), updated=now()
 where zg_private.receipts.ref=excluded.ref;
end $$;
revoke all on function public.zg_receipt(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.zg_receipt(uuid,jsonb) to service_role;

create function public.zg_contact(customer text,company text,reply_to text,topic text,message text) returns uuid
language plpgsql security definer set search_path='' as $$
declare sender text:=lower(btrim(reply_to)); ticket uuid; actor_id uuid;
begin
 if not coalesce(sender ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' and length(sender)<=254 and
 length(btrim(customer)) between 1 and 100 and length(coalesce(company,''))<=140 and
 length(topic) between 2 and 90 and length(btrim(message)) between 5 and 2500,false)
 then raise exception 'Check contact details and message length.'; end if;
 if zg_private.session_ok() then
  actor_id:=auth.uid();
  select lower(email) into sender from auth.users where id=actor_id;
 end if;
 perform pg_advisory_xact_lock(hashtext('zg-contact-window'));
 if (select count(*) from zg_private.tickets where email=sender and created>now()-interval '1 hour')>=6
 or (select count(*) from zg_private.tickets where created>now()-interval '1 minute')>=40 then
   raise exception 'Please use email or try again later.'; end if;
 insert into zg_private.tickets(email,customer,company,topic,body,actor) values(sender,btrim(customer),company,topic,btrim(message),actor_id)
 returning id into ticket;
 return ticket;
end $$;
create function public.zg_count(kind text) returns void language plpgsql security definer set search_path='' as $$
begin
 if kind in ('home','pricing','billing','demo','contact') then
 insert into zg_private.traffic(day,event) values((now() at time zone 'Asia/Kolkata')::date,kind)
 on conflict(day,event) do update set hits=zg_private.traffic.hits+1;
 end if;
end $$;
revoke all on function public.zg_contact(text,text,text,text,text),public.zg_count(text) from public;
grant execute on function public.zg_contact(text,text,text,text,text),public.zg_count(text) to anon,authenticated;

-- Daily recovery copies, immutable monthly drafts and in-app reminders in Indian time.
create function zg_private.maintain() returns void language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'Asia/Kolkata')::date; period_start date; yr int;
begin
 if not pg_try_advisory_xact_lock(hashtext('zg_daily_archives')) then return; end if;
 period_start:=(date_trunc('month',today)-interval '1 month')::date;
 yr:=extract(year from period_start-interval '3 months')::int;
 insert into zg_private.archives(org,fy,kind,run_date,pack)
 select org_id,reporting_year,'backup',today,zg_private.inventory(org_id,reporting_year)
 from (select distinct org_id,reporting_year from public.emissions_records e join public.organizations a on e.org_id=a.id
 where a.is_active and e.status<>'rejected') s on conflict do nothing;
 insert into zg_private.monthly_alerts select org,period_start from zg_private.routines
 where reminder and zg_private.writable(org) on conflict do nothing;
 insert into zg_private.archives(org,fy,kind,run_date,pack)
 select org,yr,'monthly',period_start,zg_private.inventory(org,yr)
 from zg_private.routines where schedule and zg_private.writable(org)
 and exists(select from public.emissions_records where org_id=org and reporting_year=yr and status<>'rejected')
 on conflict do nothing;
 delete from zg_private.archives where (kind in ('backup','manual') and run_date < today-30) or (kind='monthly' and run_date < today-400);
 delete from zg_private.monthly_alerts where period<today-400;
end $$;

create function public.zg_workspace(op text,o uuid default null,params jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); admin boolean; y int; a zg_private.archives; state jsonb; day date:=(now() at time zone 'Asia/Kolkata')::date;
begin
 if not coalesce(zg_private.session_ok(),false) then raise exception 'Verified sign-in required' using errcode='42501'; end if;
 if op='support' then return coalesce((select jsonb_agg(t order by t.created desc) from (select id,created,topic,body,phase,reply from zg_private.tickets where actor=u order by created desc limit 50) t),'[]'); end if;
 if not coalesce(public.is_org_member(u,o),false) then raise exception 'Membership required' using errcode='42501'; end if;
 admin:=public.has_org_role(u,o,'admin');
 state:=zg_private.access_state(o);
 if op='plan' then return state||jsonb_build_object('reminder',(select max(m.period) from zg_private.monthly_alerts m join zg_private.routines r on r.org=m.org where m.org=o and r.reminder and m.period=(date_trunc('month',day)-interval '1 month')::date));end if;
 if not coalesce(admin,false) then raise exception 'Administrator required' using errcode='42501'; end if;
 if op='schedule' then
   if not zg_private.writable(o) then raise exception 'Read-only plan'; end if;
   insert into zg_private.routines(org,reminder,schedule,actor) values(o,(params->>'reminder')::boolean,(params->>'schedule')::boolean,u)
   on conflict(org) do update set reminder=excluded.reminder,schedule=excluded.schedule,actor=u,changed=now();
 elsif op='snapshot' then
   y:=(params->>'year')::int;
   if y is null or y not between 2019 and 2100 or not exists(select from public.emissions_records where org_id=o and reporting_year=y and status<>'rejected') then raise exception 'Add activity for this year first'; end if;
   insert into zg_private.archives(org,fy,kind,run_date,pack) values(o,y,'manual',day,zg_private.inventory(o,y)) on conflict do nothing;
 elsif op='read' then
   select * into strict a from zg_private.archives where org=o and id=(params->>'id')::uuid;
   return a.pack;
 elsif op<>'settings' or op is null then raise exception 'Unknown action'; end if;
 return jsonb_build_object('plan',state,'rules',(select jsonb_build_object('reminder',reminder,'schedule',schedule) from zg_private.routines where org=o),
 'copies',coalesce((select jsonb_agg(x order by saved desc) from (select id,fy,saved,run_date,kind,jsonb_array_length(pack->'rows') as activities from zg_private.archives where org=o order by saved desc limit 200)x),'[]'),
 'receipts',coalesce((select jsonb_agg(r order by issued desc) from zg_private.receipts r where org=o),'[]'));
end $$;
revoke all on function public.zg_workspace(text,uuid,jsonb) from public,anon;
grant execute on function public.zg_workspace(text,uuid,jsonb) to authenticated;

-- Pin the verified Google identity at first access. Never trust profile fields or client role flags.
create function zg_private.owner_session() returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(zg_private.session_ok(),false) or not exists(
  select from auth.users u join auth.identities i on i.user_id=u.id and i.provider='google'
  join auth.mfa_amr_claims m on m.session_id=(auth.jwt()->>'session_id')::uuid and m.authentication_method='oauth'
  where u.id=auth.uid() and lower(u.email)='itoyj1004@gmail.com'
  and lower(i.identity_data->>'email')=lower(u.email) and i.identity_data->>'email_verified'='true'
  and u.raw_app_meta_data->>'provider'='google'
 ) then return false; end if;
 insert into zg_private.owner_identity(singleton,principal) values(true,auth.uid()) on conflict do nothing;
 return exists(select from zg_private.owner_identity where principal=auth.uid());
end $$;
create function public.zg_operations(op text,params jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); addr text:=lower(btrim(params->>'email')); target text; item uuid;
begin
 if not zg_private.owner_session() then raise exception 'Private dashboard. Sign in with the designated Google account.' using errcode='42501'; end if;
 if op='ticket' then
  update zg_private.tickets set phase=params->>'phase',reply=nullif(left(btrim(params->>'reply'),1800),''),changed=now()
   where id=(params->>'id')::uuid returning id into strict item;
  target:=item::text;
 elsif op='review' then
  if not coalesce(length(btrim(params->>'subject')) between 2 and 160 and length(params->>'notes') between 4 and 1500 and length(params->>'source') between 3 and 400,false)
  then raise exception 'Add a subject, source reference and review notes'; end if;
  insert into zg_private.review_register(kind,subject,source,notes,review_on,actor)
   values(params->>'kind',params->>'subject',params->>'source',params->>'notes',(params->>'review_on')::date,u) returning id into item;
  target:=item::text;
 elsif op='partner' then
  if not coalesce(addr ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' and length(addr)<=254 and
  length(btrim(params->>'body')) between 3 and 150 and length(btrim(params->>'accreditation')) between 3 and 160 and
  length(btrim(params->>'scope')) between 4 and 400 and params->>'confirmed'='true' and (params->>'valid_until')::date>=current_date,false)
  then raise exception 'Verify signatory, scope, expiry and agreement first'; end if;
  insert into zg_private.verifiers(email,body,accreditation,scope,valid_until,enabled)
   values(addr,params->>'body',params->>'accreditation',params->>'scope',(params->>'valid_until')::date,true)
  on conflict(email) do update set body=excluded.body,accreditation=excluded.accreditation,scope=excluded.scope,valid_until=excluded.valid_until,enabled=true;
  target:=addr;
 elsif op='suspend' then
  update zg_private.verifiers set enabled=false where email=addr returning email into strict target;
 elsif op<>'load' or op is null then raise exception 'Unknown action'; end if;
 if op<>'load' then insert into zg_private.operations_log(actor,action,subject) values(u,op,target);end if;
 return jsonb_build_object(
 'stats',jsonb_build_object('users',(select count(*) from auth.users where deleted_at is null and not is_anonymous),
 'organizations',(select count(*) from public.organizations),'issued',(select count(*) from zg_private.issues where issued is not null),
 'published',(select count(*) from zg_private.issues where state='issued'),
 'statements',(select count(distinct x.report) from zg_private.exchanges x join zg_private.issues i on i.id=x.report and i.state='issued'
  where x.revoked is null and x.response->'provider'->>'body' is not null and x.response->>'opinion' in ('qualified','unmodified')),
 'leads',(select count(*) from zg_private.tickets where actor is null),'won',(select count(*) from zg_private.tickets where actor is null and phase='won'),
 'active',(select count(*) from public.business_subscriptions where closed_at is null and paid_until>now() and provider_state in ('active','ending')),
 'ended',(select count(*) from public.business_subscriptions where closed_at is not null or provider_state='ending'),
 'attention',(select count(*) from public.business_subscriptions where closed_at is null and (provider_state='attention' or (paid_until<=now() and provider_state='active'))),
 'mrr',(select coalesce(sum(case when cadence='monthly' then 2999 else 29990.0/12 end),0) from public.business_subscriptions where closed_at is null and provider_state='active' and paid_until>now()),
 'refunds',(select coalesce(sum(refunded),0) from zg_private.receipts)),
 'accounts',coalesce((select jsonb_agg(t) from (select o.name,o.created_at,zg_private.access_state(o.id) plan,(select count(*) from public.organization_members m where m.org_id=o.id and m.is_active and accepted_at is not null) members from public.organizations o order by created_at desc limit 200)t),'[]'),
 'subscriptions',coalesce((select jsonb_agg(t) from (select o.name,b.cadence,b.provider_state,b.paid_until,b.cancel_requested_at,b.closed_at,b.checked_at from public.business_subscriptions b join public.organizations o on o.id=b.org_id order by b.created_at desc limit 200)t),'[]'),
 'payments',coalesce((select jsonb_agg(t) from (select o.name,r.payment_id,r.amount,r.refunded,r.issued from zg_private.receipts r join public.organizations o on o.id=r.org order by r.issued desc limit 200)t),'[]'),
 'traffic',coalesce((select jsonb_object_agg(event,n) from (select event,sum(hits) n from zg_private.traffic where day>current_date-30 group by event)t),'{}'),
 'tickets',coalesce((select jsonb_agg(t) from (select * from zg_private.tickets order by changed desc limit 200)t),'[]'),
 'partners',coalesce((select jsonb_agg(v) from zg_private.verifiers v),'[]'),
 'reviews',coalesce((select jsonb_agg(t) from (select * from zg_private.review_register order by created desc limit 200)t),'[]'),
 'alerts',coalesce((select jsonb_agg(t) from (select event_type,severity,created_at from public.security_events order by created_at desc limit 100)t),'[]'),
 'actions',coalesce((select jsonb_agg(t) from (select action,subject,happened from zg_private.operations_log order by happened desc limit 100)t),'[]'),
 'audit',coalesce((select jsonb_agg(t) from (select entity_type,action,created_at from public.ledger order by created_at desc limit 100)t),'[]'));
end $$;
revoke all on function public.zg_operations(text,jsonb) from public,anon;
grant execute on function public.zg_operations(text,jsonb) to authenticated;
revoke execute on function zg_private.access_state(uuid),zg_private.writable(uuid),zg_private.guard_business(),zg_private.owner_session(),zg_private.maintain() from public,anon,authenticated,service_role;
-- The local developer image may have no cron extension.
do $$ begin
 if exists (select from pg_available_extensions where name='pg_cron') then
  create extension if not exists pg_cron;
  perform cron.schedule('zerograph-daily','15 1 * * *','select zg_private.maintain();');
 end if;
end $$;
notify pgrst,'reload schema';
