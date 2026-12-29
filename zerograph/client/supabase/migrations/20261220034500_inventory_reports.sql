-- Append-only source documents and frozen organizational inventories. No replay of historical DDL.
set local lock_timeout='5s';
create table if not exists zg_private.report_setup (
  org uuid references public.organizations(id), fy int, profile jsonb not null,
  primary key(org,fy)
);
create table if not exists zg_private.documents (
  id uuid primary key default gen_random_uuid(), org uuid not null references public.organizations(id),
  actor uuid not null, created timestamptz not null default now(), name text not null,
  media text not null, content bytea not null check(octet_length(content) between 5 and 4194304),
  fingerprint text generated always as (encode(sha256(content),'hex')) stored
);
create table if not exists zg_private.proof (
  activity uuid primary key references public.emissions_records(id) on delete cascade,
  org uuid not null, bound timestamptz not null, info jsonb not null
);
create table if not exists zg_private.issues (
 id uuid primary key default gen_random_uuid(), org uuid not null references public.organizations(id), fy int not null, version int not null,
 maker uuid not null, author text not null, submitted timestamptz not null default now(),
 state text not null check(state in ('review','returned','issued','superseded','revoked')),
 snapshot jsonb not null, digest text not null, reviewer uuid, approved_by text, issued timestamptz,
 file_id uuid references zg_private.documents(id), signature text, public_key text,
 reason text, changed timestamptz not null default now(),unique(org,fy,version)
);
create unique index if not exists one_review_per_inventory on zg_private.issues(org,fy) where state='review';
create unique index if not exists one_release_per_inventory on zg_private.issues(org,fy) where state='issued';
-- Curated by the service operator after independently checking scope and accreditation.
-- Being invited by a customer does not qualify an auditor.
create table if not exists zg_private.verifiers (
 email text primary key, body text not null, accreditation text not null, scope text not null,
 valid_until date not null, enabled boolean not null default false
);
create table if not exists zg_private.exchanges (
 id uuid primary key default gen_random_uuid(),org uuid not null references public.organizations(id),fy int not null,
 kind text not null check(kind in ('audit','supplier')), report uuid references zg_private.issues(id),
 recipient text not null, firm text not null, topic text not null, actor uuid not null, created timestamptz default now(),
 expires timestamptz not null default now()+interval '30 days', revoked timestamptz,
 response jsonb, response_by uuid, responded timestamptz, decision text, decided_by uuid, decided timestamptz
);
create index if not exists exchange_mail on zg_private.exchanges(recipient);
create index if not exists exchange_org on zg_private.exchanges(org,fy);
do $$
declare t text;
begin
 foreach t in array array['report_setup','documents','proof','issues','verifiers','exchanges'] loop
 execute format('alter table zg_private.%I enable row level security',t);
 execute format('revoke all on table zg_private.%I from public,anon,authenticated',t);
 end loop;
end $$;

create or replace function zg_private.document(o uuid, f jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare b bytea; d zg_private.documents;
begin
 if length(f->>'data')>5592408 then raise exception 'Maximum file size is 4 MiB'; end if;
 b:=decode(f->>'data','base64');
 if not coalesce((f->>'media'='application/pdf' and substring(b from 1 for 5)=decode('255044462d','hex')) or
    (f->>'media'='image/png' and substring(b from 1 for 8)=decode('89504e470d0a1a0a','hex')) or
    (f->>'media'='image/jpeg' and substring(b from 1 for 3)=decode('ffd8ff','hex')),false)
 then raise exception 'Upload a valid PDF, PNG or JPEG'; end if;
 insert into zg_private.documents(org,actor,name,media,content) values(o,auth.uid(),left(f->>'name',145),f->>'media',b) returning * into d;
 return jsonb_build_object('id',d.id,'name',d.name,'hash',d.fingerprint,'media',d.media,'at',d.created);
end $$;

create or replace function zg_private.inventory(o uuid,y int) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('org',a.name,'year',y,'profile',p.profile,
 'baseline',(select case when count(*)>0 then jsonb_build_array(
    coalesce(sum(co2e_kg) filter(where scope=1),0)/1000,
    coalesce(sum(co2e_kg) filter(where scope=2),0)/1000,
    coalesce(sum(co2e_kg) filter(where scope=3),0)/1000) end
    from public.emissions_records where org_id=o and reporting_year=nullif(p.profile->>'base','')::int and status<>'rejected'),
 'rows',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'date',e.reporting_period_start,
  'end',e.reporting_period_end,'site',coalesce(e.facility_location,''),'quantity',e.activity_data,'kg',e.co2e_kg,
  'note',coalesce(e.notes,''),'status',e.status,'updated',e.updated_at,
  'factor',jsonb_build_object('key',coalesce(e.sub_category,'legacy'),'label',coalesce(e.source,e.category),
   'scope',e.scope,'category',e.category,'unit',e.activity_unit,'rate',e.emission_factor,'source',coalesce(e.emission_factor_source,'')),
  'proof',b.info) order by e.reporting_period_start,e.id)
  from public.emissions_records e left join zg_private.proof b on b.activity=e.id and b.org=e.org_id and b.bound=e.updated_at
  where e.org_id=o and e.reporting_year=y and e.status<>'rejected'),'[]'))
 from public.organizations a left join zg_private.report_setup p on p.org=a.id and p.fy=y where a.id=o
$$;

create or replace function zg_private.version(i zg_private.issues) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',i.id,'version',i.version,'maker',i.author,'submitted',i.submitted,'state',i.state,
  'reviewer',i.approved_by,'issued',i.issued,'reason',i.reason,'digest',i.digest,'mine',i.maker=auth.uid(),
  'fileHash',(select fingerprint from zg_private.documents where id=i.file_id))
$$;

create or replace function public.report_workspace(task text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare
 u uuid:=auth.uid(); mail text; o uuid:=(args->>'org')::uuid; y int:=(args->>'year')::int; rid uuid:=(args->>'id')::uuid;
 i zg_private.issues; x zg_private.exchanges; ev public.emissions_records; d zg_private.documents;
 data jsonb; info jsonb; file jsonb; kind text; rcpt text; external boolean:=false; admin boolean; k int; ticket uuid;
begin
 if not coalesce(zg_private.session_ok(),false) then raise exception 'Verified sign-in required' using errcode='42501'; end if;
 select lower(email) into strict mail from auth.users where id=u;
 if task='inbox' then
   return coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'org',a.name,'year',t.fy,'kind',t.kind,'firm',t.firm,'topic',t.topic,'expires',t.expires,
      'report',t.report,'submitted',t.responded,'decision',t.decision) order by t.created desc)
     from zg_private.exchanges t join public.organizations a on a.id=t.org and a.is_active
     left join zg_private.issues q on q.id=t.report
     where t.recipient=mail and t.expires>now() and t.revoked is null and (t.kind='supplier' or q.state='issued')
     and not public.is_org_member(u,t.org)), '[]');
 end if;

 if args ? 'ticket' then
   ticket:=(args->>'ticket')::uuid;
   select * into x from zg_private.exchanges where id=ticket and recipient=mail and revoked is null and expires>now() for update;
   if not found or not exists(select from public.organizations where id=x.org and is_active)
     or public.is_org_member(u,x.org) or x.actor=u
     or (x.kind='audit' and not exists(select from zg_private.issues where id=x.report and state='issued' and maker<>u and reviewer<>u))
     then raise exception 'Request unavailable' using errcode='42501'; end if;
   external:=true; o:=x.org; y:=x.fy;
   if task='respond' then
     if x.responded is not null then raise exception 'Response already filed'; end if;
     data:=args->'response';
     if jsonb_typeof(data) is distinct from 'object' or octet_length(data::text)>12000
        or coalesce(length(btrim(data->>'note')),0)<8 then raise exception 'Response and basis required'; end if;
     file:=zg_private.document(o,args->'file');
     if x.kind='audit' then
        if not coalesce(data->>'opinion' in ('findings','qualified','unmodified') and (data->>'opinion'='findings' or
          (file->>'media'='application/pdf' and data->>'level' in ('limited','reasonable') and length(btrim(data->>'criteria'))>=4)),false)
          then raise exception 'Provide a PDF statement with scope, criteria and assurance level'; end if;
        info:=jsonb_build_object('opinion',data->>'opinion','level',data->>'level','criteria',data->>'criteria','note',data->>'note','file',file,
          'provider',(select jsonb_build_object('body',v.body,'accreditation',v.accreditation,'scope',v.scope)
                from zg_private.verifiers v where v.email=mail and v.enabled and v.valid_until>=current_date));
     else
        if not coalesce((data->>'date')::date between make_date(y,4,1) and least(current_date,make_date(y+1,3,31))
          and (data->>'quantity')::numeric>0 and (data->>'quantity')::numeric<=1e12
          and (data->>'rate')::numeric between 0 and 1e8 and length(btrim(data->>'unit')) between 1 and 40
          and (data->>'category')::int between 1 and 15 and length(btrim(data->>'site')) between 1 and 100
          and data->>'source' ~ '20[0-9]{2}',false) then raise exception 'Check supplier fields and factor year'; end if;
        info:=jsonb_build_object('date',data->>'date','quantity',(data->>'quantity')::numeric,'rate',(data->>'rate')::numeric,'source',data->>'source',
         'unit',data->>'unit','category',(data->>'category')::int,'site',data->>'site','note',data->>'note','file',file);
     end if;
     update zg_private.exchanges set responded=now(),response_by=u,response=info where id=ticket;
     perform public.log_to_ledger(o,'report_request',ticket,'responded');
     return '{"ok":true}';
   end if;
   if task not in ('view','pdf','file') or x.kind<>'audit' then raise exception 'Invitation scope exceeded' using errcode='42501'; end if;
   rid:=x.report;
 else
   if not coalesce(public.has_permission(u,o,'can_generate_reports'),false) or y is null or y not between 2019 and 2100
    then raise exception 'Report access required' using errcode='42501'; end if;
   admin:=public.has_org_role(u,o,'admin');
 end if;

 if task in ('view','pdf','prepare','return','revoke') then
   select * into i from zg_private.issues where id=rid and org=o and fy=y;
   if not found then raise exception 'Version unavailable'; end if;
   if task='view' then return jsonb_build_object('meta',zg_private.version(i),'pack',i.snapshot); end if;
   if task='pdf' then
      select * into strict d from zg_private.documents where id=i.file_id and org=o;
      return jsonb_build_object('name',d.name,'media',d.media,'data',encode(d.content,'base64'),'hash',d.fingerprint);
   end if;
   if task='prepare' then
     if not admin or i.state<>'review' or i.maker=u then raise exception 'A different administrator must approve this report'; end if;
     if i.snapshot is distinct from zg_private.inventory(o,y) then raise exception 'Inventory changed. Return it for a new review.'; end if;
     return jsonb_build_object('pack',i.snapshot,'meta',zg_private.version(i)||jsonb_build_object('reviewer',mail,'issued',now()),'user',u);
   end if;
   if not admin or coalesce(length(btrim(args->>'reason')),0) not between 5 and 600 then raise exception 'Administrator and reason required'; end if;
   update zg_private.issues set state=case when task='return' then 'returned' else 'revoked' end,reason=args->>'reason',changed=now()
     where id=i.id and ((task='return' and state='review') or (task='revoke' and state='issued'));
   if not found then raise exception 'Status changed'; end if;
   perform public.log_to_ledger(o,'inventory',i.id,task,null,null,jsonb_build_object('reason',args->>'reason'));
   return '{"ok":true}';
 end if;
 if task='file' then
   select * into strict d from zg_private.documents where id=(args->>'fileId')::uuid and org=o;
   if external and not exists(select from zg_private.issues j cross join lateral jsonb_array_elements(j.snapshot->'rows') r
     where j.id=x.report and j.state='issued' and r->'proof'->>'id'=d.id::text)
     then raise exception 'File outside engagement' using errcode='42501'; end if;
   return jsonb_build_object('name',d.name,'media',d.media,'data',encode(d.content,'base64'),'hash',d.fingerprint);
 end if;

 if task='load' then
  return jsonb_build_object('pack',zg_private.inventory(o,y),
    'versions',coalesce((select jsonb_agg(zg_private.version(j) order by j.version desc) from zg_private.issues j where j.org=o and j.fy=y),'[]'),
    'requests',coalesce((select jsonb_agg(to_jsonb(t)-'actor'-'response_by'-'decided_by' order by t.created desc) from zg_private.exchanges t where t.org=o and t.fy=y),'[]'));
 end if;
 if not coalesce(public.has_permission(u,o,'can_edit_emissions'),false) then raise exception 'Editor required' using errcode='42501'; end if;
 -- Serialize annual version allocation and contributor decisions.
 perform pg_advisory_xact_lock(hashtextextended(o::text||y::text,0));
 if task='profile' then
    data:=args->'profile';
    if jsonb_typeof(data) is distinct from 'object' or octet_length(data::text)>150000 or
       not coalesce(((data->>'base')='' or nullif(data->>'base','')::int between 2019 and y-1) and jsonb_array_length(data->'screening')=15
       and jsonb_typeof(data->'requirements')='array',false) then raise exception 'Check reporting setup and base year'; end if;
    if exists (select from unnest(array['legal','sector','method','boundary','exclusions','uncertainty','gwp','marketNote','reduction','baseNote','revenue','ppp','staff','production','unit','market','target','base']) field
        where jsonb_typeof(data->field) is distinct from 'string' or length(data->>field)>1500)
       or exists(select from jsonb_array_elements(data->'screening') z where jsonb_typeof(z)<>'string' or length(z::text)>1502)
       or exists(select from jsonb_array_elements(data->'requirements') z where jsonb_typeof(z->'site') is distinct from 'string'
       or jsonb_typeof(z->'label') is distinct from 'string' or coalesce(z->'scope' not in ('1'::jsonb,'2'::jsonb,'3'::jsonb),true)
       or jsonb_typeof(z->'due') is distinct from 'array' or exists(select from jsonb_array_elements(z->'due') m where m::text !~ '^([0-9]|10|11)$'))
       then raise exception 'Invalid reporting profile'; end if;
    insert into zg_private.report_setup values(o,y,data) on conflict(org,fy) do update set profile=excluded.profile;
    perform public.log_to_ledger(o,'report_profile',o,'updated',null,null,jsonb_build_object('fy',y,'digest',encode(sha256(convert_to(data::text,'UTF8')),'hex')));
 elsif task='proof' then
    select * into strict ev from public.emissions_records where id=rid and org_id=o and reporting_year=y and status<>'rejected' for update;
    if ev.updated_at is distinct from (args->>'updated')::timestamptz then raise exception 'Activity changed. Refresh first.'; end if;
    kind:=args->>'kind';
    k:=nullif(args->>'category','')::int;
    if ev.scope=3 and not coalesce(k between 1 and 15,false) then raise exception 'Scope 3 category required'; end if;
    if kind in ('primary','secondary') then file:=zg_private.document(o,args->'file');
    elsif kind='estimate' and length(btrim(args->>'note'))>=10 then file:='{}';
    else raise exception 'Document or estimate basis required'; end if;
    info:=file||jsonb_build_object('note',left(coalesce(args->>'note',''),1500),'kind',kind,'category',k);
    insert into zg_private.proof values(rid,o,ev.updated_at,info) on conflict(activity) do update set bound=excluded.bound,info=excluded.info;
    perform public.log_to_ledger(o,'evidence',rid,'linked',null,null,info-'note');
 elsif task='submit' then
    data:=zg_private.inventory(o,y);
    if data->'profile'='null' or jsonb_array_length(data->'rows')=0 or exists(
      select from jsonb_array_elements(data->'rows') r where r->'proof'='null') then raise exception 'Save setup and document all activities'; end if;
    insert into zg_private.issues(org,fy,version,maker,author,state,snapshot,digest)
     values(o,y,coalesce((select max(version)+1 from zg_private.issues where org=o and fy=y),1),u,mail,'review',data,encode(sha256(convert_to(data::text,'UTF8')),'hex')) returning * into i;
    perform public.log_to_ledger(o,'inventory',i.id,'submitted',null,null,jsonb_build_object('version',i.version,'digest',i.digest));
    return zg_private.version(i);
 elsif task='invite' then
    kind:=args->>'kind';rcpt:=lower(btrim(args->>'email'));
    if not admin or not coalesce(kind in ('audit','supplier') and length(btrim(args->>'firm')) between 2 and 130 and
        length(btrim(args->>'topic')) between 3 and 200 and length(rcpt)<=254 and rcpt ~ '^[^ @]+@[^ @]+[.][^ @]+$' and rcpt<>mail,false)
     then raise exception 'Administrator, external email, organization and scope required'; end if;
    if kind='audit' and not exists(select from zg_private.issues where org=o and fy=y and id=rid and state='issued') then raise exception 'Choose a current issued report'; end if;
    insert into zg_private.exchanges(org,fy,kind,report,recipient,firm,topic,actor)
     values(o,y,kind,case when kind='audit' then rid end,rcpt,args->>'firm',args->>'topic',u) returning id into ticket;
    perform public.log_to_ledger(o,'report_request',ticket,'invited');
 elsif task in ('withdraw','accept','decline') then
    if not admin then raise exception 'Administrator required'; end if;
    select * into strict x from zg_private.exchanges where id=rid and org=o and fy=y and revoked is null for update;
    if task='withdraw' then update zg_private.exchanges set revoked=now() where id=x.id;
    else
      if x.kind<>'supplier' or x.response is null or x.decision is not null then raise exception 'No open supplier submission'; end if;
      if task='accept' then
        data:=x.response;
        insert into public.emissions_records(org_id,created_by,scope,category,sub_category,source,activity_data,activity_unit,emission_factor,
         emission_factor_source,co2e_kg,facility_location,reporting_period_start,reporting_period_end,reporting_year,status,notes)
         values(o,u,3,'Supplier disclosure','supplier',x.topic,(data->>'quantity')::numeric,data->>'unit',(data->>'rate')::numeric,data->>'source',
          (data->>'quantity')::numeric*(data->>'rate')::numeric,data->>'site',(data->>'date')::date,(data->>'date')::date,y,'draft',x.firm||' · '||(data->>'note')) returning * into ev;
        insert into zg_private.proof values(ev.id,o,ev.updated_at,(data->'file')||jsonb_build_object('kind','primary','note',data->>'note','category',data->'category','partner',x.firm));
      end if;
      update zg_private.exchanges set decision=task,decided_by=u,decided=now() where id=rid;
    end if;
    perform public.log_to_ledger(o,'report_request',rid,task);
 else raise exception 'Unknown action'; end if;
 return '{"ok":true}';
end $$;

-- Only the deployed issuer can register a PDF. The public client cannot supply
-- the bytes, issue date, totals or signature to the admin approval API.
create or replace function public.seal_inventory(payload jsonb) returns jsonb
language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare i zg_private.issues; doc uuid; b bytea; who uuid:=(payload->>'user')::uuid; stamp timestamptz:=(payload->>'issued')::timestamptz;
begin
 select * into strict i from zg_private.issues where id=(payload->>'id')::uuid;
 perform pg_advisory_xact_lock(hashtextextended(i.org::text||i.fy::text,0));
 select * into strict i from zg_private.issues where id=(payload->>'id')::uuid and state='review' for update;
 if who=i.maker or not exists(select from public.organization_members m join public.organizations a on a.id=m.org_id join auth.users au on au.id=m.user_id
   where m.org_id=i.org and m.user_id=who and m.org_role='admin' and m.accepted_at is not null and m.is_active and a.is_active
    and lower(au.email)=payload->>'reviewer' and au.deleted_at is null) then raise exception 'Approval denied'; end if;
 if i.snapshot is distinct from zg_private.inventory(i.org,i.fy) or not coalesce(i.digest=payload->>'digest'
   and stamp between now()-interval '3 minutes' and now()+interval '10 seconds' and length(payload->>'signature')=128
   and length(payload->>'key')=130,false) then raise exception 'Review changed or expired'; end if;
 b:=decode(payload->>'pdf','base64');
 if substring(b from 1 for 5)<>decode('255044462d','hex') then raise exception 'Invalid document'; end if;
 insert into zg_private.documents(org,actor,name,media,content) values(i.org,who,'ZeroGraph-'||i.id||'.pdf','application/pdf',b) returning id into doc;
 update zg_private.issues set state='superseded',changed=now() where org=i.org and fy=i.fy and state='issued';
 update zg_private.issues set state='issued',reviewer=who,approved_by=payload->>'reviewer',issued=stamp,
   file_id=doc,public_key=payload->>'key',signature=payload->>'signature',changed=now() where id=i.id;
 insert into public.ledger(org_id,entity_type,entity_id,action,performed_by,metadata) values(i.org,'inventory',i.id,'issued',who,jsonb_build_object('version',i.version,'sha256',encode(sha256(b),'hex')));
 return jsonb_build_object('id',i.id,'state','issued');
end $$;

-- Only non-identifying issuance data is available via an unguessable report ID.
create or replace function public.verify_inventory(report_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',i.id,'year',i.fy,'version',i.version,'status',i.state,'issued',i.issued,'sha256',d.fingerprint,
   'signature',i.signature,'key',i.public_key,'digest',i.digest,
   'assurance',case when exists(select from zg_private.exchanges x join zg_private.verifiers v on x.recipient=v.email
     where x.report=i.id and i.state='issued' and x.revoked is null and v.enabled and x.response->>'opinion'='unmodified'
      and x.response->'provider'->>'accreditation'=v.accreditation and v.valid_until>=x.responded::date)
      then 'statement' else 'none' end)
 from zg_private.issues i join zg_private.documents d on d.id=i.file_id and d.org=i.org
 where i.id=report_id and i.state in ('issued','superseded','revoked')
$$;
revoke all on function zg_private.document(uuid,jsonb),zg_private.inventory(uuid,int),zg_private.version(zg_private.issues),
 public.seal_inventory(jsonb),public.verify_inventory(uuid),public.report_workspace(text,jsonb) from public,anon,authenticated;
grant execute on function public.seal_inventory(jsonb) to service_role;
grant execute on function public.report_workspace(text,jsonb) to authenticated;
grant execute on function public.verify_inventory(uuid) to anon,authenticated;
notify pgrst,'reload schema';
