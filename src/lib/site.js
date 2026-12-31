// Which web address uses which database. vercel.json holds the pairs, so a page on the
// test address can never reach the live database, or the other way round.
export const LIVE_HOST = 'app.hhnutritioncenter.in'
export const TEST_HOST = 'test.hhnutritioncenter.in'

/** VITE_TEST_SITE=true is set only in the test site's own Vercel project. */
export const isTestSite = (env) => env?.VITE_TEST_SITE === 'true'
export const siteUrl = (env) => `https://${isTestSite(env) ? TEST_HOST : LIVE_HOST}`

const origin = (url) => {
  try {
    return new URL(String(url).trim()).origin
  } catch {
    return null
  }
}

/** The database vercel.json gives to one web address, or null. */
export function databaseFor(config, host) {
  const rule = config.rewrites.find((r) => r.source.startsWith('/supabase/') && r.has?.some((h) => h.type === 'host' && h.value === host))
  return rule ? origin(rule.destination.replace('/:path*', '')) : null
}

/** Why this site must not be published with these settings, or null if they are right. */
export function databaseProblem(config, env) {
  const host = isTestSite(env) ? TEST_HOST : LIVE_HOST
  const expected = databaseFor(config, host)
  if (!expected) return `vercel.json has no database for ${host} yet.`
  if (isTestSite(env) && expected === databaseFor(config, LIVE_HOST)) return 'The test site must not use the live database.'
  // The live site may name the setting SUPABASE_URL instead.
  const actual = env.VITE_SUPABASE_URL || env.SUPABASE_URL
  if (!actual && !isTestSite(env)) return null
  return origin(actual) === expected ? null : `VITE_SUPABASE_URL is not the database of ${host}. Check it, and check VITE_TEST_SITE.`
}
