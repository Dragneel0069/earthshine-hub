-- Invoked by the disposable suite after accounts.py. Its fixture state is
-- synthetic. Savepoint ensures these state checks are rolled back together.
savepoint test_fixtures;
do $$
begin
  if not exists (select from auth.users where email like '%@example.test') or
    exists (select from auth.users where email not like '%@example.test') then
      raise exception 'Expected only local example.test fixtures';
  end if;
  if has_table_privilege('anon','public.organization_members','SELECT')
    or has_table_privilege('authenticated','public.organization_members','UPDATE')
    or has_table_privilege('authenticated','zg_private.invites','SELECT')
    or has_column_privilege('authenticated','public.profiles','platform_role','UPDATE')
    or has_column_privilege('authenticated','public.emissions_records','created_by','UPDATE')
    or has_column_privilege('authenticated','public.emissions_records','org_id','UPDATE')
    or has_column_privilege('authenticated','public.emissions_records','status','UPDATE')
    or has_table_privilege('authenticated','public.credit_orders','INSERT')
    or has_table_privilege('authenticated','public.reports','UPDATE')
    or has_table_privilege('authenticated','public.ledger','DELETE')
    or has_function_privilege('anon','public.team_list(uuid)','execute')
    or exists(select from pg_proc p where p.pronamespace='public'::regnamespace
        and p.proname in ('log_to_ledger','log_security_event','approve_emission','approve_report',
          'mark_order_paid','complete_retirement','lock_report','initiate_order')
        and has_function_privilege('authenticated',p.oid,'execute'))
    then raise exception 'Unexpected client privilege'; end if;
end $$;

-- Use the dummy editor created through Auth and PostgREST.
do $$
declare e record;
begin
  select s.id sid,m.id mid,m.user_id uid,m.org_id org into strict e
  from auth.sessions s join public.organization_members m on m.user_id=s.user_id
  join auth.mfa_amr_claims a on a.session_id=s.id and a.authentication_method='otp'
  where m.is_active and m.org_role='editor' order by s.created_at desc limit 1;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',e.uid,'session_id',e.sid)::text,true);
  if public.has_permission(e.uid,e.org,'can_edit_emissions') is not true then raise exception 'Missing fixture editor'; end if;
  update public.organizations set is_active=false where id=e.org;
  if public.is_org_member(e.uid,e.org) then raise exception 'Inactive organization allowed'; end if;
  update public.organizations set is_active=true where id=e.org;
  update public.organization_members set accepted_at=null where id=e.mid;
  if public.has_permission(e.uid,e.org,'can_view_emissions') then raise exception 'Unaccepted membership allowed'; end if;
  update public.organization_members set accepted_at=now(),org_role='viewer' where id=e.mid;
  if public.has_permission(e.uid,e.org,'can_edit_emissions') then raise exception 'Viewer can edit'; end if;
  update auth.sessions set not_after=now()-interval '1 second' where id=e.sid;
  if public.workspace_session() then raise exception 'Expired session allowed'; end if;
  update auth.sessions set not_after=null where id=e.sid;
  update auth.users set banned_until=now()+interval '1 day' where id=e.uid;
  if public.workspace_session() then raise exception 'Suspended account allowed'; end if;
end $$;
rollback to test_fixtures;
\echo PASS grants, organization suspension, pending membership, viewer permissions, session expiry and account suspension

savepoint billing_fixtures;
do $$
declare org uuid;
begin
  if has_table_privilege('anon','public.business_subscriptions','SELECT')
     or has_table_privilege('authenticated','public.business_subscriptions','SELECT')
     or has_table_privilege('authenticated','public.business_subscriptions','INSERT')
     or has_any_column_privilege('authenticated','public.business_subscriptions','UPDATE')
     or has_table_privilege('authenticated','public.business_subscriptions','DELETE')
     then raise exception 'Billing data accessible to a browser'; end if;
  select id into strict org from public.organizations limit 1;
  set local role service_role;
  insert into public.business_subscriptions (org_id, plan_id) values(org,'plan_ExampleOnly');
  begin
    insert into public.business_subscriptions (org_id, plan_id) values(org,'plan_ExampleOnly');
    raise exception 'Overlapping checkout allowed';
  exception when unique_violation then null;
  end;
  update public.business_subscriptions set subscription_id='sub_ExampleOnly',closed_at=now() where org_id=org;
  insert into public.business_subscriptions (org_id, plan_id) values(org,'plan_ExampleOnly');
  reset role;
end $$;
rollback to billing_fixtures;
\echo PASS billing privacy, checkout reservation and renewal after closure
