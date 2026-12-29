-- Auth, organization and inventory release. Apply together in a transaction.
-- Existing records stay in place. Only the supported workspace API can mutate data.
set local lock_timeout = '5s';
create schema if not exists zg_private;
revoke all on schema zg_private from public, anon, authenticated;
grant usage on schema zg_private to authenticated;

-- Check the current Auth session on each request. A signed-out device must not
-- retain organization access until the expiry of its last access token.
create or replace function zg_private.session_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.sessions s join auth.users u on u.id=s.user_id
    where s.id = nullif(auth.jwt()->>'session_id','')::uuid
      and s.user_id=auth.uid() and (s.not_after is null or s.not_after>now())
      -- This host may auto-confirm email/password registrations. Require
      -- evidence from Auth for this exact session, never user metadata.
      and exists (select from auth.mfa_amr_claims amr where amr.session_id=s.id
                  and amr.authentication_method in ('otp','oauth','magiclink'))
      and u.email_confirmed_at is not null and u.deleted_at is null
      and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())
  )
$$;
revoke all on function zg_private.session_ok() from public, anon;
grant execute on function zg_private.session_ok() to authenticated;

create or replace function public.is_org_member(_user_id uuid,_org_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select _user_id=auth.uid() and zg_private.session_ok() and exists(
    select 1 from public.organization_members m join public.organizations o on o.id=m.org_id
    where m.org_id=_org_id and m.user_id=_user_id and m.is_active and o.is_active
      and m.accepted_at is not null)
$$;
create or replace function public.has_org_role(_user_id uuid,_org_id uuid,_role public.org_role)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_org_member(_user_id,_org_id) and exists (
    select 1 from public.organization_members m
    where m.user_id=_user_id and m.org_id=_org_id and m.org_role=_role)
$$;
create or replace function public.has_permission(_user_id uuid,_org_id uuid,_permission public.permission_type)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_org_member(_user_id,_org_id) and exists (
    select 1 from public.organization_members m where m.user_id=_user_id and m.org_id=_org_id
      and _permission=any(m.permissions) and (
        m.org_role='admin' or _permission in ('can_view_emissions','can_view_reports') or
        (m.org_role='editor' and _permission in ('can_edit_emissions','can_generate_reports'))))
$$;
create or replace function public.has_platform_role(_user_id uuid,_role public.platform_role)
returns boolean language sql stable security definer set search_path = '' as $$
  select _user_id=auth.uid() and zg_private.session_ok() and exists(
    select 1 from public.profiles p where p.id=_user_id and p.platform_role=_role)
$$;

-- Older Auth accounts may predate the profiles trigger. Provision just the
-- current creator during onboarding. Ignore all user-supplied role metadata.
create or replace function public.handle_new_organization() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if not coalesce(zg_private.session_ok(),false) then raise exception 'Sign in required' using errcode='42501'; end if;
  insert into public.profiles(id,email,full_name)
    select u.id,u.email,left(coalesce(u.raw_user_meta_data->>'full_name',u.raw_user_meta_data->>'first_name',''),100)
    from auth.users u where u.id=auth.uid() on conflict(id) do nothing;
  insert into public.organization_members(user_id,org_id,org_role,permissions,accepted_at)
    values(auth.uid(),new.id,'admin',
      array['can_view_emissions','can_edit_emissions','can_view_reports','can_generate_reports',
        'can_view_ledger','can_invite_members','can_manage_org']::public.permission_type[],now());
  perform public.log_to_ledger(new.id,'organization',new.id,'created');
  return new;
end $$;

-- Drop the recursive profile policy. Identity, verification, platform roles and
-- membership rows can only change through trusted code.
drop policy if exists "Platform admins can view all profiles" on public.profiles;
alter policy "Users can view own profile" on public.profiles to authenticated
  using (id=(select auth.uid()) and (select zg_private.session_ok()));
alter policy "Users can update own profile" on public.profiles to authenticated
  using (id=(select auth.uid()) and (select zg_private.session_ok()))
  with check (id=(select auth.uid()) and (select zg_private.session_ok()));
drop policy if exists "Org admins can manage members" on public.organization_members;
alter policy "Members can view org members" on public.organization_members to authenticated
  using (user_id=(select auth.uid()) and public.is_org_member((select auth.uid()),org_id));
alter policy "Org members can view org" on public.organizations to authenticated
  using (public.is_org_member((select auth.uid()),id));
alter policy "Authenticated users can create org" on public.organizations to authenticated
  with check ((select zg_private.session_ok()) and is_active and length(btrim(name)) between 1 and 80);
alter policy "Org admins can update org" on public.organizations to authenticated
  using (public.has_org_role((select auth.uid()),id,'admin'))
  with check (public.has_org_role((select auth.uid()),id,'admin') and length(btrim(name)) between 1 and 80);

-- Server-side totals, India FY and provenance. All browser writes are drafts.
create or replace function zg_private.validate_activity() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op='UPDATE' and (new.org_id,new.created_by,new.id,new.created_at)
      is distinct from (old.org_id,old.created_by,old.id,old.created_at) then
    raise exception 'Immutable record identity' using errcode='23514';
  end if;
  if new.activity_data <= 0 or new.activity_data > 1e12 or new.emission_factor is null
    or new.emission_factor < 0 or new.emission_factor > 1e8
    or new.reporting_period_start < date '2019-04-01'
    or new.reporting_period_end < new.reporting_period_start
    or new.reporting_period_end > (now() at time zone 'Asia/Kolkata')::date
    or coalesce(length(btrim(new.source)),0) not between 1 and 240
    or length(btrim(new.category)) not between 1 and 240
    or length(btrim(new.activity_unit)) not between 1 and 80
    or coalesce(length(btrim(new.emission_factor_source)),0) not between 1 and 1024
    or length(new.sub_category)>128 or length(new.facility_location)>300 or length(new.notes)>4000 then
    raise exception 'Invalid activity, period or source' using errcode='23514';
  end if;
  new.reporting_year:=extract(year from (new.reporting_period_start - interval '3 months'))::int;
  new.co2e_kg:=new.activity_data*new.emission_factor;
  if new.co2e_kg > 1e13 or (new.emission_factor>0 and new.co2e_kg<1e-9) then
    raise exception 'Activity total outside supported range' using errcode='23514';
  end if;
  return new;
end $$;
create or replace trigger validate_activity before insert or update on public.emissions_records
  for each row execute function zg_private.validate_activity();
alter policy "Editors can create emissions" on public.emissions_records to authenticated
  with check (created_by=(select auth.uid()) and status='draft'
    and public.has_permission((select auth.uid()),org_id,'can_edit_emissions'));
alter policy "Editors can update draft emissions" on public.emissions_records to authenticated
  using (status='draft' and public.has_permission((select auth.uid()),org_id,'can_edit_emissions'))
  with check (status='draft' and public.has_permission((select auth.uid()),org_id,'can_edit_emissions'));
alter policy "Members can view emissions" on public.emissions_records to authenticated
  using (public.has_permission((select auth.uid()),org_id,'can_view_emissions'));
alter policy "Editors can delete draft emissions" on public.emissions_records to authenticated
  using (status='draft' and public.has_permission((select auth.uid()),org_id,'can_edit_emissions'));
alter policy "Ledger viewers can read" on public.ledger to authenticated
  using (public.has_permission((select auth.uid()),org_id,'can_view_ledger'));
create or replace function zg_private.audit_activity_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.log_to_ledger(old.org_id,'emission',old.id,'deleted',to_jsonb(old));
  return old;
end $$;
create or replace trigger audit_activity_delete after delete on public.emissions_records
  for each row execute function zg_private.audit_activity_delete();

-- Remove inherited client privileges, including direct ledger writers and
-- unsupported report approval and payment operations. Service jobs remain separate.
do $$
declare t text; f regprocedure;
begin
  foreach t in array array['profiles','organization_members','organizations','emissions_records',
    'ledger','reports','audit_logs','security_events','rate_limit_log','credit_orders',
    'retirement_proofs','credits_catalog','rag_chunks','rag_documents','rag_messages','rag_conversations','blog_posts']
  loop
    if to_regclass('public.'||t) is not null then
      execute format('revoke all on table public.%I from public,anon,authenticated',t);
    end if;
  end loop;
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace='public'::regnamespace
    and p.proname in ('is_org_member','has_permission','has_org_role','has_platform_role',
      'log_audit_event','log_to_ledger','log_security_event','search_similar_chunks','search_chunks_fulltext',
      'submit_emission_for_review','approve_emission','reject_emission','submit_report_for_review',
      'approve_report','lock_report','handle_new_user','handle_new_organization','log_emission_changes',
      'log_report_changes','audit_catalog_changes','generate_certificate_number','generate_order_number',
      'mark_order_paid','initiate_order','start_escrow','cancel_order','complete_retirement','update_batch_on_order')
    and not exists (select from pg_depend d where d.classid='pg_proc'::regclass and d.objid=p.oid and d.deptype='e')
  loop
    execute format('revoke execute on function %s from public,anon,authenticated',f);
  end loop;
  if to_regclass('public.blog_posts') is not null then
    grant select on public.blog_posts to anon,authenticated;
  end if;
end $$;
grant execute on function public.is_org_member(uuid,uuid), public.has_permission(uuid,uuid,public.permission_type),
  public.has_org_role(uuid,uuid,public.org_role), public.has_platform_role(uuid,public.platform_role) to authenticated;
grant select,update(full_name,phone,avatar_url) on public.profiles to authenticated;
grant select(id,name,is_active),insert(name),update(name) on public.organizations to authenticated;
grant select on public.organization_members to authenticated;
grant select on public.ledger,public.reports to authenticated;
grant select,delete,
  insert(id,org_id,created_by,status,category,sub_category,source,scope,activity_data,activity_unit,
    co2e_kg,emission_factor,emission_factor_source,facility_location,notes,reporting_period_start,reporting_period_end,reporting_year),
  update(category,sub_category,source,scope,activity_data,activity_unit,co2e_kg,emission_factor,
    emission_factor_source,facility_location,notes,reporting_period_start,reporting_period_end,reporting_year)
  on public.emissions_records to authenticated;

-- A code is shown once to the inviting admin. It must be delivered privately
-- and redeemed by a signed-in account with the matching confirmed email.
create table if not exists zg_private.invites (
  id uuid primary key default gen_random_uuid(),
  code uuid not null unique default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  issued_by uuid not null references public.profiles on delete cascade,
  email text not null,
  org_role public.org_role not null check (org_role in ('viewer','editor')),
  expires_at timestamptz not null default now()+interval '48 hours',
  unique(org_id,email)
);
alter table zg_private.invites enable row level security;
revoke all on zg_private.invites from public,anon,authenticated;
create or replace function zg_private.team_permissions(r public.org_role)
returns public.permission_type[] language sql immutable set search_path='' as $$
  select (case r when 'editor' then array['can_view_emissions','can_edit_emissions','can_view_reports','can_generate_reports']
                 else array['can_view_emissions','can_view_reports'] end)::public.permission_type[]
$$;
create or replace function public.team_list(workspace uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not coalesce(public.has_org_role(auth.uid(),workspace,'admin'),false) then
    raise exception 'Admin required' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(t) order by t.email) from (
    select m.id,u.email,m.org_role as role,false pending from public.organization_members m
      join auth.users u on u.id=m.user_id
      where m.org_id=workspace and m.is_active and m.accepted_at is not null
    union all
    select i.id,i.email,i.org_role,true from zg_private.invites i
      where i.org_id=workspace and i.expires_at>now()
  ) t),'[]'::jsonb);
end $$;
create or replace function public.team_invite(workspace uuid, recipient text, access_role public.org_role)
returns uuid language plpgsql security definer set search_path='' as $$
declare ticket uuid; reference uuid;
begin
  if not coalesce(public.has_org_role(auth.uid(),workspace,'admin'),false) then
    raise exception 'Admin required' using errcode='42501'; end if;
  recipient:=lower(btrim(recipient));
  if access_role is null or access_role not in ('viewer','editor') or recipient is null or
    length(recipient)>254 or recipient !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    or exists(select from public.organization_members m join auth.users u on u.id=m.user_id
              where m.org_id=workspace and m.is_active and lower(u.email)=recipient)
    then raise exception 'Invalid recipient or role' using errcode='22023'; end if;
  delete from zg_private.invites where expires_at<=now();
  if (select count(*) from zg_private.invites where org_id=workspace and email<>recipient)>=100 then
    raise exception 'Too many pending invitations'; end if;
  insert into zg_private.invites(org_id,issued_by,email,org_role)
  values(workspace,auth.uid(),recipient,access_role)
  on conflict(org_id,email) do update set code=excluded.code,issued_by=excluded.issued_by,
    expires_at=excluded.expires_at,org_role=excluded.org_role,id=excluded.id
  returning code,id into ticket,reference;
  perform public.log_to_ledger(workspace,'invitation',reference,'invited',null,jsonb_build_object('role',access_role));
  return ticket;
end $$;
create or replace function public.team_join(ticket uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare invite zg_private.invites%rowtype; member_id uuid;
begin
  if not coalesce(zg_private.session_ok(),false) then raise exception 'Sign in required' using errcode='42501'; end if;
  select i.* into invite from zg_private.invites i
    join auth.users u on u.id=auth.uid() and lower(u.email)=i.email
    join public.organizations o on o.id=i.org_id and o.is_active
    join public.organization_members a on a.org_id=i.org_id and a.user_id=i.issued_by
    where i.code=ticket and i.expires_at>now() and a.is_active and a.accepted_at is not null
      and a.org_role='admin' for update of i;
  if not found then raise exception 'Invalid or expired invitation' using errcode='42501'; end if;
  insert into public.organization_members as m (user_id,org_id,org_role,permissions,invited_by,accepted_at,is_active)
  values(auth.uid(),invite.org_id,invite.org_role,zg_private.team_permissions(invite.org_role),invite.issued_by,now(),true)
  on conflict(user_id,org_id) do update set org_role=excluded.org_role,permissions=excluded.permissions,
    invited_by=excluded.invited_by,invited_at=now(),accepted_at=now(),is_active=true
  where m.is_active is not true and m.org_role<>'admin' returning id into member_id;
  if not found then raise exception 'Membership already exists'; end if;
  delete from zg_private.invites where id=invite.id;
  perform public.log_to_ledger(invite.org_id,'member',member_id,'joined',null,jsonb_build_object('role',invite.org_role));
  return invite.org_id;
end $$;

create or replace function public.team_change(workspace uuid, target uuid, action text)
returns void language plpgsql security definer set search_path='' as $$
declare previous_role public.org_role;
begin
  if not coalesce(public.has_org_role(auth.uid(),workspace,'admin'),false) then
    raise exception 'Admin required' using errcode='42501'; end if;
  if action='cancel' then
    delete from zg_private.invites where org_id=workspace and id=target;
    if not found then raise exception 'Invitation unavailable'; end if;
    perform public.log_to_ledger(workspace,'invitation',target,'cancelled');
    return;
  end if;
  if action is null or action not in ('viewer','editor','revoke') then raise exception 'Invalid change'; end if;
  select m.org_role into previous_role from public.organization_members m where m.org_id=workspace and m.id=target
    and m.is_active and m.user_id<>auth.uid() and m.org_role<>'admin' for update;
  if not found then raise exception 'Membership unavailable' using errcode='42501'; end if;
  if action='revoke' then
    update public.organization_members set is_active=false,permissions='{}' where id=target and org_id=workspace;
  else
    update public.organization_members set org_role=action::public.org_role,
      permissions=zg_private.team_permissions(action::public.org_role) where id=target and org_id=workspace;
  end if;
  perform public.log_to_ledger(workspace,'member',target,'access_changed',
    jsonb_build_object('role',previous_role),jsonb_build_object('access',action));
end $$;
revoke execute on function zg_private.session_ok(),zg_private.audit_activity_delete(),zg_private.validate_activity(),
  zg_private.team_permissions(public.org_role) from public,anon,authenticated;
grant execute on function zg_private.session_ok() to authenticated;
revoke execute on function public.team_list(uuid),public.team_invite(uuid,text,public.org_role),
  public.team_join(uuid),public.team_change(uuid,uuid,text) from public,anon;
grant execute on function public.team_list(uuid),public.team_invite(uuid,text,public.org_role),
  public.team_join(uuid),public.team_change(uuid,uuid,text) to authenticated;
create or replace function public.workspace_session() returns boolean
language sql stable security definer set search_path='' as $$
  select zg_private.session_ok()
$$;
revoke execute on function public.workspace_session() from public,anon;
grant execute on function public.workspace_session() to authenticated;
notify pgrst,'reload schema';

-- Fail the migration if an inherited grant leaves a protected surface open.
do $security_check$
begin
  if has_table_privilege('anon','public.organization_members','SELECT')
    or has_table_privilege('authenticated','public.organization_members','UPDATE')
    or has_table_privilege('authenticated','zg_private.invites','SELECT')
    or has_column_privilege('authenticated','public.profiles','platform_role','UPDATE')
    or has_column_privilege('authenticated','public.profiles','is_verified','UPDATE')
    or has_column_privilege('authenticated','public.emissions_records','org_id','UPDATE')
    or has_column_privilege('authenticated','public.emissions_records','status','UPDATE')
    or has_table_privilege('authenticated','public.ledger','INSERT')
    or has_table_privilege('authenticated','public.credit_orders','UPDATE')
    or has_function_privilege('anon','public.team_list(uuid)','execute')
    or not has_function_privilege('authenticated','public.team_join(uuid)','execute')
    or not has_column_privilege('authenticated','public.emissions_records','activity_data','UPDATE')
    or not has_table_privilege(current_user,'auth.mfa_amr_claims','SELECT')
    then raise exception 'Unexpected grants. Workspace release cancelled.'; end if;
end $security_check$;
