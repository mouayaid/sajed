# SAJED frontend testing guide

## Install dependencies and browsers

Use Node.js 24 LTS with npm. From the repository root, run the following commands.

```sh
cd frontend
npm ci
npx playwright install
```

The lockfile already includes Playwright. The install command downloads its Chromium, Firefox, and WebKit builds. On a Linux runner, `npx playwright install --with-deps` also installs the OS browser libraries when the environment permits it. Repeat the browser installation after updating Playwright. [Playwright browser installation](https://playwright.dev/docs/browsers)

## Run tests

Run the following commands from `frontend/`.

| Command | What it runs |
| --- | --- |
| `npm run test:catalogue` | Node test suite for mock catalogue data, inventory, pricing, queries, pagination, and page URL normalization |
| `npm run test:shopping` | Variant resolution, stock limits, persisted cart validation, and cent-based totals |
| `npm run test:site-origin` | Accepted and rejected `SAJED_SITE_URL` values |
| `npm run test:site-origin:production` | Build and startup configuration rejection and production metadata checks after a successful `npm run build` |
| `npm run test:e2e` | Full browser regression suite |
| `npm run test:e2e:chromium` | Desktop Chromium project, including the responsive matrix |
| `npm run test:e2e -- e2e/header.spec.ts --project=firefox` | One spec in desktop Firefox |
| `npm run test:e2e -- -g "locks background scrolling" --project=mobile-safari` | A single named test in iPhone 12 WebKit emulation |
| `npm run test:e2e -- e2e/catalogue.spec.ts` | Catalogue route, pagination, navigation, and product cards across browser projects |
| `npm run test:e2e -- e2e/catalogue-filters.spec.ts` | Filter forms, URL state and history, sorting, pagination, route scoping, empty results, and mobile drawer actions |
| `npm run test:e2e -- e2e/catalogue-no-script.spec.ts` | Server-rendered results and native GET controls with JavaScript disabled in all five projects |
| `npm run test:e2e -- e2e/product-detail.spec.ts` | Product navigation, metadata, 404s, image gallery, responsive layout, and JavaScript-disabled product content |
| `npm run test:e2e -- e2e/shopping.spec.ts` | Variant selection, product-to-cart flow, persistence, stock limits, updates, and responsive cart controls |
| `npm run test:e2e -- e2e/search.spec.ts` | Desktop/mobile search, German matching, URL state, filters, sorting, bounds, and empty results |
| `npm run test:e2e -- e2e/categories.spec.ts` | Category cards, detail routes, navigation, query handling, and localized not-found coverage |
| `npm run test:e2e -- e2e/responsive.spec.ts --project=chromium -g "category"` | Category overview and detail at nine widths, plus category-card keyboard traversal |
| `npm run test:e2e -- e2e/responsive.spec.ts --project=chromium -g "forced colors"` | Native gallery selection and its persistent visual indicator after keyboard focus leaves |
| `npm run test:e2e -- e2e/responsive.spec.ts --project=chromium` | Homepage and catalogue viewport checks, the 1023–1024 px transition, and catalogue keyboard traversal |
| `npm run test:e2e -- --list` | Project and test inventory without launching browsers |
| `npm run lint` | ESLint |
| `npm run typecheck` | Next.js route type generation followed by TypeScript checking |
| `npm run build` | Production build, which needs build-time Google Fonts access for Geist |

Project names are `chromium`, `firefox`, `webkit`, `mobile-chrome` (Pixel 5), and `mobile-safari` (iPhone 12). Browser contexts use `de-DE` and `Europe/Berlin`. Desktop contexts resize to a tablet width for drawer and keyboard tests. Mobile projects keep their emulated device settings for mobile behavior and skip the two keyboard-only traversal tests. The responsive matrix varies CSS viewport width in desktop Chromium. [Playwright projects](https://playwright.dev/docs/test-projects)

WebKit link traversal can depend on the host's keyboard settings. Its skip-link test focuses the link directly before pressing Enter. Its drawer test checks that Tab keeps focus inside the dialog and that Escape restores focus. Chromium and Firefox also assert the exact traversal order. [Playwright WebKit keyboard discussion](https://github.com/microsoft/playwright/issues/5609)

## Catalogue route behavior

`/produkte` serves the first page. `?page=2` serves the next 12 published products, with the newest products first and slug order breaking date ties. The summary counts the full collection, including sold-out items. The route redirects explicit `page=1`, invalid or repeated values, and pages past the end to the clean first-page URL. Page values must be positive safe integers in plain decimal notation. Unrelated query keys and repeated values carry through redirects and page links subject to the validation rules below.

The server resolves listing results before sending the page body. This makes the results available without the inline script React uses to reveal streamed content. During a client navigation, the current page can remain visible while the server responds. The empty state renders when the service has zero published products. An unexpected exception reaches the route's German error boundary and retry control. Once a remote API is connected, exercise delayed responses, timeouts, server failures, and retry recovery through the UI as well as the successful empty response.

## Catalogue filters and sorting

Applied filters and sort order live in the URL. Category detail routes always enforce direct membership in their route category. The category overview stays a navigation page.

| Parameter | Accepted values and behavior |
| --- | --- |
| `category` | Repeat a visible category slug on `/produkte` to match any selected category. Unknown slugs and duplicates are removed. Category detail routes remove this parameter. |
| `minPrice`, `maxPrice` | Nonnegative euro amounts in plain decimal notation with up to two fractional digits. The form accepts a German comma or a decimal point and canonicalizes to a point with trailing zeros removed. Thousands separators, currency signs, unsafe amounts, and repeated values are discarded for the affected bound. Reversed ranges clear both bounds on a direct URL or a native form submission. With JavaScript enabled, the form keeps the draft, explains the error, and focuses an invalid field. |
| `inStock` | `true` applies the stock filter. Other or repeated values are omitted. |
| `sort` | `price-asc`, `price-desc`, `name-asc`, or `name-desc`. Missing, default, unsupported, or repeated values use newest first and omit the parameter. |
| `page` | Positive page number within the filtered results. The clean first-page URL omits the parameter. |

Unrelated query data is limited to 32 key-value pairs, including repeated values, with up to 128 UTF-16 code units per key and 512 per value. The encoded query budget is 4,096 bytes for passthrough pairs, including separators. The normalizer visits keys in the order supplied by Next.js and values in their original order within each key. It discards oversized or excess pairs whole and retains later pairs that still fit. Catalogue parameters have their own validation and do not use this budget. Interactive controls carry passthrough data separately from native form fields so ordinary query names such as `reset` and `action` cannot interfere with sorting or reset.

The catalogue proxy removes every occurrence of an exact, case-sensitive name owned by `Object.prototype`, plus `prototype`, using the original request URL. The rule covers names such as `constructor`, `__proto__`, `toString`, `valueOf`, and `hasOwnProperty`, including percent-encoded spellings. These names are reserved because Next.js builds an object when parsing page queries. They do not consume the passthrough budget and cannot be used for tracking on either listing route. The normalizer independently accepts only own data properties containing strings or arrays of strings. The proxy sends the canonical URL in an HTTP redirect before rendering, including for native GET submissions.

Next.js reserves `_rsc` for its router cache key. It uses neither a passthrough slot nor encoded bytes. The proxy removes it from document URLs, including repeated and percent-encoded spellings. On internal router and prefetch requests, the proxy preserves a single key for Next.js to validate when the catalogue URL needs a redirect.

Applying or removing a filter, resetting filters, or changing sorting returns to the first page. Reset preserves sort order and the category route. Pagination keeps the same filters and sorting, and a zero-result collection has no page links.

The server filters published products before sorting, counting, and paging. Category selections use OR, while the route constraint, selected categories, price, and stock groups combine with AND. One active variant must satisfy both inclusive price bounds. Stock is evaluated at product level using total active-variant stock. Any positive total qualifies, including low stock. The price-matching variant can differ from the in-stock variant. Price sorting uses the lowest active variant price in either direction, with unpriced products last. Names use German collation and slugs break sort ties.

At 1024 px the filter Sheet gives way to a sidebar. The mobile drawer uses the shared Sheet for focus containment, Escape and backdrop dismissal, scroll locking, and focus return. Sorting sits outside the Sheet. Product columns depend on the remaining results width, so the 1024 px listing uses three columns beside its sidebar. Sort and desktop Apply retain focus during updates. When an update removes the focused chip, including through Back or Forward, focus goes to the next chip, the previous chip if it was last, or the sort control if the list is empty. Resetting from zero results moves focus to sort when the focused reset link disappears. Focus stays where the user moved it if another control already owns it.

The committed URL determines applied filters. During client-side navigation, unsaved category, price, and stock edits survive page, sort, and tracking changes while the listing path and applied filters stay the same. Apply submits the current draft and returns to the first page. The form synchronizes when the applied filters change, including after chip removal or reset.

Browser Back and Forward may restore a category's own cached unsaved filter draft. Each category route keeps its draft separate. A full browser reload restores the applied filter values from the URL.

With JavaScript disabled, both listings show results, including filtered and zero-result URLs, and expose native GET forms for filter and sort, ordinary pagination links, and reset links. Browsers supporting the `scripting` media feature show the filter form inline at phone widths. The drawer, automatic sorting on selection, client-side validation messages, and in-page focus restoration require JavaScript. Without it, select a sort order and submit it using **Sortierung anwenden**. Category detail has no pagination links with the current fixtures because every category fits on one page.

The Node tests exercise normalization, cent precision, passthrough boundaries, direct category constraints, multi-category unions, combined filters, and filtering before pagination. Browser coverage includes keyboard focus, conflicting query names, excessive passthrough data, and history restoration. Sidebar scenarios run in the three desktop browser projects. The drawer scenario runs in all five projects, including the phone profiles at their native viewport widths. A future REST adapter should send selected category slugs, integer cent bounds, stock and sort options, and the requested page to the backend. The backend should return the filtered total and page together.

### Remaining manual pre-launch checks

- Verify result-count and price-error announcements with a screen reader.
- Verify keyboard focus after history navigation and check that focus indicators remain visible with text zoom and forced colors.
- Check filter Sheet scrolling, dismissal, and touch targets on physical iOS and Android devices.

## Category route behavior

`/kategorien` lists visible root categories in display order and shows direct product counts. `/kategorien/[slug]` resolves an exact, globally unique slug and builds its breadcrumb from the parent chain. The current model uses `isActive` as its visibility flag. An inactive or missing ancestor, an ambiguous slug or ID, or a cycle makes the category unavailable. Unknown or unavailable slugs invoke Next.js `notFound()` and show a German fallback with a link back to the overview. When the response has already started streaming, Next.js can serve that fallback with HTTP 200 and a `noindex` directive.

The desktop, mobile, and footer category links open the overview. They use `aria-current="page"` on the overview and `aria-current="location"` on category details. The homepage hero still links to `/#kategorien`. Category cards use document links so mobile WebKit receives a fresh metadata head.

Category product queries include products assigned directly to that category, including secondary assignments and published sold-out products. A parent category does not inherit products from its descendants. The service counts each matching product once, then sorts by newest first with a slug tie-breaker before slicing the results. Category pages reuse the 12-product page size, query normalization, and previous, next, and numbered links from `/produkte`.

The largest category in the current fixtures has eight products. Each category uses its own title and description across its page URLs. The category browser tests verify the one-page UI and invalid page redirects. Controlled Node fixtures verify two category pages, totals and boundaries, hierarchy visibility, repeated memberships, and zero results. An empty service result shows the empty state and unexpected service errors reach the category error boundary. When replacing the mock service with a REST adapter, keep slug resolution, visibility, direct membership counts, stable sorting, and pagination on the server.

## Product detail route behavior

`/produkte/[slug]` resolves an exact published slug through the catalogue service. Published sold-out products still have a detail page. For unknown, draft, and archived products, a narrowly matched Proxy check returns an HTTP 404 document before streaming starts. The document keeps the requested URL and includes German copy, a `noindex` directive, and a link to the product listing. It works without JavaScript. Client-side navigation uses the App Router not-found boundary.

Product names link from homepage, catalogue, and category cards. The breadcrumb links to Startseite, Produkte, and the first visible category assigned to the product, when one exists. Metadata uses the product name and available description. Canonical paths omit tracking parameters.

The page uses the catalogue’s German price and stock labels. Where supplied, it shows the product description and attributes. Before a variant is selected, it shows product-level availability and the existing starting price. A resolved variant supplies its exact price, stock status, and SKU. The gallery stacks above the product information below 1024 px and appears beside it at wider widths. It uses the shared light and dark theme tokens and reserves a square image area for every gallery state.

The mock photos illustrate two fixture products. `aufbewahrungskorb` has two images, `bambus-organizer` has one, and the remaining fixtures use the shared image placeholder. The gallery uses native radio controls for multiple images. A double border marks the chosen thumbnail in forced colors and remains visible after focus moves away. Browser coverage includes keyboard selection and focus, touch target dimensions, a 320–1440 px viewport range, and gallery and breadcrumb use with JavaScript disabled.

Before launch, check thumbnail announcements and selected state with a screen reader, check keyboard focus with text zoom and forced colors, and try the gallery on physical iOS and Android devices.

### Canonical deployment origin

`SAJED_SITE_URL` is optional for local development. An unset or empty value produces a root-relative product canonical such as `/produkte/bambus-organizer`. Production deployments should set the same public storefront origin for `next build` and `next start`. Category pages retain their existing title and description without a product canonical.

Use an absolute HTTP(S) origin such as `https://shop.example` or `http://localhost:4300`. An optional trailing slash is normalized. Values with a missing scheme or hostname, unsupported protocols, non-root paths, query strings, fragments, credentials, or malformed URLs are rejected. Next.js validates the value when loading configuration at build time and again at startup. Invalid values exit with a `SAJED_SITE_URL` configuration error before serving requests, even if the build used a valid origin.

Run `npm run test:site-origin` for the format checks. For the lifecycle checks, first run `npm run build` with a valid origin, then run `npm run test:site-origin:production`. The production check reuses that build to exercise valid, absent, and invalid startup settings. It also verifies that an invalid build fails before replacing the existing build output.

### Product detail JavaScript measurements

In the Task 14 production build, sample detail pages declared 225,541 gzip bytes of JavaScript in their HTML, including shared storefront scripts and the legacy polyfill. The homepage, category overview, product listing, and household category listing each declared 195 fewer gzip bytes than the Task 13 baseline. These figures sum each HTML-listed script once at gzip level 9 and exclude prefetch, images, and styles. The gallery has no client module, the detail pages omit the listing filter controls chunk, and the direct 404 document uses no JavaScript.

The Task 14.1 build declared 225,511 gzip bytes for the sample detail page. The shared stylesheet grew by 55 gzip bytes with the forced-colors rule. The gallery still has no client module.

## Product search

The desktop header and mobile navigation submit a native GET search form to `/produkte?q=...`. Search input is trimmed, whitespace-normalized, and bounded to 128 characters before canonical URL normalization. Matching stays in the server-only catalogue service and covers published product names, descriptions, visible category names, attributes, option labels, and active variant SKUs. German umlaut spellings are normalized (`ä`/`ae`, `ö`/`oe`, `ü`/`ue`, `ß`/`ss`).

Search state remains in the URL and composes with category, price, stock, sorting, pagination, and browser history. Empty results identify the search term and provide a link that removes only `q`. Search does not serialize the complete catalogue into shared client components.

Run `npm run test:e2e -- e2e/search.spec.ts` for desktop/mobile search, URL navigation, metadata and SKU matching, filter/sort composition, bounded input, and the German empty state.

## Variant selection and guest cart

Product detail pages select the variant automatically when there is exactly one active variant. Shoppers explicitly choose options for products with multiple active variants. Changing an option clears incompatible later selections. Unavailable combinations and inactive variants cannot be selected. A sold-out active variant can be inspected, with its add action unavailable. If the catalogue supplies a variant image, selecting that variant shows the corresponding image in the gallery.

`/warenkorb` shows variant attributes, unit prices, quantity controls, line subtotals, and the overall subtotal. The header, mobile drawer, and footer link to it. The header and drawer show the current quantity. Repeated additions combine by variant ID, different variants keep separate lines, and quantity changes respect current stock. A populated cart links to `/kasse`. Totals use integer cents and the existing German EUR formatter.

The guest cart stores versioned variant IDs and quantities alongside merge metadata. A product detail page registers its own purchasable merchandise, and the cart route resolves the published merchandise projection in its server boundary. On guest restore the cart drops invalid and unavailable items, caps stale quantities at stock, and saves the cleaned cart. Guest prices and product details come from the scoped catalogue projection. If storage is unavailable, the guest cart can be used in memory for that tab until reload. Interactive selection and the cart require JavaScript. Product information and the native gallery remain available without it. Neither cart reserves inventory.

For signed-in customers, `/api/cart` is the source of truth for cart lines and totals. After sign-in, a guest draft is assigned to the current account and merged using a stable ID. An unsuccessful or unacknowledged merge preserves the draft and exposes a German retry message. Confirmed merges clear the local draft. Signing out starts an empty guest cart and leaves the account's database cart available on the next sign-in. A pending draft is kept separately for the original customer. Web Locks coordinate browser tabs where supported. The PostgreSQL cart serializes mutations across tabs and devices. Changes on another device are shown on reload or when the tab becomes visible again. Product-page catalogue previews can be briefly cached. The API validates current prices and stock on each cart mutation.

Run `npm run test:shopping` from `frontend` for unit coverage. From the repository root, run `node backend/tests/auth.integration.mjs --cart --chromium` for the guest shopping spec and the live customer-cart flow, including a lost merge response, browser-context persistence, the header count, and account isolation after logout. See the [backend setup and test commands](../backend/README.md#persistent-shopping-cart).

Cart mutations use the Web Locks API when available, so overlapping same-origin tab updates serialize their latest storage read, stock check, and write. Browsers without Web Locks use a best-effort latest-read fallback; localStorage alone cannot guarantee atomic cross-tab updates, so concurrent writes can still be last-write-wins in those environments. Storage events continue to synchronize ordinary changes, and denied storage falls back to in-memory use for the current tab.

## Checkout foundation

The populated cart links to `/kasse`. Guests go to `/anmelden?weiter=%2Fkasse`, and sign-in allows only this checkout return path. The page waits for cart synchronization before it shows customer details or an order summary. Delivery and optional separate billing accept German addresses with five-digit postal codes. The API rechecks the cart and details when the customer chooses **Angaben prüfen**. Invalid stock or unavailable variants block validation and direct the customer back to the cart. The subtotal uses current EUR prices. Checkout keeps address edits in page memory across refreshes for the same customer. Validation success belongs to the submitted email, delivery address, active billing address, and checked cart. Equivalent refreshes preserve it. A relevant change clears the message, including a change to the default email when the shopper has left it unedited. Old validation responses stay obsolete even if the original values return.

After validation, **Bestellung vorbereiten** uses the accepted cart version. Retrying the same submission reuses its key. A cart or price conflict reloads the authoritative summary and requires validation again. A successful preparation opens `/bestellungen/[orderNumber]`, which shows the saved snapshots and **Zahlung ausstehend**. The cart remains intact. Items are not reserved. The order Chromium tests cover a lost response after commit, duplicate submission feedback, account switches, expiry, conflicts, and direct owner and non-owner navigation. [Order API and test commands](../backend/README.md#order-management-foundation)

The storefront provider owns one confirmed session for the cart, header, account page, and checkout. Cart refreshes wait for the `/api/auth/me` check before taking the shared cart lock, then verify the cart revision and confirmed owner again. Guest-cart draft ownership changes still use the lock and the captured draft ID. While the guest session is being rechecked after sign-in, checkout stays on its loading state. A confirmed account, role, or guest transition changes the session generation and drops the prior checkout draft. Pending login and logout operations use a separate version, so signing in again as the same customer can retire older operations while preserving the draft. Cross-tab notifications trigger a profile check. A rejected or superseded logout can clear customer information only if that check confirms the session changed. A current 401 from a protected checkout or cart request, including cart mutation recovery, confirms expiry. Wrong credentials on sign-in, HTTP 403, and transient failures leave the current session intact. An unresolved profile can be retried manually or by returning to the tab.

Run `npm run test:checkout` in `frontend` for address validation and the sign-in return path. With the isolated database running, build the API and the production frontend, then run the following from the repository root. The checkout spec covers the sign-in return, guest merge, addresses, billing, cart availability, and desktop and mobile layout. Deterministic browser interception covers delayed auth responses, cross-tab profile changes, account controls, expiry, transient failures, and stale validation after changing and restoring a snapshot. The full runner includes checkout, persistent-cart, and account fixtures. [Checkout API and integration commands](../backend/README.md#checkout-foundation)

```powershell
$env:E2E_SERVER = 'production'
node backend/tests/auth.integration.mjs --checkout --chromium
node backend/tests/auth.integration.mjs --orders --chromium
node backend/tests/auth.integration.mjs --chromium --all
```

### Open technical debt and manual checks

- The Task 14 origin lifecycle test’s unset case can inherit `SAJED_SITE_URL` from a Next.js dotenv file. Run that case in a clean environment until the harness isolates dotenv configuration.
- The origin lifecycle test’s fetch deadline can expire under concurrent browser-test load. Run the lifecycle suite separately to reduce contention.
- Task 20 P3: A replayed cross-tab notification during a successful checkout sign-in can leave the shopper on the sign-in page. The authenticated session is established and the shopper can reopen checkout through the cart.
- Verify screen-reader announcements for selection, add confirmation, and cart updates. Check gallery and cart focus with text zoom and OS forced colors.
- Verify the product gallery, cart controls, and filter Sheet on physical iOS and Android devices, including Sheet scrolling and dismissal and touch target sizes.

## Catalogue JavaScript measurements

The category overview owns its loading markup and has no dependency on the listing module. The homepage and overview do not directly require the filter controls. Next.js can still fetch the controls on those pages through visible desktop navigation links. The footer's product link waits for activation, so ordinary desktop navigation can still warm the product route while a footer entering view during a phone navigation does not start the same request.

The Task 13.2 production measurements use five cold Chromium 159.0.8154.6 contexts per route at 1440 × 900, with the same network-idle and font-ready window as the Task 12 audit. Each same-origin Next.js script path counts once. Each decoded response is recompressed separately at gzip level 9. Direct bytes match script URLs declared by the HTML and a diagnostic load that blocks only prefetch requests. The ordinary runs keep prefetch enabled. The measurements exclude HTML, inline scripts, RSC payloads, styles, and fonts. [Cold Chromium collection method](storefront-foundation-audit.md#performance)

| Route | HTTP | Direct gzip bytes | Additional prefetch gzip bytes | Total unique gzip bytes | Filter controls chunk |
| --- | ---: | ---: | ---: | ---: | --- |
| `/` | 200 | 185,652 | 0–10,792 | 185,652–196,444 | Prefetched in four of five runs |
| `/kategorien` | 200 | 186,206 | 10,238 | 196,444 | Prefetched |
| `/produkte` | 200 | 190,263 | 6,181 | 196,444 | Direct |
| `/kategorien/haushalt-wohnen` | 200 | 190,253 | 6,191 | 196,444 | Direct |
| `/produkte/keramik-tasse` | 404 | 135,498 | 0 | 135,498 | Absent |
| `/impressum` | 404 | 135,498 | 0 | 135,498 | Absent |

Task 13.2 bundled the filter controls in `0ji8zxuyoq7bi.js` (9,674 gzip bytes). The Task 13.3 build replaces that chunk with `18g0iz7crulz7.js` (9,682 gzip bytes), an increase of 8 bytes. No other JavaScript chunk changed. The homepage and category overview still omit the controls from their initial HTML. The table records Task 13.2 behavior, when both the sample product detail and legal URLs returned 404. Task 14 adds the [product detail route](#product-detail-route-behavior).

### Mobile Safari prefetch investigation

The independent Task 13.1 review recorded one Mobile Safari failure when Next.js reported a same-origin `/produkte` RSC prefetch error during category navigation. The category content and destinations passed their assertions. Task 13.2 reproduced that error in three of ten runs before the footer adjustment and in none of sixteen runs at `f50cc37`. All sixteen repeats passed after removing automatic prefetch from the footer's product link. This isolates a prefetch path associated with the failure. The trace did not establish whether WebKit cancelled the fetch during document navigation or why it used an access-control error. The category test still fails on browser errors.

A separate desktop WebKit trace recorded the same class of error for homepage and category prefetches during an immediate programmatic reload. The catalogue regression now reloads after its interaction flow to check that the committed URL and results survive a full reload. It still asserts that the browser reported no errors. All ten repeated runs of the two query regressions passed with that sequence. A reload during an in-flight prefetch remains a separate timing case.

## Start the correct server and avoid port conflicts

Playwright starts and stops its own SAJED server. The default URL is `http://127.0.0.1:3000`. Close a separate dev or production server you started before running the suite. An occupied port is a startup error. If another service needs to stay on 3000, set a temporary free `E2E_PORT` for that shell invocation. Both the server binding and the test URL follow it.

```powershell
$env:E2E_PORT = '4310'
npm run test:e2e:chromium
Remove-Item Env:E2E_PORT
```

In Bash, use `E2E_PORT=4310 npm run test:e2e:chromium`. To check the production build, run `npm run build` first, set `E2E_SERVER=production`, then run the desired tests. Playwright uses `next start` in this mode. Stop the test runner before rebuilding or starting another run on the same port. [Playwright web server configuration](https://playwright.dev/docs/test-webserver)

## Practice with Codegen and UI Mode

1. Start SAJED in one terminal with `npm run dev -- --hostname 127.0.0.1 --port 3000`. Use an explicitly chosen free port if 3000 is occupied.
2. In a second terminal, run `npx playwright codegen http://127.0.0.1:3000` using the same port. Add `--device="iPhone 12"` to practice the mobile flow.
3. Open the menu or follow a hero link, then record a visibility or text assertion in Playwright Inspector. Copy the actions into the relevant existing spec, scope the generated locators, and add assertions for the outcome.
4. Stop the manually started server before running a spec with Playwright. Run `npm run test:e2e:ui` to debug it one action at a time. Choose the project and test in the sidebar and inspect the DOM snapshot, calls, network, and console at the failing step.

[Playwright Codegen](https://playwright.dev/docs/codegen) · [Playwright UI Mode](https://playwright.dev/docs/test-ui-mode)

## Read reports and traces

Each regular run writes a list summary and updates the HTML report. Run `npm run test:e2e:report` to open it. Filter by project or result, then select the failing test. Open the retained trace from its attachments or run `npx playwright show-trace <path-to-trace.zip>` locally. Review the action timeline, locator, DOM snapshot, console, and network around the failed assertion. Failure screenshots and videos are available in the report when a page was captured. Generated artifacts under `playwright-report/` and `test-results/` are ignored by Git. A new run can replace them. [Playwright Trace Viewer](https://playwright.dev/docs/trace-viewer)

## Write a regression test

- Put browser specs under `e2e/` and use a focused English name that states observable behavior. Extend the closest spec before creating another file.
- Use fresh page state and navigate by a relative URL. Keep tests runnable individually and in any order.
- Start with `getByRole()` and the accessible name. Scope the locator to a landmark, dialog, region, or card when the same text appears elsewhere. Use a CSS locator for a structural or layout detail without an accessible role.
- Keep German UI expectations in `e2e/constants/storefront-text.ts`. Use independent expected values from the approved storefront and catalogue fixtures so a simultaneous application and expectation change is visible in review.
- Assert the outcome with Playwright's retrying assertions. For links, check the resulting URL and destination. For unavailable actions, check actual disabled or noninteractive semantics. Let failed assertions and unexpected errors surface.
- Add width-specific cases to the responsive spec. When a case needs keyboard input or touch emulation, make that requirement explicit and document any skipped context.

The catalogue tests in `tests/catalog.test.ts` use Node's built-in test runner and strict assertions. They run catalogue functions against fixtures without opening a browser. The small registration file resolves existing extensionless TypeScript imports and uses Next.js's server-side marker in the test process. Playwright instead starts Next.js and tests the public storefront from a browser. The catalogue suite covers fixture and service edge cases such as exact option matching and price bounds. The browser suite covers rendered labels, links, prices, and interaction. [Playwright locator guidance](https://playwright.dev/docs/locators)
