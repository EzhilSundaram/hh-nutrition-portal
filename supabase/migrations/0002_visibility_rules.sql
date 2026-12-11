-- =====================================================================
-- H&H Nutrition Center portal — Phase 1, part 2: who can see and change what
--
-- Row Level Security (RLS) makes the database itself filter every request
-- by who is logged in, so a screen with a bug still cannot leak data.
--
-- Rules (owner decisions, 2026-12-11)
--   Super Admin  sees and manages everything; the only one who approves promotions
--   Coach        sees their referral tree 3 levels deep, and the References
--                that tree logged; may request promotions for direct referrals
--   Associate    sees the NUs and PUs they referred directly, and their own References
--   PU / NU      see only themselves
--
-- Safe to run more than once. Run after 0001_core_tables.sql.
-- =====================================================================

-- Stop early with a clear message if part 1 has not been run yet.
do $$
declare
  t text;
begin
  foreach t in array array['profiles', 'prospects', 'follow_ups', 'role_change_requests', 'role_history'] loop
    if to_regclass('public.' || t) is null then
      raise exception 'Table public.% is missing. Run 0001_core_tables.sql first (it must finish with "Success"), then run this file again.', t;
    end if;
  end loop;
end $$;


-- ---------------------------------------------------------------------
-- Helper functions
-- "security definer" lets them read profiles without being blocked by the
-- very rules they help enforce. Each one only ever reveals data about the
-- logged-in user or their own tree.
-- ---------------------------------------------------------------------

-- The logged-in user's role.
create or replace function public.my_role()
returns text
language sql stable security definer
set search_path = ''
as $$
  select p.role from public.profiles p where p.id = auth.uid()
$$;

create or replace function public.is_super_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(public.my_role() = 'super_admin', false)
$$;

-- Everyone below the logged-in user, up to 3 levels, with their level
-- (1 = referred directly). Used for Coach visibility and the
-- Direct vs. Team filter.
create or replace function public.my_downline()
returns table (id uuid, depth int)
language sql stable security definer
set search_path = ''
as $$
  with recursive tree (id, depth) as (
    select p.id, 1
    from public.profiles p
    where p.referred_by_id = auth.uid()
    union all
    select p.id, t.depth + 1
    from public.profiles p
    join tree t on p.referred_by_id = t.id
    where t.depth < 3
  )
  select tree.id, min(tree.depth)::int
  from tree
  where tree.id <> auth.uid()
  group by tree.id
$$;

-- Can the logged-in user see this person's profile?
create or replace function public.can_see_profile(target uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select case
    when auth.uid() is null then false
    when target = auth.uid() then true
    when public.my_role() = 'super_admin' then true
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

-- Can the logged-in user see References logged by this person?
create or replace function public.can_see_prospects_of(logger uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select case
    when auth.uid() is null then false
    when logger = auth.uid() then true
    when public.my_role() = 'super_admin' then true
    when public.my_role() = 'coach' then
      exists (select 1 from public.my_downline() d where d.id = logger)
    else false
  end
$$;

-- The logged-in user's own referrer: name and role only, never their
-- private details. Used for the "Referred by" badge.
create or replace function public.my_referrer()
returns table (id uuid, full_name text, role text)
language sql stable security definer
set search_path = ''
as $$
  select r.id, r.full_name, r.role
  from public.profiles me
  join public.profiles r on r.id = me.referred_by_id
  where me.id = auth.uid()
$$;

-- Duplicate check before logging a Reference.
-- Returns one row if the mobile number is already known, naming who has it,
-- e.g. "Already registered by Priya S. (Associate)". Returns nothing if new.
create or replace function public.check_mobile(p_mobile text)
returns table (record_type text, full_name text, registered_by_name text, registered_by_role text)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_key text := right(regexp_replace(coalesce(p_mobile, ''), '\D', '', 'g'), 10);
begin
  if public.my_role() is null or public.my_role() not in ('super_admin', 'coach', 'associate') then
    raise exception 'Only Coaches, Associates and Super Admins can check numbers.'
      using errcode = '42501';
  end if;

  if length(v_key) <> 10 then
    return;
  end if;

  -- Already a member with a login?
  return query
    select 'member'::text, m.full_name, r.full_name, r.role
    from public.profiles m
    left join public.profiles r on r.id = m.referred_by_id
    where right(regexp_replace(coalesce(m.mobile, ''), '\D', '', 'g'), 10) = v_key
    limit 1;
  if found then
    return;
  end if;

  -- Already logged as a Reference?
  return query
    select 'reference'::text, pr.full_name, l.full_name, l.role
    from public.prospects pr
    join public.profiles l on l.id = pr.logged_by_id
    where pr.mobile_key = v_key
    limit 1;
end $$;


-- ---------------------------------------------------------------------
-- Guard rails (triggers)
-- ---------------------------------------------------------------------

-- Only a Super Admin (or the server) may change someone's role, referrer,
-- email or linked Reference. Members may still edit their own name,
-- mobile, profession and health details.
create or replace function public.guard_profile_changes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.is_super_admin() then
    if new.role is distinct from old.role
       or new.referred_by_id is distinct from old.referred_by_id
       or new.email is distinct from old.email
       or new.prospect_id is distinct from old.prospect_id
       or new.id is distinct from old.id then
      raise exception 'Only a Super Admin can change role, referrer, email or linked Reference.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists profiles_guard_changes on public.profiles;
create trigger profiles_guard_changes
  before update on public.profiles
  for each row execute function public.guard_profile_changes();

-- Record every role change in role_history automatically.
create or replace function public.log_role_change()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.role is distinct from old.role then
    insert into public.role_history (profile_id, from_role, to_role, changed_by_id, request_id)
    values (
      new.id,
      case when tg_op = 'UPDATE' then old.role end,
      new.role,
      auth.uid(),
      nullif(current_setting('app.role_request_id', true), '')::uuid
    );
  end if;
  return new;
end $$;

drop trigger if exists profiles_log_role_change on public.profiles;
create trigger profiles_log_role_change
  after insert or update of role on public.profiles
  for each row execute function public.log_role_change();

-- A Reference keeps the person who logged it; only a Super Admin may reassign.
create or replace function public.guard_prospect_changes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.is_super_admin() then
    if new.logged_by_id is distinct from old.logged_by_id
       or new.converted_profile_id is distinct from old.converted_profile_id then
      raise exception 'Only a Super Admin can reassign or convert a Reference.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists prospects_guard_changes on public.prospects;
create trigger prospects_guard_changes
  before update on public.prospects
  for each row execute function public.guard_prospect_changes();

-- Adding a follow-up note can also move the Reference's status and next date.
create or replace function public.apply_follow_up()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status_after is not null or new.next_follow_up_date is not null then
    update public.prospects
    set status = coalesce(new.status_after, status),
        next_follow_up_date = coalesce(new.next_follow_up_date, next_follow_up_date)
    where id = new.prospect_id;
  end if;
  return new;
end $$;

drop trigger if exists follow_ups_apply on public.follow_ups;
create trigger follow_ups_apply
  after insert on public.follow_ups
  for each row execute function public.apply_follow_up();

-- Promotion requests: fill in the role the person has today, and when a
-- Super Admin approves, change the role (role_history records it).
create or replace function public.handle_role_request()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_current text;
begin
  if tg_op = 'INSERT' then
    select role into v_current from public.profiles where id = new.profile_id;
    if v_current is distinct from new.from_role then
      raise exception 'This person is currently %, not %.', v_current, new.from_role;
    end if;
    return new;
  end if;

  -- UPDATE: only the decision fields may change, and only once.
  if old.status <> 'pending' then
    raise exception 'This request has already been decided.';
  end if;
  if new.profile_id <> old.profile_id or new.from_role <> old.from_role
     or new.to_role <> old.to_role or new.requested_by_id <> old.requested_by_id then
    raise exception 'Only the decision on a request can be changed.';
  end if;

  if new.status in ('approved', 'rejected') then
    new.decided_by_id := auth.uid();
    new.decided_at := now();
  end if;

  if new.status = 'approved' then
    perform set_config('app.role_request_id', new.id::text, true);
    update public.profiles
    set role = new.to_role
    where id = new.profile_id and role = new.from_role;
    if not found then
      raise exception 'This person''s role has changed since the request was made.';
    end if;
    perform set_config('app.role_request_id', '', true);
  end if;

  return new;
end $$;

drop trigger if exists role_change_requests_handle on public.role_change_requests;
create trigger role_change_requests_handle
  before insert or update on public.role_change_requests
  for each row execute function public.handle_role_request();


-- ---------------------------------------------------------------------
-- Turn on Row Level Security and replace any older rules.
-- Rules made earlier in the dashboard are removed: in Postgres, extra
-- "allow" rules add up, so one loose old rule would undo these.
-- ---------------------------------------------------------------------
do $$
declare
  pol record;
begin
  for pol in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('profiles', 'prospects', 'follow_ups', 'role_change_requests', 'role_history')
  loop
    execute format('drop policy %I on %I.%I', pol.policyname, pol.schemaname, pol.tablename);
  end loop;
end $$;

alter table public.profiles             enable row level security;
alter table public.prospects            enable row level security;
alter table public.follow_ups           enable row level security;
alter table public.role_change_requests enable row level security;
alter table public.role_history         enable row level security;

-- Logged-out visitors get nothing.
revoke all on public.profiles, public.prospects, public.follow_ups,
              public.role_change_requests, public.role_history from anon;


-- profiles -------------------------------------------------------------
create policy "profiles: see self, your tree, or all if Super Admin"
  on public.profiles for select to authenticated
  using (public.can_see_profile(id));

create policy "profiles: Super Admin adds people"
  on public.profiles for insert to authenticated
  with check (public.is_super_admin());

create policy "profiles: edit yourself, or anyone if Super Admin"
  on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_super_admin())
  with check (id = auth.uid() or public.is_super_admin());

create policy "profiles: Super Admin removes people"
  on public.profiles for delete to authenticated
  using (public.is_super_admin());


-- prospects (References) ------------------------------------------------
create policy "prospects: see your own, your tree's, or all if Super Admin"
  on public.prospects for select to authenticated
  using (public.can_see_prospects_of(logged_by_id));

create policy "prospects: Coaches, Associates and Super Admins log References"
  on public.prospects for insert to authenticated
  with check (
    public.my_role() in ('super_admin', 'coach', 'associate')
    and logged_by_id = auth.uid()
    and converted_profile_id is null
  );

create policy "prospects: update References you can see"
  on public.prospects for update to authenticated
  using (public.can_see_prospects_of(logged_by_id))
  with check (public.can_see_prospects_of(logged_by_id));

create policy "prospects: Super Admin deletes"
  on public.prospects for delete to authenticated
  using (public.is_super_admin());


-- follow_ups -------------------------------------------------------------
-- The check on prospects below is itself filtered by the prospects rules,
-- so you see notes only on References you can see.
create policy "follow_ups: see notes on References you can see"
  on public.follow_ups for select to authenticated
  using (exists (select 1 from public.prospects p where p.id = prospect_id));

create policy "follow_ups: add notes to References you can see"
  on public.follow_ups for insert to authenticated
  with check (
    author_id = auth.uid()
    and exists (select 1 from public.prospects p where p.id = prospect_id)
  );

create policy "follow_ups: Super Admin edits or deletes notes"
  on public.follow_ups for update to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy "follow_ups: Super Admin deletes notes"
  on public.follow_ups for delete to authenticated
  using (public.is_super_admin());


-- role_change_requests ---------------------------------------------------
create policy "role requests: Super Admin, the requester, or the person"
  on public.role_change_requests for select to authenticated
  using (public.is_super_admin() or requested_by_id = auth.uid() or profile_id = auth.uid());

-- Coaches request promotions for people they referred directly.
create policy "role requests: Coach requests for direct referrals"
  on public.role_change_requests for insert to authenticated
  with check (
    requested_by_id = auth.uid()
    and status = 'pending'
    and decided_by_id is null
    and (
      public.is_super_admin()
      or (
        public.my_role() = 'coach'
        and exists (select 1 from public.my_downline() d where d.id = profile_id and d.depth = 1)
      )
    )
  );

-- Only a Super Admin approves or rejects.
create policy "role requests: Super Admin decides"
  on public.role_change_requests for update to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());


-- role_history (read-only; written by trigger) ---------------------------
create policy "role history: visible with the profile"
  on public.role_history for select to authenticated
  using (public.can_see_profile(profile_id));


-- ---------------------------------------------------------------------
-- Function permissions: logged-in users only.
-- ---------------------------------------------------------------------
revoke execute on function
  public.my_role(), public.is_super_admin(), public.my_downline(),
  public.can_see_profile(uuid), public.can_see_prospects_of(uuid),
  public.my_referrer(), public.check_mobile(text)
from public, anon;

grant execute on function
  public.my_role(), public.is_super_admin(), public.my_downline(),
  public.can_see_profile(uuid), public.can_see_prospects_of(uuid),
  public.my_referrer(), public.check_mobile(text)
to authenticated, service_role;
