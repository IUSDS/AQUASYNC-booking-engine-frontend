import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import process from 'node:process'
import { defineConfig, loadEnv } from 'vite'
import { PASSWORD_MIN } from './server/gate.js'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  if (process.env.VERCEL_ENV === 'production') checkDeployment(env)

  // The Booking Engine API. 127.0.0.1, not localhost: Node can resolve
  // localhost to IPv6 ::1, and uvicorn listens on IPv4 only. A deployed API
  // also needs its admin key, added here so the browser never has it.
  const backend = {
    target: env.BACKEND_URL || 'http://127.0.0.1:8000',
    changeOrigin: true,
    headers: env.ADMIN_API_KEY ? { 'X-Admin-Key': env.ADMIN_API_KEY } : undefined,
  }

  // Webhooks are opened by an API key of the company's own (Settings, API keys).
  const webhooks = env.WEBHOOK_API_KEY ? { ...backend, headers: { ...backend.headers, 'X-Api-Key': env.WEBHOOK_API_KEY } } : backend

  return {
    plugins: [
      react(),
      babel({ presets: [reactCompilerPreset()] }),
      tailwindcss(),
    ],
    server: {
      // The API doesn't answer other origins, so the browser calls this
      // origin's /v2 and /health and the dev server forwards them. `vite
      // preview` inherits the same proxy; a deployment has server/proxy.js.
      proxy: {
        // The first that matches wins.
        '^/v2/webhooks(/|\\?|$)': webhooks,
        '/v2': backend,
        '/health': backend,
      },
    },
    build: {
      // Split the framework out of the app bundle. React and the router change
      // only on upgrade, so a long-lived chunk means a deploy invalidates the
      // application code alone rather than 350 KB of vendor with it.
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return
            if (id.includes('node_modules/react-router')) return 'router'
            if (
              id.includes('node_modules/react-dom') ||
              id.includes('node_modules/react/') ||
              id.includes('node_modules/scheduler')
            ) {
              return 'react'
            }
          },
        },
      },
    },
  }
})

/**
 * Stop a production build on Vercel that is missing a setting. Without one it
 * would still build, and go live as the sample workspace or a locked console.
 *
 * @param {Record<string, string | undefined>} env
 */
function checkDeployment(env) {
  const missing = ['BACKEND_URL', 'ADMIN_API_KEY', 'VITE_COMPANY_ID', 'CONSOLE_PASSWORD'].filter((name) => !env[name])
  if (missing.length) throw new Error(`Set ${missing.join(', ')} for Production in the Vercel project’s environment variables, then deploy again. See DEPLOY.md.`)
  if ((env.CONSOLE_PASSWORD ?? '').length < PASSWORD_MIN) throw new Error(`CONSOLE_PASSWORD needs at least ${PASSWORD_MIN} characters: it is what keeps the live console private.`)
  if (!/^https:\/\//.test(env.BACKEND_URL ?? '')) throw new Error('BACKEND_URL has to start with https:// — the admin key is sent to it.')
  if (env.VITE_ADMIN_API_KEY || env.VITE_CONSOLE_PASSWORD || env.VITE_WEBHOOK_API_KEY)
    throw new Error('A VITE_ variable is public: it is written into the browser’s files. Name the keys ADMIN_API_KEY and WEBHOOK_API_KEY, and the password CONSOLE_PASSWORD.')
}
