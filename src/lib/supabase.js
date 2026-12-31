import { createClient } from '@supabase/supabase-js'

// Browsers reach Supabase through our own domain (/supabase) instead of
// *.supabase.co, because some Indian internet providers block that address.
// vercel.json (live site) and vite.config.js (local) forward /supabase to the
// real project, chosen by web address so the test site can't reach live data.
const supabaseUrl = `${window.location.origin}/supabase`
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseAnonKey) {
  throw new Error(
    'Missing VITE_SUPABASE_ANON_KEY. Copy .env.example to .env.local and add your Supabase project keys.',
  )
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
})
