import { readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { databaseProblem } from './src/lib/site.js'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  // On Vercel, stop the build if the site would use the wrong database. The last good version stays up.
  if (process.env.VERCEL) {
    const problem = databaseProblem(JSON.parse(readFileSync('vercel.json', 'utf8')), env)
    if (problem) throw new Error(problem)
  }

  return {
    devtools: {
      // Remove this `apply` property to enable devtools for build as well
      apply: 'serve',
    },
    plugins: [tailwindcss(), react()],
    server: {
      // Same routing as vercel.json: the app calls /supabase/..., forwarded to the real project.
      proxy: {
        '/supabase': {
          target: env.VITE_SUPABASE_URL,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/supabase/, ''),
        },
      },
    },
  }
})
