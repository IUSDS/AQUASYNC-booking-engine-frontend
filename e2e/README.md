# End-to-end suites

Browser flows for each finished section, driven with `playwright-core` against
the dev server. They click through the console the way staff would and check
what each action leaves behind — badges, toasts, audit lines, prices.

```sh
npm run dev:sample -- --port 5199   # in one terminal
npm run e2e                         # all suites
npm run e2e -- pricing       # just one (bookings, fleet, fleetsetup, fleetgaps, yachts, catalog, tourtypes, calendar, quickview, pricing, charges, crew, daysheet, sales, customers, payments, documents, integrations, reports, settings, crewapp, portal, widget, online, login, regress)
```

They drive the sample workspace, so the server runs in `sample` mode: it
ignores `VITE_COMPANY_ID` in `.env.local`, and nothing is read from or sent to
the booking service. Plain `npm run dev` would be connected to it.

They use the Chrome already installed on the machine (`CHROME_PATH` overrides
the default location) and `E2E_BASE` if the server isn't on port 5199.
Screenshots land in `e2e/.shots/`, which git ignores.

Each suite navigates inside the app (pushState) rather than reloading, because
the workspace lives in memory and a reload resets it to the seed. To act as
another staff member mid-flow, import the store **by the URL the app loaded**
(it carries a `?t=` stamp after edits — see `regress.mjs`); a plain
`/src/api/store.js` import is a second copy of the store.
