# Toast menu and cart integration

## Current deployment

Lotus After Dark is live on Vercel with authenticated menu reads. Enabling the Toast menu scope resolved the original 403 after a fresh authentication token. Tiffin and Catering are hidden on the website.

The cart supports Toast modifier choices (including required and nested groups), quantities, edits, removal, clearing and browser-local persistence. It uses integer cents for estimates. The adapter now exposes menu tax references, tax-inclusion flags and public modifier fields; tax rates are retrieved separately through `/config/v2/taxRates` when permitted. The currently retrieved standard tax components total 9.25%, and items are marked TAX_NOT_INCLUDED. This is not a hardcoded site-wide rate.

Estimated subtotal, tax and total are available for supported simple percentage/base-price cases. Complex pricing or missing rates are labelled for confirmation. No cart can charge a card or create an order: checkout is disabled, stock/time availability is unverified, and final quoting still needs implementation.

## 1. Connect the authorized Toast menu API

In the Vercel project's Settings → Environment Variables, configure server-only variables for Preview and, when ready, Production:

| Variable | Purpose |
| --- | --- |
| `TOAST_CLIENT_ID` | Client ID for the restaurant's API credentials |
| `TOAST_CLIENT_SECRET` | Client secret; sensitive value |
| `TOAST_RESTAURANT_GUID` | Restaurant GUID authorized for these credentials |
| `TOAST_API_BASE_URL` | Exact API hostname provided for this access tier and environment |

Never prefix secrets with `NEXT_PUBLIC_` or embed them in Webflow custom code, browser JavaScript, GitHub or menu JSON. Use the actual hostname and endpoint allowed by Standard API Access; do not assume partner/sandbox URLs apply. Redeploy after adding environment variables.

Implement a Vercel server function at `/api/menu`. It should:

1. Authenticate to the documented Toast authentication endpoint using the supplied client credentials. Retain the bearer token server-side until shortly before its expiry; never return it to the browser. Account for serverless cold starts.
2. Fetch the authorized menu endpoint (for example the Menus API where enabled), supplying the restaurant GUID in the documented header. Verify your credentials' scopes before selecting the menu version. A read-only account may expose fewer endpoints than a partner account.
3. Normalize published menus, groups, items, identifiers, descriptions, photos and price rules. Preserve menu/group/item GUIDs, modifier groups, modifier option identifiers, required selection counts, min/max limits, defaults and nested modifiers for the cart milestone. The current snapshot is not sufficient for a fully configurable cart.
4. Restrict results to the intended online ordering menus using the source's supported visibility configuration. Check tax behavior, time-based menus, ordering hours, stock and pricing rules separately; the presence of an item does not establish that it can be ordered now.
5. Cache menu reads with a short documented freshness window to respect Toast rate limits. Use an appropriate shared cache/storage if last-known data must survive cold starts. Refresh via an authorized webhook only if that event and subscription are available; otherwise poll within allowed limits.
6. Return only normalized public menu data plus `mode`, `fetchedAt` and freshness/status fields. Log safe diagnostics without credentials, bearer tokens or customer data. Handle timeouts, 401/403, 429 with Retry-After, malformed data and outages. A stale snapshot can remain browseable with a visible status; it must not silently authorize checkout.

Then change `config.menuUrl` in `app.js` from `menu.json` to `/api/menu`. Update the source label to distinguish authenticated sync, stale data and snapshots honestly. The API adapter, frontend switch and basic modifier-selection cart are implemented. Authenticated reads now work. The draft filters explicit visibility to TOAST_ONLINE_ORDERING and leaves stock/time availability unverified. Supported base prices and simple modifier prices are estimated client-side; complex pricing requires a future authoritative quote.

## 2. Cart status and checkout prerequisites

Implemented: add/edit/remove/clear, quantities, required and nested modifier choices, separate lines for different customizations/notes, localStorage restoration, changed-price warnings, and estimated tax from applicable tax-rate references. A local cart change is not an order cancellation; no order has yet been placed.

Before enabling payment, replace browser estimates with server-side validation/quoting of current items, selections, taxes, fees, tips and fulfillment. Revalidate restored carts and obtain explicit acceptance of the final quote. Account for price variants, substitution policies, pre-modifiers, default modifiers, discounts and availability. Client-side prices and localStorage must never be treated as authoritative.

The cart cannot automatically transfer to hosted Toast checkout. No payment or order submission is enabled.

## 3. Payment, Toast order submission and kitchen preparation

Before enabling payment, obtain confirmation from Toast of the available order-writing integration and supported payment flow. Read-only credentials cannot submit orders, and permission to create an order is separate from permission to take payment. Do not assume a third-party card processor's transaction can be attached to a Toast order as a supported tender.

After access is approved, implement server-side cart validation/quoting, payment handling and order creation in the sequence required by the approved integration. Use idempotency and durable state to prevent duplicate payments/orders. Plan for payment success with order failure, order success with payment failure, retries, cancellation and refunds. Never collect raw card details through this application.

Verify the restaurant's dining option, revenue center, fulfillment timing, scheduling rules, prep station mapping and KDS/printer behavior with Toast and the restaurant. An accepted API response is not proof that the kitchen received the ticket. Complete an authorized end-to-end test and show customers success only after the required order/payment state is confirmed.

## 4. Integrate with the current Webflow website

The simplest first integration is a branded ordering subdomain such as `order.lotusrestaurant.com`, linked from Webflow's Order Now buttons. Add the subdomain to this Vercel project and apply only the exact DNS records Vercel supplies when the owner authorizes that domain change. The main website can remain on Webflow.

If the page must live at `www.lotusrestaurant.com/order-online`, determine the site's supported hosting/routing setup first. A normal DNS record cannot route one URL path to Vercel. Use an approved reverse proxy or rebuild the menu UI in Webflow and call the Vercel API with explicit CORS allowed origins. Do not expose secrets in either implementation.

## Release gates

- Authorized menu scope and menu visibility confirmed; data and modifier prices reconciled with Toast.
- Desktop/mobile accessibility, search, stock states and stale-data handling verified.
- Cart option validation, edited lines, restored carts and changed prices verified.
- Checkout remains disabled until order-writing/payment access and kitchen ticket routing are verified.
- Remove noindex metadata/headers only when the production site is ready to be indexed.
