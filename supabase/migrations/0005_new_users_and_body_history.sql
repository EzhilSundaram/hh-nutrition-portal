-- =====================================================================
-- 0005: Coaches manage New Users, and body parameters are tracked over time
--
--   * A New User (NU) can be added at the counter without an email login.
--   * A Coach can add, edit and delete the New Users they referred directly.
--     New Users deeper in their tree stay view-only. Super Admin can do all.
--   * Every body reading is kept as its own dated row (body_measurements).
--
-- Run after 0001 to 0003 (0004 is included here, in case it was skipped).
-- Safe to run more than once. If 0002 is ever run again, run this again too.
-- =====================================================================

-- One member per mobile number, however it is typed (same as 0004).
create unique index if not exists profiles_mobile_key_unique
  on public.profiles (right(regexp_replace(mobile, '\D', '', 'g'), 10))
  where length(regexp_replace(mobile, '\D', '', 'g')) >= 10;

-- ---------------------------------------------------------------------
-- profiles: allow people without a login, and add the New User fields
-- ---------------------------------------------------------------------
do $$
declare
  c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.profiles'::regclass and contype = 'f' and confrelid = 'auth.users'::regclass
  loop
    execute format('alter table public.profiles drop constraint %I', c.conname);
  end loop;
end $$;

-- Age is not stored: the screens work it out from date_of_birth, so it stays right.
alter table public.profiles
  add column if not exists date_of_birth  date,
  add column if not exists walked_in_on   date,
  add column if not exists booked_program text;

alter table public.profiles drop constraint if exists profiles_booked_program_check;
alter table public.profiles add constraint profiles_booked_program_check
  check (booked_program is null or booked_program in ('3 Days Trial', '9 Days Trial', '1 Month UMS'));
alter table public.profiles drop constraint if exists profiles_date_of_birth_check;
alter table public.profiles add constraint profiles_date_of_birth_check
  check (date_of_birth is null or date_of_birth >= date '1900-01-01');

-- ---------------------------------------------------------------------
-- body_measurements: one row per person per day
-- ---------------------------------------------------------------------
create table if not exists public.body_measurements (
  id             uuid primary key default gen_random_uuid(),
  profile_id     uuid not null references public.profiles (id) on delete cascade,
  measured_on    date not null,
  height_cm      numeric(5,1) check (height_cm between 50 and 250),
  weight_kg      numeric(5,1) check (weight_kg between 10 and 400),
  body_fat_pct   numeric(4,1) check (body_fat_pct between 1 and 80),
  visceral_fat   numeric(4,1) check (visceral_fat between 0 and 60),
  bmr_kcal       integer      check (bmr_kcal between 300 and 6000),
  -- Always calculated: weight in kg divided by height in metres, squared.
  bmi            numeric(5,1) generated always as
                   (round(weight_kg / ((height_cm / 100) * (height_cm / 100)), 1)) stored,
  body_age       integer      check (body_age between 5 and 120),
  tsf_pct        numeric(4,1) check (tsf_pct between 0 and 80),
  muscle_pct     numeric(4,1) check (muscle_pct between 1 and 80),
  recorded_by_id uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint body_measurements_one_per_day unique (profile_id, measured_on),
  constraint body_measurements_not_empty check (
    num_nonnulls(height_cm, weight_kg, body_fat_pct, visceral_fat, bmr_kcal, body_age, tsf_pct, muscle_pct) > 0)
);

drop trigger if exists body_measurements_set_updated_at on public.body_measurements;
create trigger body_measurements_set_updated_at
  before update on public.body_measurements
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Who may manage a New User
-- ---------------------------------------------------------------------
create or replace function public.can_manage_new_user(target uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = target
      and p.role = 'nu'
      and (public.is_super_admin()
           or (public.my_role() = 'coach' and p.referred_by_id = auth.uid()))
  )
$$;

-- Adds a New User and their first body reading together: both are saved or neither is.
-- The referrer is always the logged-in person; it cannot be chosen.
create or replace function public.add_new_user(p_profile jsonb, p_measurement jsonb default null)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_id     uuid := gen_random_uuid();
  v_name   text := nullif(trim(p_profile ->> 'full_name'), '');
  v_mobile text := nullif(trim(p_profile ->> 'mobile'), '');
  v_key    text := right(regexp_replace(coalesce(v_mobile, ''), '\D', '', 'g'), 10);
  v_walked date := coalesce((p_profile ->> 'walked_in_on')::date, current_date);
  v_lead   public.prospects;
  v_owner  text;
begin
  if coalesce(public.my_role(), '') not in ('coach', 'super_admin') then
    raise exception 'Only a Coach or Super Admin can add New Users.' using errcode = '42501';
  end if;
  if v_name is null then raise exception 'Name is required.'; end if;
  if length(v_key) <> 10 then raise exception 'Enter a 10-digit mobile number.'; end if;

  select p.full_name into v_owner from public.profiles p
  where right(regexp_replace(coalesce(p.mobile, ''), '\D', '', 'g'), 10) = v_key limit 1;
  if found then
    raise exception 'This mobile number already belongs to %.', coalesce(v_owner, 'another member');
  end if;

  -- Logged earlier as a Reference? Whoever logged it first keeps it.
  select * into v_lead from public.prospects pr where pr.mobile_key = v_key;
  if found and v_lead.logged_by_id <> auth.uid() and not public.is_super_admin() then
    select l.full_name into v_owner from public.profiles l where l.id = v_lead.logged_by_id;
    raise exception 'This mobile number is already registered as a Reference by %.', coalesce(v_owner, 'another member');
  end if;

  insert into public.profiles (id, full_name, mobile, role, referred_by_id, acquisition_method,
                               profession, date_of_birth, walked_in_on, booked_program, prospect_id)
  values (v_id, v_name, v_mobile, 'nu', auth.uid(), nullif(p_profile ->> 'acquisition_method', ''),
          nullif(trim(p_profile ->> 'profession'), ''), nullif(p_profile ->> 'date_of_birth', '')::date,
          v_walked, nullif(p_profile ->> 'booked_program', ''), v_lead.id);

  if v_lead.id is not null then
    update public.prospects set status = 'Converted' where id = v_lead.id;
  end if;

  if p_measurement is not null and p_measurement <> '{}'::jsonb then
    insert into public.body_measurements (profile_id, measured_on, height_cm, weight_kg, body_fat_pct,
                                          visceral_fat, bmr_kcal, body_age, tsf_pct, muscle_pct, recorded_by_id)
    select v_id, v_walked, m.height_cm, m.weight_kg, m.body_fat_pct,
           m.visceral_fat, m.bmr_kcal, m.body_age, m.tsf_pct, m.muscle_pct, auth.uid()
    from jsonb_to_record(p_measurement) as m(
      height_cm numeric, weight_kg numeric, body_fat_pct numeric, visceral_fat numeric,
      bmr_kcal integer, body_age integer, tsf_pct numeric, muscle_pct numeric);
  end if;

  return v_id;
end $$;

-- Deletes a New User, their body history, and their login if they have one.
create or replace function public.delete_new_user(target uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not public.can_manage_new_user(target) then
    raise exception 'You can only delete New Users you referred directly.' using errcode = '42501';
  end if;
  delete from public.profiles where id = target;
  delete from auth.users where id = target;
end $$;

revoke execute on function public.can_manage_new_user(uuid), public.add_new_user(jsonb, jsonb),
                           public.delete_new_user(uuid) from public, anon;
grant execute on function public.can_manage_new_user(uuid), public.add_new_user(jsonb, jsonb),
                          public.delete_new_user(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- Rules
-- ---------------------------------------------------------------------
drop policy if exists "profiles: Coach edits New Users they referred" on public.profiles;
create policy "profiles: Coach edits New Users they referred"
  on public.profiles for update to authenticated
  using (public.can_manage_new_user(id))
  with check (public.can_manage_new_user(id));

alter table public.body_measurements enable row level security;
revoke all on public.body_measurements from anon;
grant select, insert, update, delete on public.body_measurements to authenticated;
grant all on public.body_measurements to service_role;

drop policy if exists "body: see it if you can see the person" on public.body_measurements;
create policy "body: see it if you can see the person"
  on public.body_measurements for select to authenticated
  using (public.can_see_profile(profile_id));

drop policy if exists "body: Coach records for New Users they referred" on public.body_measurements;
create policy "body: Coach records for New Users they referred"
  on public.body_measurements for insert to authenticated
  with check (public.can_manage_new_user(profile_id) and recorded_by_id = auth.uid());

drop policy if exists "body: Coach corrects readings" on public.body_measurements;
create policy "body: Coach corrects readings"
  on public.body_measurements for update to authenticated
  using (public.can_manage_new_user(profile_id))
  with check (public.can_manage_new_user(profile_id));

drop policy if exists "body: Coach removes readings" on public.body_measurements;
create policy "body: Coach removes readings"
  on public.body_measurements for delete to authenticated
  using (public.can_manage_new_user(profile_id));

-- Tell Supabase's API about the new table and functions straight away.
notify pgrst, 'reload schema';
