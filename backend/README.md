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

The first run exercises HTTP authentication and provisioning against PostgreSQL. The second starts the real Next.js proxy and runs only the authentication, header and footer Chromium specs. Both runs start and stop their own loopback API, use a temporary development mailbox and key ring, and clean up their uniquely named accounts. They preserve existing accounts and the database schema.
