// Runs the whole test-database file in an in-memory Postgres, the way it is pasted into Supabase.
// Run with: npm run test:data
import assert from 'node:assert/strict'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { testDatabase } from '../test-data/build.mjs'

const PASSWORD = 'made-up-password-1'
const sql = testDatabase(PASSWORD)
async function fresh() {
  const db = new PGlite({ extensions: { pgcrypto } })
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create schema extensions; create extension pgcrypto schema extensions;
    create table auth.users (instance_id uuid, id uuid primary key, aud text, role text, email text unique, encrypted_password text,
      email_confirmed_at timestamptz, invited_at timestamptz, last_sign_in_at timestamptz, raw_app_meta_data jsonb, raw_user_meta_data jsonb,
      created_at timestamptz, updated_at timestamptz, confirmation_token text, recovery_token text, email_change_token_new text, email_change text);
    create table auth.identities (id uuid primary key, user_id uuid not null references auth.users on delete cascade, provider_id text not null,
      provider text not null, identity_data jsonb not null, last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
      nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
    grant usage on schema auth, public to anon, authenticated, service_role;`)
  return db
}
const one = async (db, q) => Object.values((await db.query(q)).rows[0])[0]

// A database with real people in it is refused and left as it was.
const live = await fresh()
await live.exec(`create table public.profiles (id uuid primary key, full_name text); insert into public.profiles values (gen_random_uuid(), 'Real person');`)
await assert.rejects(live.exec(sql), /already has people in it/)
await live.exec('rollback').catch(() => {})
assert.equal(await one(live, 'select full_name from public.profiles'), 'Real person')
assert.equal(await one(live, "select to_regclass('test_only.marker')"), null)

const db = await fresh()
// The products file on GitHub has no prices, so add stand-ins when the private one is missing.
const names = ['Formula 1 - Nutritional Shake Mix - Mango - 500 gms', 'Personalized Protein Powder - 200 gms', 'Afresh Energy Drink Mix - Lemon - 50 gms',
  'Multivitamin - 90 Tablets', 'Cell Activator - 60 Tablets', 'Activated Fibre - 90 Tablets', 'Aloe Plus - 60 Capsules']
const marker = '-- Made-up people and about 3 months'
const standIns = `insert into public.products (category, name, mrp, retail_price, price_15, price_25, price_35, price_42, price_50)
  select 'Sample', n, 100, 95, 85, 75, 65, 58, 50 from unnest(array[${names.map((n) => `'${n}'`)}]) n where not exists (select 1 from public.products);\n`
assert.ok(sql.includes(marker))
const full = sql.replace(marker, `\n${standIns}${marker}`)

const counts = async () => Object.fromEntries(await Promise.all(['profiles', 'daily_checkins', 'daily_food', 'body_measurements', 'body_notes', 'prescriptions', 'prescription_items',
  'activities', 'activity_coaches', 'prospects', 'follow_ups', 'products'].map(async (t) => [t, await one(db, `select count(*)::int from public.${t}`)])))
await db.exec(full)
const first = await counts()
console.log(first)
assert.equal(first.profiles, 50)
for (const [t, n] of Object.entries(first)) assert.ok(n > 0, `${t} is empty`)

// Changes disappear on a reset, and nothing doubles.
await db.exec("update public.profiles set full_name = 'Changed'; delete from public.daily_food;")
await db.exec(full)
assert.deepEqual(await counts(), first)
assert.equal(await one(db, "select count(*)::int from public.profiles where full_name = 'Changed'"), 0)

// Every login works with the password, and each belongs to its profile.
assert.equal(await one(db, `select count(*)::int from auth.users where email_confirmed_at is not null and encrypted_password <> extensions.crypt('${PASSWORD}', encrypted_password)`), 0)
assert.equal(await one(db, 'select count(*)::int from auth.users u left join public.profiles p on p.id = u.id and p.email = u.email where p.id is null'), 0)
assert.equal(await one(db, 'select count(*)::int from auth.users'), await one(db, 'select count(*)::int from auth.identities'))
// Nobody can be phoned by accident.
assert.equal(await one(db, "select count(*)::int from (select mobile from public.profiles union all select mobile from public.prospects) m where mobile not like '5%'"), 0)
// Notes keep their author, and nothing is dated today or later.
assert.equal(await one(db, 'select count(*)::int from public.body_notes where author_name is null'), 0)
assert.equal(await one(db, 'select count(*)::int from (select day from public.daily_checkins union all select day from public.daily_food union all select measured_on from public.body_measurements) d where day >= current_date'), 0)

// The patterns are really there.
const change = (await db.query(`select s.pattern, round(avg(m.last - m.first), 1)::float as kg, max(m.newest)::text as seen
  from (select profile_id, (array_agg(weight_kg order by day))[1] first, (array_agg(weight_kg order by day desc))[1] last, max(day) newest
        from public.daily_checkins where weight_kg is not null group by 1) m join seed_people s on pg_temp.pid(s.n) = m.profile_id group by 1 order by 1`)).rows
console.table(change)
const kg = Object.fromEntries(change.map((x) => [x.pattern, x.kg]))
assert.ok(kg.losing < -2 && Math.abs(kg.flat) < 0.7 && kg.gaining > 1)
assert.equal(await one(db, `select count(*)::int from public.daily_checkins c join seed_people s on pg_temp.pid(s.n) = c.profile_id where s.pattern = 'dropped' and c.day > current_date - 18`), 0)

// The portal's own daily lists work for a coach.
await db.exec("select set_config('request.jwt.claim.sub', '7e570000-0000-4000-8000-000000000003', false); set role authenticated;")
const seen = await one(db, 'select count(*)::int from public.profiles')
assert.ok(seen > 5 && seen < 50)
assert.ok((await db.query('select * from public.attendance_sheet(current_date - 1)')).rows.length > 5)
assert.ok((await db.query('select * from public.food_sheet(current_date - 1)')).rows.length > 3)
console.log(`Coach Priya sees ${seen} people. All test-data checks passed`)
