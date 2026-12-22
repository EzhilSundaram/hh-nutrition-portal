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

## 6. Email links on your own domain

Supabase's standard email links go through `….supabase.co`, which some Indian internet
providers block, so members would see "This link is no longer valid". Point the links
straight at the portal instead. The portal then confirms them through `/supabase`.

In Supabase, go to **Authentication → Emails → Templates**.

**Invite user** template. Replace the whole **Body** (Source) with:

```html
<h2>You're invited to H&H NutriPulse</h2>
<p>H&H Nutrition Center has created your member account.</p>
<p><a href="{{ .SiteURL }}/set-password?token_hash={{ .TokenHash }}&type=invite">Accept invitation and set your password</a></p>
<p>This link works once and expires in 24 hours.</p>
```

**Reset password** template. Replace the whole **Body** with:

```html
<h2>Reset your H&H NutriPulse password</h2>
<p>Someone asked to reset the password for this account. If it was you:</p>
<p><a href="{{ .SiteURL }}/set-password?token_hash={{ .TokenHash }}&type=recovery">Choose a new password</a></p>
<p>If you didn't ask for this, you can ignore this email.</p>
```

Click **Save** on each. The **Site URL** (step 4) must be `https://app.hhnutritioncenter.in`,
because `{{ .SiteURL }}` fills that in.

**To re-send an invite**, fill in the Invite form again with the same email. If the person
already has an account, the portal only sends a fresh email and leaves their role and details unchanged.

## Email sender

Invites are sent from your own address through the SMTP settings under
**Authentication → Emails → SMTP Settings**. Supabase's built-in sender (used when SMTP is off)
only mails your Supabase team members, a few per hour.

## Turn on Tamil voice filling

The New User form can be filled by speaking Tamil. The browser turns speech into text, and
Claude (an AI service by Anthropic, paid per use) turns the text into English form values.

1. Sign in at https://platform.claude.com (a separate account from claude.ai) and add a small
   amount of credit under **Billing**. Set a monthly spend limit there too.
2. Under **API Keys**, create a key named "NutriPulse" and copy it.
3. In Vercel, open the project's **Settings → Environment Variables** and add
   `ANTHROPIC_API_KEY` with that key, for **Production**. Never add `VITE_` to the name,
   and never paste the key into chat.
4. **Deployments → ⋯ → Redeploy.**

Test on a coach's own phone, in Chrome, and allow the microphone when asked.
