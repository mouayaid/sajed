# SAJED storefront

The [project README](../README.md) covers architecture, setup, available npm commands, and project status. The [frontend testing guide](../docs/frontend-testing-guide.md) explains browser installation, reports, and debugging.

Browse products at `/produkte`, root categories at `/kategorien`, and each category at `/kategorien/[slug]`. The two listing routes use the server-only mock catalogue and share URL-based filtering, sorting, and pagination. Results and basic GET controls work without JavaScript. See query validation, keyboard behavior, and fallback details in the [frontend testing guide](../docs/frontend-testing-guide.md#catalogue-filters-and-sorting).

Search is available from the desktop header and mobile drawer. It submits a bounded `q` parameter to `/produkte`; matching remains server-side and includes published product metadata and active variant SKUs while preserving filters, sorting, pagination, and browser history.

Product cards link to `/produkte/[slug]`. Detail pages display published mock catalogue data and let shoppers choose active variants, see the selected price and stock, and add items to `/warenkorb`. The shared guest cart stores only variant IDs and quantities in browser storage; product pages register their own merchandise and the cart route resolves its scoped published merchandise projection. Checkout is unavailable. The gallery supports multiple images and a missing-image fallback, and its sample photos are illustrative. See the [shopping and product detail testing guide](../docs/frontend-testing-guide.md#variant-selection-and-guest-cart).

Set `SAJED_SITE_URL` to the deployed storefront’s HTTP(S) origin for both `npm run build` and `npm run start`. Both commands reject invalid values. The setting is optional locally, where unset and empty values produce root-relative product canonicals. See the [deployment origin rules and regression commands](../docs/frontend-testing-guide.md#canonical-deployment-origin).

From this directory, run `npm ci` and `npm run dev` with Node.js 24 LTS and npm. The main storefront page is at [`src/app/(storefront)/page.tsx`](<src/app/(storefront)/page.tsx>), and the shared Sand & Olive styles are in [`src/app/globals.css`](src/app/globals.css).
