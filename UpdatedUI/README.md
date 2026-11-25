# KokomoYachts — Complete HTML Handoff

Source commit: `50cd0b2970f81346352fad3c2f51e7d50f1e1d1b`. Matches published version 23.

## Open the project

1. Extract this ZIP completely; keep the folders together.
2. From the extracted folder run `python -m http.server 8080` (Windows: `py -m http.server 8080`).
3. Open `http://localhost:8080/START-HERE.html`.

Direct opening of HTML files may work, but use the local server for consistent asset loading and routing.

## Included

- `html/`: HTML, CSS, JavaScript, imagery, photography credits, and PRD coverage notes.
- Nine named interface entry files: operator console, booking site, booking widget, customer portal, crew app, platform console, developer portal, sign-in, and policies.
- `html/screens/`: 105 separate screen/tab HTML entry files. `html/screen-index.html` lists them.
- `source/`: original tracked source, including frontend in `dist/`, Worker code, database definitions, migrations, build scripts, and existing checks. Git data, credentials, and project-specific hosting identity are excluded.

The interface files share their CSS, JavaScript, and images. Copy the entire `html` directory, not an individual HTML file. Each screen remains part of the shared hash-routed app, so navigation between screens is intentional. Changes are held in memory while navigating one tab; opening a different entry starts a fresh sample workspace.

## Scope and integration limits

This is the interactive sample application, not the separate production FastAPI booking engine. Sample bookings, payments, crew actions, and notifications do not perform live transactions or deliveries. The included Worker handles the hosted private-workspace persistence workflow; its `/api/session`, `/api/workspace`, and ChatGPT sign-in routes require compatible hosting and authentication and do not run under the static local server. Static preview may log a harmless 404 for the session probe. Use the sample interface without hosted sign-in/save, or connect your own authenticated backend.

The live design, image updates, responsive styles, and KokomoYachts branding are included. Stock yacht imagery remains representative; uploaded personal workspace photos/data are not part of this source export. Fonts may require an internet connection. Photography sources and licenses are in `html/images/provenance.json`.

The PRD checklists describe remaining work and may contain historical audit notes; they are not a production-completion guarantee.

## Developer commands

Run existing checks from `source/`: `node tests/interface.cjs`, `node tests/yachts.cjs`, `node tests/widget-details.cjs`, and `node tests/report-center.cjs`.

The build script expects a hosting manifest. Before deploying `source/`, configure hosting and bindings for your own environment; do not reuse the original hosted project's identity.
