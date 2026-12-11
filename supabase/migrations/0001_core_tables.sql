-- =====================================================================
-- H&H Nutrition Center portal — Phase 1, part 1: core tables
--
-- Safe to run more than once. If a `profiles` table already exists
-- (created earlier in the Supabase dashboard), this adds what is
-- missing instead of replacing it.
--
-- Tables
--   profiles             people with a login (Super Admin, Coach, Associate, PU, NU)
--   prospects            "References" in the product: leads with no login yet
--   follow_ups           call / meeting notes on a prospect
--   role_change_requests promotion requests raised by Coaches, approved by Super Admin
--   role_history         audit trail of every role change
--
-- Note: the product calls leads "References", but REFERENCES is a reserved
-- word in SQL, so the table is named `prospects`. The screens still say
-- "References".
-- =====================================================================


-- ---------------------------------------------------------------------
-- Shared lists of allowed values
-- ---------------------------------------------------------------------
-- Roles:               super_admin, coach, associate, pu, nu
-- Acquisition methods: Invitation, Afresh Party, Wellness Camp, Walk-In,
--                      Referral, Social Media / Other
-- Business interest:   Yes, No, Maybe
-- Prospect status:     New Lead, Contacted, Trial Scheduled, Visited Club,
--                      Converted, Not Interested


-- ---------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade
);

alter table public.profiles
  add column if not exists full_name          text,
  add column if not exists email              text,
  add column if not exists mobile             text,
  add column if not exists role               text,
  add column if not exists referred_by_id     uuid,
  add column if not exists acquisition_method text,
  add column if not exists profession         text,
  add column if not exists health_condition   text,
  add column if not exists business_interest  text,
  add column if not exists prospect_id        uuid,
  add column if not exists created_at         timestamptz not null default now(),
  add column if not exists updated_at         timestamptz not null default now();

-- Older data used "Camp"; the spec calls it "Wellness Camp".
update public.profiles set acquisition_method = 'Wellness Camp' where acquisition_method = 'Camp';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_role_check') then
    alter table public.profiles
      add constraint profiles_role_check
      check (role in ('super_admin', 'coach', 'associate', 'pu', 'nu'));
  end if;

  if not exists (select 1 from pg_constraint where conname = 'profiles_business_interest_check') then
    alter table public.profiles
      add constraint profiles_business_interest_check
      check (business_interest is null or business_interest in ('Yes', 'No', 'Maybe'));
  end if;

  if not exists (select 1 from pg_constraint where conname = 'profiles_referred_by_id_fkey') then
    alter table public.profiles
      add constraint profiles_referred_by_id_fkey
      foreign key (referred_by_id) references public.profiles (id) on delete set null;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'profiles_not_self_referred') then
    alter table public.profiles
      add constraint profiles_not_self_referred check (referred_by_id is null or referred_by_id <> id);
  end if;
end $$;

alter table public.profiles alter column role set not null;

create index if not exists profiles_referred_by_id_idx on public.profiles (referred_by_id);
create index if not exists profiles_role_idx on public.profiles (role);


-- ---------------------------------------------------------------------
-- prospects  ("References")
-- ---------------------------------------------------------------------
create table if not exists public.prospects (
  id                  uuid primary key default gen_random_uuid(),
  full_name           text not null check (length(trim(full_name)) > 0),
  mobile              text not null,
  -- Last 10 digits only, so "+91 98765 43210" and "9876543210" count as the same number.
  mobile_key          text generated always as (right(regexp_replace(mobile, '\D', '', 'g'), 10)) stored,
  acquisition_method  text not null check (acquisition_method in (
                        'Invitation', 'Afresh Party', 'Wellness Camp', 'Walk-In',
                        'Referral', 'Social Media / Other')),
  profession          text,
  health_condition    text,
  business_interest   text not null check (business_interest in ('Yes', 'No', 'Maybe')),
  status              text not null default 'New Lead' check (status in (
                        'New Lead', 'Contacted', 'Trial Scheduled', 'Visited Club',
                        'Converted', 'Not Interested')),
  next_follow_up_date date,
  logged_by_id        uuid not null default auth.uid() references public.profiles (id),
  converted_profile_id uuid references public.profiles (id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint prospects_mobile_key_length check (length(mobile_key) = 10)
);

-- One prospect per mobile number, center-wide (decision: first logger keeps it).
create unique index if not exists prospects_mobile_key_unique on public.prospects (mobile_key);
create index if not exists prospects_logged_by_id_idx on public.prospects (logged_by_id);
create index if not exists prospects_next_follow_up_idx on public.prospects (next_follow_up_date);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_prospect_id_fkey') then
    alter table public.profiles
      add constraint profiles_prospect_id_fkey
      foreign key (prospect_id) references public.prospects (id) on delete set null;
  end if;
end $$;


-- ---------------------------------------------------------------------
-- follow_ups
-- ---------------------------------------------------------------------
create table if not exists public.follow_ups (
  id                  uuid primary key default gen_random_uuid(),
  prospect_id         uuid not null references public.prospects (id) on delete cascade,
  author_id           uuid not null default auth.uid() references public.profiles (id),
  note                text not null check (length(trim(note)) > 0),
  status_after        text check (status_after in (
                        'New Lead', 'Contacted', 'Trial Scheduled', 'Visited Club',
                        'Converted', 'Not Interested')),
  next_follow_up_date date,
  created_at          timestamptz not null default now()
);

create index if not exists follow_ups_prospect_id_idx on public.follow_ups (prospect_id, created_at desc);


-- ---------------------------------------------------------------------
-- role_change_requests  (Coach asks, Super Admin decides)
-- ---------------------------------------------------------------------
create table if not exists public.role_change_requests (
  id              uuid primary key default gen_random_uuid(),
  profile_id      uuid not null references public.profiles (id) on delete cascade,
  from_role       text not null,
  to_role         text not null,
  requested_by_id uuid not null default auth.uid() references public.profiles (id),
  reason          text,
  status          text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decided_by_id   uuid references public.profiles (id),
  decided_at      timestamptz,
  decision_note   text,
  created_at      timestamptz not null default now(),
  -- Allowed promotions: NU -> PU, NU -> Associate, PU -> Associate, Associate -> Coach
  constraint role_change_requests_allowed_path check (
    (from_role, to_role) in (('nu', 'pu'), ('nu', 'associate'), ('pu', 'associate'), ('associate', 'coach'))
  )
);

-- Only one open request per person at a time.
create unique index if not exists role_change_requests_one_pending
  on public.role_change_requests (profile_id) where status = 'pending';


-- ---------------------------------------------------------------------
-- role_history  (filled automatically, never edited by hand)
-- ---------------------------------------------------------------------
create table if not exists public.role_history (
  id            uuid primary key default gen_random_uuid(),
  profile_id    uuid not null references public.profiles (id) on delete cascade,
  from_role     text,
  to_role       text not null,
  changed_by_id uuid references public.profiles (id) on delete set null,
  request_id    uuid references public.role_change_requests (id) on delete set null,
  created_at    timestamptz not null default now()
);

create index if not exists role_history_profile_id_idx on public.role_history (profile_id, created_at desc);


-- ---------------------------------------------------------------------
-- Keep updated_at current
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists prospects_set_updated_at on public.prospects;
create trigger prospects_set_updated_at
  before update on public.prospects
  for each row execute function public.set_updated_at();
