-- =====================================================================
-- 0010: Daily attendance, with weight
--
--   * One line per person per day: 'club' (they came) or 'home' (they follow at
--     home and sent their weight). Only 'club' counts as attendance.
--   * Coaches mark the people they can see, Super Admins mark anyone.
--     Members see their own record but can't change it.
--   * Kept apart from the weekly body readings, so a daily weight never hides
--     that someone's full reading is due.
--
-- No data is changed or deleted. Run after 0009. Safe to run more than once.
-- =====================================================================
do $$
begin
  if to_regclass('public.prescriptions') is null then
    raise exception 'Run 0009 (products) first, then this file.';
  end if;
end $$;

create table if not exists public.daily_checkins (
  profile_id     uuid not null references public.profiles (id) on delete cascade,
  day            date not null,
  place          text not null check (place in ('club', 'home')),
  weight_kg      numeric(5,1) check (weight_kg between 10 and 400),
  marked_by_id   uuid references public.profiles (id) on delete set null,
  marked_by_name text,
  updated_at     timestamptz not null default now(),
  primary key (profile_id, day),
  constraint daily_checkins_home_needs_weight check (place = 'club' or weight_kg is not null)
);
create index if not exists daily_checkins_day_idx on public.daily_checkins (day);

create or replace function public.can_mark_attendance(target uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(public.my_role() in ('super_admin', 'coach') and public.can_see_profile(target), false)
$$;

-- Marks one person for one day. An empty p_place removes the mark.
create or replace function public.mark_attendance(target uuid, p_day date, p_place text, p_weight numeric)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not public.can_mark_attendance(target) then
    raise exception 'Only a Coach or Super Admin can mark attendance, for people they can see.' using errcode = '42501';
  end if;
  -- One day of slack: India's day starts before the server's does.
  if p_day is null or p_day > current_date + 1 then
    raise exception 'Attendance can''t be marked for a future date.';
  end if;
  if p_place is null then
    delete from public.daily_checkins where profile_id = target and day = p_day;
    return;
  end if;
  insert into public.daily_checkins as c (profile_id, day, place, weight_kg, marked_by_id, marked_by_name)
  select target, p_day, p_place, p_weight, me.id, me.full_name from public.profiles me where me.id = auth.uid()
  on conflict (profile_id, day) do update
    set place = excluded.place, weight_kg = excluded.weight_kg,
        marked_by_id = excluded.marked_by_id, marked_by_name = excluded.marked_by_name, updated_at = now();
end $$;

-- Everyone the signed-in person can see, with their mark for the day. It runs with
-- that person's own access, so it can't show anyone extra. Last weight is the newest
-- before that day, from attendance or a body reading.
create or replace function public.attendance_sheet(p_day date)
returns table (id uuid, full_name text, mobile text, role text, booked_program text,
               place text, weight_kg numeric, last_weight numeric, last_weight_on date,
               last_visit date, visits bigint)
language sql stable security invoker
set search_path = ''
as $$
  select p.id, p.full_name, p.mobile, p.role, p.booked_program,
         c.place, c.weight_kg, w.weight_kg, w.day, v.last_visit, v.visits
  from public.profiles p
  left join public.daily_checkins c on c.profile_id = p.id and c.day = p_day
  left join lateral (
    select x.weight_kg, x.day from (
      (select d.weight_kg, d.day from public.daily_checkins d
       where d.profile_id = p.id and d.day < p_day and d.weight_kg is not null order by d.day desc limit 1)
      union all
      (select m.weight_kg, m.measured_on from public.body_measurements m
       where m.profile_id = p.id and m.measured_on < p_day and m.weight_kg is not null order by m.measured_on desc limit 1)
    ) x order by x.day desc limit 1
  ) w on true
  left join lateral (
    select max(d.day) filter (where d.day < p_day) as last_visit, count(*) as visits
    from public.daily_checkins d
    where d.profile_id = p.id and d.place = 'club' and d.day <= p_day
  ) v on true
$$;

alter table public.daily_checkins enable row level security;
revoke all on public.daily_checkins from anon, authenticated;
grant select on public.daily_checkins to authenticated;   -- marking goes through mark_attendance
grant all on public.daily_checkins to service_role;

drop policy if exists "attendance: see it if you can see the person" on public.daily_checkins;
create policy "attendance: see it if you can see the person"
  on public.daily_checkins for select to authenticated using (public.can_see_profile(profile_id));

revoke execute on function public.can_mark_attendance(uuid),
  public.mark_attendance(uuid, date, text, numeric), public.attendance_sheet(date) from public, anon;
grant execute on function public.can_mark_attendance(uuid),
  public.mark_attendance(uuid, date, text, numeric), public.attendance_sheet(date) to authenticated, service_role;

notify pgrst, 'reload schema';

select 'Ready: daily attendance.' as result;
