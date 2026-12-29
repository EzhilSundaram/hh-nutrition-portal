-- =====================================================================
-- 0012: Activities, their contacts, and follow-up calls
--
--   * An activity is one outing: Standup Invite, Walk and Talk, Umbrella, Camp,
--     or an Afresh/Shake Party at a member's house.
--   * The people met there are saved in `prospects` (References), so the
--     duplicate-number check, follow-up notes and "becomes a New User" all apply.
--     Body parameters measured on the day are kept with the contact.
--   * Several coaches can share one activity. All of them see its contacts, and
--     each contact belongs to one coach, who calls them and becomes their referrer.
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

-- The coaches at an activity, always including the one who made it. Names are kept
-- here because coaches from different teams can't open each other's profiles.
create table if not exists public.activity_coaches (
  activity_id uuid not null references public.activities (id) on delete cascade,
  coach_id    uuid not null references public.profiles (id) on delete cascade,
  coach_name  text,
  primary key (activity_id, coach_id)
);
create index if not exists activity_coaches_coach_idx on public.activity_coaches (coach_id);

create or replace function public.add_activity_owner()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.activity_coaches (activity_id, coach_id, coach_name)
  select new.id, p.id, p.full_name from public.profiles p where p.id = new.created_by_id
  on conflict do nothing;
  return null;
end $$;
drop trigger if exists activities_add_owner on public.activities;
create trigger activities_add_owner after insert on public.activities
  for each row execute function public.add_activity_owner();
insert into public.activity_coaches (activity_id, coach_id, coach_name)
select a.id, p.id, p.full_name from public.activities a join public.profiles p on p.id = a.created_by_id
on conflict do nothing;

-- Is this person (by default, the signed-in one) one of the coaches at the activity?
create or replace function public.on_activity_team(p_activity uuid, p_coach uuid default auth.uid())
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.activity_coaches t join public.profiles p on p.id = t.coach_id
    where t.activity_id = p_activity and t.coach_id = p_coach and p.role in ('coach', 'super_admin'))
$$;

-- You see an activity if you, or someone in your tree, was one of its coaches.
create or replace function public.can_see_activity(p_activity uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.activity_coaches t
    where t.activity_id = p_activity and public.can_see_prospects_of(t.coach_id))
$$;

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
      raise exception 'Only the coach who has this contact can change it.' using errcode = '42501';
    end if;
    if v_old.status = 'Converted' then
      raise exception 'This person is already a member. Change their details on their own page.';
    end if;
  else
    select * into v_act from public.activities where id = p_activity;
    if v_act.id is null or not (public.on_activity_team(v_act.id) or public.is_super_admin()) then
      raise exception 'Only the coaches at this activity can add contacts to it.' using errcode = '42501';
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
    -- It belongs to the coach who adds it. A Super Admin who wasn't there adds it for the activity's maker.
    insert into public.prospects (full_name, mobile, acquisition_method, activity_id, logged_by_id, next_follow_up_date)
    values (v_name, v_mobile,
            case v_act.kind when 'Camp' then 'Wellness Camp' when 'Afresh/Shake Party' then 'Afresh Party' else 'Invitation' end,
            v_act.id, case when public.on_activity_team(v_act.id) then auth.uid() else v_act.created_by_id end, v_act.held_on + 1)
    returning id into v_id;
  end if;
  update public.prospects
  set full_name = v_name, mobile = v_mobile,
      height_cm = m.height_cm, weight_kg = m.weight_kg, body_fat_pct = m.body_fat_pct, visceral_fat = m.visceral_fat,
      bmr_kcal = m.bmr_kcal, body_age = m.body_age, tsf_pct = m.tsf_pct, muscle_pct = m.muscle_pct
  where id = v_id;
  return v_id;
end $$;

-- Saves an activity together with its coaches, so one can't be saved without the other.
create or replace function public.save_activity(p_id uuid, p jsonb, p_coaches uuid[])
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_id    uuid := p_id;
  v_owner uuid := auth.uid();
  v_name  text;
begin
  if coalesce(public.my_role(), '') not in ('coach', 'super_admin') then
    raise exception 'Only a Coach or Super Admin can save activities.' using errcode = '42501';
  end if;
  if exists (select 1 from unnest(p_coaches) c(id)
             where not exists (select 1 from public.profiles p where p.id = c.id and p.role in ('coach', 'super_admin'))) then
    raise exception 'Only Coaches and Super Admins can share an activity.';
  end if;
  if p_id is null then
    insert into public.activities (kind, held_on, place, host_id, created_by_id)
    values (p ->> 'kind', (p ->> 'held_on')::date, p ->> 'place', nullif(p ->> 'host_id', '')::uuid, v_owner)
    returning id into v_id;
  else
    select created_by_id into v_owner from public.activities where id = p_id;
    if v_owner is null or not (v_owner = auth.uid() or public.is_super_admin()) then
      raise exception 'Only the coach who made this activity can change it.' using errcode = '42501';
    end if;
    update public.activities
    set kind = p ->> 'kind', held_on = (p ->> 'held_on')::date, place = p ->> 'place',
        host_id = nullif(p ->> 'host_id', '')::uuid
    where id = p_id;
  end if;

  select t.coach_name into v_name from public.activity_coaches t
  where t.activity_id = v_id and t.coach_id <> v_owner and t.coach_id <> all (coalesce(p_coaches, '{}'))
    and exists (select 1 from public.prospects x where x.activity_id = v_id and x.logged_by_id = t.coach_id and x.status <> 'Converted')
  limit 1;
  if found then
    raise exception '% still has contacts from this activity. Give them to another coach first.', coalesce(v_name, 'That coach');
  end if;
  delete from public.activity_coaches t
  where t.activity_id = v_id and t.coach_id <> v_owner and t.coach_id <> all (coalesce(p_coaches, '{}'));
  insert into public.activity_coaches (activity_id, coach_id, coach_name)
  select v_id, p.id, p.full_name from public.profiles p where p.id = any (p_coaches)
  on conflict do nothing;
  return v_id;
end $$;

-- Gives a contact to another coach at the same activity. The coach who has the
-- contact, the one who made the activity, or a Super Admin can do this.
create or replace function public.give_contact(p_id uuid, p_coach uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_old public.prospects;
begin
  select * into v_old from public.prospects where id = p_id;
  if v_old.activity_id is null or not (
       public.is_super_admin()
       or (public.on_activity_team(v_old.activity_id)
           and (v_old.logged_by_id = auth.uid()
                or exists (select 1 from public.activities a where a.id = v_old.activity_id and a.created_by_id = auth.uid())))) then
    raise exception 'Only the coach who has this contact, or who made the activity, can give it to someone else.' using errcode = '42501';
  end if;
  if v_old.status = 'Converted' then
    raise exception 'This person has already joined the club.';
  end if;
  if not public.on_activity_team(v_old.activity_id, p_coach) then
    raise exception 'Choose a coach who was at this activity.';
  end if;
  -- Read by guard_prospect_changes, for this one change only.
  perform set_config('app.giving_contact', p_id::text, true);
  update public.prospects set logged_by_id = p_coach where id = p_id;
  perform set_config('app.giving_contact', '', true);
end $$;

-- Same as in 0002, except that give_contact may change the owner.
create or replace function public.guard_prospect_changes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.is_super_admin() then
    if (new.logged_by_id is distinct from old.logged_by_id
        and coalesce(current_setting('app.giving_contact', true), '') <> old.id::text)
       or new.activity_id is distinct from old.activity_id
       or new.converted_profile_id is distinct from old.converted_profile_id then
      raise exception 'Only a Super Admin can reassign or convert a Reference.'
        using errcode = '42501';
    end if;
  end if;
  return new;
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

alter table public.activity_coaches enable row level security;
revoke all on public.activity_coaches from anon, authenticated;
grant select on public.activity_coaches to authenticated;   -- changed only through save_activity
grant all on public.activity_coaches to service_role;
drop policy if exists "activity coaches: see them if you can see the activity" on public.activity_coaches;
create policy "activity coaches: see them if you can see the activity"
  on public.activity_coaches for select to authenticated using (public.can_see_activity(activity_id));

drop policy if exists "activities: see your own, your tree's, or all if Super Admin" on public.activities;
create policy "activities: see your own, your tree's, or all if Super Admin"
  on public.activities for select to authenticated using (public.can_see_prospects_of(created_by_id) or public.can_see_activity(id));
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

drop policy if exists "prospects: coaches at an activity see all its contacts" on public.prospects;
create policy "prospects: coaches at an activity see all its contacts"
  on public.prospects for select to authenticated
  using (activity_id is not null and public.on_activity_team(activity_id));
-- Seeing a shared contact isn't enough to log a call: it must be yours, or your tree's.
drop policy if exists "follow_ups: add notes to References you can see" on public.follow_ups;
create policy "follow_ups: add notes to References you can see"
  on public.follow_ups for insert to authenticated
  with check (
    author_id = auth.uid()
    and exists (select 1 from public.prospects p where p.id = prospect_id and public.can_see_prospects_of(p.logged_by_id))
  );

revoke execute on function public.save_contact(uuid, uuid, jsonb), public.save_activity(uuid, jsonb, uuid[]),
  public.give_contact(uuid, uuid), public.on_activity_team(uuid, uuid), public.can_see_activity(uuid) from public, anon;
grant execute on function public.save_contact(uuid, uuid, jsonb), public.save_activity(uuid, jsonb, uuid[]),
  public.give_contact(uuid, uuid), public.on_activity_team(uuid, uuid), public.can_see_activity(uuid) to authenticated, service_role;

notify pgrst, 'reload schema';

select 'Ready: shared activities, contacts and follow-ups.' as result;
