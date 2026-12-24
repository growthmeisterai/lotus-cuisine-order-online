# Lotus Cuisine — Order Online

Lotus After Dark menu draft: black background, near-black plum cards, restrained lotus-pink accents and Indian-inspired linework. Built with HTML, CSS and browser JavaScript; no build or runtime dependencies.

## Local development

`python3 -m http.server 3000 --bind 0.0.0.0`

Serve over HTTP: the page fetches `menu.json`.

## Data and current functionality

The included snapshot contains 254 items across six menus imported from the restaurant's public Toast ordering page. Search, category navigation and item detail dialogs are implemented. The page links to hosted Toast ordering; selections do not transfer. It is not connected to the authenticated Toast API. There is no cart, payment or order submission yet.

Refresh the development snapshot explicitly using `python3 sync-menu.py`. This script uses the public page's data format, which Toast may change. It preserves the previous snapshot on failure. Use the authorized Toast API for production syncing.

## Vercel

Import this GitHub repository into the intended Vercel team. Framework: Other; no install or build command; output directory: `.`. `vercel.json` sets security headers and noindex for this draft. Deploying a new project does not modify the client's live Webflow website or DNS.

See [INTEGRATION.md](INTEGRATION.md) for Toast credentials, the server-side menu adapter, cart development, payment and kitchen routing, and the Webflow connection.

## Verification

`node --check app.js` validates JavaScript syntax. `check.cjs` exercises the menu with Playwright when available (system Chromium at `/usr/bin/chromium`). No browser testing dependency is shipped to the site.
