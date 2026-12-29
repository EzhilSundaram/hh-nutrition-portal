// Checks the Phase 1 visibility rules against an in-memory Postgres.
// Builds a sample referral tree (Super Admin > Coach > Associates > NU/PU, 4 levels deep)
// and confirms each role sees and changes only what it should.
// Run with: npm run test:db

import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'

const dir = process.argv[2] ?? new URL("../migrations", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")
const db = new PGlite()

// --- Minimal stand-in for Supabase's auth schema and roles ---
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  -- Newer Supabase projects don't auto-grant table access, so neither does this test.
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  -- the live table began in the dashboard, with stricter columns and an old loose rule
  create table public.profiles (id uuid primary key references auth.users(id), full_name text not null,
    email text not null unique, role text not null,
    acquisition_method text check (acquisition_method in ('Invitation', 'Camp', 'Walk-In', 'Referral')));
  alter table public.profiles enable row level security;
  create policy "old open rule" on public.profiles for select using (true);
`)

for (const f of ['0001_core_tables.sql', '0002_visibility_rules.sql', '0003_table_permissions.sql', '0004_unique_member_mobile.sql', '0005_new_users_and_body_history.sql', '0006_new_users_without_email.sql', '0007_counselling_and_notes.sql', '0008_hh_id_and_self_entry.sql', '0009_products_and_prescriptions.sql', '0010_attendance.sql', '0011_food_tracking.sql', '0012_activities.sql']) {
  await db.exec(readFileSync(`${dir}/${f}`, 'utf8'))
}
// run twice to prove re-runnable
for (const f of ['0001_core_tables.sql', '0002_visibility_rules.sql', '0003_table_permissions.sql', '0004_unique_member_mobile.sql', '0005_new_users_and_body_history.sql', '0006_new_users_without_email.sql', '0007_counselling_and_notes.sql', '0008_hh_id_and_self_entry.sql', '0009_products_and_prescriptions.sql', '0010_attendance.sql', '0011_food_tracking.sql', '0012_activities.sql']) {
  await db.exec(readFileSync(`${dir}/${f}`, 'utf8'))
}

const leftovers = (await db.query("select count(*)::int as n from public.profiles where full_name = 'Self-check'")).rows[0].n

const ids = {}
let n = 1
const people = [
  ['admin', 'super_admin', null, '9000000001'],
  ['coach', 'coach', 'admin', '9000000002'],
  ['s1', 'associate', 'coach', '9000000003'],
  ['x', 'associate', 's1', '9000000004'],
  ['y', 'associate', 'x', '9000000005'],
  ['z', 'nu', 'y', '9000000006'],
  ['n0', 'nu', 'coach', '9000000007'],
  ['p1', 'pu', 's1', '9000000008'],
  ['coach2', 'coach', 'admin', '9000000009'],
  ['n2', 'nu', 'coach2', '9000000010'],
]
for (const [name] of people) ids[name] = `00000000-0000-0000-0000-${String(n++).padStart(12, '0')}`
for (const [name, role, ref, mobile] of people) {
  await db.query('insert into auth.users(id) values ($1)', [ids[name]])
  await db.query(
    'insert into public.profiles(id, full_name, role, referred_by_id, mobile) values ($1,$2,$3,$4,$5)',
    [ids[name], name, role, ref ? ids[ref] : null, mobile],
  )
}

async function as(who, sql, params = []) {
  await db.exec('reset role')
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [who ? ids[who] : ''])
  await db.exec(who ? 'set role authenticated' : 'set role anon')
  try {
    return (await db.query(sql, params)).rows
  } finally {
    await db.exec('reset role')
  }
}
const nameOf = Object.fromEntries(Object.entries(ids).map(([k, v]) => [v, k]))
let failures = 0
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n      got      ${JSON.stringify(actual)}\n      expected ${JSON.stringify(expected)}`}`)
}
check('0006 leaves no self-check rows behind', leftovers, 0)
async function fails(label, who, sql, params) {
  try {
    await as(who, sql, params)
    failures++
    console.log(`FAIL  ${label} (was allowed)`)
  } catch (e) {
    console.log(`PASS  ${label} -> blocked: ${e.message}`)
  }
}
const visible = async (who) =>
  (await as(who, 'select id from public.profiles')).map((r) => nameOf[r.id]).sort()

check('Super Admin sees everyone', (await visible('admin')).length, 10)
check('Coach sees 3 levels (not z at level 4, not other coach tree)', await visible('coach'), ['coach', 'n0', 'p1', 's1', 'x', 'y'])
check('Associate sees only direct NU/PU', await visible('s1'), ['p1', 's1'])
check('NU sees only self', await visible('n0'), ['n0'])
check('Logged-out sees nothing', await visible(null).catch(() => []), [])
check('Coach Direct vs Team depths',
  (await as('coach', 'select id, depth from public.my_downline() order by depth')).map((r) => [nameOf[r.id], r.depth]),
  [['n0', 1], ['s1', 1], ['x', 2], ['p1', 2], ['y', 3]])
check('NU "Referred by" badge', (await as('n0', 'select full_name, role from public.my_referrer()')), [{ full_name: 'coach', role: 'coach' }])

// References
await as('s1', `insert into public.prospects(full_name, mobile, acquisition_method, business_interest) values ('Lead A', '+91 98765 43210', 'Afresh Party', 'Maybe')`)
await as('y', `insert into public.prospects(full_name, mobile, acquisition_method, business_interest) values ('Lead B', '9876500000', 'Wellness Camp', 'Yes')`)
await as('coach2', `insert into public.prospects(full_name, mobile, acquisition_method, business_interest) values ('Lead C', '9876511111', 'Walk-In', 'No')`)
const leads = async (who) => (await as(who, 'select full_name from public.prospects order by 1')).map((r) => r.full_name)
check('Coach sees References from 3-level tree', await leads('coach'), ['Lead A', 'Lead B'])
check('Associate sees own References', await leads('s1'), ['Lead A'])
check('Other coach sees only own', await leads('coach2'), ['Lead C'])
check('NU sees no References', await leads('n0'), [])
await fails('Duplicate mobile (different format) rejected', 'coach2',
  `insert into public.prospects(full_name, mobile, acquisition_method, business_interest) values ('Dup', '09876543210', 'Invitation', 'No')`)
check('Duplicate message names first logger',
  await as('coach2', `select record_type, registered_by_name, registered_by_role from public.check_mobile('98765 43210')`),
  [{ record_type: 'reference', registered_by_name: 's1', registered_by_role: 'associate' }])
check('Existing member mobile detected',
  await as('s1', `select record_type, full_name, registered_by_name from public.check_mobile('9000000010')`),
  [{ record_type: 'member', full_name: 'n2', registered_by_name: 'coach2' }])
check('New number returns nothing', await as('s1', `select * from public.check_mobile('9111111111')`), [])
await fails('NU cannot check numbers', 'n0', `select * from public.check_mobile('9111111111')`)
await fails('NU cannot log a Reference', 'n0',
  `insert into public.prospects(full_name, mobile, acquisition_method, business_interest) values ('X', '9222222222', 'Invitation', 'No')`)
await fails('Associate cannot log a Reference as someone else', 's1',
  `insert into public.prospects(full_name, mobile, acquisition_method, business_interest, logged_by_id) values ('X', '9222222222', 'Invitation', 'No', $1)`, [ids.coach])

// Follow-ups
const [leadA] = await as('admin', `select id from public.prospects where full_name = 'Lead A'`)
await as('coach', `insert into public.follow_ups(prospect_id, note, status_after, next_follow_up_date) values ($1, 'Called, coming Saturday', 'Trial Scheduled', '2026-12-14')`, [leadA.id])
check('Follow-up moves status and date',
  (await as('s1', 'select status, next_follow_up_date::text d from public.prospects where id = $1', [leadA.id])),
  [{ status: 'Trial Scheduled', d: '2026-12-14' }])
check('Associate sees coach note on own lead', (await as('s1', 'select note from public.follow_ups')).length, 1)
check('Other coach sees no notes', (await as('coach2', 'select note from public.follow_ups')).length, 0)
await fails('Other coach cannot add note to lead they cannot see', 'coach2',
  `insert into public.follow_ups(prospect_id, note) values ($1, 'hi')`, [leadA.id])
check('Other coach update of hidden lead changes nothing',
  (await as('coach2', `update public.prospects set status = 'Not Interested' where id = $1 returning id`, [leadA.id])).length, 0)
await fails('Associate cannot reassign own lead', 's1',
  `update public.prospects set logged_by_id = $1 where id = $2`, [ids.coach, leadA.id])

// Promotions
await fails('NU cannot change own role', 'n0', `update public.profiles set role = 'coach' where id = $1`, [ids.n0])
check('NU can edit own profession',
  (await as('n0', `update public.profiles set profession = 'Student' where id = $1 returning profession`, [ids.n0])), [{ profession: 'Student' }])
await fails('Associate cannot request promotions', 's1',
  `insert into public.role_change_requests(profile_id, from_role, to_role) values ($1, 'pu', 'associate')`, [ids.p1])
await fails('Coach cannot request for level-2 person', 'coach',
  `insert into public.role_change_requests(profile_id, from_role, to_role) values ($1, 'associate', 'coach')`, [ids.x])
await fails('Invalid path NU -> Super Admin blocked', 'coach',
  `insert into public.role_change_requests(profile_id, from_role, to_role) values ($1, 'nu', 'super_admin')`, [ids.n0])
await fails('Wrong current role blocked', 'coach',
  `insert into public.role_change_requests(profile_id, from_role, to_role) values ($1, 'pu', 'associate')`, [ids.n0])
const [req] = await as('coach', `insert into public.role_change_requests(profile_id, from_role, to_role, reason) values ($1, 'nu', 'pu', 'Finished trial') returning id`, [ids.n0])
check('Coach request created', Boolean(req?.id), true)
await fails('Second open request blocked', 'coach',
  `insert into public.role_change_requests(profile_id, from_role, to_role) values ($1, 'nu', 'associate')`, [ids.n0])
check('Coach cannot approve own request (no rows changed)',
  (await as('coach', `update public.role_change_requests set status = 'approved' where id = $1 returning id`, [req.id])).length, 0)
await as('admin', `update public.role_change_requests set status = 'approved' where id = $1`, [req.id])
check('Approval changes the role', (await as('admin', 'select role from public.profiles where id = $1', [ids.n0])), [{ role: 'pu' }])
check('Role history records who and which request',
  (await as('n0', `select from_role, to_role, changed_by_id = $1 by_admin, request_id = $2 linked from public.role_history where from_role is not null`, [ids.admin, req.id])),
  [{ from_role: 'nu', to_role: 'pu', by_admin: true, linked: true }])
await fails('Decided request cannot be changed again', 'admin',
  `update public.role_change_requests set status = 'rejected' where id = $1`, [req.id])

// Mobile numbers are used to sign in, so one person can't take another's.
await as('n0', `update public.profiles set mobile = '9876522222' where id = $1`, [ids.n0])
await fails("Member cannot take another member's mobile (different format)", 's1',
  `update public.profiles set mobile = '+91 98765 22222' where id = $1`, [ids.s1])

// --- New Users added by a Coach, and their body history (0005) ---
const addNu = `select public.add_new_user($1, $2) id`
const asha = { full_name: 'Asha', mobile: '9811100001', acquisition_method: 'Walk-In', walked_in_on: '2026-12-01', booked_program: '3 Days Trial', referred_by_id: ids.coach2, role: 'coach' }
const [{ id: nu }] = await as('coach', addNu, [asha, { height_cm: 160, weight_kg: 64, body_fat_pct: 31.5, bmr_kcal: 1310 }])
check('Coach adds an NU: role and referrer are forced',
  await as('coach', 'select role, referred_by_id = $2 mine from public.profiles where id = $1', [nu, ids.coach]), [{ role: 'nu', mine: true }])
check('First reading saved, BMI calculated',
  await as('coach', 'select measured_on::text d, bmi from public.body_measurements where profile_id = $1', [nu]), [{ d: '2026-12-01', bmi: '25.0' }])
const addReading = `insert into public.body_measurements(profile_id, measured_on, weight_kg) values ($1, $2, $3) returning id`
await as('coach', addReading, [nu, '2026-12-10', 62])
const history = (who) => as(who, 'select weight_kg::float w from public.body_measurements where profile_id = $1 order by measured_on', [nu])
check('History keeps both readings', await history('coach'), [{ w: 64 }, { w: 62 }])
check('Super Admin sees the history', (await history('admin')).length, 2)
check('Other coach sees no history', await history('coach2'), [])
await fails('Second reading on the same day blocked', 'coach', addReading, [nu, '2026-12-10', 61])
await fails('Impossible weight blocked', 'coach', addReading, [nu, '2026-12-11', 900])
await fails('Other coach cannot add a reading', 'coach2', addReading, [nu, '2026-12-12', 60])
await fails('Associate cannot add an NU', 's1', addNu, [{ ...asha, mobile: '9811100002' }, null])
await fails('NU cannot add an NU', 'n0', addNu, [{ ...asha, mobile: '9811100002' }, null])
await fails('Logged-out cannot add an NU', null, addNu, [{ ...asha, mobile: '9811100002' }, null])
await fails('Duplicate member mobile names the owner', 'coach2', addNu, [{ ...asha, mobile: '+91 98111 00001' }, null])
await fails("Another coach's Reference cannot be taken", 'coach', addNu, [{ ...asha, mobile: '9876511111' }, null])
await fails('A bad reading saves nothing', 'coach', addNu, [{ ...asha, mobile: '9811100003' }, { weight_kg: 900 }])
check('...so that person was not half-added', (await as('admin', `select 1 from public.profiles where mobile = '9811100003'`)).length, 0)
await as('coach2', addNu, [{ ...asha, full_name: 'Lead C', mobile: '9876511111' }, null])
check('Own Reference becomes Converted', await as('coach2', `select status from public.prospects where mobile = '9876511111'`), [{ status: 'Converted' }])
const editName = (who, id) => as(who, `update public.profiles set full_name = 'Asha R' where id = $1 returning 1`, [id])
check('Coach edits own NU', (await editName('coach', nu)).length, 1)
check('Other coach cannot edit', (await editName('coach2', nu)).length, 0)
check('Coach cannot edit an Associate', (await editName('coach', ids.s1)).length, 0)
await fails('Coach cannot promote by editing', 'coach', `update public.profiles set role = 'pu' where id = $1`, [nu])
await fails('Other coach cannot delete', 'coach2', 'select public.delete_new_user($1)', [nu])
await fails('Coach cannot delete an Associate', 'coach', 'select public.delete_new_user($1)', [ids.s1])
await as('coach', 'select public.delete_new_user($1)', [nu])
check('Delete removes the person and their history',
  (await db.query('select (select count(*)::int from public.profiles where id = $1) p, (select count(*)::int from public.body_measurements where profile_id = $1) b', [nu])).rows, [{ p: 0, b: 0 }])
await as('coach2', 'select public.delete_new_user($1)', [ids.n2])
check('Deleting an NU with a login removes the login', (await db.query('select 1 from auth.users where id = $1', [ids.n2])).rows.length, 0)

// --- Counsellor, weekly readings for all roles, and notes (0007) ---
const [{ id: bina }] = await as('coach', addNu, [{ ...asha, full_name: 'Bina', mobile: '9811100009', counselled_by_id: ids.coach2, counsellor_recommendation: 'Two shakes a day' }, { weight_kg: 70 }])
ids.bina = bina; nameOf[bina] = 'bina'
check('Counsellor from another team sees the person they counsel', (await visible('coach2')).includes('bina'), true)
check('...but nobody else from that team', (await visible('coach2')).filter((n) => ['coach', 's1', 'x', 'p1', 'n0'].includes(n)), [])
check('New User sees own recommendation', await as('bina', 'select counsellor_recommendation r from public.profiles'), [{ r: 'Two shakes a day' }])
check('New User sees counsellor name only', await as('bina', 'select * from public.person_contacts($1)', [bina]),
  [{ referrer_name: 'coach', referrer_role: 'coach', counsellor_name: 'coach2', counsellor_role: 'coach' }])
check('No contacts for people you cannot see', await as('bina', 'select * from public.person_contacts($1)', [ids.s1]), [])
check('New User gets no counsellor list', await as('bina', 'select * from public.counsellor_choices()'), [])
check('Coach gets the counsellor list, leaders only',
  (await as('coach', 'select full_name from public.counsellor_choices()')).map((r) => r.full_name), ['admin', 'coach', 'coach2', 's1', 'x', 'y'])
await fails('New User cannot write own recommendation', 'bina', `update public.profiles set counsellor_recommendation = 'x' where id = $1`, [bina])
await fails('New User cannot choose own counsellor', 'bina', 'select public.save_counselling($1, $2, $3)', [bina, ids.s1, 'Two shakes a day'])
await as('coach2', 'select public.save_counselling($1, $2, $3)', [bina, ids.coach2, 'Three shakes'])
check('Counsellor updates the recommendation', await as('bina', 'select counsellor_recommendation r from public.profiles'), [{ r: 'Three shakes' }])
await fails('Counsellor cannot hand over to someone else', 'coach2', 'select public.save_counselling($1, $2, $3)', [bina, ids.s1, 'Three shakes'])
await fails('Outsider cannot touch counselling', 'y', 'select public.save_counselling($1, $2, $3)', [bina, ids.y, 'x'])
await fails('A PU cannot be the counsellor', 'coach', 'select public.save_counselling($1, $2, $3)', [bina, ids.p1, 'x'])
check('Counsellor cannot edit other details', (await editName('coach2', bina)).length, 0)

const reading = (who, id, day = '2026-12-15') => as(who, addReading, [id, day, 65])
check('Coach records for an Associate they referred', (await reading('coach', ids.s1)).length, 1)
check('Associate records for their PU', (await reading('s1', ids.p1)).length, 1)
check('Coach records own reading', (await reading('coach', ids.coach)).length, 1)
check('Super Admin records for a Coach', (await reading('admin', ids.coach2)).length, 1)
await fails('Counsellor cannot record readings', 'coach2', addReading, [bina, '2026-12-16', 60])
await fails('Associate cannot record for their Coach', 's1', addReading, [ids.coach, '2026-12-16', 60])
check('PU sees only own readings', (await as('p1', 'select profile_id from public.body_measurements')).map((r) => nameOf[r.profile_id]), ['p1'])

const [{ id: binaDay }] = await as('bina', 'select id from public.body_measurements')
const [{ id: p1Day }] = await as('p1', 'select id from public.body_measurements')
const addNote = 'insert into public.body_notes(measurement_id, note) values ($1, $2) returning id, author_name'
check('Counsellor adds a note', (await as('coach2', addNote, [binaDay, 'Drink more water']))[0].author_name, 'coach2')
check('Author cannot be faked', await as('coach', `insert into public.body_notes(measurement_id, note, author_id, author_name) values ($1, 'Good', $2, 'admin') returning author_name, author_id = $3 mine`, [binaDay, ids.admin, ids.coach]), [{ author_name: 'coach', mine: true }])
check('New User reads both notes with names', (await as('bina', 'select author_name, note from public.body_notes order by author_name')), [{ author_name: 'coach', note: 'Good' }, { author_name: 'coach2', note: 'Drink more water' }])
await fails('New User cannot add a note to own reading', 'bina', addNote, [binaDay, 'hi'])
await fails('Outsider cannot add a note', 's1', addNote, [binaDay, 'hi'])
check('Outsider sees no notes', await as('s1', 'select note from public.body_notes'), [])
check('Coach adds a note two levels down', (await as('coach', addNote, [p1Day, 'Well done'])).length, 1)
check("Cannot edit someone else's note", (await as('coach', `update public.body_notes set note = 'x' where author_id = $1 returning 1`, [ids.coach2])).length, 0)
check("Cannot delete someone else's note", (await as('bina', 'delete from public.body_notes returning 1')).length, 0)
check('Author edits own note', (await as('coach', `update public.body_notes set note = 'Great' where note = 'Good' returning note`)), [{ note: 'Great' }])
await fails('Logged-out sees no notes', null, 'select * from public.body_notes')
// --- HH ID and self-entry (0008) ---
const ownDay = async (who, id, day) => (await as(who, addReading, [id, day, 64]))[0].id
const binaOwn = await ownDay('bina', bina, '2026-12-20')
const p1Own = await ownDay('p1', ids.p1, '2026-12-20')
check('NU and PU record their own readings', Boolean(binaOwn && p1Own), true)
const editDay = (who, id) => as(who, 'update public.body_measurements set weight_kg = 63 where id = $1 returning 1', [id])
const dropDay = (who, id) => as(who, 'delete from public.body_measurements where id = $1 returning 1', [id])
check('NU corrects a reading they added', (await editDay('bina', binaOwn)).length, 1)
check("NU cannot correct their coach's reading", (await editDay('bina', binaDay)).length, 0)
check("PU cannot delete their associate's reading", (await dropDay('p1', p1Day)).length, 0)
check('Coach corrects a reading the NU added', (await editDay('coach', binaOwn)).length, 1)
check('PU deletes a reading they added', (await dropDay('p1', p1Own)).length, 1)
await fails('NU cannot record for someone else', 'bina', addReading, [ids.p1, '2026-12-21', 60])
await fails('NU cannot record in someone else\'s name', 'bina', 'insert into public.body_measurements(profile_id, measured_on, weight_kg, recorded_by_id) values ($1, $2, 60, $3)', [bina, '2026-12-21', ids.coach])
await fails('NU still cannot write own recommendation', 'bina', `update public.profiles set counsellor_recommendation = 'x' where id = $1`, [bina])
const hh = (who, id, value) => as(who, 'select public.save_hh_id($1, $2)', [id, value])
await hh('coach', bina, ' in 12 ab ')
check('Coach fills HH ID, tidied; the NU sees it', await as('bina', 'select hh_id from public.profiles'), [{ hh_id: 'IN12AB' }])
await hh('s1', ids.p1, 'IN99')
check('Associate fills HH ID for their PU', await as('p1', 'select hh_id from public.profiles'), [{ hh_id: 'IN99' }])
await fails('Two people cannot share an HH ID', 'admin', 'select public.save_hh_id($1, $2)', [ids.p1, 'in12ab'])
await fails('NU cannot change own HH ID', 'bina', 'select public.save_hh_id($1, $2)', [bina, 'X1'])
await fails('...nor by editing their profile', 'bina', `update public.profiles set hh_id = 'X1' where id = $1`, [bina])
await fails('Counsellor cannot change the HH ID', 'coach2', 'select public.save_hh_id($1, $2)', [bina, 'X1'])
await fails('Outsider cannot change the HH ID', 's1', 'select public.save_hh_id($1, $2)', [bina, 'X1'])
check('NU edits own profession and birth date', (await as('bina', `update public.profiles set profession = 'Teacher', date_of_birth = '1990-01-01' where id = $1 returning 1`, [bina])).length, 1)
check('NU to Coach can be requested', (await as('coach', `insert into public.role_change_requests(profile_id, from_role, to_role) values ($1, 'nu', 'coach') returning 1`, [bina])).length, 1)

// --- Products and prescriptions (0009) ---
const product = async (name, vp, mrp, p25) =>
  (await db.query(`insert into public.products(category, name, vp, mrp, retail_price, price_15, price_25, price_35, price_42, price_50)
    values ('Test', $1, $2, $3, $3, $3, $4, 3, 2, 1) returning id`, [name, vp, mrp, p25])).rows[0].id
const [shake, tea, oldTea] = [await product('Shake', 21.75, 100, 80), await product('Tea', 7.8, 50, 40), await product('Old tea', 1, 10, 8)]
await db.query('update public.products set active = false where id = $1', [oldTea])
const item = (product_id, qty, extra = {}) => ({ product_id, qty, ...extra })
const prescribe = (who, target, items, id = null, level = '25') =>
  as(who, 'select public.save_prescription($1, $2, $3, $4, $5, $6, $7) id', [id, target, 'December plan', '2026-12-28', level, '', JSON.stringify(items)])
const lines = (who) => as(who, 'select name, qty, unit_price::float8 price, vp::float8 vp from public.prescription_items order by name')
const [{ id: plan }] = await prescribe('coach', bina, [item(shake, 2, { unit_price: 1 }), item(tea, 1)])
check('NU sees their prescription at the real price', await lines('bina'), [{ name: 'Shake', qty: 2, price: 80, vp: 21.75 }, { name: 'Tea', qty: 1, price: 40, vp: 7.8 }])
check('...but not the product price list', (await as('bina', 'select 1 from public.products')).length, 0)
check('Associate does not see the price list', (await as('s1', 'select 1 from public.products')).length, 0)
check('Coach sees the product list', (await as('coach', 'select 1 from public.products')).length, 3)
check('Counsellor sees the prescription', (await lines('coach2')).length, 2)
check('Outsider does not', (await lines('s1')).length, 0)
await db.query('update public.products set price_25 = 999 where id = $1', [shake])
check('Old prescription keeps its price', (await lines('bina'))[0].price, 80)
await prescribe('admin', ids.coach2, [item(shake, 1)], null, 'mrp')
check('Super Admin prescribes for a Coach, who sees it', (await as('coach2', 'select name from public.prescriptions where profile_id = $1', [ids.coach2])).length, 1)
await fails('Coach cannot prescribe two levels down', 'coach', 'select public.save_prescription(null, $1, $2, $3, $4, null, $5)', [ids.p1, 'x', '2026-12-28', 'mrp', JSON.stringify([item(shake, 1)])])
const tryPlan = (label, who, target, items, id = null) =>
  fails(label, who, 'select public.save_prescription($1, $2, $3, $4, $5, null, $6)', [id, target, 'x', '2026-12-28', 'mrp', JSON.stringify(items)])
await tryPlan('Coach cannot prescribe for themselves', 'coach', ids.coach, [item(shake, 1)])
await tryPlan('NU cannot prescribe', 'bina', bina, [item(shake, 1)])
await tryPlan('Counsellor cannot prescribe', 'coach2', bina, [item(shake, 1)])
await tryPlan('Empty prescription refused', 'coach', bina, [])
await tryPlan('Hidden product refused', 'coach', bina, [item(oldTea, 1)])
await tryPlan('Zero quantity refused', 'coach', bina, [item(shake, 0)])
await tryPlan("Cannot move a prescription to someone else", 'admin', ids.p1, [item(shake, 1)], plan)
check('A failed save changes nothing', (await lines('bina')).length, 2)
await prescribe('coach', bina, [item(tea, 3)], plan)
check('Editing replaces the products', await lines('bina'), [{ name: 'Tea', qty: 3, price: 40, vp: 7.8 }])
await fails('NU cannot write the table directly', 'bina', `update public.prescriptions set name = 'x' where id = $1`, [plan])
await fails('Coach cannot write items directly', 'coach', 'update public.prescription_items set unit_price = 1', [])
await fails('Coach cannot add products', 'coach', `insert into public.products(category, name, mrp, retail_price, price_15, price_25, price_35, price_42, price_50) values ('a', 'b', 1, 1, 1, 1, 1, 1, 1)`, [])
check('Coach cannot change prices', (await as('coach', 'update public.products set mrp = 1 returning 1')).length, 0)
check('Super Admin changes a price', (await as('admin', 'update public.products set mrp = 55 where id = $1 returning 1', [tea])).length, 1)
check('NU cannot delete a prescription', (await as('bina', 'delete from public.prescriptions returning 1')).length, 0)
check('Coach deletes one, with its products', [(await as('coach', 'delete from public.prescriptions where id = $1 returning 1', [plan])).length, (await lines('bina')).length], [1, 0])
await prescribe('coach', bina, [item(tea, 1)])

// --- Attendance (0010) ---
const MARK = 'select public.mark_attendance($1, $2, $3, $4)'
const mark = (who, target, day, place, kg = null) => as(who, MARK, [target, day, place, kg])
const ownDays = (who) => as(who, 'select day::text, place, weight_kg::float8 kg from public.daily_checkins where profile_id = auth.uid() order by day')
await mark('coach', bina, '2026-01-05', 'club')
await mark('coach', bina, '2026-01-05', 'club', 63.4)
await mark('coach', bina, '2026-01-06', 'home', 63.1)
check('Marking twice keeps one line a day; the member sees it', await ownDays('bina'), [{ day: '2026-01-05', place: 'club', kg: 63.4 }, { day: '2026-01-06', place: 'home', kg: 63.1 }])
const sheet = async (who, day, id) => (await as(who, 'select place, last_weight::float8 lw, last_weight_on::text lwo, last_visit::text lv, visits::int v from public.attendance_sheet($1) where id = $2', [day, id]))
check('Day sheet: last weight, last visit; home is not a visit', await sheet('coach', '2026-01-07', bina), [{ place: null, lw: 63.1, lwo: '2026-01-06', lv: '2026-01-05', v: 1 }])
check('Last weight also comes from body readings', (await sheet('coach', '2026-12-31', bina))[0].lwo.startsWith('2026-12'), true)
await mark('coach', ids.p1, '2026-01-05', 'club')
check('Coach marks two levels down', (await ownDays('p1')).length, 1)
await mark('admin', ids.coach2, '2026-01-05', 'club', 70)
check('Super Admin marks a Coach', (await ownDays('coach2')).length, 1)
check('The sheet lists only people you can see', [(await as('coach', 'select 1 from public.attendance_sheet($1) where id = $2', ['2026-01-05', ids.coach2])).length, (await as('bina', 'select 1 from public.attendance_sheet($1)', ['2026-01-05'])).length], [0, 1])
await fails('NU cannot mark themselves', 'bina', MARK, [bina, '2026-01-08', 'club', null])
await fails('Associate cannot mark attendance', 's1', MARK, [ids.p1, '2026-01-08', 'club', null])
await fails('Coach cannot mark another team', 'coach', MARK, [ids.coach2, '2026-01-08', 'club', null])
await fails('Future date refused', 'admin', MARK, [bina, '2999-01-01', 'club', null])
await fails('Home needs a weight', 'coach', MARK, [bina, '2026-01-08', 'home', null])
await fails('Impossible weight refused', 'coach', MARK, [bina, '2026-01-08', 'club', 634])
await fails('No direct writing', 'coach', `insert into public.daily_checkins(profile_id, day, place) values ($1, '2026-01-09', 'club')`, [bina])
await mark('coach', bina, '2026-01-06', null)
check('A mark can be removed', (await ownDays('bina')).length, 1)
await fails('Logged-out visitors get nothing', null, 'select * from public.attendance_sheet($1)', ['2026-01-05'])

// --- Daily routine and food tracking (0011) ---
const [{ id: foodPlan }] = await as('coach', 'select id from public.prescriptions where profile_id = $1', [bina])
const ROUTINE = 'select public.save_routine($1, $2)'
const routine = { 2: { on: false }, 3: { note: ' With 300 ml water ', products: [{ id: shake, name: 'Fake name' }] }, 13: { litres: 3 } }
await as('coach', ROUTINE, [foodPlan, JSON.stringify(routine)])
const [{ routine: saved }] = await as('bina', 'select routine from public.prescriptions')
check('Member sees the routine, with real product names', [saved[3], saved[2].on, saved[1].on, saved[13].litres, Object.keys(saved).length],
  [{ on: true, note: 'With 300 ml water', litres: null, products: [{ id: shake, name: 'Shake' }] }, false, true, 3, 13])
check('Saving the routine leaves the products alone', await lines('bina'), [{ name: 'Tea', qty: 1, price: 40, vp: 7.8 }])
await fails('NU cannot change the routine', 'bina', ROUTINE, [foodPlan, '{}'])
await fails('Counsellor cannot change the routine', 'coach2', ROUTINE, [foodPlan, '{}'])
await fails('Impossible water goal refused', 'coach', ROUTINE, [foodPlan, '{"13":{"litres":40}}'])
const FOOD = 'select public.mark_food($1, $2, $3, $4, $5)'
const food = (who, target, day, steps, done, l = null) => as(who, FOOD, [target, day, steps, done, l])
const foodDays = (who) => as(who, 'select day::text, steps, water_l::float8 w from public.daily_food where profile_id = auth.uid() order by day')
await food('coach', bina, '2026-12-28', [1, 3], true)
await food('admin', bina, '2026-12-28', [7], false)
await food('coach', bina, '2026-12-28', [13], true, 2.5)
await food('coach', bina, '2026-12-28', [3], null)
check('Marks from two people add up; one can be cleared', await foodDays('bina'), [{ day: '2026-12-28', steps: { 1: true, 7: false, 13: true }, w: 2.5 }])
const foodSheet = (who, day, id) => as(who, 'select plan_id, steps, water_l::float8 w from public.food_sheet($1) where id = $2', [day, id])
check('Day sheet shows the plan in use and its marks', await foodSheet('coach', '2026-12-28', bina), [{ plan_id: foodPlan, steps: { 1: true, 7: false, 13: true }, w: 2.5 }])
check('No plan before it starts', await foodSheet('coach', '2026-12-27', bina), [{ plan_id: null, steps: {}, w: null }])
check('The sheet lists only people you can see', (await foodSheet('coach', '2026-12-28', ids.coach2)).length, 0)
await food('coach', bina, '2026-12-28', [1, 7, 13], null)
check('Clearing every mark removes the day', (await foodDays('bina')).length, 0)
await food('coach', bina, '2026-12-28', [1], true)
await fails('NU cannot mark their own food', 'bina', FOOD, [bina, '2026-12-28', [1], true, null])
await fails('Associate cannot mark food', 's1', FOOD, [ids.p1, '2026-12-28', [1], true, null])
await fails('Coach cannot mark another team', 'coach', FOOD, [ids.coach2, '2026-12-28', [1], true, null])
await fails('Future food refused', 'admin', FOOD, [bina, '2999-01-01', [1], true, null])
await fails('Unknown step refused', 'coach', FOOD, [bina, '2026-12-28', [14], true, null])
await fails('Impossible water refused', 'coach', FOOD, [bina, '2026-12-28', [13], true, 40])
await fails('No direct food writing', 'coach', `insert into public.daily_food(profile_id, day) values ($1, '2026-12-20')`, [bina])
await fails('Logged-out visitors get no food sheet', null, 'select * from public.food_sheet($1)', ['2026-12-28'])

// Activities, contacts and follow-ups
const ACT = 'insert into public.activities(kind, held_on, place, host_id) values ($1, $2, $3, $4) returning id, host_name'
const [camp] = await as('coach', ACT, ['Camp', '2026-12-20', 'Park', null])
const [party] = await as('coach', ACT, ['Afresh/Shake Party', '2026-12-21', '', ids.p1])
check('A party keeps its host name', party.host_name, 'p1')
await fails('A party needs a host', 'coach', ACT, ['Afresh/Shake Party', '2026-12-21', null, null])
await fails('Host must be someone you can see', 'coach', ACT, ['Afresh/Shake Party', '2026-12-21', null, ids.coach2])
await fails('Associate cannot add an activity', 's1', ACT, ['Camp', '2026-12-20', null, null])
await fails('Future activity refused', 'coach', ACT, ['Camp', '2999-01-01', null, null])
await fails('Cannot add an activity as someone else', 'coach', `insert into public.activities(kind, held_on, created_by_id) values ('Camp', '2026-12-20', $1)`, [ids.coach2])
check('Other coach cannot see the activity', (await as('coach2', 'select id from public.activities')).length, 0)
check('Super Admin sees activities', (await as('admin', 'select id from public.activities')).length, 2)
const CONTACT = 'select public.save_contact($1, $2, $3) id'
const [{ id: guest }] = await as('coach', CONTACT, [null, camp.id, JSON.stringify({ full_name: ' Camp Guest ', mobile: '94444 00001', height_cm: 160, weight_kg: 64 })])
const contact = async (who, id) => (await as(who, `select full_name, acquisition_method m, status, next_follow_up_date::text d, bmi::float8, business_interest b from public.prospects where id = $1`, [id]))[0]
check('Contact saved, follow-up due the next day', await contact('coach', guest),
  { full_name: 'Camp Guest', m: 'Wellness Camp', status: 'New Lead', d: '2026-12-21', bmi: 25, b: null })
check('Other coach cannot see the contact', await contact('coach2', guest), undefined)
await fails('Same number refused', 'coach', CONTACT, [null, party.id, JSON.stringify({ full_name: 'Again', mobile: '+91 9444400001' })])
await fails('A member number refused', 'coach', CONTACT, [null, camp.id, JSON.stringify({ full_name: 'Again', mobile: '9000000009' })])
await fails('Impossible weight refused', 'coach', CONTACT, [null, camp.id, JSON.stringify({ full_name: 'Heavy', mobile: '9444400009', weight_kg: 900 })])
await fails('Another coach cannot add to it', 'coach2', CONTACT, [null, camp.id, JSON.stringify({ full_name: 'X', mobile: '9444400002' })])
await fails('Another coach cannot change the contact', 'coach2', CONTACT, [guest, null, JSON.stringify({ full_name: 'X', mobile: '9444400001' })])
const [{ id: extra }] = await as('admin', CONTACT, [null, party.id, JSON.stringify({ full_name: 'Party Guest', mobile: '9444400003' })])
check('Added by Super Admin, still belongs to the coach',
  await as('admin', 'select logged_by_id = $2 mine, acquisition_method m from public.prospects where id = $1', [extra, ids.coach]), [{ mine: true, m: 'Afresh Party' }])
await as('coach', CONTACT, [guest, null, JSON.stringify({ full_name: 'Camp Guest', mobile: '9444400001', height_cm: 160, weight_kg: 65, body_age: 40 })])
const CALL = 'insert into public.follow_ups(prospect_id, note, status_after, next_follow_up_date) values ($1, $2, $3, $4)'
await as('coach', CALL, [guest, 'No answer', null, '2026-12-23'])
check('A call moves the date, keeps the status', [(await contact('coach', guest)).status, (await contact('coach', guest)).d], ['New Lead', '2026-12-23'])
await as('coach', CALL, [guest, 'Coming tomorrow', 'Contacted', null])
check('A call with no next date clears it', [(await contact('coach', guest)).status, (await contact('coach', guest)).d], ['Contacted', null])
await fails('Other coach cannot log a call', 'coach2', CALL, [guest, 'hi', null, null])
await fails('An activity with contacts cannot be deleted', 'coach', 'delete from public.activities where id = $1', [camp.id])
check('Other coach deletes nothing', (await as('coach2', 'delete from public.prospects where id = $1 returning id', [extra])).length, 0)
check('Coach deletes their own contact', (await as('coach', 'delete from public.prospects where id = $1 returning id', [extra])).length, 1)
check('...then the empty activity', (await as('coach', 'delete from public.activities where id = $1 returning id', [party.id])).length, 1)
const [{ id: joined }] = await as('coach', 'select public.add_new_user($1, $2) id', [
  JSON.stringify({ full_name: 'Camp Guest', mobile: '9444400001', walked_in_on: '2026-12-24', booked_program: '3 Days Trial', acquisition_method: 'Wellness Camp' }), JSON.stringify({ height_cm: 160, weight_kg: 64.5 })])
check('Joining the club keeps the activity reading', await as('coach', 'select measured_on::text d, weight_kg::float8 w, body_age a from public.body_measurements where profile_id = $1 order by 1', [joined]),
  [{ d: '2026-12-20', w: 65, a: 40 }, { d: '2026-12-24', w: 64.5, a: null }])
check('...and marks the contact Converted', (await contact('coach', guest)).status, 'Converted')
await fails('A converted contact is locked', 'coach', CONTACT, [guest, null, JSON.stringify({ full_name: 'X', mobile: '9444400001' })])
check('A converted contact cannot be deleted', (await as('coach', 'delete from public.prospects where id = $1 returning id', [guest])).length, 0)
await as('coach', CONTACT, [null, camp.id, JSON.stringify({ full_name: 'Same Day', mobile: '9444400005', weight_kg: 70 })])
const [{ id: sameDayUser }] = await as('coach', 'select public.add_new_user($1, $2) id', [
  JSON.stringify({ full_name: 'Same Day', mobile: '9444400005', walked_in_on: '2026-12-20' }), JSON.stringify({ weight_kg: 71 })])
check('Same-day club reading wins', await as('coach', 'select weight_kg::float8 w from public.body_measurements where profile_id = $1', [sameDayUser]), [{ w: 71 }])
await as('coach', 'select public.delete_new_user($1)', [joined])
await as('coach', 'select public.delete_new_user($1)', [sameDayUser])

// Several coaches at one activity
const SAVE = 'select public.save_activity($1, $2, $3) id'
const details = JSON.stringify({ kind: 'Camp', held_on: '2026-12-26', place: 'Beach' })
const [{ id: shared }] = await as('coach', SAVE, [null, details, [ids.coach2]])
const team = (who) => as(who, 'select coach_name n from public.activity_coaches where activity_id = $1 order by 1', [shared])
check('Both coaches see who was there', [await team('coach'), await team('coach2')], [[{ n: 'coach' }, { n: 'coach2' }], [{ n: 'coach' }, { n: 'coach2' }]])
check('The other coach sees only the shared activity', (await as('coach2', 'select id from public.activities')).map((a) => a.id === shared), [true])
await fails('An associate cannot share an activity', 'coach', SAVE, [shared, details, [ids.s1]])
await fails('An associate cannot make one', 's1', SAVE, [null, details, []])
await fails('Only its maker edits the activity', 'coach2', SAVE, [shared, details, [ids.coach2]])
const [{ id: g1 }] = await as('coach', CONTACT, [null, shared, JSON.stringify({ full_name: 'Guest One', mobile: '9555500001' })])
const [{ id: g2 }] = await as('coach2', CONTACT, [null, shared, JSON.stringify({ full_name: 'Guest Two', mobile: '9555500002' })])
const guests = async (who) => (await as(who, 'select full_name n, logged_by_id o from public.prospects where activity_id = $1 order by 1', [shared])).map((x) => [x.n, nameOf[x.o]])
check('Each contact belongs to who added it, and both see all', [await guests('coach'), await guests('coach2')], Array(2).fill([['Guest One', 'coach'], ['Guest Two', 'coach2']]))
check('An associate sees none of them', await guests('s1'), [])
await fails("Cannot log a call on a teammate's contact", 'coach2', CALL, [g1, 'hi', null, null])
await fails("Cannot edit a teammate's contact", 'coach2', CONTACT, [g1, null, JSON.stringify({ full_name: 'X', mobile: '9555500001' })])
const GIVE = 'select public.give_contact($1, $2)'
await fails("Cannot take a teammate's contact", 'coach2', GIVE, [g1, ids.coach2])
await fails('Cannot give to someone who was not there', 'coach', GIVE, [g1, ids.admin])
await fails('Cannot reassign around the rules', 'coach', 'update public.prospects set logged_by_id = $2 where id = $1', [g1, ids.x])
await as('coach', GIVE, [g1, ids.coach2])
check('The maker gives a contact away', await guests('coach'), [['Guest One', 'coach2'], ['Guest Two', 'coach2']])
await as('coach2', CALL, [g1, 'Will visit', 'Contacted', '2026-12-30'])
check('The new owner logs the call', [(await contact('coach2', g1)).status, (await contact('coach2', g1)).d], ['Contacted', '2026-12-30'])
await fails('...and the old one cannot', 'coach', CALL, [g1, 'hi', null, null])
await as('coach2', GIVE, [g2, ids.coach])
check('An owner gives their own away', await guests('coach'), [['Guest One', 'coach2'], ['Guest Two', 'coach']])
await fails('A coach with contacts cannot be taken off', 'coach', SAVE, [shared, details, []])
await fails('The old referrer cannot add them to the club', 'coach', 'select public.add_new_user($1, null)', [JSON.stringify({ full_name: 'Guest One', mobile: '9555500001' })])
await as('coach', GIVE, [g1, ids.coach])
await as('coach', SAVE, [shared, details, []])
check('Taken off the activity, they no longer see it', [await team('coach'), await guests('coach2')], [[{ n: 'coach' }], []])

await db.query(`select set_config('request.jwt.claim.sub', '', false)`) // as the server
await db.query('delete from public.follow_ups where author_id = $1', [ids.coach2])
await db.query('delete from public.prospects where logged_by_id = $1', [ids.coach2])
await db.query('delete from public.profiles where id = $1', [ids.coach2])
check('Notes stay when their author is deleted', await as('bina', `select author_name, author_id from public.body_notes where note like 'Drink%'`), [{ author_name: 'coach2', author_id: null }])
check('...and the counsellor becomes blank', await as('bina', 'select counselled_by_id c from public.profiles'), [{ c: null }])
await as('coach', 'select public.delete_new_user($1)', [bina])
check('Deleting the person removes their notes', (await db.query('select count(*)::int n from public.body_notes')).rows, [{ n: 1 }])

check('...and their prescriptions', (await db.query('select count(*)::int n from public.prescriptions where profile_id = $1', [bina])).rows, [{ n: 0 }])

console.log(failures ? `\n${failures} FAILED` : '\nAll checks passed')
process.exit(failures ? 1 : 0)
