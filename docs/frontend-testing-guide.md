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
| `npm run test:e2e` | Full browser regression suite |
| `npm run test:e2e:chromium` | Desktop Chromium project, including the responsive matrix |
| `npm run test:e2e -- e2e/header.spec.ts --project=firefox` | One spec in desktop Firefox |
| `npm run test:e2e -- -g "locks background scrolling" --project=mobile-safari` | A single named test in iPhone 12 WebKit emulation |
| `npm run test:e2e -- e2e/catalogue.spec.ts` | Catalogue route, pagination, navigation, and product cards across browser projects |
| `npm run test:e2e -- e2e/categories.spec.ts` | Category cards, detail routes, navigation, query handling, and localized not-found coverage |
| `npm run test:e2e -- e2e/responsive.spec.ts --project=chromium -g "category"` | Category overview and detail at nine widths, plus category-card keyboard traversal |
| `npm run test:e2e -- e2e/responsive.spec.ts --project=chromium` | Homepage and catalogue viewport checks, the 1023–1024 px transition, and catalogue keyboard traversal |
| `npm run test:e2e -- --list` | Project and test inventory without launching browsers |
| `npm run lint` | ESLint |
| `npm run typecheck` | Next.js route type generation followed by TypeScript checking |
| `npm run build` | Production build, which needs build-time Google Fonts access for Geist |

Project names are `chromium`, `firefox`, `webkit`, `mobile-chrome` (Pixel 5), and `mobile-safari` (iPhone 12). Browser contexts use `de-DE` and `Europe/Berlin`. Desktop contexts resize to a tablet width for drawer and keyboard tests. Mobile projects keep their emulated device settings for mobile behavior and skip the two keyboard-only traversal tests. The responsive matrix varies CSS viewport width in desktop Chromium. [Playwright projects](https://playwright.dev/docs/test-projects)

WebKit link traversal can depend on the host's keyboard settings. Its skip-link test focuses the link directly before pressing Enter. Its drawer test checks that Tab keeps focus inside the dialog and that Escape restores focus. Chromium and Firefox also assert the exact traversal order. [Playwright WebKit keyboard discussion](https://github.com/microsoft/playwright/issues/5609)

## Catalogue route behavior

`/produkte` serves the first page. `?page=2` serves the next 12 published products, with the newest products first and slug order breaking date ties. The summary counts the full collection, including sold-out items. The route redirects explicit `page=1`, invalid or repeated values, and pages past the end to the clean first-page URL. Page values must be positive safe integers in plain decimal notation. Other query keys and repeated values are carried through redirects and page links for future catalogue controls.

With the current in-memory service, the loading message covers request-time streaming and should be brief. The empty state renders when the service has zero published products. An unexpected exception reaches the route's German error boundary and retry control. Once a remote API is connected, exercise delayed responses, timeouts, server failures, and retry recovery through the UI as well as the successful empty response.

## Category route behavior

`/kategorien` lists visible root categories in display order and shows direct product counts. `/kategorien/[slug]` resolves an exact, globally unique slug and builds its breadcrumb from the parent chain. The current model uses `isActive` as its visibility flag. An inactive or missing ancestor, an ambiguous slug or ID, or a cycle makes the category unavailable. Unknown or unavailable slugs invoke Next.js `notFound()` and show a German fallback with a link back to the overview. When the response has already started streaming, Next.js can serve that fallback with HTTP 200 and a `noindex` directive.

The desktop, mobile, and footer category links open the overview. They use `aria-current="page"` on the overview and `aria-current="location"` on category details. The homepage hero still links to `/#kategorien`. Category cards use document links so mobile WebKit receives a fresh metadata head.

Category product queries include products assigned directly to that category, including secondary assignments and published sold-out products. A parent category does not inherit products from its descendants. The service counts each matching product once, then sorts by newest first with a slug tie-breaker before slicing the results. Category pages reuse the 12-product page size, query normalization, and previous, next, and numbered links from `/produkte`.

The largest category in the current fixtures has eight products. Each category uses its own title and description across its page URLs. Keeping category metadata independent of the page query lets Next.js include it in the prerendered shell. The category browser tests verify the one-page UI and invalid page redirects. Controlled Node fixtures verify two category pages, totals and boundaries, hierarchy visibility, repeated memberships, and zero results. An empty service result shows the empty state and unexpected service errors reach the category error boundary. When replacing the mock service with a REST adapter, keep slug resolution, visibility, direct membership counts, stable sorting, and pagination on the server.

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
