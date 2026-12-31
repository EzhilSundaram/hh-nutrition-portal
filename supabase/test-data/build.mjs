// Joins every database file and the made-up data into one file to paste into the TEST project:
//   npm run testdb:build  →  supabase/private/test-database.sql
// It stays off GitHub, because it has your prices and the test password.
import { randomInt } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const at = (path) => new URL(path, import.meta.url)
const read = (path) => readFileSync(at(path), 'utf8')

export function testDatabase(password) {
  const files = readdirSync(at('../migrations')).filter((f) => f.endsWith('.sql')).sort()
  const migrations = files.map((f) => {
    const priced = '../private/0009_with_my_products.sql'
    return f.startsWith('0009') && existsSync(at(priced)) ? read(priced) : read(`../migrations/${f}`)
  })
  return [read('guard.sql'), ...migrations, read('seed.sql').replaceAll('{{TEST_PASSWORD}}', password)].join('\n\n')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = at('../private/test-database.sql')
  const kept = existsSync(out) && readFileSync(out, 'utf8').match(/^-- PASSWORD: (\S+)$/m)?.[1]
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789'
  const password = kept || `Test-${Array.from({ length: 12 }, () => letters[randomInt(letters.length)]).join('')}`
  mkdirSync(at('../private/'), { recursive: true })
  writeFileSync(out, `-- For the TEST project only. Running it again resets all the test data.
-- Everyone made-up signs in with this password:
-- PASSWORD: ${password}
--   Super Admin  55500 00001      Coach      55500 00003
--   Associate    55500 00008      Personal User  55500 00016
--   New User     55500 00035

${testDatabase(password)}`)
  console.log('Written: supabase/private/test-database.sql')
}
