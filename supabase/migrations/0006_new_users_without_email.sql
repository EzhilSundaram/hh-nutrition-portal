-- =====================================================================
-- 0006: Let New Users be saved without an email
--
-- The profiles table was first made in the Supabase dashboard, where some
-- columns were marked "must be filled". New Users added at the counter have
-- no email, so saving them failed. This removes those old demands and keeps
-- the ones we need (id, name, role and the automatic dates).
--
-- No data is changed or deleted. Run after 0005. Safe to run more than once.
-- =====================================================================
do $$
declare
  c record;
begin
  -- 1. Columns that may be blank.
  for c in
    select attname from pg_attribute
    where attrelid = 'public.profiles'::regclass and attnum > 0 and not attisdropped and attnotnull
      and attname not in ('id', 'full_name', 'role', 'created_at', 'updated_at')
  loop
    execute format('alter table public.profiles alter column %I drop not null', c.attname);
  end loop;

  -- 2. Old lists of allowed acquisition methods (they had "Camp", not "Wellness Camp").
  for c in
    select con.conname from pg_constraint con
    join pg_attribute a on a.attrelid = con.conrelid and con.conkey = array[a.attnum]
    where con.conrelid = 'public.profiles'::regclass and con.contype = 'c' and a.attname = 'acquisition_method'
  loop
    execute format('alter table public.profiles drop constraint %I', c.conname);
  end loop;
end $$;

-- 3. Try saving a New User for every choice on the form, then undo it.
--    If anything still blocks it, this stops with the exact reason.
do $$
declare
  m text;
begin
  foreach m in array array['Invitation', 'Afresh Party', 'Wellness Camp', 'Walk-In', 'Referral', 'Social Media / Other'] loop
    begin
      insert into public.profiles (id, full_name, role, acquisition_method, walked_in_on, booked_program)
      values (gen_random_uuid(), 'Self-check', 'nu', m, current_date, '3 Days Trial');
      raise exception 'undo self-check' using errcode = 'P0099';
    exception when sqlstate 'P0099' then null; -- the test row is gone again
    end;
  end loop;
end $$;

notify pgrst, 'reload schema';

select 'Ready: New Users can be saved without an email.' as result;
