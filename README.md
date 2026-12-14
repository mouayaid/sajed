# SAJED

SAJED is an e-commerce platform under active development for the German market. It is designed as a stock-based, single-vendor shop spanning multiple product categories, with a German-language storefront. The storefront supports the ASP.NET Core and PostgreSQL catalogue and a local catalogue fixture.

## Implemented storefront

- Responsive German homepage with a hero, category grid, new arrivals, featured products, lifestyle banner, and footer.
- Sand & Olive design system with shared colors, typography, and UI primitives.
- Desktop navigation and a mobile drawer with keyboard focus management and Escape handling.
- Typed mock products and categories, with variant stock, euro pricing, filtering, sorting, and pagination in the catalogue service.
- Server-rendered product listing at `/produkte`, with URL-based pagination and catalogue links in the desktop navigation, mobile drawer, and footer.
- Category browsing at `/kategorien` and `/kategorien/[slug]`, with product counts, breadcrumbs, and links from the homepage and global navigation.
- Shareable product filters and sorting on `/produkte` and category detail pages, with removable filters, a mobile filter drawer, and native controls when JavaScript is disabled.
- Product detail pages at `/produkte/[slug]`, linked from product cards, with specifications, German pricing and availability, and a keyboard-accessible image gallery.
- Variant selection and stock-limited cart controls, with a local guest cart, a PostgreSQL-backed customer cart, and a shared counter at `/warenkorb`.
- Authenticated checkout foundation at `/kasse`, with contact and address validation and an authoritative cart summary.
- Pending-payment order preparation and a customer-only summary at `/bestellungen/[orderNumber]`.
- Server-side product search at `/produkte?q=...`, including German spelling normalization, metadata and active-SKU matching, URL-persistent filters, sorting, pagination, and responsive header/mobile search controls.
- Reusable product and category cards, grids, and supporting price and availability components.
- Accessibility features including semantic landmarks, a keyboard skip link, labelled controls, and an accessible modal drawer.
- Automated catalogue and browser regression tests, including responsive layout and keyboard interaction coverage.

**Angaben prüfen** validates checkout. The separate **Bestellung vorbereiten** action persists an internal pending-payment record and leaves the cart and stock intact. Payment, inventory reservations, shipping costs, and tax calculation remain deferred.

## Technology stack

| Status | Technologies |
| --- | --- |
| Implemented | Next.js App Router, React, TypeScript, Tailwind CSS v4, shadcn/ui with Base UI, Lucide React, Node.js test runner, Playwright, Git |
| Implemented foundation | ASP.NET Core 10, Entity Framework Core 10, PostgreSQL, REST catalogue API, Docker Compose |

## Architecture

The App Router storefront layout supplies the header, main landmark, and footer. The home page, product listing, product detail, and category pages use Server Components and read typed fixtures through the server-only catalogue service. Client components handle interactive controls such as the mobile drawer.

Guests keep their cart in browser storage. On sign-in, the storefront merges it into the customer's PostgreSQL cart through the same-origin proxy. The API owns quantities and uses current catalogue prices and stock. The cart can be retrieved after sign-out and sign-in, on reload, or from another device. See the [cart API and regression commands](backend/README.md#persistent-shopping-cart).

Set `SAJED_SITE_URL` to the deployed storefront’s HTTP(S) origin at build time and when running `next start` to emit absolute product canonicals. Leaving it unset or empty in local development produces root-relative product canonicals. Invalid values fail configuration loading. See the [deployment origin rules](docs/frontend-testing-guide.md#canonical-deployment-origin).

```mermaid
flowchart LR
    subgraph Current[Implemented storefront]
        Home[Next.js homepage] --> Catalogue[Server-only catalogue service]
        Listing[Product listing] --> Catalogue
        Categories[Category pages] --> Catalogue
        Catalogue --> Fixtures[Typed mock fixtures]
    end

    subgraph Backend[Database foundation]
        API[ASP.NET Core REST API] --> Modules[Commerce modules]
        Modules --> EF[Entity Framework Core]
        EF --> DB[(PostgreSQL)]
    end

    Catalogue -. Optional explicit API adapter .-> API
```

The backend is a modular monolith foundation. Catalogue, inventory, and other commerce modules will share a deployment and use PostgreSQL for persistence. Set `SAJED_CATALOGUE_API_URL` on the server to use the explicit REST adapter; when it is unset, the storefront intentionally continues using development fixtures. API failures are surfaced rather than silently falling back.

Database-backed catalogue responses currently use a 60-second Next.js revalidation window. Product details, prices, and stock can therefore be temporarily stale; this is not a strict freshness guarantee. Future catalogue administration should invalidate affected routes, and checkout must validate prices and inventory against the authoritative backend.

Authentication uses backend Identity with HttpOnly cookies. German login and registration pages are available at `/anmelden` and `/registrieren`, with server-side authentication proxying. Set `SAJED_ADMIN_EMAIL` and `SAJED_ADMIN_PASSWORD` for explicit, idempotent local administrator provisioning. Development email confirmation and password-reset messages are written to `backend/src/Sajed.Api/dev-mail/`; production email delivery is not configured.
State-changing proxy requests forward the antiforgery token in `X-CSRF-TOKEN`; normalized email uniqueness and confirmed-email login are enforced by the backend. Authentication endpoints use a development fixed-window limiter. A real production email provider is required before deploying outside Development.

## Repository structure

| Directory | Purpose |
| --- | --- |
| [`frontend/`](frontend/) | Next.js storefront, UI components, mock catalogue, and automated tests |
| [`backend/`](backend/) | Reserved for the ASP.NET Core API, commerce modules, and persistence |
| [`infrastructure/`](infrastructure/) | Reserved for shared local development and deployment configuration |
| [`docs/`](docs/) | Project audits and developer guides |

## Getting started

Use Git, Node.js 24 LTS, and npm. Task 10 recorded Node.js 24.13.1 and npm 11.8.0. The current storefront runs with bundled mock data and requires no environment file or database. The configured Geist fonts require access to Google Fonts when Next.js compiles the storefront.

From the repository root, install the frontend with its lockfile and start the development server.

```sh
cd frontend
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). From `frontend/`, use `npm run lint` for ESLint, `npm run typecheck` for route type generation and TypeScript checking, and `npm run build` followed by `npm run start` to run the production build locally.

## Automated testing

From `frontend/`, run `npx playwright install` to install the supported browsers. On Linux, `npx playwright install --with-deps` can also install the required system libraries.

| Command | Purpose |
| --- | --- |
| `npm run test:catalogue` | Test mock catalogue data and service behavior, including inventory, pricing, queries, and pagination |
| `npm run test:shopping` | Test variant selection, cart quantities, persistence validation, and cent-based totals |
| `npm run test:e2e -- e2e/search.spec.ts` | Test desktop/mobile search, German matching, URL state, filters, sorting, and empty results |
| `npm run test:e2e` | Run the full Playwright browser suite |
| `npm run test:e2e:chromium` | Run desktop Chromium, including the responsive spec |
| `npm run test:e2e:ui` | Run and debug individual tests in Playwright UI Mode |
| `npm run test:e2e:report` | Open the HTML report from the latest regular run |

The full suite targets desktop Chromium, Firefox, and WebKit, plus Pixel 5 and iPhone 12 emulation. Desktop Chromium also checks 11 viewport sizes and the mobile-to-desktop navigation transition. Playwright starts and stops its own server on loopback port 3000 by default. Stop any separate server on that port before running tests or set `E2E_PORT` to a free port.

To use Codegen, start the storefront manually, then run `npx playwright codegen http://localhost:3000` from a second terminal in `frontend/`. Copy the relevant interactions into a spec and add assertions for the expected behavior. Regular runs write an HTML report and retain screenshots, videos, and traces when failures produce them.

Task 10 recorded passing lint, type checking, and a production build, as well as **9 passing catalogue tests**. Its production browser run recorded **153 passed, 4 intentionally skipped, and 0 failed** across 157 scheduled cases. The skips covered desktop keyboard cases on emulated mobile devices. The standalone responsive run passed **12 of 12** cases.

## Documentation

- [Storefront foundation audit](docs/storefront-foundation-audit.md)
- [Frontend testing guide](docs/frontend-testing-guide.md)

## Development roadmap

1. Define the catalogue and inventory API contracts, then establish the ASP.NET Core and PostgreSQL foundation.
2. Connect the storefront to the API and extend product discovery with search.
3. Add payment and fulfilment flows, including inventory protection, shipping, and tax calculation.
4. Add Docker-based development infrastructure and GitHub Actions validation, then prepare deployment and operational checks.

## Security

Keep credentials, private keys, certificates containing private key material, local environment files, browser authentication state, and database exports out of Git. Use dummy placeholder values in versioned templates such as `.env.example`. Keep local Compose changes in `compose.local.yaml` or another `.local` variant covered by the repository ignore rules.

## License and ownership

The repository has no declared software license. Obtain permission from the project owner before redistributing the code.
