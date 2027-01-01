-- Workspace drafts are private to paid members with report permissions.
create table zg_private.report_workpapers (
  org uuid not null references public.organizations(id) on delete cascade,
  fy integer not null check (fy between 2019 and 2100),
  kind text not null check (kind ~ '^[a-z0-9-]{1,80}$'),
  revision integer not null default 1 check (revision > 0),
  draft jsonb not null check (jsonb_typeof(draft) in ('object','array') and octet_length(draft::text) <= 262144),
  edited_by uuid references auth.users(id) on delete set null,
  edited_at timestamptz not null default now(),
  primary key (org, fy, kind)
);

alter table zg_private.report_workpapers enable row level security;
revoke all on zg_private.report_workpapers from public, anon, authenticated, service_role;

create function public.report_workpaper(
  workspace uuid,
  financial_year integer,
  workpaper text,
  operation text,
  payload jsonb default null,
  expected_revision integer default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  saved zg_private.report_workpapers;
begin
  if actor is null or not coalesce(public.has_permission(actor, workspace, 'can_generate_reports'), false) then
    raise exception 'Workspace reporting access required' using errcode = '42501';
  end if;
  if financial_year is null or financial_year not between 2019 and 2100
     or workpaper is null or workpaper !~ '^[a-z0-9-]{1,80}$' then
    raise exception 'Invalid workpaper' using errcode = '22023';
  end if;

  if operation = 'load' then
    select * into saved from zg_private.report_workpapers
    where org = workspace and fy = financial_year and kind = workpaper;
    if not found then return null; end if;
  elsif operation = 'save' then
    if not coalesce(public.has_permission(actor, workspace, 'can_edit_emissions'), false) then
      raise exception 'Workspace edit access required' using errcode = '42501';
    end if;
    if payload is null or jsonb_typeof(payload) not in ('object','array') or octet_length(payload::text) > 262144
       or (expected_revision is not null and expected_revision < 1) then
      raise exception 'Invalid shared draft or revision' using errcode = '22023';
    end if;
    if expected_revision is null then
      insert into zg_private.report_workpapers (org, fy, kind, draft, edited_by)
      values (workspace, financial_year, workpaper, payload, actor)
      on conflict (org, fy, kind) do nothing
      returning * into saved;
    else
      update zg_private.report_workpapers
      set draft = payload, revision = revision + 1, edited_by = actor, edited_at = now()
      where org = workspace and fy = financial_year and kind = workpaper and revision = expected_revision
      returning * into saved;
    end if;
    if not found then
      raise exception 'Shared draft changed. Load the latest version before saving.' using errcode = '40001';
    end if;
  else
    raise exception 'Invalid workpaper operation' using errcode = '22023';
  end if;

  return jsonb_build_object('revision', saved.revision, 'draft', saved.draft);
end $$;

revoke all on function public.report_workpaper(uuid, integer, text, text, jsonb, integer) from public, anon;
grant execute on function public.report_workpaper(uuid, integer, text, text, jsonb, integer) to authenticated;
notify pgrst, 'reload schema';
