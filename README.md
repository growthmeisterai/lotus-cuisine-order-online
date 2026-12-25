# Lotus Cuisine — Order Online

Lotus After Dark ordering-page draft: black background, plum cards, lotus-pink accents and Indian-inspired linework. HTML, CSS and JavaScript with a read-only Vercel function; no build dependencies.

## Current features

- Authenticated server-side Toast menu sync, with a clearly labelled saved-menu fallback.
- Food, Beverages, Beer and Wine; Tiffin and Catering are hidden from this website.
- Item customization using Toast modifier groups, including required and nested selections.
- Cart add, edit, quantities, remove, clear and browser-local persistence. Different options or notes remain separate lines.
- Client-side estimates in cents for simple base prices and modifiers. Unresolved prices are labelled for confirmation.
- Tax references and tax-inclusion flags from Menus V2, plus an optional read of tax-rate configuration. The currently retrieved standard rate components total 9.25%; no rate is hardcoded in the cart.
- Estimated tax honors supported percentage-rate rounding and modifier tax overrides. Final Toast quoting, availability, fulfillment rules, fees and tips are not implemented. Checkout is disabled: no payment or order submission.

## Local development

`python3 -m http.server 3000 --bind 0.0.0.0`

This simple server serves the frontend and saved-menu fallback, not Vercel functions. Use Vercel development tooling with server-side environment variables to exercise real API requests. Never put secrets in frontend files.

## Toast configuration

Set `TOAST_API_BASE_URL`, `TOAST_CLIENT_ID`, `TOAST_CLIENT_SECRET`, and `TOAST_RESTAURANT_GUID` in the relevant Vercel deployment environment. The function authenticates with `TOAST_MACHINE_CLIENT`, reads `/menus/v2/menus`, then optionally `/config/v2/taxRates`. It exposes no credentials or bearer tokens. Missing tax access does not prevent menu browsing.

Menu responses are cached for 60 seconds per warm instance and up to 60 additional seconds in the CDN. No durable shared cache or webhook refresh is configured. The saved snapshot is a development fallback imported from the public Toast page; `python3 sync-menu.py` refreshes it explicitly, and its format may change.

## Cart limitations

Cart selections live only in this browser under `lotus-cuisine-cart-v1`. Restored lines are re-evaluated against the latest menu; missing options and changed prices are flagged. The browser's values will not be trusted for future payment/order submission. Snapshot-only items with missing modifier information cannot be configured. Complex pricing, substitutions and pre-modifiers require confirmation rather than an invented price.

Cart totals are estimates, not authoritative Toast quotes. Tax calculations may differ from Toast's order-level rules/rounding; discounts, dining-option overrides, tips and fees are not calculated. Cart selections do not transfer to hosted Toast checkout.

## Checks

- `node --test test/*.test.cjs` — adapter, cart rules, identity, persistence validation and tax rounding.
- With a local server running: `node test/cart-browser.cjs` — Playwright browser checks using a small synthetic live-menu response. Requires Playwright and system Chromium, or `CHROMIUM_PATH`.
- Optionally set `LOTUS_MENU_FIXTURE` to an authorized normalized menu JSON file to run browser checks with current Toast data.

## Deployment and next steps

GitHub: https://github.com/growthmeisterai/lotus-cuisine-order-online

Vercel: https://lotus-cuisine-order-online.vercel.app/

The main client website remains on Webflow. See [INTEGRATION.md](INTEGRATION.md) for Stripe / Toast order access and website connection requirements. Draft noindex headers remain enabled.
