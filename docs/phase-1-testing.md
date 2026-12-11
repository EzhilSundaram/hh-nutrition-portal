# Phase 1 — testing checklist

Phase 1 is mostly the database, so most testing happens in the **Supabase dashboard**.
The app itself shows only login and each person's role and "Referred by" badge for now.
The References screens arrive in Phase 2.

Start the app locally with `npm run dev` and open http://localhost:5173.

---

## Step 0 — Run the two SQL files

Follow `supabase/README.md`. Both files must finish with "Success".

## Step 1 — Confirm your own Super Admin account

In the **SQL Editor**:

```sql
select full_name, email, role from public.profiles order by role;
```

You (and your husband) should appear with role `super_admin`. If not, fix it:

```sql
update public.profiles set role = 'super_admin' where email = 'YOUR-EMAIL-HERE';
```

- [ ] Log in to the app as yourself. You should see the **Super Admin** badge and the "Invite a member" form.

## Step 2 — Create test people (one per role)

The "Invite a member" form needs the server function in `api/`, which runs only once the
site is deployed (Phase 6). Until then, create test logins in the dashboard:

1. **Authentication → Users → Add user → Create new user.**
   Enter an email and password and tick **Auto Confirm User**.
   Tip: Gmail ignores anything after a `+`, so `yourname+coach@gmail.com` reaches your normal inbox.
2. Make one test user per role: a Coach, an Associate (referred by the Coach), and an NU (referred by the Associate).
3. Give each one a profile in the **SQL Editor**. Replace the emails, then run:

```sql
-- Coach, referred by a Super Admin
insert into public.profiles (id, full_name, email, mobile, role, referred_by_id, acquisition_method)
select u.id, 'Test Coach', u.email, '9000000001', 'coach',
       (select id from public.profiles where role = 'super_admin' limit 1), 'Invitation'
from auth.users u where u.email = 'TEST-COACH-EMAIL';

-- Associate, referred by the Coach
insert into public.profiles (id, full_name, email, mobile, role, referred_by_id, acquisition_method)
select u.id, 'Test Associate', u.email, '9000000002', 'associate',
       (select id from public.profiles where full_name = 'Test Coach'), 'Afresh Party'
from auth.users u where u.email = 'TEST-ASSOCIATE-EMAIL';

-- NU, referred by the Associate
insert into public.profiles (id, full_name, email, mobile, role, referred_by_id, acquisition_method)
select u.id, 'Test NU', u.email, '9000000003', 'nu',
       (select id from public.profiles where full_name = 'Test Associate'), 'Wellness Camp'
from auth.users u where u.email = 'TEST-NU-EMAIL';
```

## Step 3 — Log in as each test person

| Log in as | Badge shows | "Referred by" shows |
|---|---|---|
| Test Coach | Coach | your name (Super Admin) |
| Test Associate | Associate | Test Coach (Coach) |
| Test NU | NU | Test Associate (Associate) |

- [ ] Coach checked
- [ ] Associate checked
- [ ] NU checked

## Step 4 — Check the visibility rules

The SQL Editor can act as a specific user. At the bottom of the editor, change the role from
**postgres** to **authenticated**, then choose the test user. Then run:

```sql
select full_name, role from public.profiles;
```

- [ ] As **Test Coach**: sees themselves, Test Associate and Test NU (3 levels), not you
- [ ] As **Test Associate**: sees themselves and Test NU
- [ ] As **Test NU**: sees only themselves

Try a forbidden change as **Test NU**:

```sql
update public.profiles set role = 'coach' where full_name = 'Test NU';
```

- [ ] It is refused: "Only a Super Admin can change role…"

Log a Reference as **Test Associate**, then try the same number in another format:

```sql
insert into public.prospects (full_name, mobile, acquisition_method, business_interest, logged_by_id)
values ('Sample Lead', '+91 98765 43210', 'Afresh Party', 'Maybe', auth.uid());

select * from public.check_mobile('9876543210');
```

- [ ] The check returns "Test Associate" as the person who registered it
- [ ] As **Test Coach**, `select full_name from public.prospects;` shows Sample Lead
- [ ] As **Test NU**, the same query shows nothing

Switch back to **postgres** when finished.

## Step 5 — Forgot password

One-time setup in Supabase, so reset links are allowed to open the app:
**Authentication → URL Configuration → Redirect URLs → Add URL**, and add both:

- `http://localhost:5173/set-password` (testing on your computer)
- `https://app.hhnutritioncenter.in/set-password` (the live site)

Then test:

- [ ] On the login page, click **Forgot password?**, enter a test user's email, and click **Send reset link**
- [ ] The email arrives. Its link opens **Choose a new password**
- [ ] After saving, you land on the dashboard and can sign in with the new password
- [ ] Opening the same link a second time shows "This link is no longer valid"

Note: Supabase's built-in email sender only delivers to members of your Supabase team, and
only a few emails per hour. If the email never arrives, that limit is the likely reason.
We'll connect a proper email sender before going live.

## Cleaning up

Test users can stay; they are useful in Phase 2. To remove one, first delete any References
they logged (`delete from public.prospects where full_name = 'Sample Lead';` as postgres),
then delete the user under **Authentication → Users**. Its profile is removed with it.
