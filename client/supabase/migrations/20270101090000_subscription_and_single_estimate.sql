-- No automatic trials. Existing organization records remain intact.
create table zg_private.subscription_access (
  org uuid primary key references public.organizations(id),
  paid_until timestamptz not null,
  payment_reference text not null check (length(btrim(payment_reference)) between 1 and 200)
);
alter table zg_private.subscription_access enable row level security;
revoke all on zg_private.subscription_access from public, anon, authenticated, service_role;

create or replace function zg_private.access_state(o uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare bill public.business_subscriptions; manual_until timestamptz; until_at timestamptz; state text;
begin
  select * into bill from public.business_subscriptions where org_id=o and closed_at is null;
  select a.paid_until into manual_until from zg_private.subscription_access a where org=o;
  if manual_until > now() and
     (bill.paid_until is null or bill.provider_state not in ('active','ending') or manual_until > bill.paid_until) then
    state:='active'; until_at:=manual_until;
  elsif bill.paid_until > now() and bill.provider_state in ('active','ending') then
    state:=bill.provider_state; until_at:=bill.paid_until;
  else
    state:='expired'; until_at:=greatest(manual_until,bill.paid_until);
  end if;
  return jsonb_build_object('state',state,'until',until_at,'cadence',bill.cadence,'checked',bill.checked_at);
end $$;

create or replace function zg_private.writable(o uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select coalesce(zg_private.access_state(o)->>'state' in ('active','ending'),false)
$$;

-- Retain organization administration and plan discovery. Enforce the paid
-- boundary on inventory, evidence, report and ledger reads as well as writes.
create or replace function public.has_permission(_user_id uuid,_org_id uuid,_permission public.permission_type)
returns boolean language sql stable security definer set search_path='' as $$
  select public.is_org_member(_user_id,_org_id)
    and (_permission not in ('can_view_emissions','can_edit_emissions','can_view_reports',
      'can_generate_reports','can_view_ledger','can_invite_members') or zg_private.writable(_org_id))
    and exists (
      select 1 from public.organization_members m where m.user_id=_user_id and m.org_id=_org_id
      and _permission=any(m.permissions) and (
        m.org_role='admin' or _permission in ('can_view_emissions','can_view_reports') or
        (m.org_role='editor' and _permission in ('can_edit_emissions','can_generate_reports'))))
$$;

-- Also guard private archive access and generation inside the workspace RPC.
-- This gate keeps the existing operation signatures and implementation.
alter function public.zg_workspace(text,uuid,jsonb) rename to workspace_operations;
alter function public.workspace_operations(text,uuid,jsonb) set schema zg_private;
revoke all on function zg_private.workspace_operations(text,uuid,jsonb) from public, anon, authenticated, service_role;
create function public.zg_workspace(op text,o uuid default null,params jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare response jsonb;
begin
  if op in ('snapshot','read','schedule') and not zg_private.writable(o) then
    raise exception 'Subscription required for inventory operations' using errcode='42501';
  end if;
  response:=zg_private.workspace_operations(op,o,params);
  if op='settings' and not zg_private.writable(o) then
    return response||'{"copies":[],"rules":null}'::jsonb;
  end if;
  return response;
end $$;
revoke all on function public.zg_workspace(text,uuid,jsonb) from public, anon;
grant execute on function public.zg_workspace(text,uuid,jsonb) to authenticated;

-- An active subscriber can invite teammates. Existing members and their
-- entitlements stay tied to the organization that issued the invitation.
alter function public.team_invite(uuid,text,public.org_role) rename to workspace_team_invite;
alter function public.workspace_team_invite(uuid,text,public.org_role) set schema zg_private;
revoke all on function zg_private.workspace_team_invite(uuid,text,public.org_role) from public, anon, authenticated, service_role;

create function public.team_invite(workspace uuid, recipient text, access_role public.org_role)
returns uuid language plpgsql security definer set search_path='' as $$
begin
  if not zg_private.writable(workspace) then
    raise exception 'Subscription required to invite teammates' using errcode='42501';
  end if;
  return zg_private.workspace_team_invite(workspace,recipient,access_role);
end $$;
revoke all on function public.team_invite(uuid,text,public.org_role) from public, anon;
grant execute on function public.team_invite(uuid,text,public.org_role) to authenticated;

-- A free estimate is a single, immutable electricity calculation per verified
-- account. Retries and simultaneous requests return the first accepted result.
create table zg_private.free_electricity_estimates (
  actor uuid primary key references auth.users(id) on delete cascade,
  kwh numeric not null check (kwh between 0.001 and 1e12),
  kg numeric not null,
  created timestamptz not null default now()
);
alter table zg_private.free_electricity_estimates enable row level security;
revoke all on zg_private.free_electricity_estimates from public, anon, authenticated, service_role;

create function public.zg_free_estimate(p_kwh numeric default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); result zg_private.free_electricity_estimates;
begin
  if u is null or not coalesce(zg_private.session_ok(),false) then
    raise exception 'Verified sign-in required' using errcode='42501';
  end if;
  if p_kwh is not null then
    if not (p_kwh between 0.001 and 1e12) then raise exception 'Check electricity quantity' using errcode='22023'; end if;
    -- CEA v22 location-based CO2 figure for FY 2025–26.
    insert into zg_private.free_electricity_estimates(actor,kwh,kg)
      values(u,p_kwh,round(p_kwh * 0.675,6)) on conflict(actor) do nothing;
  end if;
  select * into result from zg_private.free_electricity_estimates where actor=u;
  if not found then return jsonb_build_object('used',false); end if;
  return jsonb_build_object('used',true,'kwh',result.kwh,'kg',result.kg,
    'period','FY 2025–26','source','Central Electricity Authority v22','gas','CO₂');
end $$;
revoke all on function public.zg_free_estimate(numeric) from public, anon;
grant execute on function public.zg_free_estimate(numeric) to authenticated;
notify pgrst,'reload schema';
