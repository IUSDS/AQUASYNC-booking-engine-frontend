import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import process from 'node:process'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // The Booking Engine API. 127.0.0.1, not localhost: Node can resolve
  // localhost to IPv6 ::1, and uvicorn listens on IPv4 only.
  const backend = loadEnv(mode, process.cwd(), '').BACKEND_URL || 'http://127.0.0.1:8000'

  return {
    plugins: [
      react(),
      babel({ presets: [reactCompilerPreset()] }),
      tailwindcss(),
    ],
    server: {
      // The API sends no CORS headers, so the browser calls this origin's
      // /v2 and /health and the dev server forwards them. `vite preview`
      // inherits the same proxy.
      proxy: {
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
