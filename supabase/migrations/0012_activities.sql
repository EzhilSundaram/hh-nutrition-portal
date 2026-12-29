-- =====================================================================
-- 0012: Activities, their contacts, and follow-up calls
--
--   * An activity is one outing: Standup Invite, Walk and Talk, Umbrella, Camp,
--     or an Afresh/Shake Party at a member's house.
--   * The people met there are saved in `prospects` (References), so the
--     duplicate-number check, follow-up notes and "becomes a New User" all apply.
--     Body parameters measured on the day are kept with the contact.
--   * When a contact becomes a New User, those parameters become their first reading.
--
-- No data is changed or deleted. Run after 0011. Safe to run more than once.
-- =====================================================================
do $$
begin
  if to_regclass('public.daily_food') is null then
    raise exception 'Run 0011_food_tracking.sql first, then this file.';
  end if;
end $$;

create table if not exists public.activities (
  id            uuid primary key default gen_random_uuid(),
  kind          text not null check (kind in ('Standup Invite', 'Walk and Talk', 'Umbrella', 'Camp', 'Afresh/Shake Party')),
  held_on       date not null,
  place         text,
  -- Whose house a party is at. The name is kept even if that member is deleted.
  host_id       uuid references public.profiles (id) on delete set null,
  host_name     text,
  created_by_id uuid not null default auth.uid() references public.profiles (id),
  created_at    timestamptz not null default now()
);
create index if not exists activities_created_by_idx on public.activities (created_by_id, held_on desc);

create or replace function public.stamp_activity()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.held_on > current_date + 1 then
    raise exception 'The activity date can''t be in the future.';
  end if;
  new.place := nullif(trim(new.place), '');
  if new.kind <> 'Afresh/Shake Party' then
    new.host_id := null;
    new.host_name := null;
  elsif new.host_id is not null and (tg_op = 'INSERT' or new.host_id is distinct from old.host_id) then
    if auth.uid() is not null and not public.can_see_profile(new.host_id) then
      raise exception 'Choose a host you have access to.' using errcode = '42501';
    end if;
    select p.full_name into new.host_name from public.profiles p where p.id = new.host_id;
  end if;
  if new.kind = 'Afresh/Shake Party' and new.host_name is null then
    raise exception 'Choose whose house the party is at.';
  end if;
  return new;
end $$;

drop trigger if exists activities_stamp on public.activities;
create trigger activities_stamp before insert or update on public.activities
  for each row execute function public.stamp_activity();

-- ---------------------------------------------------------------------
-- prospects: where they were met, and what was measured
-- ---------------------------------------------------------------------
-- An activity that still has contacts can't be deleted.
alter table public.prospects
  add column if not exists activity_id  uuid references public.activities (id),
  add column if not exists height_cm    numeric(5,1) check (height_cm between 50 and 250),
  add column if not exists weight_kg    numeric(5,1) check (weight_kg between 10 and 400),
  add column if not exists body_fat_pct numeric(4,1) check (body_fat_pct between 1 and 80),
  add column if not exists visceral_fat numeric(4,1) check (visceral_fat between 0 and 60),
  add column if not exists bmr_kcal     integer      check (bmr_kcal between 300 and 6000),
  add column if not exists body_age     integer      check (body_age between 5 and 120),
  add column if not exists tsf_pct      numeric(4,1) check (tsf_pct between 0 and 80),
  add column if not exists muscle_pct   numeric(4,1) check (muscle_pct between 1 and 80);
alter table public.prospects
  add column if not exists bmi numeric(5,1) generated always as
    (round(weight_kg / ((height_cm / 100) * (height_cm / 100)), 1)) stored;
create index if not exists prospects_activity_idx on public.prospects (activity_id);
-- Not asked on the street, so it may be blank.
alter table public.prospects alter column business_interest drop not null;

-- Adds a contact to an activity (p_id null), or corrects one.
create or replace function public.save_contact(p_id uuid, p_activity uuid, p jsonb)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_id     uuid := p_id;
  v_act    public.activities;
  v_old    public.prospects;
  v_name   text := nullif(trim(p ->> 'full_name'), '');
  v_mobile text := nullif(trim(p ->> 'mobile'), '');
  v_key    text := right(regexp_replace(coalesce(v_mobile, ''), '\D', '', 'g'), 10);
  v_owner  text;
  m        record;
begin
  if coalesce(public.my_role(), '') not in ('coach', 'super_admin') then
    raise exception 'Only a Coach or Super Admin can save contacts.' using errcode = '42501';
  end if;
  if p_id is not null then
    select * into v_old from public.prospects where id = p_id;
    if v_old.id is null or v_old.activity_id is null
       or not (v_old.logged_by_id = auth.uid() or public.is_super_admin()) then
      raise exception 'Only the coach who added this contact can change it.' using errcode = '42501';
    end if;
    if v_old.status = 'Converted' then
      raise exception 'This person is already a member. Change their details on their own page.';
    end if;
  else
    select * into v_act from public.activities where id = p_activity;
    if v_act.id is null or not (v_act.created_by_id = auth.uid() or public.is_super_admin()) then
      raise exception 'Only the coach who made this activity can add contacts to it.' using errcode = '42501';
    end if;
  end if;
  if v_name is null then raise exception 'Name is required.'; end if;
  if length(v_key) <> 10 then raise exception 'Enter a 10-digit mobile number.'; end if;

  select r.full_name into v_owner from public.profiles r
  where right(regexp_replace(coalesce(r.mobile, ''), '\D', '', 'g'), 10) = v_key limit 1;
  if found then
    raise exception 'This number already belongs to a member: %.', coalesce(v_owner, 'unnamed');
  end if;
  select l.full_name into v_owner from public.prospects x join public.profiles l on l.id = x.logged_by_id
  where x.mobile_key = v_key and x.id is distinct from p_id;
  if found then
    raise exception 'This number is already registered by %.', coalesce(v_owner, 'another coach');
  end if;

  select * into m from jsonb_to_record(p) as r(
    height_cm numeric, weight_kg numeric, body_fat_pct numeric, visceral_fat numeric,
    bmr_kcal integer, body_age integer, tsf_pct numeric, muscle_pct numeric);

  if p_id is null then
    -- The activity's coach stays the owner, even when a Super Admin adds the contact.
    insert into public.prospects (full_name, mobile, acquisition_method, activity_id, logged_by_id, next_follow_up_date)
    values (v_name, v_mobile,
            case v_act.kind when 'Camp' then 'Wellness Camp' when 'Afresh/Shake Party' then 'Afresh Party' else 'Invitation' end,
            v_act.id, v_act.created_by_id, v_act.held_on + 1)
    returning id into v_id;
  end if;
  update public.prospects
  set full_name = v_name, mobile = v_mobile,
      height_cm = m.height_cm, weight_kg = m.weight_kg, body_fat_pct = m.body_fat_pct, visceral_fat = m.visceral_fat,
      bmr_kcal = m.bmr_kcal, body_age = m.body_age, tsf_pct = m.tsf_pct, muscle_pct = m.muscle_pct
  where id = v_id;
  return v_id;
end $$;

-- After a call the old follow-up date is finished: it becomes the new date, or blank.
create or replace function public.apply_follow_up()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.prospects
  set status = coalesce(new.status_after, status),
      next_follow_up_date = new.next_follow_up_date
  where id = new.prospect_id;
  return new;
end $$;

-- What was measured at the activity becomes the first reading in their history.
-- Deferred to the end of the save, so a reading taken the same day at the club wins.
create or replace function public.copy_activity_reading()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.body_measurements (profile_id, measured_on, height_cm, weight_kg, body_fat_pct, visceral_fat,
                                        bmr_kcal, body_age, tsf_pct, muscle_pct, recorded_by_id)
  select new.id, a.held_on, x.height_cm, x.weight_kg, x.body_fat_pct, x.visceral_fat,
         x.bmr_kcal, x.body_age, x.tsf_pct, x.muscle_pct, x.logged_by_id
  from public.prospects x join public.activities a on a.id = x.activity_id
  where x.id = new.prospect_id
    and exists (select 1 from public.profiles p where p.id = new.id)
    and num_nonnulls(x.height_cm, x.weight_kg, x.body_fat_pct, x.visceral_fat,
                     x.bmr_kcal, x.body_age, x.tsf_pct, x.muscle_pct) > 0
  on conflict (profile_id, measured_on) do nothing;
  return null;
end $$;

drop trigger if exists profiles_copy_activity_reading on public.profiles;
create constraint trigger profiles_copy_activity_reading
  after insert on public.profiles deferrable initially deferred
  for each row when (new.prospect_id is not null)
  execute function public.copy_activity_reading();

-- ---------------------------------------------------------------------
-- Who sees and changes what
-- ---------------------------------------------------------------------
alter table public.activities enable row level security;
revoke all on public.activities from anon, authenticated;
grant select, delete on public.activities to authenticated;
grant insert (kind, held_on, place, host_id), update (kind, held_on, place, host_id) on public.activities to authenticated;
grant all on public.activities to service_role;

drop policy if exists "activities: see your own, your tree's, or all if Super Admin" on public.activities;
create policy "activities: see your own, your tree's, or all if Super Admin"
  on public.activities for select to authenticated using (public.can_see_prospects_of(created_by_id));
drop policy if exists "activities: Coaches and Super Admins add their own" on public.activities;
create policy "activities: Coaches and Super Admins add their own"
  on public.activities for insert to authenticated
  with check (created_by_id = auth.uid() and public.my_role() in ('coach', 'super_admin'));
drop policy if exists "activities: change your own" on public.activities;
create policy "activities: change your own"
  on public.activities for update to authenticated
  using (created_by_id = auth.uid() or public.is_super_admin())
  with check (created_by_id = auth.uid() or public.is_super_admin());
drop policy if exists "activities: delete your own" on public.activities;
create policy "activities: delete your own"
  on public.activities for delete to authenticated
  using (created_by_id = auth.uid() or public.is_super_admin());

drop policy if exists "prospects: Coaches delete their own activity contacts" on public.prospects;
create policy "prospects: Coaches delete their own activity contacts"
  on public.prospects for delete to authenticated
  using (logged_by_id = auth.uid() and activity_id is not null and status <> 'Converted' and public.my_role() = 'coach');

revoke execute on function public.save_contact(uuid, uuid, jsonb) from public, anon;
grant execute on function public.save_contact(uuid, uuid, jsonb) to authenticated, service_role;

notify pgrst, 'reload schema';

select 'Ready: activities, contacts and follow-ups.' as result;
