# The test site: test.hhnutritioncenter.in

A second copy of the portal with its own database, filled with 50 made-up people and about
3 months of records. Nothing done here can reach the real portal.

| | Live | Test |
|---|---|---|
| Address | app.hhnutritioncenter.in | test.hhnutritioncenter.in |
| Supabase project | your current one | a new one |
| Vercel project | hh-nutrition-portal | hh-nutrition-test |
| Code | the same: every change goes to both | |

## 1. Make the test database

1. In Supabase, click **New project**. Name it **hh-nutrition-TEST**, choose the same region as your
   live project, and let it generate a database password.
2. When it is ready, check that the project name at the top says **hh-nutrition-TEST**.
3. Open **SQL Editor → New query**, paste all of `supabase/private/test-database.sql`, and click **Run**.
   Supabase warns that the query deletes things. That is expected here: click **Run this query**.
4. You should see **"Ready: 50 made-up people, …"**.

If it says **"STOPPED, nothing was changed"**, you are in the live project, or the new one already has a login in it.

## 2. Connect its address

Copy the test project's **Project URL** (`https://….supabase.co`, under **Connect**) and send it to Claude.
It goes into `vercel.json`. The URL is not a secret; the keys are, so don't send those.

## 3. Make the test website (after step 2 is published)

1. In Vercel, click **Add New… → Project** and import **hh-nutrition-portal** again.
   Name this one **hh-nutrition-test**.
2. Add these **Environment Variables**, all from the **test** Supabase project:

   | Name | Value |
   |---|---|
   | `VITE_TEST_SITE` | `true` |
   | `VITE_SUPABASE_URL` | the test Project URL |
   | `VITE_SUPABASE_ANON_KEY` | the test publishable key |
   | `SUPABASE_SERVICE_ROLE_KEY` | the test secret key |

3. Click **Deploy**. If the live and test settings are mixed up, the build stops and says so.
4. In **Settings → Domains**, add `test.hhnutritioncenter.in`, and add the CNAME record Vercel shows
   at your domain company, as you did for `app`.
5. Open https://test.hhnutritioncenter.in. A yellow **TEST SITE** bar must be at the top.
   Use this address, not the `.vercel.app` one, which has no database.

## 4. Sign in

The password for everyone is at the top of `supabase/private/test-database.sql`.

| Role | Mobile | Who |
|---|---|---|
| Super Admin | 55500 00001 | Meena Test-Admin |
| Coach | 55500 00003 | Priya Raman |
| Associate | 55500 00008 | Kavitha Mohan |
| Personal User | 55500 00016 | Asha Kumari |
| New User | 55500 00035 | Saranya Velu |

## 5. What to check

**Super Admin**
- [ ] Members lists 50 people, with different login statuses
- [ ] Products opens; you can add, edit and hide one
- [ ] Attendance: mark someone for today with a weight, then remove it

**Coach (Priya)**
- [ ] Sees only her own team, and no Members or Products menu
- [ ] New Users: add one, by typing and by speaking Tamil; edit; enable a login; delete
- [ ] Food: mark a day for someone
- [ ] A person's page: add a reading and a note, write a Wellness/Food plan, export the PDF
- [ ] Activities: make a camp with another coach, add contacts, give one away
- [ ] Follow-ups: log a call, then add a contact as a New User

**Associate (Kavitha)**
- [ ] Sees only the people she referred; no Attendance, Food or Activities

**Personal User and New User**
- [ ] My progress shows their readings, plan, attendance and food, and nobody else's
- [ ] They can add their own reading, but not change one taken by the coach

**On a phone:** repeat the Coach list once, in Chrome.

## Resetting

Paste `supabase/private/test-database.sql` into the **test** project again and run it. Everything
goes back to the start, with dates counted from that day. It refuses to run on the live database.
After database changes, make a new copy of the file first:

```
npm run testdb:build
```

## Good to know

- Phone numbers start with 5, which no Indian mobile does, so **Call** reaches nobody.
- Emails are `example.com` addresses, so nothing is delivered.
- Free Supabase projects can pause when unused. Open the project in Supabase and click **Restore**.
