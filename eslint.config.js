import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  // UpdatedUI/ is the design team's prototype export — reference material, not this app's code.
  globalIgnores(['dist', 'projectDetails', 'UpdatedUI']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  {
    // What runs on the host rather than in the browser.
    files: ['api/**/*.js', 'server/**/*.js', 'middleware.js'],
    languageOptions: { globals: globals.node },
  },
])
