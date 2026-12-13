# SAJED backend foundation

The API targets ASP.NET Core 10, EF Core 10 and PostgreSQL. `Sajed.Api` exposes published catalogue data under `/api/catalogue` and keeps database access server-side. The checked-in migration creates catalogue tables with foreign keys, unique slugs/SKUs, indexes and non-negative price/stock constraints.

After pulling authentication changes, run `dotnet ef database update` with the isolated development connection. The email-uniqueness migration checks for duplicate normalized addresses and aborts without deleting or merging records.

Start PostgreSQL with `docker compose -f infrastructure/compose.yaml up -d`, set `ConnectionStrings__Catalogue` (see [.env.example](.env.example)), then run `dotnet run --project src/Sajed.Api`. Startup applies migrations and imports the canonical seed snapshot. Database errors are surfaced; there is no mock fallback.

The storefront API adapter uses a 60-second Next.js revalidation window for product information, prices, and stock. This is time-based caching, not a strict freshness guarantee; future catalogue administration should add explicit invalidation. Checkout must always revalidate price and stock against the authoritative backend.

## Authentication

Identity uses PostgreSQL-backed users, HttpOnly `sajed.auth` cookies, and exactly two roles: `Customer` and `Administrator`. Public registration always creates a customer. Protected endpoints return 401/403 through backend authorization; browser state-changing requests require the antiforgery token from `GET /api/auth/csrf` in `X-CSRF-TOKEN`.

Normalized email addresses are unique at database level. Authentication endpoints use a development fixed-window limiter of 20 requests per minute per connection IP and routed action. Equivalent paths to an action share its quota. The limiter uses the connection IP directly. Deployments behind a shared proxy should configure trusted client identification before production. Confirmed email is required for customer login.

Endpoints include `POST /api/auth/register`, `login`, `logout`, `confirm-email`, `forgot-password`, `reset-password`, and `GET /api/auth/me`. Development email messages are written to the ignored `dev-mail/` directory; no production email provider is configured and tokens are never returned by the API.

Set both `SAJED_ADMIN_EMAIL` and `SAJED_ADMIN_PASSWORD` before starting the API to provision a new administrator. The new account and its role are committed together. An existing administrator is left unchanged, including their password. If that email already belongs to a customer, startup fails with a diagnostic and leaves the account, password, email confirmation and roles untouched. Leaving either setting empty skips provisioning.

Development email delivery is unavailable outside the Development environment. A production email provider must be implemented and configured before deployment.

## Authentication regression tests

Run from the repository root with .NET 10, Node.js, and the running isolated `sajed-task17-postgres-1` container. The runner discovers its mapped port and expects the Compose defaults for database and user (`sajed`). Set `SAJED_AUTH_TEST_CONTAINER` for a different isolated Compose container or `SAJED_AUTH_TEST_DB_PASSWORD` for a custom local password. Install frontend dependencies and the Playwright Chromium browser before running the second command.

```powershell
dotnet build backend/src/Sajed.Api
node backend/tests/auth.integration.mjs
node backend/tests/auth.integration.mjs --chromium
```

The first run exercises HTTP authentication and provisioning against PostgreSQL. The second starts the real Next.js proxy and runs the authentication, header and footer Chromium specs. Both runs start and stop their own loopback API, use a temporary development mailbox and key ring, and clean up their uniquely named accounts. They preserve existing accounts and the database schema. Direct `/api/auth/me` responses carry `Cache-Control: private, no-store`, including authorization failures.

## Persistent shopping cart

Apply `20261209150000_PersistentShoppingCarts` with `dotnet ef database update --project backend/src/Sajed.Api` from the repository root and `ConnectionStrings__Catalogue` set to the isolated development database. The migration adds `ShoppingCarts`, `ShoppingCartItems` and `ShoppingCartMerges`. The customer ID is the cart key and references Identity. Items are unique by customer and variant, reference existing variants, and require a positive integer quantity. Cart and item timestamps are stored in UTC. Merge receipts belong to the cart and survive clearing its items.

All cart routes require the `Customer` role and derive ownership from the authenticated session. Responses are non-cacheable. Send the token returned by `GET /api/cart` in `X-CSRF-TOKEN` on each mutation and retain the same-origin cookies. Mutation responses return the updated cart. Validation errors use HTTP problem details. Authentication failures return 401 or 403, missing variants or lines return 404, and stock, stale quantity or merge-key conflicts return 409.

| Method and path | Request and result |
|---|---|
| `GET /api/cart` | Current items, quantity, subtotal in cents and a CSRF token. A new customer gets an empty cart. |
| `POST /api/cart/items` | `variantId`, `quantity`. Adds quantity to an existing line or creates one. |
| `PATCH /api/cart/items/{variantId}` | `quantity`, `expectedQuantity`. Replaces the quantity if it still matches the displayed value. |
| `DELETE /api/cart/items/{variantId}` | Removes a single variant from the current customer's cart. |
| `DELETE /api/cart` | Clears the current customer's items. |
| `POST /api/cart/merge` | A UUID `mergeId` and `items` containing `variantId` and `quantity`. Returns adjustments for capped or unavailable items. |

Mutations lock the cart row inside a PostgreSQL transaction. A merge combines identical variants, preserves separate variants and caps the result at available stock and the safe cent total. The transaction stores the request fingerprint and adjustments with the item changes. Replaying the same UUID and items returns the current cart and original adjustments. Reusing a UUID with different items returns a conflict. An unavailable variant already in the cart stays visible and removable. On ordinary reads, lines with reduced stock, unavailable variants or unrepresentable totals are excluded from the subtotal until corrected or removed. Unit prices come from the current catalogue. The cart does not reserve inventory. The foreign key protects referenced variants from hard deletion. Merge receipts are kept for the life of the cart.

From the repository root, run the focused suites against the same isolated container used by the auth tests:

```powershell
dotnet build backend/src/Sajed.Api
node backend/tests/auth.integration.mjs --cart
node backend/tests/auth.integration.mjs
node backend/tests/auth.integration.mjs --cart --chromium
```

The cart integration uses uniquely named temporary accounts and catalogue fixtures for stock and price changes, then removes those records. The Chromium run uses the actual API, Next.js proxy and seeded catalogue. To test `next start`, run the frontend production build first and set `E2E_SERVER=production` for the Chromium command.

## Checkout foundation

`GET /api/checkout` returns the signed-in customer's email, current cart and structured cart issues. `POST /api/checkout/validate` accepts `email`, `delivery`, and an optional `billing` address. Both require `Customer` authorization. Checkout sends `Cache-Control: private, no-store` on success and on authorization, antiforgery, and validation failures. The POST requires the cart or auth antiforgery token in `X-CSRF-TOKEN` with the corresponding cookies.

Addresses accept `firstName`, `lastName`, `street`, `houseNumber`, optional `addressLine2`, `postalCode`, `city`, and `country`. The API requires a valid email, enforces field length limits and accepts only `DE` with a five-digit German postal code. Invalid fields return HTTP 400 with `code: invalid_details` and field-keyed `errors`, such as `delivery.postalCode`.

The validation response uses the current customer cart and current catalogue prices. HTTP 409 returns that same snapshot with `issues` for an empty cart or lines with unavailable products, inactive variants, insufficient stock, or unrepresentable prices. The endpoint leaves cart quantities and inventory intact. Address input is validated in memory. No order, shipping charge, or payment is created.

```powershell
dotnet build backend/src/Sajed.Api
node backend/tests/auth.integration.mjs --checkout
# Build frontend first for the production Chromium run.
$env:E2E_SERVER = 'production'
node backend/tests/auth.integration.mjs --checkout --chromium
# Run all Chromium specs with checkout, cart, and auth fixtures.
node backend/tests/auth.integration.mjs --chromium --all
```

The runner uses the isolated `sajed-task17-postgres-1` container by default. Set `SAJED_AUTH_TEST_CONTAINER` to use a different isolated instance with the schema and seed already applied. The runner removes its temporary fixtures.
