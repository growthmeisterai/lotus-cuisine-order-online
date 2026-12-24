# Toast menu and cart integration

## Current deployment

Lotus After Dark is the selected design. The page renders `menu.json`, a timestamped import of the restaurant's public Toast ordering page. A server-side `/api/menu` adapter is now deployed and the frontend calls it first. The first connection authenticated successfully, then Toast returned 403 Forbidden for `/menus/v2/menus`. Live menu access remains unresolved; on errors the page explicitly labels and shows the saved snapshot. No cart, payment or order submission is enabled. Import scripts remain development tools.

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

Then change `config.menuUrl` in `app.js` from `menu.json` to `/api/menu`. Update the source label to distinguish authenticated sync, stale data and snapshots honestly. The API adapter and frontend switch are implemented. Its first authentication succeeded, but the menu request was denied with 403. Confirm the credential's menu read scopes, endpoint entitlement and restaurant authorization before claiming live sync is active. The draft filters explicit visibility to TOAST_ONLINE_ORDERING, renders fixed BASE_PRICE values only, and leaves stock availability unverified. Modifier references are preserved, but full modifier selection data still needs implementation for the cart.

## 2. Add a cart before enabling checkout

Extend the existing item dialog with modifier groups, quantity and an Add to cart action. Required options and nested selection constraints must be satisfied. Do not invent modifiers or assume the public page snapshot includes them.

Use a line identity based on item GUID + sorted modifier selections + relevant size/price variant + notes. Different configurations of one item must stay separate. Provide remove/edit/quantity actions, an accessible cart drawer and a mobile cart summary. Restore non-sensitive cart selections from localStorage; do not persist payment data or bearer tokens there.

Show a provisional subtotal only until server-side validation can resolve authoritative prices, taxes, fees, tips, dining options and availability. Store prices as integer cents for display calculations and respect the source's rounding rules. Revalidate restored carts against the newest menu, with clear prompts when options or prices change.

A client-side cart can be built with read-only access. It cannot submit an order or transfer selections automatically into the restaurant's hosted Toast checkout. Keep checkout unavailable until the supported end-to-end ordering path is ready.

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
