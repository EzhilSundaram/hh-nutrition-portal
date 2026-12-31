-- =====================================================================
-- Made-up people and about 3 months of records, for the TEST database only.
-- Dates count back from today, so a reset always looks current.
-- Phone numbers start with 5, which no Indian mobile does, so Call reaches nobody.
--
-- Patterns the reports (and later the AI) should be able to find:
--   losing    comes often, follows the food plan, loses weight
--   flat      comes often, but misses food steps; weight stays the same
--   gaining   comes half the time, misses most food steps; weight goes up
--   dropped   did well, then stopped coming about 3 weeks ago
--   irregular comes now and then
--   home      never comes; sends weight from home
--   trial     on a 3 or 9 day trial now
--   ended     finished a trial and never came back
-- =====================================================================
do $$
begin
  if to_regclass('test_only.marker') is null then
    raise exception 'STOPPED: this is not the test database.';
  end if;
end $$;

-- A steady "random" number from 0 to 1: the same words always give the same number.
create or replace function pg_temp.r(t text) returns numeric language sql immutable as
  $$ select (hashtext(t)::bigint & 2147483647) / 2147483647.0 $$;
create or replace function pg_temp.pid(n integer) returns uuid language sql immutable as
  $$ select ('7e570000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;

drop table if exists seed_people;
create temp table seed_people (
  n integer primary key, name text, role text, ref integer, sex text, age integer, job text, met text, focus text,
  pattern text, program text, days integer,   -- days since the first visit
  height numeric, weight numeric, lead integer);
insert into seed_people (n, name, role, ref, sex, age, job, met, focus, pattern, program, days, height, weight) values
  (1,  'Meena Test-Admin',   'super_admin', null, 'f', 41, 'Center Owner',   null,                  'General Fitness',        'flat',      null, 90, 158, 61),
  (2,  'Arun Test-Admin',    'super_admin', null, 'm', 45, 'Center Owner',   null,                  'General Fitness',        'losing',    null, 90, 172, 78),
  (3,  'Priya Raman',        'coach',       1,    'f', 38, 'Homemaker',      'Referral',            'Weight Management',      'losing',    null, 90, 156, 68),
  (4,  'Karthik Selvam',     'coach',       1,    'm', 42, 'Business Owner', 'Walk-In',             'Energy & Stamina',       'flat',      null, 90, 170, 79),
  (5,  'Lakshmi Narayanan',  'coach',       2,    'f', 47, 'Teacher',        'Afresh Party',        'Digestive Health',       'losing',    null, 90, 154, 66),
  (6,  'Senthil Kumar',      'coach',       3,    'm', 36, 'IT Professional','Referral',            'Weight Management',      'irregular', null, 88, 174, 84),
  (7,  'Divya Bharathi',     'coach',       4,    'f', 33, 'Bank Officer',   'Wellness Camp',       'Lifestyle Habit Support','flat',      null, 85, 160, 63),
  (8,  'Kavitha Mohan',      'associate',   3,    'f', 35, 'Tailor',         'Afresh Party',        'Weight Management',      'losing',    null, 86, 155, 72),
  (9,  'Ravi Chandran',      'associate',   3,    'm', 50, 'Retired',        'Invitation',          'Energy & Stamina',       'irregular', null, 80, 168, 76),
  (10, 'Anitha Devi',        'associate',   4,    'f', 29, 'Nurse',          'Wellness Camp',       'General Fitness',        'flat',      null, 82, 157, 59),
  (11, 'Murugan Pandi',      'associate',   4,    'm', 44, 'Shop Owner',     'Walk-In',             'Digestive Health',       'losing',    null, 78, 166, 83),
  (12, 'Sangeetha Ravi',     'associate',   5,    'f', 40, 'Homemaker',      'Referral',            'Weight Management',      'dropped',   null, 84, 152, 74),
  (13, 'Prakash Babu',       'associate',   6,    'm', 31, 'Driver',         'Invitation',          'General Fitness',        'losing',    null, 70, 171, 88),
  (14, 'Geetha Lakshman',    'associate',   7,    'f', 37, 'Homemaker',      'Afresh Party',        'Lifestyle Habit Support','flat',      null, 75, 159, 65),
  (15, 'Vijay Anand',        'associate',   5,    'm', 39, 'Farmer',         'Wellness Camp',       'Energy & Stamina',       'gaining',   null, 72, 169, 81),
  (16, 'Asha Kumari',        'pu',          3,    'f', 34, 'IT Professional','Walk-In',             'Weight Management',      'losing',    '1 Month UMS', 85, 158, 79),
  (17, 'Asha Mani',          'pu',          8,    'f', 45, 'Homemaker',      'Referral',            'Digestive Health',       'flat',      '1 Month UMS', 74, 153, 70),
  (18, 'Balaji Krishnan',    'pu',          3,    'm', 48, 'Accountant',     'Social Media / Other','Weight Management',      'dropped',   '1 Month UMS', 80, 167, 91),
  (19, 'Chitra Devan',       'pu',          4,    'f', 52, 'Retired',        'Invitation',          'Energy & Stamina',       'home',      '1 Month UMS', 77, 150, 64),
  (20, 'Dinesh Raj',         'pu',          4,    'm', 27, 'IT Professional','Walk-In',             'General Fitness',        'losing',    '1 Month UMS', 68, 176, 93),
  (21, 'Eswari Palani',      'pu',          5,    'f', 43, 'Tailor',         'Afresh Party',        'Weight Management',      'losing',    '1 Month UMS', 82, 151, 77),
  (22, 'Farook Ali',         'pu',          11,   'm', 46, 'Shop Owner',     'Referral',            'Digestive Health',       'gaining',   '1 Month UMS', 66, 165, 86),
  (23, 'Gomathi Sundar',     'pu',          5,    'f', 39, 'Homemaker',      'Wellness Camp',       'Lifestyle Habit Support','irregular', '1 Month UMS', 73, 156, 69),
  (24, 'Hari Prasad',        'pu',          6,    'm', 33, 'Police Officer', 'Referral',            'Energy & Stamina',       'flat',      '1 Month UMS', 60, 178, 85),
  (25, 'Indira Gopal',       'pu',          7,    'f', 58, 'Retired',        'Invitation',          'General Fitness',        'home',      '1 Month UMS', 70, 149, 62),
  (26, 'Jeeva Mary',         'pu',          10,   'f', 30, 'Teacher',        'Walk-In',             'Weight Management',      'losing',    '1 Month UMS', 64, 161, 82),
  (27, 'Kannan Subbu',       'pu',          7,    'm', 55, 'Farmer',         'Wellness Camp',       'Digestive Health',       'dropped',   '1 Month UMS', 79, 164, 80),
  (28, 'Latha Mahesh',       'pu',          12,   'f', 36, 'Homemaker',      'Afresh Party',        'Weight Management',      'gaining',   '1 Month UMS', 58, 155, 75),
  (29, 'Manoj Pillai',       'pu',          13,   'm', 41, 'Driver',         'Referral',            'General Fitness',        'irregular', '1 Month UMS', 55, 170, 82),
  (30, 'Nithya Sekar',       'pu',          14,   'f', 28, 'Bank Officer',   'Social Media / Other','Lifestyle Habit Support','flat',      '1 Month UMS', 62, 163, 66),
  (31, 'Oviya Kannan',       'nu',          3,    'f', 26, 'Student',        'Wellness Camp',       'Weight Management',      'trial',     '3 Days Trial', 2, 157, 71),
  (32, 'Pandian Raju',       'nu',          3,    'm', 49, 'Farmer',         'Wellness Camp',       'Digestive Health',       'trial',     '9 Days Trial', 8, 166, 84),
  (33, 'Queenie Thomas',     'nu',          4,    'f', 32, 'Nurse',          'Walk-In',             'General Fitness',        'trial',     '9 Days Trial', 5, 160, 68),
  (34, 'Ramesh Babu',        'nu',          4,    'm', 38, 'Shop Owner',     'Wellness Camp',       'Weight Management',      'ended',     '3 Days Trial', 24, 169, 90),
  (35, 'Saranya Velu',       'nu',          5,    'f', 31, 'Homemaker',      'Afresh Party',        'Weight Management',      'losing',    '1 Month UMS', 26, 154, 76),
  (36, 'Tamil Selvi',        'nu',          5,    'f', 44, 'Homemaker',      'Wellness Camp',       'Energy & Stamina',       'dropped',   '1 Month UMS', 45, 152, 72),
  (37, 'Udhaya Kumar',       'nu',          6,    'm', 29, 'IT Professional','Referral',            'Weight Management',      'losing',    '1 Month UMS', 22, 175, 97),
  (38, 'Vasanthi Raj',       'nu',          6,    'f', 53, 'Retired',        'Invitation',          'Digestive Health',       'irregular', '1 Month UMS', 30, 150, 67),
  (39, 'Wilson Joseph',      'nu',          7,    'm', 47, 'Business Owner', 'Wellness Camp',       'Energy & Stamina',       'ended',     '9 Days Trial', 35, 168, 87),
  (40, 'Yamuna Shankar',     'nu',          7,    'f', 35, 'Teacher',        'Walk-In',             'Lifestyle Habit Support','flat',      '1 Month UMS', 28, 158, 70),
  (41, 'Zakir Hussain',      'nu',          3,    'm', 40, 'Tailor',         'Referral',            'Weight Management',      'gaining',   '1 Month UMS', 27, 167, 85),
  (42, 'Amutha Rajan',       'nu',          4,    'f', 37, 'Homemaker',      'Afresh Party',        'Digestive Health',       'losing',    '1 Month UMS', 20, 153, 73),
  (43, 'Bharath Vel',        'nu',          5,    'm', 24, 'Student',        'Social Media / Other','General Fitness',        'trial',     '3 Days Trial', 1, 173, 64),
  (44, 'Chandra Mouli',      'nu',          3,    'm', 60, 'Retired',        'Invitation',          'Energy & Stamina',       'home',      '1 Month UMS', 33, 163, 74),
  (45, 'Deepa Suresh',       'nu',          6,    'f', 33, 'Nurse',          'Wellness Camp',       'Weight Management',      'ended',     '3 Days Trial', 15, 156, 78),
  (46, 'Elango Mani',        'nu',          7,    'm', 51, 'Driver',         'Walk-In',             'Weight Management',      'dropped',   '1 Month UMS', 48, 170, 94),
  (47, 'Fathima Begum',      'nu',          4,    'f', 42, 'Shop Owner',     'Referral',            'Weight Management',      'losing',    '1 Month UMS', 29, 155, 81),
  (48, 'Ganesh Moorthy',     'nu',          5,    'm', 34, 'Accountant',     'Walk-In',             'General Fitness',        'trial',     '9 Days Trial', 9, 172, 80),
  (49, 'Hema Latha',         'nu',          3,    'f', 48, 'Homemaker',      'Afresh Party',        'Digestive Health',       'flat',      '1 Month UMS', 25, 151, 69),
  (50, 'Ilango Adigal',      'nu',          7,    'm', 30, 'Police Officer', 'Referral',            'Energy & Stamina',       'trial',     '9 Days Trial', 7, 177, 88);

-- The coach who marks their attendance and writes their plans.
update seed_people p set lead = case when p.role in ('super_admin', 'coach') then coalesce(p.ref, p.n)
  when r.role = 'coach' then r.n else r.ref end
from seed_people r where r.n = coalesce(p.ref, p.n);

-- ---------------------------------------------------------------------
-- Logins. Everyone uses the password written at the top of this file.
-- ---------------------------------------------------------------------
do $$
begin
  if length('{{TEST_PASSWORD}}') < 12 or '{{TEST_PASSWORD}}' like '%TEST_PASSWORD%' then
    raise exception 'Make this file with: npm run testdb:build';
  end if;
end $$;

-- 38, 45 and 46 have no login yet; 37 and 47 were invited but haven't joined.
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, invited_at, last_sign_in_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change_token_new, email_change)
select '00000000-0000-0000-0000-000000000000', pg_temp.pid(p.n), 'authenticated', 'authenticated',
       case when p.n <= 7 or p.n in (16, 20, 37, 47) then 'test' || p.n || '@example.com' else pg_temp.pid(p.n) || '@no-email.invalid' end,
       case when p.n not in (37, 47) then h.hash end,
       case when p.n not in (37, 47) then now() - make_interval(days => p.days) end,
       case when p.n in (37, 47) then now() - interval '3 days' end,
       case when p.n not in (37, 47) and p.n % 9 <> 0 then now() - make_interval(hours => (pg_temp.r('in' || p.n) * 200)::int) end,
       '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', p.name, 'role', p.role),
       now() - make_interval(days => p.days), now(), '', '', '', ''
from seed_people p, (select extensions.crypt('{{TEST_PASSWORD}}', extensions.gen_salt('bf', 10)) as hash) h
where p.n not in (38, 45, 46);

insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text, 'email',
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true), u.last_sign_in_at, u.created_at, now()
from auth.users u;

-- ---------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------
insert into public.profiles (id, full_name, email, mobile, role, referred_by_id, acquisition_method, profession, health_condition,
                             business_interest, date_of_birth, walked_in_on, booked_program, hh_id, created_at)
select pg_temp.pid(p.n), p.name, u.email, '55500 ' || lpad(p.n::text, 5, '0'), p.role, pg_temp.pid(p.ref), p.met, p.job, p.focus,
       case when p.role in ('super_admin', 'coach', 'associate') then 'Yes' else (array['Yes', 'No', 'Maybe'])[1 + p.n % 3] end,
       current_date - (p.age * 365.25)::int - p.n * 5, current_date - p.days, p.program,
       case when p.role in ('coach', 'associate', 'pu') then 'TEST' || (1000 + p.n) end,
       now() - make_interval(days => p.days)
from seed_people p left join auth.users u on u.id = pg_temp.pid(p.n);

update public.role_history h set created_at = p.created_at from public.profiles p where p.id = h.profile_id;

-- Counselling for most NUs and PUs. 41 is counselled by a coach from another team.
update public.profiles t
set counselled_by_id = pg_temp.pid(case when p.n = 41 then 4 else p.lead end),
    counsellor_recommendation = case p.focus
      when 'Weight Management' then 'Shake in the morning, a balanced lunch and an early light dinner. Walk 30 minutes a day.'
      when 'Digestive Health' then 'Add vegetables to every meal, drink water through the day, and keep meal times regular.'
      when 'Energy & Stamina' then 'Don''t skip breakfast. Sleep by 10:30 pm and take a short walk after lunch.'
      else 'Keep meals regular, drink 3 litres of water and come to the club at least 4 days a week.' end
from seed_people p
where t.id = pg_temp.pid(p.n) and p.role in ('nu', 'pu') and p.n % 7 <> 0;

-- ---------------------------------------------------------------------
-- What each day looks like: weight, and whether they came
-- ---------------------------------------------------------------------
drop table if exists seed_days;
create temp table seed_days as
select p.n, p.pattern, p.lead, p.height, d.day::date as day, (d.day::date - (current_date - p.days)) as since,
       round((p.weight + (d.day::date - (current_date - p.days)) / 7.0
              * case p.pattern when 'losing' then -0.55 when 'gaining' then 0.3 when 'dropped' then -0.4 when 'home' then -0.25
                               when 'trial' then -0.6 when 'irregular' then -0.1 else 0 end
              + (pg_temp.r('w' || p.n || d.day::date) - 0.5) * 0.6)::numeric, 1) as weight,
       -- The last day they were active.
       current_date - case p.pattern when 'dropped' then 18 + p.n % 7 when 'ended' then p.days - left(p.program, 1)::int + 1 else 1 end as last_day
from seed_people p
cross join lateral generate_series(current_date - p.days, current_date - 1, interval '1 day') as d(day);

-- Today is left unmarked, so there is something to mark. The club is closed on Sundays.
insert into public.daily_checkins (profile_id, day, place, weight_kg, marked_by_id, marked_by_name)
select pg_temp.pid(d.n), d.day, case when d.pattern = 'home' then 'home' else 'club' end,
       case when d.pattern = 'home' or pg_temp.r('has' || d.n || d.day) > 0.08 then d.weight end, pg_temp.pid(l.n), l.name
from seed_days d join seed_people l on l.n = d.lead
where d.day <= d.last_day and extract(dow from d.day) <> 0
  and pg_temp.r('came' || d.n || d.day) < case d.pattern
    when 'losing' then 0.88 when 'flat' then 0.82 when 'gaining' then 0.5 when 'irregular' then 0.28 when 'home' then 0.4 when 'dropped' then 0.85 else 0.95 end;

-- Full body parameters: on the first day, then about weekly. Some people are overdue.
insert into public.body_measurements (profile_id, measured_on, height_cm, weight_kg, body_fat_pct, visceral_fat,
                                      bmr_kcal, body_age, tsf_pct, muscle_pct, recorded_by_id)
select pg_temp.pid(p.n), d.day, p.height, d.weight, f.fat,
       round(least(25, greatest(2, b.bmi - 16)), 1),
       (10 * d.weight + 6.25 * p.height - 5 * p.age + case p.sex when 'm' then 5 else -161 end)::int,
       least(85, greatest(18, p.age + (b.bmi - 23) * 1.4))::int,
       round(f.fat * 0.85, 1), round(case p.sex when 'm' then 44 else 37 end - f.fat * 0.35, 1), pg_temp.pid(coalesce(p.ref, p.n))
from seed_days d join seed_people p using (n)
cross join lateral (select d.weight / (p.height / 100) ^ 2 as bmi) b
cross join lateral (select round(least(50, greatest(8, 1.2 * b.bmi + case p.sex when 'm' then -8 else 3 end)), 1) as fat) f
where d.since % 7 = 0 and d.day <= d.last_day
  and (d.since = 0 or pg_temp.r('body' || p.n || d.day) < case p.pattern when 'irregular' then 0.5 when 'home' then 0.4 else 0.9 end);

-- Notes on some readings. The database stamps the signed-in person as the author, so act as each coach.
do $$
declare
  x record;
begin
  for x in
    select m.id, p.lead, p.pattern, row_number() over (partition by p.n order by m.measured_on desc) as newest
    from public.body_measurements m join seed_people p on pg_temp.pid(p.n) = m.profile_id
    where p.role in ('nu', 'pu', 'associate')
  loop
    if x.newest in (1, 4) then
      perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.pid(x.lead), 'role', 'authenticated')::text, true);
      perform set_config('request.jwt.claim.sub', pg_temp.pid(x.lead)::text, true);
      insert into public.body_notes (measurement_id, note) values (x.id, case x.pattern
        when 'losing' then 'Good progress. Keep the morning shake and evening walk going.'
        when 'flat' then 'Coming regularly, but the food steps are being missed. Talk about lunch and dinner.'
        when 'gaining' then 'Weight is going up. Check evening snacks and late dinners.'
        when 'dropped' then 'Doing well so far. Call if they miss more than 3 days.'
        when 'home' then 'Following from home. Ask them to visit once for a full reading.'
        when 'trial' then 'Enjoying the trial. Speak about the 1 month program before it ends.'
        when 'ended' then 'Trial finished. Follow up about joining.'
        else 'Comes when time allows. Suggest a fixed morning slot.' end);
    end if;
  end loop;
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
end $$;

-- ---------------------------------------------------------------------
-- Wellness/Food plans, for people here more than 9 days
-- ---------------------------------------------------------------------
drop table if exists seed_products;
create temp table seed_products as
select key, p.id, p.name, p.category, p.sort_order from (values
    ('shake', 'Formula 1 - Nutritional Shake Mix - Mango - 500%'), ('protein', 'Personalized Protein Powder - 200%'),
    ('afresh', 'Afresh Energy Drink Mix - Lemon%'), ('multi', 'Multivitamin%'), ('cell', 'Cell Activator%'),
    ('fibre', 'Activated Fib%'), ('aloe', 'Aloe Plus%')) as w(key, pattern)
join lateral (select * from public.products x where x.name ilike w.pattern order by x.sort_order limit 1) p on true;

insert into public.prescriptions (id, profile_id, name, prescribed_on, price_level, notes, created_by_id, created_by_name, created_by_role, routine)
select ('7e57aaaa-0000-4000-8000-' || lpad(p.n::text, 12, '0'))::uuid, pg_temp.pid(p.n), p.focus || ' plan', current_date - p.days + 2,
       case p.role when 'nu' then 'mrp' when 'pu' then '15' else '25' end,
       'Follow the food plan every day and share updates in the group.', pg_temp.pid(l.n), l.name, l.role,
       (select jsonb_object_agg(s.k::text, jsonb_build_object(
          'on', s.k <> 5 or p.n % 2 = 0,
          'note', case s.k when 1 then '1 glass of warm water' when 3 then '3 scoops shake with water' when 5 then 'A fruit or a few nuts'
                    when 7 then 'Half the plate vegetables' when 11 then 'Finish by 8 pm' else '' end,
          'products', coalesce((select jsonb_agg(jsonb_build_object('id', sp.id, 'name', sp.name) order by sp.sort_order) from seed_products sp
            where sp.key = any (case s.k when 3 then array['shake', 'protein', 'afresh'] when 4 then array['multi']
              when 6 then case when p.focus = 'Digestive Health' then array['aloe', 'fibre'] else array['cell'] end
              when 9 then array['afresh'] when 11 then array['shake'] when 12 then array['multi'] else array[]::text[] end)), '[]'),
          'litres', case when s.k = 13 then 3 end)) from generate_series(1, 13) as s(k))
from seed_people p join seed_people l on l.n = p.lead
where p.role in ('associate', 'pu', 'nu') and p.days > 9 and p.pattern <> 'ended';

insert into public.prescription_items (prescription_id, product_id, category, name, qty, vp, mrp, unit_price, directions, sort_order)
select r.id, x.id, x.category, x.name, case sp.key when 'shake' then 2 when 'afresh' then 2 else 1 end, x.vp, x.mrp,
       case r.price_level when 'mrp' then x.mrp when '15' then x.price_15 else x.price_25 end, null, x.sort_order
from public.prescriptions r join public.profiles f on f.id = r.profile_id cross join seed_products sp join public.products x on x.id = sp.id
where case when f.health_condition = 'Digestive Health' then sp.key <> 'cell' else sp.key not in ('aloe', 'fibre') end;

-- Food marks for each day since the plan began. Some days nobody marked.
insert into public.daily_food (profile_id, day, steps, water_l, marked_by_id, marked_by_name)
select pg_temp.pid(d.n), d.day, m.steps, w.litres, pg_temp.pid(l.n), l.name
from seed_days d join public.prescriptions r on r.profile_id = pg_temp.pid(d.n) and d.day >= r.prescribed_on
join seed_people l on l.n = d.lead
cross join lateral (select case d.pattern when 'losing' then 0.9 when 'flat' then 0.55 when 'gaining' then 0.38 when 'dropped' then 0.75 else 0.62 end as keeps) k
cross join lateral (select round(1.6 + k.keeps * 1.4 + pg_temp.r('water' || d.n || d.day) * 0.9, 1) as litres) w
cross join lateral (select jsonb_object_agg(s.k::text, case when s.k = 13 then w.litres >= 3 else pg_temp.r('food' || d.n || d.day || s.k) < k.keeps end) as steps
                    from generate_series(1, 13) as s(k) where (r.routine -> s.k::text ->> 'on')::boolean) m
where d.day <= d.last_day and pg_temp.r('marked' || d.n || d.day) < 0.86;

-- ---------------------------------------------------------------------
-- Activities, the people met there, and follow-up calls
-- ---------------------------------------------------------------------
drop table if exists seed_activities;
create temp table seed_activities (n integer, kind text, days integer, place text, host integer, maker integer, helper integer, contacts integer);
insert into seed_activities values
  (1, 'Camp',               60, 'Community Hall',  null, 3, 5,    6),
  (2, 'Standup Invite',     52, 'Bus Stand',       null, 4, null, 4),
  (3, 'Afresh/Shake Party', 48, 'Home party',      21,   5, null, 4),
  (4, 'Camp',               40, 'Beach Road Park', null, 7, 4,    6),
  (5, 'Umbrella',           30, 'Weekly Market',   null, 6, null, 5),
  (6, 'Walk and Talk',      21, 'City Park',       null, 3, null, 4),
  (7, 'Afresh/Shake Party', 14, 'Home party',      16,   3, null, 4),
  (8, 'Camp',               10, 'School Ground',   null, 3, 6,    7),
  (9, 'Umbrella',           5,  'Temple Street',   null, 4, 7,    5),
  (10,'Standup Invite',     1,  'Railway Station', null, 5, null, 5);

insert into public.activities (id, kind, held_on, place, host_id, created_by_id, created_at)
select ('7e57bbbb-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, kind, current_date - days, place, pg_temp.pid(host), pg_temp.pid(maker), now() - make_interval(days => days)
from seed_activities;
insert into public.activity_coaches (activity_id, coach_id, coach_name)
select ('7e57bbbb-0000-4000-8000-' || lpad(a.n::text, 12, '0'))::uuid, pg_temp.pid(a.helper), p.name
from seed_activities a join seed_people p on p.n = a.helper;

drop table if exists seed_contacts;
create temp table seed_contacts as
select a.n * 100 + c.i as k, a.*, c.i,
       (array['Aarthi', 'Bala', 'Cheran', 'Devi', 'Ezhil', 'Gokul', 'Hamsa', 'Iniyan', 'Janani', 'Kumaran', 'Leela', 'Mohan', 'Nandhini', 'Oviyan', 'Pavithra',
              'Raja', 'Selvi', 'Thenmozhi', 'Uma', 'Vetri'])[1 + (a.n * 7 + c.i * 3) % 20] || ' ' || (array['S', 'K', 'M', 'R', 'P', 'V', 'T'])[1 + (a.n + c.i) % 7] || '.' as name,
       -- Older contacts are mostly settled; recent ones are still open.
       case when a.days <= 1 then 'New Lead'
            else (array['Contacted', 'Trial Scheduled', 'Not Interested', 'Contacted', 'New Lead', 'Visited Club', 'Contacted'])[c.i] end as status,
       case when a.helper is not null and c.i % 2 = 0 then a.helper else a.maker end as owner
from seed_activities a cross join lateral generate_series(1, a.contacts) as c(i);

insert into public.prospects (id, full_name, mobile, acquisition_method, profession, status, next_follow_up_date, logged_by_id, activity_id,
                              height_cm, weight_kg, body_fat_pct, visceral_fat, bmr_kcal, body_age, tsf_pct, muscle_pct, created_at)
select ('7e57cccc-0000-4000-8000-' || lpad(c.k::text, 12, '0'))::uuid, c.name, '55501 ' || lpad(c.k::text, 5, '0'),
       case c.kind when 'Camp' then 'Wellness Camp' when 'Afresh/Shake Party' then 'Afresh Party' else 'Invitation' end,
       (array['Homemaker', 'Shop Owner', 'Student', 'Driver', 'Teacher'])[1 + c.k % 5], 'New Lead', current_date - c.days + 1, pg_temp.pid(c.owner),
       ('7e57bbbb-0000-4000-8000-' || lpad(c.n::text, 12, '0'))::uuid,
       case when c.kind in ('Camp', 'Afresh/Shake Party', 'Umbrella') then 150 + c.k % 25 end,
       case when c.kind in ('Camp', 'Afresh/Shake Party', 'Umbrella') then 58 + (c.k * 7) % 35 end,
       case when c.kind in ('Camp', 'Afresh/Shake Party') then 24 + c.k % 14 end, case when c.kind in ('Camp', 'Afresh/Shake Party') then 6 + c.k % 10 end,
       case when c.kind in ('Camp', 'Afresh/Shake Party') then 1250 + (c.k * 13) % 450 end, case when c.kind in ('Camp', 'Afresh/Shake Party') then 30 + c.k % 30 end,
       case when c.kind in ('Camp', 'Afresh/Shake Party') then 20 + c.k % 14 end, case when c.kind in ('Camp', 'Afresh/Shake Party') then 23 + c.k % 9 end,
       now() - make_interval(days => c.days)
from seed_contacts c;

-- One call each, except the ones still waiting. Some next calls are due now, some are later.
insert into public.follow_ups (prospect_id, author_id, note, status_after, next_follow_up_date, created_at)
select ('7e57cccc-0000-4000-8000-' || lpad(c.k::text, 12, '0'))::uuid, pg_temp.pid(c.owner),
       case c.status when 'Not Interested' then 'Not interested right now.' when 'Trial Scheduled' then 'Agreed to a 3 day trial.'
         when 'Visited Club' then 'Came once and liked the shake. Thinking about joining.' else 'Spoke for a few minutes. Asked to call again.' end,
       c.status, case when c.status <> 'Not Interested' then current_date + (c.k % 9) - 4 end, now() - make_interval(days => c.days - 1)
from seed_contacts c where c.status <> 'New Lead';

-- New Users who first came from an activity: 32 from the last camp, 36 from the first, 39 from the second.
insert into public.prospects (id, full_name, mobile, acquisition_method, profession, status, logged_by_id, activity_id, created_at)
select ('7e57dddd-0000-4000-8000-' || lpad(p.n::text, 12, '0'))::uuid, p.name, '55500 ' || lpad(p.n::text, 5, '0'), p.met, p.job, 'Converted', pg_temp.pid(p.ref),
       ('7e57bbbb-0000-4000-8000-' || lpad(j.act::text, 12, '0'))::uuid, now() - make_interval(days => p.days + 2)
from (values (32, 8), (36, 1), (39, 4)) as j(n, act) join seed_people p on p.n = j.n;
update public.profiles f set prospect_id = x.id from public.prospects x where x.status = 'Converted' and x.mobile = f.mobile;

select 'Ready: ' || (select count(*) from public.profiles) || ' made-up people, '
  || (select count(*) from public.daily_checkins) || ' attendance marks, '
  || (select count(*) from public.daily_food) || ' food days, '
  || (select count(*) from public.body_measurements) || ' readings, '
  || (select count(*) from public.prospects) || ' contacts.' as result;
