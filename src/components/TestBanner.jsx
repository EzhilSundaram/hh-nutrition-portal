import { isTestSite } from '../lib/site'

/** Shown only on the test site, so nobody mistakes it for the real one. */
export default function TestBanner() {
  if (!isTestSite(import.meta.env)) return null
  return (
    <p className="bg-amber-400 px-4 py-1.5 text-center text-xs font-bold text-pine-950">
      TEST SITE · made-up people only · சோதனை தளம்
    </p>
  )
}
