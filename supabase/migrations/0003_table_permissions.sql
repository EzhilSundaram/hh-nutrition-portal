-- =====================================================================
-- H&H Nutrition Center portal — Phase 1, part 3: table permissions
--
-- Newer Supabase projects don't automatically let logged-in users reach
-- tables created with SQL. Without these grants every request from the
-- app fails, even for your own profile.
--
-- This only opens the door to logged-in users. Which ROWS each person
-- sees is still decided by the rules in 0002_visibility_rules.sql.
-- Logged-out visitors (anon) still get nothing.
--
-- Safe to run more than once. Run after 0002_visibility_rules.sql.
-- =====================================================================

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on
  public.profiles,
  public.prospects,
  public.follow_ups,
  public.role_change_requests
to authenticated;

-- role_history is written only by the database itself, so read-only here.
grant select on public.role_history to authenticated;

-- The server function (api/create-user.js) uses the secret key.
grant all on
  public.profiles,
  public.prospects,
  public.follow_ups,
  public.role_change_requests,
  public.role_history
to service_role;
