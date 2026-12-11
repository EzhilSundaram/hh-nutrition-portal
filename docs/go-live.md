# Going live on app.hhnutritioncenter.in

The site is hosted on **Vercel**. Vercel reads the code from GitHub, builds it, and publishes it.
Every later change pushed to the `main` branch goes live automatically within about a minute.

You do steps 1–5 once. Each takes a few minutes.

---

## 1. Create a Vercel account

1. Go to **vercel.com** and click **Sign Up**.
2. Choose the **Hobby** plan (free) and **Continue with GitHub**, using the GitHub account that holds
   `hh-nutrition-portal`.

## 2. Import the project

1. In Vercel, click **Add New… → Project**.
2. Find **hh-nutrition-portal** and click **Import**.
   If it isn't listed, click **Adjust GitHub App Permissions** and give Vercel access to that repository.
3. **Framework Preset** should say **Vite**. Leave the build settings as they are.
4. Open **Environment Variables** and add these three:

| Name | Value | Where to find it in Supabase |
|---|---|---|
| `VITE_SUPABASE_URL` | `https://….supabase.co` | Same as in your `.env.local` |
| `VITE_SUPABASE_ANON_KEY` | `sb_publishable_…` | Same as in your `.env.local` |
| `SUPABASE_SERVICE_ROLE_KEY` | `sb_secret_…` | Project Settings → API Keys → **Secret key** |

   The secret key is the master key. It's used only by the server function that creates member
   logins, and Vercel never sends it to browsers. Don't put it anywhere else.

5. Click **Deploy** and wait for the confetti. Vercel gives the site a temporary address like
   `hh-nutrition-portal.vercel.app`.

## 3. Connect app.hhnutritioncenter.in

1. In the Vercel project, open **Settings → Domains**, type `app.hhnutritioncenter.in`, and click **Add**.
2. Vercel shows a **CNAME** record to create, usually:

   | Type | Name | Value |
   |---|---|---|
   | CNAME | `app` | `cname.vercel-dns.com` (use exactly what Vercel shows) |

3. Log in to the company where you bought **hhnutritioncenter.in** (GoDaddy, Hostinger, Namecheap,
   BigRock…), open its **DNS settings**, and add that record. Leave existing records alone.
   Your email at `@hhnutritioncenter.in` depends on them.
4. Back in Vercel, the domain turns green within minutes (occasionally up to a few hours).
   Vercel sets up the secure `https://` padlock automatically.

## 4. Tell Supabase the site's address

In Supabase: **Authentication → URL Configuration**

- **Site URL:** `https://app.hhnutritioncenter.in`
- **Redirect URLs:** add `https://app.hhnutritioncenter.in/**`
  (keep `http://localhost:5173/**` too if you want to test on your computer)

## 5. Sign in

1. If you haven't yet, set your password and Super Admin role with the SQL in the chat
   (or under "Setting your own password" below).
2. Open **https://app.hhnutritioncenter.in** and sign in.

### Setting your own password

In Supabase **SQL Editor** (type your password in place of `YOUR-NEW-PASSWORD`; delete the query
tab afterwards):

```sql
update auth.users
set encrypted_password = extensions.crypt('YOUR-NEW-PASSWORD', extensions.gen_salt('bf')),
    email_confirmed_at = coalesce(email_confirmed_at, now())
where email = 'ezhil@hhnutritioncenter.in';

insert into public.profiles (id, full_name, email, role)
select id, 'Ezhilarasi S.', email, 'super_admin'
from auth.users where email = 'ezhil@hhnutritioncenter.in'
on conflict (id) do update set role = 'super_admin';
```

If the first statement says "UPDATE 0", the login doesn't exist yet. Create it under
**Authentication → Users → Add user** (tick **Auto Confirm User**), then run only the second statement.

---

## Why the site uses /supabase

Some Indian internet providers block the `supabase.co` address. The site therefore sends all
database and login traffic to `app.hhnutritioncenter.in/supabase/…`, and Vercel forwards it to
Supabase from outside India. This is configured in `vercel.json`. Members never need to reach
`supabase.co` themselves.

## Not working yet: invite and reset emails

Signing in works. Emails (invites, Forgot password) need two more pieces before members rely on them:

1. **A proper email sender (SMTP).** Supabase's built-in sender only mails your Supabase team
   members, a few per hour.
2. **Email links on your own domain.** Supabase's default email links point at `supabase.co`,
   which the same internet providers block.

Until then, create test logins in the Supabase dashboard (see `docs/phase-1-testing.md`).
