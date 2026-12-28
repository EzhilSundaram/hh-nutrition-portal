-- =====================================================================
-- 0011: Daily routine on each wellness plan, and food tracking
--
--   * Every wellness plan carries a 13-step daily routine. Each step can have
--     products and a recommendation. A plan with no saved routine uses the
--     standard 13 steps. (Step names are in src/lib/food-rules.js.)
--   * Coaches mark each step done or missed, per person per day.
--   * Same access as attendance: Coaches mark people they can see, Super Admins
--     anyone; members only view their own.
--
-- No data is changed or deleted. Run after 0010. Safe to run more than once.
-- =====================================================================
do $$
begin
  if to_regclass('public.daily_checkins') is null then
    raise exception 'Run 0010_attendance.sql first, then this file.';
  end if;
end $$;

-- { "1": { "on": true, "note": "…", "products": [{ "id": "…", "name": "…" }], "litres": null }, … "13": … }
alter table public.prescriptions add column if not exists routine jsonb;

create table if not exists public.daily_food (
  profile_id     uuid not null references public.profiles (id) on delete cascade,
  day            date not null,
  steps          jsonb not null default '{}',   -- { "1": true, "2": false }: done, missed
  water_l        numeric(4,2) check (water_l between 0 and 15),
  marked_by_id   uuid references public.profiles (id) on delete set null,
  marked_by_name text,
  updated_at     timestamptz not null default now(),
  primary key (profile_id, day)
);
create index if not exists daily_food_day_idx on public.daily_food (day);

-- Saves the routine without touching the plan's products or prices. Product names
-- are copied from the product master, because members can't read that list.
create or replace function public.save_routine(p_plan uuid, p_routine jsonb)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  owner uuid;
  clean jsonb := '{}';
  step jsonb;
  items jsonb;
begin
  select profile_id into owner from public.prescriptions where id = p_plan;
  if owner is null or not public.can_prescribe(owner) then
    raise exception 'Only a Super Admin, or the Coach who referred them, can change their daily routine.' using errcode = '42501';
  end if;
  for n in 1..13 loop
    step := coalesce(p_routine -> n::text, '{}');
    if length(step ->> 'note') > 500 then
      raise exception 'Keep each recommendation under 500 letters.';
    end if;
    if (step ->> 'litres')::numeric not between 0.5 and 15 then
      raise exception 'Enter a water goal from 0.5 to 15 litres.';
    end if;
    select coalesce(jsonb_agg(jsonb_build_object('id', pr.id, 'name', pr.name) order by pr.sort_order, pr.name), '[]')
      into items
      from public.products pr
      where pr.id in (select (x ->> 'id')::uuid from jsonb_array_elements(coalesce(step -> 'products', '[]')) x);
    clean := clean || jsonb_build_object(n::text, jsonb_build_object(
      'on', coalesce((step ->> 'on')::boolean, true),
      'note', coalesce(trim(step ->> 'note'), ''),
      'products', items,
      'litres', case when n = 13 then (step ->> 'litres')::numeric end));
  end loop;
  update public.prescriptions set routine = clean where id = p_plan;
end $$;

-- Marks some steps for one day: true = done, false = missed, null = clear the mark.
-- Only the given steps change, so two coaches can't overwrite each other.
-- p_litres is saved when step 13 (water) is among them.
create or replace function public.mark_food(target uuid, p_day date, p_steps integer[], p_done boolean, p_litres numeric default null)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  marks jsonb;
begin
  if not public.can_mark_attendance(target) then
    raise exception 'Only a Coach or Super Admin can mark food tracking, for people they can see.' using errcode = '42501';
  end if;
  -- One day of slack: India's day starts before the server's does.
  if p_day is null or p_day > current_date + 1 then
    raise exception 'Food tracking can''t be marked for a future date.';
  end if;
  if coalesce(cardinality(p_steps), 0) = 0 or not p_steps <@ array[1,2,3,4,5,6,7,8,9,10,11,12,13] then
    raise exception 'Choose a step from 1 to 13.';
  end if;
  select case when p_done is null then '{}' else jsonb_object_agg(s::text, p_done) end into marks from unnest(p_steps) s;

  insert into public.daily_food as f (profile_id, day, steps, water_l, marked_by_id, marked_by_name)
  select target, p_day, marks, case when 13 = any (p_steps) then p_litres end, me.id, me.full_name
  from public.profiles me where me.id = auth.uid()
  on conflict (profile_id, day) do update
    set steps = (f.steps - p_steps::text[]) || marks,
        water_l = case when 13 = any (p_steps) then p_litres else f.water_l end,
        marked_by_id = excluded.marked_by_id, marked_by_name = excluded.marked_by_name, updated_at = now();
  delete from public.daily_food where profile_id = target and day = p_day and steps = '{}' and water_l is null;
end $$;

-- Everyone the signed-in person can see, with the plan in use that day and its marks.
create or replace function public.food_sheet(p_day date)
returns table (id uuid, full_name text, mobile text, role text,
               plan_id uuid, plan_name text, routine jsonb, steps jsonb, water_l numeric)
language sql stable security invoker
set search_path = ''
as $$
  select p.id, p.full_name, p.mobile, p.role, rx.id, rx.name, rx.routine, coalesce(f.steps, '{}'), f.water_l
  from public.profiles p
  left join lateral (
    select r.id, r.name, r.routine from public.prescriptions r
    where r.profile_id = p.id and r.prescribed_on <= p_day
    order by r.prescribed_on desc, r.created_at desc limit 1
  ) rx on true
  left join public.daily_food f on f.profile_id = p.id and f.day = p_day
$$;

alter table public.daily_food enable row level security;
revoke all on public.daily_food from anon, authenticated;
grant select on public.daily_food to authenticated;   -- marking goes through mark_food
grant all on public.daily_food to service_role;

drop policy if exists "food tracking: see it if you can see the person" on public.daily_food;
create policy "food tracking: see it if you can see the person"
  on public.daily_food for select to authenticated using (public.can_see_profile(profile_id));

revoke execute on function public.save_routine(uuid, jsonb),
  public.mark_food(uuid, date, integer[], boolean, numeric), public.food_sheet(date) from public, anon;
grant execute on function public.save_routine(uuid, jsonb),
  public.mark_food(uuid, date, integer[], boolean, numeric), public.food_sheet(date) to authenticated, service_role;

notify pgrst, 'reload schema';

select 'Ready: daily routine and food tracking.' as result;
