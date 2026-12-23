-- =====================================================================
-- 0007: Counsellor, recommendations, and body readings for every role
--
--   * Each person can have a counsellor (a Coach, Associate or Super Admin)
--     and that counsellor's recommendation. The counsellor can see the person.
--   * Body readings can be recorded for every role, by Super Admin, by the
--     person's direct referrer, or by a Coach / Associate for themselves.
--   * Anyone who can see a person (not the person) can add notes to each reading day.
--   * Every person can see their own readings, notes and recommendation.
--
-- No data is changed or deleted. Run after 0006. Safe to run more than once.
-- If 0002 or 0005 is ever run again, run this again after it.
-- =====================================================================
do $$
begin
  if to_regclass('public.body_measurements') is null then
    raise exception 'Run 0005_new_users_and_body_history.sql first, then 0006, then this file.';
  end if;
  if exists (select 1 from pg_attribute where attrelid = 'public.profiles'::regclass
             and attname = 'email' and attnotnull) then
    raise exception 'Run 0006_new_users_without_email.sql first, then this file.';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Counsellor and recommendation
-- ---------------------------------------------------------------------
alter table public.profiles
  add column if not exists counselled_by_id uuid,
  add column if not exists counsellor_recommendation text;
alter table public.profiles drop constraint if exists profiles_counselled_by_id_fkey;
alter table public.profiles add constraint profiles_counselled_by_id_fkey
  foreign key (counselled_by_id) references public.profiles (id) on delete set null;
create index if not exists profiles_counselled_by_id_idx on public.profiles (counselled_by_id);

-- Same as in 0002, plus: a counsellor sees the people they counsel.
create or replace function public.can_see_profile(target uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select case
    when auth.uid() is null then false
    when target = auth.uid() then true
    when public.my_role() = 'super_admin' then true
    when public.my_role() in ('coach', 'associate')
      and exists (select 1 from public.profiles p where p.id = target and p.counselled_by_id = auth.uid()) then true
    when public.my_role() = 'coach' then
      exists (select 1 from public.my_downline() d where d.id = target)
    when public.my_role() = 'associate' then
      exists (
        select 1 from public.profiles p
        where p.id = target
          and p.referred_by_id = auth.uid()
          and p.role in ('nu', 'pu')
      )
    else false
  end
$$;

-- Who may record this person's body readings.
create or replace function public.can_record_body(target uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = target
      and (public.is_super_admin()
           or (public.my_role() in ('coach', 'associate') and p.id = auth.uid())
           or (public.my_role() = 'coach' and p.referred_by_id = auth.uid())
           or (public.my_role() = 'associate' and p.referred_by_id = auth.uid() and p.role in ('nu', 'pu')))
  )
$$;

-- Members can edit their own profile, so the counselling fields need their own guard.
create or replace function public.guard_counselling()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_leads boolean;
begin
  if new.counselled_by_id is not null
     and (tg_op = 'INSERT' or new.counselled_by_id is distinct from old.counselled_by_id) then
    if new.counselled_by_id = new.id or not exists (
      select 1 from public.profiles c
      where c.id = new.counselled_by_id and c.role in ('super_admin', 'coach', 'associate')) then
      raise exception 'The counsellor must be another member who is a Coach, Associate or Super Admin.';
    end if;
  end if;

  if tg_op = 'UPDATE' and auth.uid() is not null and not public.is_super_admin() then
    v_leads := old.id <> auth.uid() and public.can_record_body(old.id);
    if new.counselled_by_id is distinct from old.counselled_by_id and not v_leads then
      raise exception 'Only their referrer or a Super Admin can choose the counsellor.' using errcode = '42501';
    end if;
    if new.counsellor_recommendation is distinct from old.counsellor_recommendation
       and not v_leads
       and not coalesce(old.counselled_by_id = auth.uid() and public.my_role() in ('coach', 'associate'), false) then
      raise exception 'Only the counsellor, their referrer or a Super Admin can write the recommendation.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists profiles_guard_counselling on public.profiles;
create trigger profiles_guard_counselling
  before insert or update on public.profiles
  for each row execute function public.guard_counselling();

-- Names to choose a counsellor from. Name and role only, never private details.
create or replace function public.counsellor_choices()
returns table (id uuid, full_name text, role text)
language sql stable security definer
set search_path = ''
as $$
  select p.id, p.full_name, p.role
  from public.profiles p
  where p.role in ('super_admin', 'coach', 'associate')
    and public.my_role() in ('super_admin', 'coach', 'associate')
  order by p.full_name
$$;

-- Referrer and counsellor of someone you can see: name and role only.
create or replace function public.person_contacts(target uuid)
returns table (referrer_name text, referrer_role text, counsellor_name text, counsellor_role text)
language sql stable security definer
set search_path = ''
as $$
  select r.full_name, r.role, c.full_name, c.role
  from public.profiles p
  left join public.profiles r on r.id = p.referred_by_id
  left join public.profiles c on c.id = p.counselled_by_id
  where p.id = target and public.can_see_profile(target)
$$;

-- Saves the counsellor and recommendation. Who may change which is checked by guard_counselling.
create or replace function public.save_counselling(target uuid, p_counsellor uuid, p_recommendation text)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not public.can_see_profile(target) then
    raise exception 'You do not have access to this person.' using errcode = '42501';
  end if;
  update public.profiles
  set counselled_by_id = p_counsellor,
      counsellor_recommendation = nullif(trim(p_recommendation), '')
  where id = target;
end $$;

-- Same as in 0005, plus the counsellor and recommendation.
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
                               profession, date_of_birth, walked_in_on, booked_program, prospect_id,
                               counselled_by_id, counsellor_recommendation)
  values (v_id, v_name, v_mobile, 'nu', auth.uid(), nullif(p_profile ->> 'acquisition_method', ''),
          nullif(trim(p_profile ->> 'profession'), ''), nullif(p_profile ->> 'date_of_birth', '')::date,
          v_walked, nullif(p_profile ->> 'booked_program', ''), v_lead.id,
          nullif(p_profile ->> 'counselled_by_id', '')::uuid, nullif(trim(p_profile ->> 'counsellor_recommendation'), ''));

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

-- ---------------------------------------------------------------------
-- Body readings, for every role
-- ---------------------------------------------------------------------
drop policy if exists "body: Coach records for New Users they referred" on public.body_measurements;
drop policy if exists "body: Coach corrects readings" on public.body_measurements;
drop policy if exists "body: Coach removes readings" on public.body_measurements;

drop policy if exists "body: referrer or Super Admin records" on public.body_measurements;
create policy "body: referrer or Super Admin records"
  on public.body_measurements for insert to authenticated
  with check (public.can_record_body(profile_id) and recorded_by_id = auth.uid());

drop policy if exists "body: referrer or Super Admin corrects" on public.body_measurements;
create policy "body: referrer or Super Admin corrects"
  on public.body_measurements for update to authenticated
  using (public.can_record_body(profile_id))
  with check (public.can_record_body(profile_id));

drop policy if exists "body: referrer or Super Admin removes" on public.body_measurements;
create policy "body: referrer or Super Admin removes"
  on public.body_measurements for delete to authenticated
  using (public.can_record_body(profile_id));

-- ---------------------------------------------------------------------
-- body_notes: recommendations and notes on one reading day
-- ---------------------------------------------------------------------
create table if not exists public.body_notes (
  id             uuid primary key default gen_random_uuid(),
  measurement_id uuid not null references public.body_measurements (id) on delete cascade,
  note           text not null check (length(trim(note)) between 1 and 2000),
  author_id      uuid references public.profiles (id) on delete set null,
  -- Kept with the note, so the person can see who wrote it without seeing that profile.
  author_name    text,
  author_role    text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists body_notes_measurement_id_idx on public.body_notes (measurement_id, created_at);

-- The author is always the logged-in person. Afterwards only the text can change.
create or replace function public.stamp_body_note()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.author_id := auth.uid();
    select p.full_name, p.role into new.author_name, new.author_role
    from public.profiles p where p.id = auth.uid();
  else
    new.measurement_id := old.measurement_id;
    new.author_name := old.author_name;
    new.author_role := old.author_role;
    new.created_at := old.created_at;
    -- Becomes blank only when the author's profile is deleted.
    if new.author_id is not null then new.author_id := old.author_id; end if;
    new.updated_at := now();
  end if;
  return new;
end $$;

drop trigger if exists body_notes_stamp on public.body_notes;
create trigger body_notes_stamp
  before insert or update on public.body_notes
  for each row execute function public.stamp_body_note();

alter table public.body_notes enable row level security;
revoke all on public.body_notes from anon;
grant select, insert, update, delete on public.body_notes to authenticated;
grant all on public.body_notes to service_role;

-- The check on body_measurements is itself filtered by its rules, so you
-- reach notes only for people you can see.
drop policy if exists "notes: see them if you can see the reading" on public.body_notes;
create policy "notes: see them if you can see the reading"
  on public.body_notes for select to authenticated
  using (exists (select 1 from public.body_measurements m where m.id = measurement_id));

drop policy if exists "notes: add to people you can see, not yourself" on public.body_notes;
create policy "notes: add to people you can see, not yourself"
  on public.body_notes for insert to authenticated
  with check (
    author_id = auth.uid()
    and exists (select 1 from public.body_measurements m
                where m.id = measurement_id and m.profile_id <> auth.uid()));

drop policy if exists "notes: edit your own" on public.body_notes;
create policy "notes: edit your own"
  on public.body_notes for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());

drop policy if exists "notes: delete your own, or any if Super Admin" on public.body_notes;
create policy "notes: delete your own, or any if Super Admin"
  on public.body_notes for delete to authenticated
  using (author_id = auth.uid() or public.is_super_admin());

revoke execute on function public.can_record_body(uuid), public.counsellor_choices(), public.person_contacts(uuid),
                           public.save_counselling(uuid, uuid, text) from public, anon;
grant execute on function public.can_record_body(uuid), public.counsellor_choices(), public.person_contacts(uuid),
                          public.save_counselling(uuid, uuid, text) to authenticated, service_role;

notify pgrst, 'reload schema';

select 'Ready: counsellors, weekly readings for every role, and notes.' as result;
