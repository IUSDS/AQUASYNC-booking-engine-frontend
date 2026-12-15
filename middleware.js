import process from 'node:process'
import { isOpenPage, isSampleDeployment, refusal } from './server/gate.js'

/**
 * Vercel Routing Middleware: asks for the console's password before any of its
 * pages. Guests' pages go straight through. The API has the same check of its
 * own (server/proxy.js), so nothing depends on this one having run.
 */
export const config = {
  runtime: 'nodejs',
  // Every page. Not the API, and not files: they hold no records, and guests' pages load them too.
  // Not the charter storefront either: /ius/charter-storefront/ is a public website, served from its own
  // Vercel project through the rewrites in vercel.json.
  matcher: ['/((?!api/|v2/|health|assets/|fonts/|media/|embed.js|favicon.svg|crew-sw.js|crew.webmanifest|ius/charter-storefront).*)'],
}

/** Carry on to the page. The one thing this needs of `@vercel/functions`, which brings sixteen packages with it. */
const next = () => new Response(null, { headers: { 'x-middleware-next': '1' } })

/** @param {Request} request */
export default async function middleware(request) {
  const { env } = process
  if (isSampleDeployment(env) || isOpenPage(new URL(request.url).pathname)) return next()
  const stopped = await refusal(request, env)
  if (!stopped) return next()
  return new Response(page(stopped.message), {
    status: stopped.status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...stopped.headers },
  })
}

/** What someone sees who closes the prompt. @param {string} message */
const page = (message) => `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AquaSync console</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#b8c3d3;color:#17324d;font:16px/1.5 system-ui,sans-serif}
main{max-width:26rem;margin:1rem;padding:2rem;border-radius:24px;background:#ffffffd9}
h1{margin:0 0 .5rem;font-size:1.25rem}
p{margin:0}
</style>
<main><h1>AquaSync console</h1><p>${message}</p></main>
</html>
`
