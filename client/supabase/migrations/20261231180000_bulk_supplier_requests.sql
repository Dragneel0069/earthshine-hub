create function public.create_supplier_requests(org uuid, fy integer, invitations jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  entry jsonb;
  address text;
  firm_name text;
  activity text;
  created_count integer := 0;
  skipped_count integer := 0;
begin
  if not coalesce(zg_private.session_ok(), false) or actor is null or org is null or fy is null or fy not between 2019 and 2100
     or not coalesce(public.has_org_role(actor, org, 'admin'), false)
     or not coalesce(public.has_permission(actor, org, 'can_generate_reports'), false)
     or not coalesce(public.has_permission(actor, org, 'can_edit_emissions'), false)
  then raise exception 'Administrator report access required' using errcode = '42501'; end if;

  if jsonb_typeof(invitations) is distinct from 'array'
     or octet_length(invitations::text) > 90000
  then raise exception 'Upload up to 50 supplier requests'; end if;
  if jsonb_array_length(invitations) not between 1 and 50
  then raise exception 'Upload between 1 and 50 supplier requests'; end if;

  -- Use the same lock as individually created requests.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(org::text || fy::text, 0));
  for entry in select value from jsonb_array_elements(invitations) loop
    if jsonb_typeof(entry->'email') is distinct from 'string'
       or jsonb_typeof(entry->'firm') is distinct from 'string'
       or jsonb_typeof(entry->'topic') is distinct from 'string'
    then raise exception 'Each request needs an email, company and requested activity'; end if;
    address := lower(btrim(entry->>'email'));
    firm_name := btrim(entry->>'firm');
    activity := btrim(entry->>'topic');
    if exists (
      select from auth.users u
      join public.organization_members m on m.user_id = u.id
      where lower(u.email) = address and m.org_id = org
        and m.is_active and m.accepted_at is not null
    ) then raise exception 'Supplier recipients must be outside the organization' using errcode = '42501'; end if;
    if exists (
      select from zg_private.exchanges x
      where x.org = create_supplier_requests.org and x.fy = create_supplier_requests.fy
        and x.kind = 'supplier' and x.revoked is null and x.expires > now()
        and x.recipient = address and btrim(x.firm) = firm_name and btrim(x.topic) = activity
    ) then
      skipped_count := skipped_count + 1;
    else
      perform public.report_workspace('invite', jsonb_build_object(
        'org', org, 'year', fy, 'kind', 'supplier',
        'email', address, 'firm', firm_name, 'topic', activity
      ));
      created_count := created_count + 1;
    end if;
  end loop;
  return jsonb_build_object('created', created_count, 'skipped', skipped_count);
end;
$$;
revoke all on function public.create_supplier_requests(uuid, integer, jsonb) from public, anon;
grant execute on function public.create_supplier_requests(uuid, integer, jsonb) to authenticated;
notify pgrst, 'reload schema';
