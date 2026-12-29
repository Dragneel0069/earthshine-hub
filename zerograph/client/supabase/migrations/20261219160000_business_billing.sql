-- Service-only references for Razorpay. Status and next charge come from
-- a fresh provider read, never from a redirect or a client-supplied amount.
set local lock_timeout = '5s';

create table if not exists public.business_subscriptions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete restrict,
  plan_id text not null check (plan_id ~ '^plan_[A-Za-z0-9]{6,64}$'),
  subscription_id text unique check (subscription_id ~ '^sub_[A-Za-z0-9]{6,64}$'),
  created_at timestamptz not null default now(),
  cancel_requested_at timestamptz,
  closed_at timestamptz
);
-- Insert a reservation first. Concurrent admins cannot create two mandates.
create unique index if not exists business_subscriptions_one_open
  on public.business_subscriptions(org_id) where closed_at is null;

alter table public.business_subscriptions enable row level security;
revoke all on public.business_subscriptions from public, anon, authenticated, service_role;
grant select, insert on public.business_subscriptions to service_role;
grant update(subscription_id, cancel_requested_at, closed_at) on public.business_subscriptions to service_role;

do $$
begin
  if has_table_privilege('anon','public.business_subscriptions','SELECT')
    or has_table_privilege('authenticated','public.business_subscriptions','SELECT')
    or has_table_privilege('authenticated','public.business_subscriptions','INSERT')
    or has_any_column_privilege('authenticated','public.business_subscriptions','UPDATE')
    then raise exception 'Unexpected billing privilege'; end if;
end $$;
notify pgrst, 'reload schema';
