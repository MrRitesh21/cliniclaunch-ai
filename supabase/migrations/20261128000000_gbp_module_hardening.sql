-- GBP module hardening. Additive and idempotent: safe to run on top of
-- 20261117000000_google_business_profile_management.sql.
--
-- Reviewed & adapted for ClinicX real schema:
--   * organization_members(organization_id, user_id)
--   * public.is_org_member(organization_id, auth.uid())
--   * gbp_accounts, gbp_posts, gbp_locations, review_requests use `organization_id`

-- 0. Membership helper scoped to ClinicX's real organization_members(organization_id, user_id).
create or replace function public.gbp_user_org_ids()
returns setof uuid
language sql stable security definer set search_path = public as $$
  select organization_id from public.organization_members where user_id = auth.uid()
$$;
revoke all on function public.gbp_user_org_ids() from public, anon;
grant execute on function public.gbp_user_org_ids() to authenticated, service_role;

-- 1. Accounts: hardened token columns & status constraint on ClinicX schema.
alter table public.gbp_accounts
  add column if not exists google_sub text,
  add column if not exists google_email text,
  add column if not exists refresh_token_enc text,
  add column if not exists access_token_enc text,
  add column if not exists access_token_expires_at timestamptz,
  add column if not exists scopes text[] not null default '{}',
  add column if not exists last_error_code text,
  add column if not exists last_error_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

alter table public.gbp_accounts drop constraint if exists gbp_accounts_status_check;
alter table public.gbp_accounts add constraint gbp_accounts_status_check
  check (status in ('connected','reauth_required','pending_approval','disconnected','expired','error'));

-- One Google identity per clinic organization: store.ts upsert relies on this.
create unique index if not exists gbp_accounts_org_sub_uidx
  on public.gbp_accounts (organization_id, google_sub);

-- 2. Scheduled posts: claim columns + queue index + atomic SKIP LOCKED claim RPC.
alter table public.gbp_posts
  add column if not exists account_id uuid references public.gbp_accounts(id) on delete set null,
  add column if not exists account_name text,        -- "accounts/123"
  add column if not exists location_name text,       -- "locations/456"
  add column if not exists topic_type text not null default 'STANDARD',
  add column if not exists cta_type text,
  add column if not exists cta_url text,
  add column if not exists claimed_at timestamptz,
  add column if not exists attempts int not null default 0,
  add column if not exists google_post_name text,
  add column if not exists last_error_code text;

alter table public.gbp_posts drop constraint if exists gbp_posts_status_check;
alter table public.gbp_posts add constraint gbp_posts_status_check
  check (status in ('draft','scheduled','publishing','published','posted','failed','needs_review'));

create index if not exists gbp_posts_due_idx
  on public.gbp_posts (scheduled_at) where status = 'scheduled';

-- Atomic claim: two workers can never take the same post (FOR UPDATE SKIP LOCKED).
create or replace function public.gbp_claim_due_posts(p_limit int)
returns setof public.gbp_posts
language sql security definer set search_path = public as $$
  -- A worker that died mid-publish leaves 'publishing' rows. Google posts are not idempotent,
  -- so stale claims (>15m) go to 'needs_review' instead of being retried blindly.
  with stale as (
    update public.gbp_posts
       set status = 'needs_review', last_error_code = 'STALE_CLAIM'
     where status = 'publishing' and claimed_at < now() - interval '15 minutes'
    returning id
  ), picked as (
    select id from public.gbp_posts
    where status = 'scheduled' and scheduled_at <= now()
    order by scheduled_at limit greatest(p_limit, 0)
    for update skip locked
  )
  update public.gbp_posts p
     set status = 'publishing',
         claimed_at = now(),
         attempts = coalesce(p.attempts, 0) + 1
   where p.id in (select id from picked)
  returning p.*;
$$;
revoke all on function public.gbp_claim_due_posts(int) from public, anon, authenticated;
grant execute on function public.gbp_claim_due_posts(int) to service_role;

-- 3. Analytics: one row per location/metric/day makes re-syncing a pure overwrite.
create table if not exists public.gbp_metrics_daily (
  location_id uuid not null references public.gbp_locations(id) on delete cascade,
  metric text not null,
  date date not null,
  value bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (location_id, metric, date)
);

-- 4. Review requests: reminder tracking & expanded terminal states.
alter table public.review_requests
  add column if not exists reminders_sent int not null default 0,
  add column if not exists last_reminder_at timestamptz;

update public.review_requests
   set reminders_sent = coalesce(reminder_count, 0)
 where coalesce(reminders_sent, 0) = 0
   and coalesce(reminder_count, 0) > 0;

alter table public.review_requests drop constraint if exists review_requests_status_check;
alter table public.review_requests add constraint review_requests_status_check
  check (status in ('pending','sent','clicked','reviewed','failed','opted_out','expired'));

-- 5. Token secrecy. `authenticated` (browser) must never read OR overwrite token columns,
--    even through RLS-permitted rows. Revoke table-level privileges and grant SELECT only on safe columns.
revoke all on public.gbp_accounts from anon, authenticated;
grant select (
  id, organization_id, clinic_id, google_account_id, google_account_name,
  account_email, google_email, scopes, status, api_approval_status,
  last_error, last_error_code, last_error_at, metadata, created_at, updated_at
) on public.gbp_accounts to authenticated;
grant all on public.gbp_accounts to service_role;

-- 6. Row Level Security: every GBP table is scoped to the caller's organizations via organization_id.
alter table public.gbp_accounts enable row level security;
drop policy if exists "Org members manage gbp_accounts" on public.gbp_accounts;
drop policy if exists "gbp_accounts_org_read" on public.gbp_accounts;
create policy "gbp_accounts_org_read" on public.gbp_accounts
  for select to authenticated
  using (organization_id in (select public.gbp_user_org_ids()));

alter table public.gbp_posts enable row level security;
drop policy if exists "gbp_posts_org_read" on public.gbp_posts;
create policy "gbp_posts_org_read" on public.gbp_posts
  for select to authenticated
  using (organization_id in (select public.gbp_user_org_ids()));

alter table public.gbp_metrics_daily enable row level security;
revoke all on public.gbp_metrics_daily from anon, authenticated;
grant select on public.gbp_metrics_daily to authenticated;
grant all on public.gbp_metrics_daily to service_role;
drop policy if exists "gbp_metrics_daily_org_read" on public.gbp_metrics_daily;
create policy "gbp_metrics_daily_org_read" on public.gbp_metrics_daily
  for select to authenticated
  using (
    exists (
      select 1 from public.gbp_locations l
      where l.id = location_id
        and l.organization_id in (select public.gbp_user_org_ids())
    )
  );
