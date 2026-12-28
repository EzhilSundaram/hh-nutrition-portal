-- =====================================================================
-- 0008: HH ID, and members adding their own readings
--
--   * HH ID: the unique ID a person gets when they sign up as a customer.
--     Their direct referrer or a Super Admin fills it in; no two people share one.
--   * New Users and Personal Users can add their own body readings, and correct
--     or delete the ones they added. Readings taken by others stay locked to them.
--   * A New User or Personal User can also be converted straight to Coach.
--
-- No data is changed or deleted. Run after 0007. Safe to run more than once.
-- If 0002, 0005 or 0007 is ever run again, run this again after it.
-- =====================================================================
do $$
begin
  if to_regclass('public.body_notes') is null then
    raise exception 'Run 0007_counselling_and_notes.sql first, then this file.';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- HH ID
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists hh_id text;
alter table public.profiles drop constraint if exists profiles_hh_id_check;
alter table public.profiles add constraint profiles_hh_id_check check (length(hh_id) between 1 and 40);
create unique index if not exists profiles_hh_id_unique on public.profiles (hh_id);

-- Tidies the ID (no spaces, capitals) and checks who is changing it.
create or replace function public.guard_hh_id()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  new.hh_id := nullif(upper(regexp_replace(new.hh_id, '\s', '', 'g')), '');
  if tg_op = 'UPDATE' and new.hh_id is distinct from old.hh_id
     and auth.uid() is not null and not public.is_super_admin()
     and (old.id = auth.uid() or not public.can_record_body(old.id)) then
    raise exception 'Only their referrer or a Super Admin can change the HH ID.' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists profiles_guard_hh_id on public.profiles;
create trigger profiles_guard_hh_id
  before insert or update on public.profiles
  for each row execute function public.guard_hh_id();

-- Saves only the HH ID, so a Coach can fill it for a PU without editing the rest.
-- Who may change it is checked by guard_hh_id.
create or replace function public.save_hh_id(target uuid, p_hh_id text)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not public.can_see_profile(target) then
    raise exception 'You do not have access to this person.' using errcode = '42501';
  end if;
  update public.profiles set hh_id = p_hh_id where id = target;
end $$;

-- ---------------------------------------------------------------------
-- Everyone may record their own readings
-- ---------------------------------------------------------------------
-- Same as in 0007, but "for yourself" now covers every role.
create or replace function public.can_record_body(target uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = target
      and (public.is_super_admin()
           or p.id = auth.uid()
           or (public.my_role() = 'coach' and p.referred_by_id = auth.uid())
           or (public.my_role() = 'associate' and p.referred_by_id = auth.uid() and p.role in ('nu', 'pu')))
  )
$$;

-- NU and PU may change only the readings they added themselves.
create or replace function public.can_change_reading(target uuid, recorder uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.can_record_body(target)
    and (target <> auth.uid()
         or public.my_role() in ('super_admin', 'coach', 'associate')
         or coalesce(recorder = auth.uid(), false))
$$;

drop policy if exists "body: referrer or Super Admin records" on public.body_measurements;
drop policy if exists "body: yourself, referrer or Super Admin records" on public.body_measurements;
create policy "body: yourself, referrer or Super Admin records"
  on public.body_measurements for insert to authenticated
  with check (public.can_record_body(profile_id) and recorded_by_id = auth.uid());

drop policy if exists "body: referrer or Super Admin corrects" on public.body_measurements;
create policy "body: referrer or Super Admin corrects"
  on public.body_measurements for update to authenticated
  using (public.can_change_reading(profile_id, recorded_by_id))
  with check (public.can_change_reading(profile_id, recorded_by_id));

drop policy if exists "body: referrer or Super Admin removes" on public.body_measurements;
create policy "body: referrer or Super Admin removes"
  on public.body_measurements for delete to authenticated
  using (public.can_change_reading(profile_id, recorded_by_id));

revoke execute on function public.save_hh_id(uuid, text), public.can_change_reading(uuid, uuid) from public, anon;
grant execute on function public.save_hh_id(uuid, text), public.can_change_reading(uuid, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- Conversions: NU -> PU / Associate / Coach, PU -> Associate / Coach, Associate -> Coach
-- ---------------------------------------------------------------------
alter table public.role_change_requests drop constraint if exists role_change_requests_allowed_path;
alter table public.role_change_requests add constraint role_change_requests_allowed_path check (
  (from_role, to_role) in (('nu', 'pu'), ('nu', 'associate'), ('nu', 'coach'),
                           ('pu', 'associate'), ('pu', 'coach'), ('associate', 'coach')));

notify pgrst, 'reload schema';

select 'Ready: HH ID, and members can add their own readings.' as result;
