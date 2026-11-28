-- GBP module hardening. Self-contained and idempotent: safe to run whether or not
-- 20261117000000_google_business_profile_management.sql was already applied.
--
-- Adapted for ClinicX real schema:
--   * organization_members(organization_id, user_id)
--   * gbp_accounts, gbp_posts, gbp_locations, review_requests use `organization_id`

-- 0. Membership helper scoped to ClinicX's real organization_members(organization_id, user_id).
create or replace function public.gbp_user_org_ids()
returns setof uuid
language sql stable security definer set search_path = public as $$
  select organization_id from public.organization_members where user_id = auth.uid()
$$;
revoke all on function public.gbp_user_org_ids() from public, anon;
grant execute on function public.gbp_user_org_ids() to authenticated, service_role;

-- 1. Accounts: ensure table exists + hardened token columns & status constraint.
create table if not exists public.gbp_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  clinic_id uuid references public.clinics(id) on delete cascade,
  google_account_id text,
  google_account_name text,
  account_email text,
  google_sub text,
  google_email text,
  access_token text,
  refresh_token_encrypted text,
  refresh_token_enc text,
  access_token_enc text,
  token_expires_at timestamptz,
  access_token_expires_at timestamptz,
  scopes text[] not null default '{}',
  status text not null default 'connected',
  api_approval_status text not null default 'pending_approval',
  last_error text,
  last_error_code text,
  last_error_at timestamptz,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.gbp_accounts
  add column if not exists clinic_id uuid references public.clinics(id) on delete cascade,
  add column if not exists google_account_id text,
  add column if not exists google_account_name text,
  add column if not exists account_email text,
  add column if not exists google_sub text,
  add column if not exists google_email text,
  add column if not exists refresh_token_enc text,
  add column if not exists access_token_enc text,
  add column if not exists access_token_expires_at timestamptz,
  add column if not exists scopes text[] not null default '{}',
  add column if not exists api_approval_status text not null default 'pending_approval',
  add column if not exists last_error text,
  add column if not exists last_error_code text,
  add column if not exists last_error_at timestamptz,
  add column if not exists metadata jsonb default '{}'::jsonb,
  add column if not exists updated_at timestamptz not null default now();

alter table public.gbp_accounts drop constraint if exists gbp_accounts_status_check;
alter table public.gbp_accounts add constraint gbp_accounts_status_check
  check (status in ('connected','reauth_required','pending_approval','disconnected','expired','error'));

create index if not exists gbp_accounts_org_idx on public.gbp_accounts(organization_id, clinic_id);
-- One Google identity per clinic organization: store.ts upsert relies on this.
create unique index if not exists gbp_accounts_org_sub_uidx
  on public.gbp_accounts (organization_id, google_sub);

-- 1b. Locations: ensure base table exists before gbp_metrics_daily FK references it.
create table if not exists public.gbp_locations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  clinic_id uuid references public.clinics(id) on delete cascade,
  account_id uuid references public.gbp_accounts(id) on delete set null,
  google_location_id text not null,
  place_id text,
  location_name text not null,
  store_code text,
  address jsonb default '{}'::jsonb,
  phone_numbers text[] default '{}'::text[],
  website_uri text,
  primary_category jsonb default '{}'::jsonb,
  additional_categories jsonb default '[]'::jsonb,
  regular_hours jsonb default '{}'::jsonb,
  profile jsonb default '{}'::jsonb,
  metadata jsonb default '{}'::jsonb,
  is_primary boolean not null default true,
  sync_status text not null default 'synced',
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists gbp_locations_org_idx on public.gbp_locations(organization_id, clinic_id);
create index if not exists gbp_locations_place_idx on public.gbp_locations(place_id);

-- 2. Scheduled posts: ensure table exists + claim columns + queue index + atomic SKIP LOCKED claim RPC.
create table if not exists public.gbp_posts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  clinic_id uuid references public.clinics(id) on delete cascade,
  location_id uuid references public.gbp_locations(id) on delete set null,
  post_type text not null default 'STANDARD',
  topic_type text not null default 'STANDARD',
  title text,
  summary text not null default '',
  call_to_action jsonb default '{}'::jsonb,
  cta_type text,
  cta_url text,
  event_data jsonb default '{}'::jsonb,
  offer_data jsonb default '{}'::jsonb,
  media_urls text[] default '{}'::text[],
  hashtags text[] default '{}'::text[],
  scheduled_at timestamptz,
  published_at timestamptz,
  gbp_post_id text,
  google_post_name text,
  status text not null default 'draft',
  error_message text,
  last_error_code text,
  retry_count int not null default 0,
  attempts int not null default 0,
  claimed_at timestamptz,
  auto_publish boolean not null default true,
  account_id uuid references public.gbp_accounts(id) on delete set null,
  account_name text,
  location_name text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.gbp_posts
  add column if not exists account_id uuid references public.gbp_accounts(id) on delete set null,
  add column if not exists account_name text,        -- "accounts/123"
  add column if not exists location_name text,       -- "locations/456"
  add column if not exists topic_type text not null default 'STANDARD',
  add column if not exists cta_type text,
  add column if not exists cta_url text,
  add column if not exists scheduled_at timestamptz,
  add column if not exists published_at timestamptz,
  add column if not exists gbp_post_id text,
  add column if not exists error_message text,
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

-- 4. Review requests: ensure table exists + reminder tracking & expanded terminal states.
create table if not exists public.review_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  clinic_id uuid references public.clinics(id) on delete cascade,
  patient_id uuid references public.patients(id) on delete set null,
  appointment_id uuid references public.appointments(id) on delete set null,
  patient_name text not null default '',
  phone text not null default '',
  channel text not null default 'whatsapp',
  status text not null default 'sent',
  review_link text not null default '',
  sent_at timestamptz not null default now(),
  reminder_count int not null default 0,
  reminders_sent int not null default 0,
  max_reminders int not null default 1,
  next_reminder_at timestamptz,
  last_reminder_at timestamptz,
  click_count int not null default 0,
  last_clicked_at timestamptz,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.review_requests
  add column if not exists reminder_count int not null default 0,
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

alter table public.gbp_locations enable row level security;
drop policy if exists "Org members manage gbp_locations" on public.gbp_locations;
create policy "Org members manage gbp_locations" on public.gbp_locations
  for all to authenticated
  using (organization_id in (select public.gbp_user_org_ids()))
  with check (organization_id in (select public.gbp_user_org_ids()));

alter table public.gbp_posts enable row level security;
drop policy if exists "gbp_posts_org_read" on public.gbp_posts;
create policy "gbp_posts_org_read" on public.gbp_posts
  for select to authenticated
  using (organization_id in (select public.gbp_user_org_ids()));

alter table public.review_requests enable row level security;
drop policy if exists "Org members manage review_requests" on public.review_requests;
create policy "Org members manage review_requests" on public.review_requests
  for all to authenticated
  using (organization_id in (select public.gbp_user_org_ids()))
  with check (organization_id in (select public.gbp_user_org_ids()));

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
