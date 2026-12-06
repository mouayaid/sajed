# SAJED storefront

The [project README](../README.md) covers architecture, setup, available npm commands, and project status. The [frontend testing guide](../docs/frontend-testing-guide.md) explains browser installation, reports, and debugging.

Browse products at `/produkte`, root categories at `/kategorien`, and each category at `/kategorien/[slug]`. The two listing routes use the server-only mock catalogue and share URL-based filtering, sorting, and pagination. Results and basic GET controls work without JavaScript. See query validation, keyboard behavior, and fallback details in the [frontend testing guide](../docs/frontend-testing-guide.md#catalogue-filters-and-sorting).

From this directory, run `npm ci` and `npm run dev` with Node.js 24 LTS and npm. The main storefront page is at [`src/app/(storefront)/page.tsx`](<src/app/(storefront)/page.tsx>), and the shared Sand & Olive styles are in [`src/app/globals.css`](src/app/globals.css).
