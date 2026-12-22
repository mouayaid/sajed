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

The validation response uses the current customer cart and current catalogue prices. HTTP 200 includes `cartVersion` for order preparation. HTTP 409 returns that same snapshot with `issues` for an empty cart or lines with unavailable products, inactive variants, insufficient stock, or unrepresentable prices. The endpoint leaves cart quantities and inventory intact. Address input is validated in memory. Only the separate order endpoint persists an order.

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

## Order management foundation

Migration `20261213215132_OrderManagementFoundation` adds `Orders` and `OrderItems`. Orders store a UUID, a unique `SAJED-…` reference, customer ID, UTC creation time, contact email, and required delivery and billing snapshots. Billing defaults to a copy of delivery. Items store the product name, selected option description, SKU, quantity, and prices. A nullable catalogue variant reference is cleared if its variant is deleted. The saved item fields remain readable after catalogue edits and deletions. EUR amounts use exact integer cents in PostgreSQL `bigint` columns, capped at JavaScript's safe integer limit. Database checks enforce Germany, EUR, pending payment, and nonnegative and internally consistent line amounts.

The sole status, `pending_payment`, represents an internal preparation record. It does not authorize payment or fulfilment. Further validation and inventory protection are required before enabling payment. Stock is rechecked at creation. The API leaves inventory and the customer cart intact. Shipping, tax, expiry, cancellations, and fulfilment transitions are deferred.

| Endpoint | Contract |
|---|---|
| `POST /api/orders` | Requires a customer cookie, `X-CSRF-TOKEN`, and a UUID `Idempotency-Key`. The JSON body contains the checkout fields and the accepted `cartVersion`. HTTP 201 returns the saved summary and a Location. An exact replay returns HTTP 200 with that summary. |
| `GET /api/orders/{orderNumber}` | Returns the caller's saved summary, including status, items, contact, both addresses, currency, subtotal and creation time. An unknown order or an order owned by another customer returns HTTP 404. The optional `X-Expected-Customer` header narrows the lookup for a storefront tab that is still resolving an account switch. Authorization and the lookup always use the principal. |

Both routes apply `Cache-Control: private, no-store` before authorization and antiforgery checks. Invalid request details return HTTP 400 with field errors. HTTP 409 with `checkout_changed` or `cart_invalid` requires a new review of the cart and details. `idempotency_conflict` indicates reuse of a key with different effective order data.

Creation locks the customer's cart row using the same lock as cart writers, then reads the catalogue in a single SQL statement. The cart version covers the owner, variants, quantities, names, options and prices. The server recalculates amounts and persists the order and all lines in one transaction. A database unique index scopes the key to the customer. After taking the lock the service checks for a committed order before reading the current cart, so a retry can recover a lost response even if the cart has changed. The stored fingerprint compares normalized contact and address snapshots with the accepted cart version.

With `ConnectionStrings__Catalogue` set for an isolated development database, run from the repository root:

```powershell
dotnet ef database update --project backend/src/Sajed.Api
dotnet ef migrations has-pending-model-changes --project backend/src/Sajed.Api
dotnet build backend/src/Sajed.Api
node backend/tests/auth.integration.mjs --orders
# Build the frontend first and set SAJED_AUTH_TEST_CONTAINER to the disposable test container.
$env:E2E_SERVER = 'production'
node backend/tests/auth.integration.mjs --orders --chromium
node backend/tests/auth.integration.mjs --chromium --all
```

## Inventory reservation foundation

Migration `20261214165615_InventoryReservationFoundation` adds one reservation row per order item. Physical stock remains on the product variant and is never decremented by checkout. An active reservation is represented by its non-null variant reference and a pending order whose `ReservationExpiresAt` is later than the database UTC clock. Cancellation or expiry clears the reservation's variant reference in the same transaction that closes the order. The order is the authoritative lifecycle record for reservation creation and expiry timestamps; historical Task 21 orders have no reservation rows and report `unreserved`.

Available stock is calculated in PostgreSQL as physical variant stock minus quantities on active, unexpired reservation rows. If physical stock is corrected below active reservations, availability is reported as zero so catalogue, cart and checkout reads keep working; the expiry worker logs a warning with the number of oversold variants on each sweep until the reservations end. Cart, checkout and order creation use fresh values; catalogue reads use the same calculation and retain their existing short public cache. Inactive variants and unpublished products remain unavailable. Existing cart quantities are shown as invalid when they exceed current availability rather than being silently rewritten.

Order creation uses a `READ COMMITTED` transaction. It first locks the customer's cart row, checks the customer-scoped idempotency key, then locks all referenced variant rows with `FOR NO KEY UPDATE` in deterministic `C` collation order. It reads stock and reservations after acquiring those locks and commits order, item snapshots and all reservations together. Different customers therefore serialize on shared variant rows. An order-level partial unique index permits at most one pending order with reservations per customer. If any item is unavailable, the transaction rolls back without changing the cart or physical stock. Retries return the original reservation and do not extend expiry.

The reservation lifetime is configured with `Inventory:ReservationMinutes` (environment variable `Inventory__ReservationMinutes`), default `15`, accepted range `1` through `120` minutes. Expiry polling is configured with `Inventory:ExpirySweepSeconds` (`Inventory__ExpirySweepSeconds`), default `30`, accepted range `1` through `300` seconds. Both values are validated during startup. All instances use PostgreSQL `clock_timestamp()` for UTC decisions. At the exact expiry instant a reservation no longer counts against availability. A bounded worker closes overdue orders in batches of 100 under `FOR UPDATE SKIP LOCKED`; a restarted instance catches up on the next pass. Cancellation and expiry lock the same order row, making either terminal transition win once and leaving physical stock unchanged.

Reverting this migration is refused with a clear error once any order is `Expired` or `Cancelled`, because the Task 21 schema cannot represent closed orders and rewriting them would reactivate them.

`POST /api/orders/{orderNumber}/cancel` is customer-owned and CSRF protected; another customer's order is indistinguishable from a missing order. Repeated cancellation is safe. Cancelling an unreserved historical pending order closes it without creating or releasing inventory. Expired orders are returned with effective `expired` status even before background cleanup runs. `GET /api/orders/{orderNumber}` and the recovery route are private and no-store. Task 22 intentionally does not create a payment, shipping charge, inventory decrement, fulfilment transition or payment eligibility. Historical unreserved Task 21 orders must be explicitly reconciled by a future payment/recovery task before they can be considered for payment.

The storefront stores only an opaque idempotency UUID, owner identifier and start time in session storage for up to two hours. It never persists address or authentication data and asks the customer to explicitly recover after a reload. The order summary reports whether stock is reserved, the server expiration timestamp and whether cancellation is currently allowed. Availability can be briefly stale under the public catalogue cache policy; a fresh cart/checkout read and locked order creation remain authoritative.

Run the inventory integrations and Chromium suites against a disposable PostgreSQL container with the migration and catalogue seed applied:

```powershell
$env:SAJED_AUTH_TEST_CONTAINER = 'your-disposable-postgres-container'
node backend/tests/auth.integration.mjs --reservations
node backend/tests/auth.integration.mjs --orders
node backend/tests/auth.integration.mjs --checkout
node backend/tests/auth.integration.mjs --cart
node backend/tests/auth.integration.mjs
$env:E2E_SERVER = 'production'
$env:SAJED_CHROMIUM_WORKERS = '1'
node backend/tests/auth.integration.mjs --reservations --chromium
node backend/tests/auth.integration.mjs --chromium --all
```
