-- Invoked by the disposable suite after accounts.py. Its fixture state is
-- synthetic. Savepoint ensures these state checks are rolled back together.
savepoint test_fixtures;
do $$
begin
  if not exists (select from auth.users where email like '%@example.test') or
    exists (select from auth.users where email not like '%@example.test') then
      raise exception 'Expected only local example.test fixtures';
  end if;
  if has_function_privilege('anon','public.report_workpaper(uuid,integer,text,text,jsonb,integer)','execute')
    or has_table_privilege('authenticated','zg_private.report_workpapers','SELECT')
    or has_table_privilege('anon','public.organization_members','SELECT')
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
  if public.report_workpaper(e.org,2025,'test','load') is not null
    then raise exception 'Shared draft exists unexpectedly'; end if;
  if public.report_workpaper(e.org,2025,'test','save','{"text":"first"}')->>'revision' <> '1'
    then raise exception 'Missing shared draft revision'; end if;
  if public.report_workpaper(e.org,2025,'test','save','{"text":"second"}',1)->>'revision' <> '2'
    then raise exception 'Shared draft revision did not advance'; end if;
  begin
    perform public.report_workpaper(e.org,2025,'test','save','{"text":"stale"}',1);
    raise exception 'Stale shared draft overwrote the current revision';
  exception when serialization_failure then null;
  end;
  if public.report_workpaper(e.org,2025,'test','load')->'draft'->>'text' <> 'second'
    then raise exception 'Shared draft content changed unexpectedly'; end if;
  update public.organizations set is_active=false where id=e.org;
  if public.is_org_member(e.uid,e.org) then raise exception 'Inactive organization allowed'; end if;
  begin
    perform public.report_workpaper(e.org,2025,'test','load');
    raise exception 'Inactive organization accessed a shared draft';
  exception when insufficient_privilege then null;
  end;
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

savepoint operations_check;
do $$
declare e record; tab jsonb; id1 uuid; n int;
begin
 if has_function_privilege('anon','public.zg_workspace(text,uuid,jsonb)','execute') or
    has_function_privilege('authenticated','public.zg_receipt(uuid,jsonb)','execute') or
    has_table_privilege('authenticated','zg_private.tickets','select') then raise exception 'unexpected privilege'; end if;
 perform public.zg_contact('Customer','Test','sales@example.test','Reporting pilot','Trial enquiry');
 perform public.zg_count('pricing');
 select s.id sid,m.user_id uid,m.org_id org into strict e
 from auth.sessions s join public.organization_members m on m.user_id=s.user_id
 join auth.mfa_amr_claims a on a.session_id=s.id and a.authentication_method='otp'
 where m.is_active and m.org_role='admin' and exists(select from public.emissions_records where org_id=m.org_id and status<>'rejected')
 order by s.created_at desc limit 1;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',e.uid,'session_id',e.sid)::text,true);
 begin perform public.zg_operations('load');raise exception 'Wrong account';exception when insufficient_privilege then null;end;
 if public.zg_workspace('plan',e.org)->>'state'<>'active' then raise exception 'Expected active fixture subscription';end if;
 perform public.zg_workspace('schedule',e.org,'{"reminder":true,"schedule":true}');
 perform zg_private.maintain(); select count(*) into n from zg_private.archives;
 perform zg_private.maintain();
 if n=0 or n<>(select count(*) from zg_private.archives) or not exists(select from zg_private.monthly_alerts where org=e.org) then raise exception 'Missing or duplicate daily schedule'; end if;
 select id into strict id1 from zg_private.archives where org=e.org limit 1;
 if jsonb_array_length(public.zg_workspace('read',e.org,jsonb_build_object('id',id1))->'rows')<1 then raise exception 'No backup data';end if;
 update zg_private.subscription_access set paid_until=now()-interval '1 second' where org=e.org;
 if public.zg_workspace('plan',e.org)->>'state'<>'expired' then raise exception 'Expired subscription still active';end if;
 begin update public.emissions_records set org_id=e.org where org_id=e.org;raise exception 'Unexpected edit';exception when insufficient_privilege then null;end;
 insert into public.business_subscriptions(org_id,plan_id,subscription_id,cadence,paid_until,paid_count,provider_state)
 values(e.org,'plan_Example','sub_Example','yearly',now()+interval '365 days',1,'active') returning id into id1;
 perform public.zg_receipt(id1,'{"payment_id":"pay_Example","subscription_id":"sub_Example","issued":1780000000,"amount":2999000,"refunded":0}');
 if public.zg_workspace('plan',e.org)->>'state'<>'active' or jsonb_array_length(public.zg_workspace('settings',e.org)->'receipts')<>1 then raise exception 'Missing paid access';end if;
 if has_function_privilege('anon','public.zg_owner_profile()','execute')
    or has_function_privilege('authenticated','zg_private.owner_session()','execute')
    or has_table_privilege('authenticated','zg_private.owner_identity','select')
    or public.zg_owner_profile() is not null then raise exception 'Owner privacy failed';end if;
 -- Synthetic Google provider claims in the disposable stack. No network requests.
 update auth.users set email='former-owner@example.test',raw_app_meta_data='{"provider":"google"}' where id=e.uid;
 update auth.identities set provider='google',identity_data=identity_data||'{"email":"former-owner@example.test","email_verified":true}'::jsonb where user_id=e.uid;
 update auth.mfa_amr_claims set authentication_method='oauth' where session_id=e.sid;
 if public.zg_owner_profile() is not null then raise exception 'Other Google account accepted';end if;
 update auth.mfa_amr_claims set authentication_method='otp' where session_id=e.sid;
 update auth.users set email='zerograph.in@gmail.com',raw_app_meta_data='{"provider":"google"}' where id=e.uid;
 update auth.identities set provider='google',identity_data=identity_data||'{"email":"zerograph.in@gmail.com","email_verified":true}'::jsonb where user_id=e.uid;
 if zg_private.owner_session() then raise exception 'OTP cannot open operations';end if;
 update auth.mfa_amr_claims set authentication_method='oauth' where session_id=e.sid;
 update auth.identities set identity_data=identity_data||'{"email_verified":false}'::jsonb where user_id=e.uid;
 if public.zg_owner_profile() is not null then raise exception 'Unverified identity accepted';end if;
 update auth.identities set identity_data=identity_data||'{"email_verified":true}'::jsonb where user_id=e.uid;
 if public.zg_owner_profile() is distinct from '{"name":"JK Singh","email":"zerograph.in@gmail.com"}'::jsonb then raise exception 'Wrong owner';end if;
 if not exists(select from zg_private.owner_identity where principal=e.uid and bound is not null) then raise exception 'No binding';end if;
 update zg_private.owner_identity set principal=gen_random_uuid();
 if public.zg_owner_profile() is not null then raise exception 'Existing binding ignored';end if;
 update zg_private.owner_identity set principal=e.uid;
 tab:=public.zg_operations('load');
 if (tab->'stats'->>'leads')::int<>1 or (tab->'stats'->>'mrr')::numeric<>29990.0/12 then raise exception 'Wrong metrics';end if;
 perform public.zg_operations('ticket',jsonb_build_object('id',tab->'tickets'->0->>'id','phase','closed'));
 perform public.zg_operations('review','{"kind":"factor","subject":"Grid","notes":"rechecked","source":"CEA v22","review_on":"2027-12-01"}');
 if jsonb_array_length(public.zg_operations('load')->'actions')<>3 then raise exception 'Missing audit';end if;
end $$;
rollback to operations_check;
\echo PASS owner is JK Singh, anonymous and wrong Google account denied, unverified identity and OTP denied, verified identity bound once, mismatched principal denied
\echo PASS daily snapshots, reminder, subscription expiry, annual payment and MRR, receipt, Google-only owner, ticket, review and audit
