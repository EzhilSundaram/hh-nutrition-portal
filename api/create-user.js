import { createClient } from '@supabase/supabase-js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  // Initialize Admin Client using server-only environment variables
  const supabaseAdmin = createClient(
    process.env.VITE_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  );

  // 1. Verify the caller's JWT token and confirm they are a Super Admin
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Missing auth token' });

  const { data: { user: caller }, error: authErr } = await supabaseAdmin.auth.getUser(token);
  if (authErr || !caller) return res.status(401).json({ error: 'Invalid session' });

  const { data: callerProfile } = await supabaseAdmin
    .from('profiles')
    .select('role')
    .eq('id', caller.id)
    .single();

  if (callerProfile?.role !== 'super_admin') {
    return res.status(403).json({ error: 'Forbidden: Only Super Admin can create logins.' });
  }

  // 2. Extract new user details from request body
  const { full_name, email, mobile, role, referred_by_id, acquisition_method, profession, health_condition, business_interest } = req.body;

  // 3. Create Auth user & send "Set Password" invite email automatically
  const { data: invitedUser, error: inviteErr } = await supabaseAdmin.auth.admin.inviteUserByEmail(email, {
    redirectTo: 'https://app.hhnutritioncenter.in/set-password',
    data: { full_name, role }
  });

  if (inviteErr) return res.status(400).json({ error: inviteErr.message });

  // 4. Insert user profile with assigned role & referrer attribution
  const { error: profileErr } = await supabaseAdmin.from('profiles').insert({
    id: invitedUser.user.id,
    full_name,
    email,
    mobile,
    role,
    referred_by_id: referred_by_id || caller.id,
    acquisition_method,
    profession,
    health_condition,
    business_interest
  });

  if (profileErr) return res.status(400).json({ error: profileErr.message });

  return res.status(200).json({ message: `Login created for ${full_name} (${role}) and set-password email sent.` });
}