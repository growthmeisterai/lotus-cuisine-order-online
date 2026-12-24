# Lotus Cuisine — Order Online

Lotus After Dark menu draft: black background, near-black plum cards, restrained lotus-pink accents and Indian-inspired linework. Built with HTML, CSS and browser JavaScript; no build or runtime dependencies.

## Local development

`python3 -m http.server 3000 --bind 0.0.0.0`

Serve over HTTP: the page fetches `menu.json`.

## Data and current functionality

The included snapshot contains 254 items across six menus imported from the restaurant's public Toast ordering page. Search, category navigation and item detail dialogs are implemented. The page links to hosted Toast ordering; selections do not transfer. The page now calls `/api/menu`, a server-side Toast adapter, and clearly falls back to this snapshot if the API is unavailable. The first live connection authenticated successfully but Toast returned 403 for the menu endpoint; menu access still needs resolution. There is no cart, payment or order submission yet.

Refresh the development snapshot explicitly using `python3 sync-menu.py`. This script uses the public page's data format, which Toast may change. It preserves the previous snapshot on failure. Use the authorized Toast API for production syncing.

## Vercel

Import this GitHub repository into the intended Vercel team. Framework: Other; no install or build command; output directory: `.`. `vercel.json` sets security headers and noindex for this draft. Deploying a new project does not modify the client's live Webflow website or DNS.

See [INTEGRATION.md](INTEGRATION.md) for Toast credentials, the server-side menu adapter, cart development, payment and kitchen routing, and the Webflow connection.

## Verification

`node --check app.js` validates JavaScript syntax. `check.cjs` exercises the menu with Playwright when available (system Chromium at `/usr/bin/chromium`). No browser testing dependency is shipped to the site.

## Live Toast connection

Set `TOAST_API_BASE_URL`, `TOAST_CLIENT_ID`, `TOAST_CLIENT_SECRET`, and `TOAST_RESTAURANT_GUID` in the Vercel environment used by the deployment. The adapter authenticates with `TOAST_MACHINE_CLIENT`, requests `/menus/v2/menus`, filters to Toast Online Ordering visibility and normalizes nested groups. It does not expose credentials or bearer tokens. Live stock and time-based availability are not verified; non-base pricing requires options to be checked on Toast. Menu reads are cached for 60 seconds per warm instance and for up to 60 additional seconds at Vercel's CDN; no shared durable cache or webhook refresh is configured.

A GET to `/api/menu` returns public menu data or sanitized error diagnostics. A 403 at stage `menu` after authentication means the menu request was denied; confirm menu read scopes, endpoint entitlement and the restaurant/location mapping with Toast. Do not rotate a working secret merely because a menu request is denied.

Run `node --test test/menu.test.cjs` for adapter coverage.
