-- Stops unless this database is empty, or was made by this file before.
-- Then clears it, so running the file again is a full reset.
do $$
declare
  v_people bigint := 0;
  v_tables text;
begin
  if to_regclass('test_only.marker') is null then
    if to_regclass('public.profiles') is not null then
      execute 'select count(*) from public.profiles' into v_people;
    end if;
    if v_people > 0 or exists (select 1 from auth.users) then
      raise exception 'STOPPED, nothing was changed: this database already has people in it. Run this only in the new, empty TEST project.';
    end if;
    create schema test_only;
    create table test_only.marker (made_at timestamptz not null default now());
    alter table test_only.marker enable row level security;
  end if;
  select string_agg(format('public.%I', tablename), ', ') into v_tables from pg_tables where schemaname = 'public';
  if v_tables is not null then
    execute 'truncate ' || v_tables || ' cascade';
  end if;
  delete from auth.users;
end $$;
