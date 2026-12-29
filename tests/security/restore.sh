#!/usr/bin/env bash
# Called by run.sh, whose EXIT trap tears down both databases.
set -euo pipefail
[[ $1 =~ ^zg-test-[a-f0-9]{12}$ ]]
stack=(docker compose -f tests/security/compose.yml -p "$1")
source_db=("${stack[@]}" exec -T pg)
target_db=("${stack[@]}" exec -T restore)
sql=(psql -XqAt -U postgres -v ON_ERROR_STOP=1)

"${source_db[@]}" "${sql[@]}" <<'SQL'
do $$
declare fixture record;
begin
  if exists (select from auth.users where email is null or email not like '%@example.test') then
    raise exception 'Expected only disposable identities';
  end if;
  select e.*, m.user_id, s.id as sid into strict fixture
  from public.emissions_records e
  join public.organization_members m on m.org_id=e.org_id and m.org_role='admin' and m.is_active
  join auth.sessions s on s.user_id=m.user_id
  join auth.mfa_amr_claims a on a.session_id=s.id and a.authentication_method='otp'
  where e.status<>'rejected' order by s.created_at desc limit 1;
  perform set_config('request.jwt.claims',jsonb_build_object(
    'sub',fixture.user_id,'session_id',fixture.sid)::text,true);
  perform public.report_workspace('proof',jsonb_build_object(
    'org',fixture.org_id,'year',fixture.reporting_year,'id',fixture.id,
    'updated',fixture.updated_at,'kind','primary','category',1,
    'file',jsonb_build_object('name','fixture.png','media','image/png',
      'data','iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=')));
  perform zg_private.maintain();
end $$;
SQL

# Compare ordered row digests without printing identities or document contents.
manifest() {
  "${stack[@]}" exec -T "$1" "${sql[@]}" <<'SQL'
do $$
begin
  if not exists (select from zg_private.archives)
     or not exists (
       select from zg_private.documents d
       join zg_private.proof p on p.info->>'id'=d.id::text and p.org=d.org
       join public.emissions_records e on e.id=p.activity and e.org_id=p.org and e.updated_at=p.bound
       where d.name='fixture.png' and p.info->>'hash'=encode(sha256(d.content),'hex'))
     or has_table_privilege('authenticated','zg_private.documents','select')
     or has_table_privilege('anon','zg_private.documents','select') then
    raise exception 'Missing backup, invalid evidence link or unsafe document privileges';
  end if;
end $$;
select format(
  'select %L, count(*), md5(string_agg(row_to_json(t)::text, '''' order by row_to_json(t)::text)) from %s t',
  rel, rel)
from unnest(array['auth.users','public.organizations','public.organization_members',
  'public.emissions_records','public.ledger','zg_private.archives',
  'zg_private.documents','zg_private.proof']) as rel
\gexec
SQL
}
before=$(manifest pg)
SECONDS=0
"${stack[@]}" up -d --wait restore
# The destination already owns its bootstrap postgres role. Never export passwords.
"${source_db[@]}" pg_dumpall -U postgres --roles-only --no-role-passwords |
  sed '/^CREATE ROLE postgres;$/d' | "${target_db[@]}" "${sql[@]}"
"${source_db[@]}" pg_dump -U postgres -Fc postgres |
  "${target_db[@]}" pg_restore -U postgres --exit-on-error --single-transaction -d postgres
after=$(manifest restore)
diff -u <(echo "$before") <(echo "$after")
echo "$after" | cut -d '|' -f 1,2
echo "PASS isolated PostgreSQL and evidence restore in ${SECONDS}s"
