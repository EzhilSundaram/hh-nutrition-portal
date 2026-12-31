# Database setup (Supabase)

The `migrations` folder holds the database design as SQL files, run in number order.
All files are safe to run again, but if you re-run `0002`, `0005` or `0007`, re-run every later file after it. They add only what is missing.

| File | What it does |
|---|---|
| `0001_core_tables.sql` | Creates the tables: `profiles`, `prospects` (References), `follow_ups`, `role_change_requests`, `role_history` |
| `0002_visibility_rules.sql` | Turns on Row Level Security: who can see and change which rows |
| `0003_table_permissions.sql` | Lets logged-in users reach the tables at all (rows are still filtered by 0002) |
| `0004_unique_member_mobile.sql` | One member per mobile number, since members can sign in with it |
| `0005_new_users_and_body_history.sql` | Coaches add, edit and delete their New Users; body parameters are kept as dated history |
| `0006_new_users_without_email.sql` | New Users can be saved without an email |
| `0007_counselling_and_notes.sql` | Counsellor and recommendation, weekly readings for every role, notes on each reading day |
| `0008_hh_id_and_self_entry.sql` | HH ID; members add their own readings; NU and PU can become Coach directly |
| `0009_products_and_prescriptions.sql` | Product master and prescriptions. The version with your prices is `supabase/private/0009_with_my_products.sql`, kept off GitHub |
| `0010_attendance.sql` | Daily attendance (club or home) with weight |
| `0011_food_tracking.sql` | 13-step daily routine on each wellness plan, marked done or missed per day |
| `0012_activities.sql` | Activities (camps, parties, street invites), the contacts met there, and follow-up calls. Several coaches can share one activity |

## How to apply them

1. Open your project at [supabase.com/dashboard](https://supabase.com/dashboard).
2. In the left menu, click **SQL Editor**, then **New query**.
3. Open `migrations/0001_core_tables.sql` in this project, copy everything, paste it in, and click **Run**.
   You should see "Success. No rows returned".
4. Start another new query and do the same with `migrations/0002_visibility_rules.sql`.
5. Check the result: under **Table Editor**, each of the 5 tables should be listed
   without a red "RLS disabled" / "Unrestricted" label.

### Good to know before running

- `0002` **removes any access rules you made earlier in the dashboard** on these tables
  and replaces them with the ones in the file. That is intended: older "allow" rules would
  otherwise add up with the new ones and widen access.
- If `0001` stops with an error about `role` containing null values, some profile has no
  role. Set one in the Table Editor, then run the file again.
- If an existing profile has the acquisition method "Camp", it is renamed to "Wellness Camp".

## Who sees what (summary)

| Role | Profiles | References | Promotions |
|---|---|---|---|
| Super Admin | Everyone | All | Approves or rejects |
| Coach | Their tree, 3 levels deep, plus anyone they counsel | Their own plus their tree's | Requests for direct referrals |
| Associate | NUs and PUs they referred directly, plus anyone they counsel | Their own | None |
| PU / NU | Only themselves | None | None |

Allowed conversions: NU → PU, Associate or Coach; PU → Associate or Coach; Associate → Coach.
Every role change is recorded in `role_history` automatically.

## Testing the rules

```
npm run test:db
```

This runs all the files against a temporary in-memory Postgres database on your computer
(it never touches Supabase). It builds a sample referral tree and checks about 100 scenarios,
such as "a Coach can't see level 4" and "an NU can't change their own role".
Run it after any change to the SQL files.

## Test database

`test-data/` makes the separate test database: see [docs/test-site.md](../docs/test-site.md).
`npm run test:data` checks it in memory.
