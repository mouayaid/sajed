# SAJED storefront foundation audit

Audit date 3 December 2026 · Task 10

## Executive summary

The audit covered the existing German homepage and its storefront shell, catalogue fixtures and service, Playwright configuration, accessibility, responsive layout, production delivery, metadata, and installed dependencies. The storefront gained a keyboard skip link and an explicit modal announcement for the mobile drawer. Playwright now starts a dedicated SAJED server and rejects occupied ports. The mock catalogue tests have a repeatable npm entry point. Existing German navigation and the Sand & Olive design were preserved.

### Starting repository state

- Branch `main`, with HEAD at `bfdc4e2` (responsive storefront footer). The preceding commits implemented homepage composition (`7a32086`), product/category components (`df94a20`), the catalogue (`548d951`), the hero (`1fd32ec`), and the mobile drawer (`c44d047`).
- The worktree already contained modifications to `frontend/.gitignore`, `package.json`, and `package-lock.json`, plus untracked `frontend/playwright.config.ts` and `frontend/e2e/`. The E2E directory held six homepage tests, six header tests, and shared German expectations. The lockfile already contained Playwright and the existing ignore rules covered generated output.
- `frontend/tests/catalog.test.ts` contained nine tests based on `node:test` and `node:assert/strict`. An npm runner was absent. Backend, infrastructure, and documentation directories had no material tracked for this audit.

## Architecture assessment

The root App Router layout owns the document language, metadata, and Geist font setup. The `(storefront)` route group supplies the header, main landmark, and footer for `/`. The homepage is a Server Component. It loads the mock collections concurrently through `CatalogService`, selects root categories, and deduplicates featured products by ID against the new arrivals. The production build prerenders the homepage. The footer caches its Berlin-time copyright year.

Typed catalogue queries keep filtering, price validation, sorting, and pagination at the service boundary. Product variants use integer cents, option selections, and active stock, with formatting kept in the presentation utilities. The service already uses Next.js's `server-only` marker. Browser script inspection found none of the sampled raw fixture IDs. Rendered product names and prices are public storefront content. The future API adapter can use the existing domain shapes and query contract.

Search and the Base UI drawer use client behavior for the existing unavailable submit and modal interaction. Header, footer, card, and homepage composition stay in their existing component layers. The root tooltip provider and toaster had no storefront callers. Removing their root mounts eliminated unused client work. The UI primitives remain available for future features.

Route availability is centralized in the typed navigation configuration. The homepage, its anchor destinations, and its home links have usable URLs. Planned catalogue, account, service, and legal entries use disabled controls or text. Current fixtures render placeholders, which reserve a square image area. When image data is available, the card components use Next Image and the model's alternative text.

## Findings

No Critical findings were identified within the reviewed scope.

| Severity | Finding | Status |
| --- | --- | --- |
| High | The original local Playwright policy could reuse a different application. Port 3000 in this workspace was serving another project. | Corrected. The web server and browser URL share one explicit loopback host and port. The run rejected the occupied default and used a temporary port for SAJED. |
| Medium | The keyboard had no first-stop bypass link. | Corrected with a German link that becomes visible on focus and moves focus to the main landmark. |
| Medium | The mobile drawer trapped focus and locked scrolling but its dialog lacked the modal attribute. | Corrected on the existing modal drawer. |
| Medium | Coverage was incomplete for drawer behavior, footer links, card output, responsive breakpoints, and browser runtime errors. | Added focused specs and extended the original homepage and header specs. |
| Low | The existing catalogue tests had no repeatable npm entry point for extensionless TypeScript imports and Next.js's server-only marker. | Added a Node 24 test-only resolver and npm script. Existing tests and service behavior were preserved. |
| Low | Unused root tooltip and toast providers participated in the client component tree. | Removed the unused provider mounts. |
| Low | The current Geist setup fetches assets at build time. The restricted shell failed to reach Google Fonts. | Build passed with network access. Offline builds still require an approved font sourcing approach if they become a requirement. |
| Low | Some scaffold UI files and static SVGs have no storefront callers. | Left available. No broad cleanup or dependency changes were required for Task 10. |

## Playwright architecture and coverage

The five projects are desktop Chromium, Firefox, and WebKit, plus Pixel 5 Chromium and iPhone 12 WebKit emulation. They share `de-DE`, `Europe/Berlin`, list and HTML reporters, and failure screenshots, video, and traces. The configuration uses two local workers and one CI worker, and allows CI retries. Each test starts from isolated browser state. German expectations are centralized independently of application configuration. Responsive cases run only in desktop Chromium. Keyboard-only drawer and skip-link cases run in three desktop engines.

The Windows WebKit context skipped links during ordinary Tab traversal, including when tried with the alternate shortcut. The test focuses the skip link directly in WebKit and verifies Enter activation, visible focus, and the main focus destination. The drawer test verifies real Tab containment and Escape restoration there. Chromium and Firefox verify the precise link traversal order. [Playwright WebKit keyboard discussion](https://github.com/microsoft/playwright/issues/5609)

| Spec | Definitions | Coverage |
| --- | ---: | --- |
| `homepage.spec.ts` | 8 | HTTP status, title and description, language, main landmark, hero, sections, anchor destinations, skip link |
| `header.spec.ts` | 8 | Header, announcement, wordmark, accessible search and status, text entry and clearing, no unintended submit, disabled actions, desktop navigation |
| `mobile-menu.spec.ts` | 5 | Accessible modal content, close button, Escape, focus trap and restoration, homepage link, backdrop, scroll lock |
| `footer.spec.ts` | 4 | Landmark, brand, groups, home and anchor links, legal and planned destinations, country, language and currency |
| `catalogue-cards.spec.ts` | 3 | Six categories, both product collections, deduplication, German EUR amounts, stock labels, placeholders, disabled shopping actions |
| `browser-health.spec.ts` | 1 | Clean page, successful response, drawer hydration, uncaught errors, console errors, hydration warnings |
| `responsive.spec.ts` | 12 | Eleven requested sizes plus an open drawer during the 1023–1024 px transition |
| **Total** | **41** | **157 scheduled project cases, including four intentional keyboard skips** |

### Final production regression results

| Project | Scheduled | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: | ---: |
| Chromium 159.0.8154.6 desktop | 41 | 41 | 0 | 0 |
| Firefox 159.0 desktop | 29 | 29 | 0 | 0 |
| WebKit 27.2 desktop | 29 | 29 | 0 | 0 |
| Mobile Chrome, Pixel 5 emulation | 29 | 27 | 0 | 2 |
| Mobile Safari, iPhone 12 emulation | 29 | 27 | 0 | 2 |
| **Total** | **157** | **153** | **0** | **4** |

The four skips are the two keyboard-only cases in each emulated mobile project. The separate Chromium responsive run passed 12 of 12. The separate development run passed eight of ten scheduled health and keyboard cases, with two intentional mobile keyboard skips. The browser health case passed in every development and production project. The final full production HTML report is under the ignored `frontend/playwright-report/` directory.

## Responsive validation

Chromium checks the following requested CSS viewport sizes. The matrix asserts document overflow and clipped text, the header and hero layout, 44 px targets for the tested header and hero controls, grid columns, footer arrangement, drawer size and reduced motion, and the 1440 px container cap.

| CSS viewports | Navigation | Category grid | Each product grid |
| --- | --- | ---: | ---: |
| 320 × 568 | Drawer | 2 | 1 |
| 360 × 800, 375 × 667, 390 × 844, 414 × 896 | Drawer | 2 | 2 |
| 768 × 1024, 820 × 1180 | Drawer | 3 | 2 |
| 1024 × 768 | Desktop | 3 | 4 |
| 1280 × 800, 1440 × 900, 1920 × 1080 | Desktop | 6 | 4 |

The 1023–1024 px transition test opens the drawer below the breakpoint, crosses it and verifies desktop navigation, then crosses back and verifies the drawer stays closed. Full-page production screenshots at 320 and 1024 px and a 320 px drawer screenshot were inspected for wrapping, layout, and visual continuity. Screenshots were generated under the ignored `frontend/.next/` directory.

## Accessibility

The review scoped relevant WCAG 2.2 A and AA criteria for landmarks and structure, keyboard use, focus, labels, contrast, target size, reflow, and text alternatives. The German page has one main landmark and one hero `h1`, followed by named section and footer headings and card `h3` headings. Search has a label and an associated unavailable message. Keyboard coverage confirms an outlined skip link and a focusable main target. The drawer has an accessible name and description, modal semantics, close operation, and keyboard containment. Controls use disabled button semantics where appropriate, and decorative imagery and stock icons are hidden from assistive technology. Current inventory states are displayed in text. [WCAG 2.2](https://www.w3.org/TR/WCAG22/)

Representative token contrast ratios calculated from sRGB values were 10.61:1 for foreground on background, 7.75:1 for primary on surface, 4.52:1 for muted text on background, 5.08:1 for muted text on surface, and 4.15:1 for the input border on surface. The 75%-opacity footer text over primary measured 5.18:1. These sample calculations leave interaction states, gradients, and browser or system overrides for further verification.

Manual checks still needed include screen reader announcements and browse-mode focus containment, keyboard and hover states across the full page, forced colors, 200% text resizing, text-spacing overrides, and target usability and scrolling on physical devices. Future real images need content-specific alternative-text review. The audit does not establish WCAG conformance.

## Performance

On the rebuilt homepage, a fresh headless Chromium 159.0.8154.6 context at 1440 × 900 loaded nine unique same-origin Next.js JavaScript responses. Their decoded bodies totaled **593,672 bytes** and their individual level-9 gzip sizes totaled **184,380 bytes**. The browser loaded both Latin Geist WOFF2 resources from the local app with HTTP 200. The production probe observed no layout-shift entries before network idle and font readiness (initial-load CLS 0 in that sample). It recorded no console warnings, console errors, or uncaught page errors during that load.

The earlier figure of approximately 257,007 gzip bytes had no recorded collection procedure in this repository. The numbers cannot establish a before-and-after saving. The new method measures external script response bodies from a cold production homepage load, counts each path once, and recompresses the decoded bodies separately. It excludes HTML, inline scripts, RSC payloads, CSS, fonts, and further interactions. It represents compressed bytes by this calculation, while actual transfer bytes depend on server compression, caching, and deployment. The layout-shift observation is a single local load.

To repeat the JavaScript measurement, build with `npm run build`, start `npm run start -- --hostname 127.0.0.1 --port 4311` from `frontend/`, and run the following Node snippet from the same directory in a second terminal. Match the URL to the chosen free port.

```js
const { gzipSync } = require('node:zlib');
const { chromium } = require('playwright');

(async () => {
  const origin = 'http://127.0.0.1:4311';
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      locale: 'de-DE',
      timezoneId: 'Europe/Berlin',
    });
    const chunks = new Map();
    page.on('response', (response) => {
      const { origin: responseOrigin, pathname } = new URL(response.url());
      if (responseOrigin === origin && pathname.startsWith('/_next/') && pathname.endsWith('.js')) {
        chunks.set(pathname, response.body());
      }
    });
    await page.goto(origin, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const scripts = await Promise.all(chunks.values());
    console.log({
      count: scripts.length,
      decodedBytes: scripts.reduce((sum, body) => sum + body.length, 0),
      gzipBytes: scripts.reduce((sum, body) => sum + gzipSync(body, { level: 9 }).length, 0),
    });
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
```

## SEO and metadata

The production homepage responded with HTTP 200, title `SAJED | Dein Online-Shop`, the configured German description, and `lang="de"`. Named landmarks and heading levels match the page structure. Planned entries avoid broken navigation. A direct request to the planned `/impressum` route returned 404 outside the normal navigation flow.

The homepage emitted no canonical URL or robots meta tag, and `/robots.txt` returned 404 locally. The page is publicly crawlable by default if deployed to a public host. Production indexing decisions, canonical URLs, legal pages, and structured product claims require real deployment and business information.

## Dependency and security review

The installed tree includes Next.js 16.4.6, React and React DOM 19.3.0, Base UI 1.9.0, Playwright 1.65.1, and Tailwind CSS 4.3.3. `npm ls` showed shared installed React versions and matched Playwright package versions. It flagged `@emnapi/runtime` and `@img/sharp-wasm32` as extraneous in the local installation. These optional/native tooling entries should be rechecked after `npm ci` if they persist.

The read-only npm audit contacted the configured advisory endpoint over HTTPS and received HTTP 200. It reported zero vulnerabilities at every severity. There were no affected packages, suggested remediations, or assessed breaking changes from remediations. The registry result reflects the lockfile advisory check at the time of the run. The restricted shell's offline audit output was excluded from this assessment.

## Validation commands and limitations

The following commands were run from `frontend/` unless noted. The local browser launches required permission to create browser subprocesses. Temporary ports were used for parallel diagnostics and for the final suite because the default was occupied.

| Command | Result or purpose |
| --- | --- |
| `npm run lint` | Passed. |
| `npm run typecheck` | Passed, including route type generation. |
| `npm run test:catalogue` | Passed all nine existing Node catalogue tests. |
| `npm run test:e2e -- --list` | Inventoried 157 scheduled cases. |
| `npm run test:e2e` with the default port | Rejected the unrelated service on 3000 before scheduling browser work. |
| `npm run test:e2e` with `E2E_PORT=4310` and `E2E_SERVER=production` | Full regression matrix with the responsive spec. |
| `npm run test:e2e -- e2e/responsive.spec.ts --project=chromium` with production mode and one worker | All 12 responsive cases passed in the standalone run. |
| `npm run test:e2e -- e2e/browser-health.spec.ts e2e/mobile-menu.spec.ts -g "hydrates the storefront\|keeps keyboard focus"` with a temporary port | Development smoke check. Eight passed and two intentional mobile skips. |
| `npm run test:e2e -- e2e/catalogue-cards.spec.ts --project=firefox -g "no duplicate products" --repeat-each=3` with production mode | Three passed. Firefox's page crashed during a bulk-text assertion in earlier runs. Scoped locator assertions replaced that call and preserved the collection and deduplication checks. |
| `npm run build` | Passed after allowing access to the existing Geist font source. Next.js prerendered the homepage and the fallback page. |
| `npm ls --depth=0`, `npm ls react react-dom playwright playwright-core @base-ui/react --all` | Reviewed installed packages and deduplication. |
| `npm audit --json --offline=false --fetch-retries=0`, `npm audit --offline=false --fetch-retries=0 --loglevel=http` | Queried the live advisory endpoint and verified zero findings. |
| `git diff --check` and `git diff --no-index --check -- /dev/null <new-file>` from the repository root | Checked tracked edits and each untracked deliverable. |

Testing ran on Windows with Node 24.13.1 and npm 11.8.0. Browser emulation and viewport resizing leave physical touch behavior, deployed networking, and indexing outside this run. Screen reader and other manual accessibility checks remain open. Planned commerce and legal destinations are intentionally unavailable.

## Recommendations

- Keep the existing browser and catalogue commands as regression gates when adding the next storefront feature. Extend the focused specs alongside behavior and update independent expected values when approved fixture content changes.
- Run the remaining manual accessibility checks on production-like builds and physical devices before release. Review actual product imagery and its alternatives once supplied.
- Refresh the dependency audit and repeat the documented performance measurement after material changes to client code or dependencies. Record a production cold-load sample after hosting is chosen.
- Decide indexing policy, legal destinations, and production metadata when verified hosting and business details are available.

## Readiness for Task 11

The storefront foundation is ready for Task 11 after developer review. Lint, type checking, catalogue tests, production build, and the production browser matrix passed. Manual accessibility checks, real-device validation, and production deployment requirements remain release work. The worktree contains the original Playwright installation and ignore-rule edits, the completed tests and configuration, the accessibility and layout changes, and the two audit documents. All changes remain uncommitted.
