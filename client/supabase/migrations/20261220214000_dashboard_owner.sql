-- Designation is independent of contact links. Only Auth can establish a session.
-- Preserve the identity on repeat runs for the same designated mailbox.
set local lock_timeout='5s';
alter table zg_private.owner_identity
 add column if not exists owner_email text,
 add column if not exists owner_name text,
 alter column principal drop not null,
 alter column bound drop not null,
 alter column bound drop default;

insert into zg_private.owner_identity as current_owner
 (singleton,owner_email,owner_name,principal,bound)
 values (true,'zerograph.in@gmail.com','JK Singh',null,null)
 on conflict (singleton) do update set
 owner_email=excluded.owner_email,owner_name=excluded.owner_name,
 principal=case when current_owner.owner_email=excluded.owner_email then current_owner.principal end,
 bound=case when current_owner.owner_email=excluded.owner_email then current_owner.bound end;

alter table zg_private.owner_identity
 alter column owner_email set not null,
 alter column owner_name set not null;

create or replace function zg_private.owner_session()
returns boolean language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=auth.uid();
  designated text;
  pinned uuid;
begin
 if not coalesce(zg_private.session_ok(),false) then return false; end if;
 select owner_email,principal into designated,pinned
 from zg_private.owner_identity where singleton;
 if not found or (pinned is not null and pinned<>uid) then return false; end if;
 if not exists (
   select 1 from auth.users u
   join auth.identities i on i.user_id=u.id and i.provider='google'
   join auth.mfa_amr_claims m on m.session_id=(auth.jwt()->>'session_id')::uuid
   where u.id=uid and lower(u.email)=designated
     and m.authentication_method='oauth'
     and lower(i.identity_data->>'email')=designated
     and i.identity_data->>'email_verified'='true'
     and u.raw_app_meta_data->>'provider'='google'
 ) then return false; end if;
 if pinned is null then
   update zg_private.owner_identity set principal=uid,bound=now()
   where singleton and owner_email=designated and principal is null;
   if found then
     insert into zg_private.operations_log(actor,action,subject)
     values(uid,'owner bound',designated);
   end if;
 end if;
 return exists (select 1 from zg_private.owner_identity
   where singleton and principal=uid and owner_email=designated);
end $$;

-- Navigation uses the same check as every operations request, including first login.
create or replace function public.zg_owner_profile() returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if not zg_private.owner_session() then return null; end if;
 return (select jsonb_build_object('name',owner_name,'email',owner_email)
         from zg_private.owner_identity where singleton and principal=auth.uid());
end $$;
revoke all on zg_private.owner_identity from public,anon,authenticated,service_role;
revoke execute on function zg_private.owner_session(), public.zg_owner_profile()
 from public,anon,authenticated,service_role;
grant execute on function public.zg_owner_profile() to authenticated;
notify pgrst,'reload schema';
