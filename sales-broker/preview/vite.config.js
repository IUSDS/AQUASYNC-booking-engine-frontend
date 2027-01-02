import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const here = (/** @type {string} */ p) => fileURLToPath(new URL(p, import.meta.url))

/** The console's stylesheet names its fonts by web address. Write them into the file, so it needs no server. */
const inlineFonts = {
  name: 'inline-fonts',
  enforce: /** @type {const} */ ('post'),
  generateBundle(_, bundle) {
    for (const file of Object.values(bundle)) {
      if (file.type !== 'asset' || !file.fileName.endsWith('.css')) continue
      file.source = String(file.source).replace(/url\(["']?\/fonts\/([\w-]+\.woff2)["']?\)/g, (_all, name) => `url(data:font/woff2;base64,${readFileSync(here(`../../public/fonts/${name}`)).toString('base64')})`)
    }
  },
}

/**
 * The app's stylesheet tells Tailwind to skip this folder, which would drop the
 * preview's own classes. Bring the stylesheet in without that one line.
 */
const appStyles = {
  name: 'app-styles',
  enforce: /** @type {const} */ ('pre'),
  transform(/** @type {string} */ code, /** @type {string} */ id) {
    if (!id.replace(/\\/g, '/').endsWith('/preview/src/styles.css')) return
    const file = here('../../src/styles/index.css')
    this.addWatchFile(file)
    return code.replace("@import '../../../src/styles/index.css';", () => readFileSync(file, 'utf8').replace(/^@source not .*$/m, ''))
  },
}

/** Everything in one HTML file that opens with a double-click. */
const oneFile = {
  name: 'one-file',
  enforce: /** @type {const} */ ('post'),
  generateBundle(_, bundle) {
    const files = Object.values(bundle)
    const js = files.filter((f) => f.type === 'chunk').map((f) => f.code).join('\n')
    const css = files.filter((f) => f.type === 'asset' && f.fileName.endsWith('.css')).map((f) => String(f.source)).join('\n')
    const page = readFileSync(here('index.html'), 'utf8')
      .replace('</head>', () => `  <style>${css}</style>\n  </head>`)
      .replace(/<script type="module" src="[^"]*"><\/script>/, () => `<script type="module">${js.replace(/<\/script/gi, '<\\/script')}</script>`)
    writeFileSync(here('broker-console-preview.html'), page)
  },
}

export default defineConfig({
  root: here('.'),
  publicDir: false,
  plugins: [appStyles, react(), tailwindcss(), inlineFonts, oneFile],
  build: {
    write: false,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    cssCodeSplit: false,
    modulePreload: false,
    chunkSizeWarningLimit: 6000,
  },
})
