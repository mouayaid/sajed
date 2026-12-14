# SAJED storefront

The [project README](../README.md) covers architecture, setup, available npm commands, and project status. The [frontend testing guide](../docs/frontend-testing-guide.md) explains browser installation, reports, and debugging.

Browse products at `/produkte`, root categories at `/kategorien`, and each category at `/kategorien/[slug]`. The two listing routes use the server-only mock catalogue and share URL-based filtering, sorting, and pagination. Results and basic GET controls work without JavaScript. See query validation, keyboard behavior, and fallback details in the [frontend testing guide](../docs/frontend-testing-guide.md#catalogue-filters-and-sorting).

Search is available from the desktop header and mobile drawer. It submits a bounded `q` parameter to `/produkte`; matching remains server-side and includes published product metadata and active variant SKUs while preserving filters, sorting, pagination, and browser history.

Product cards link to `/produkte/[slug]`. Detail pages display published catalogue data and let shoppers choose active variants, see the selected price and stock, and add items to `/warenkorb`. The guest cart stores variant IDs and quantities locally. Customer carts use PostgreSQL through the same-origin proxy, including current prices, stock, and unavailable-item messages. On sign-in, the browser confirms a retry-safe merge before removing the local guest contents. On logout, it clears the visible account cart and opens an empty guest cart. A pending guest merge stays scoped to the original customer for retry. See the [shopping and cart testing guide](../docs/frontend-testing-guide.md#variant-selection-and-guest-cart).

`/kasse` sends guests to sign in and waits for cart synchronization before loading checkout. Customers can check contact, German delivery and optional billing details against the live cart. Address fields stay in memory for the current page and session. After validation, **Bestellung vorbereiten** opens the customer-only summary at `/bestellungen/[orderNumber]`. The summary uses saved EUR unit prices and a merchandise subtotal. Payment, shipping, and tax calculation are deferred. Run `npm run test:checkout` for address and order-retry unit tests. See the [checkout testing guide](../docs/frontend-testing-guide.md#checkout-foundation).

Set `SAJED_SITE_URL` to the deployed storefront’s HTTP(S) origin for both `npm run build` and `npm run start`. Both commands reject invalid values. The setting is optional locally, where unset and empty values produce root-relative product canonicals. See the [deployment origin rules and regression commands](../docs/frontend-testing-guide.md#canonical-deployment-origin).

From this directory, run `npm ci` and `npm run dev` with Node.js 24 LTS and npm. The main storefront page is at [`src/app/(storefront)/page.tsx`](<src/app/(storefront)/page.tsx>), and the shared Sand & Olive styles are in [`src/app/globals.css`](src/app/globals.css).
