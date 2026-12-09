# SAJED backend foundation

The API targets ASP.NET Core 10, EF Core 10 and PostgreSQL. `Sajed.Api` exposes published catalogue data under `/api/catalogue` and keeps database access server-side. The checked-in migration creates catalogue tables with foreign keys, unique slugs/SKUs, indexes and non-negative price/stock constraints.

Start PostgreSQL with `docker compose -f infrastructure/compose.yaml up -d`, set `ConnectionStrings__Catalogue` (see [.env.example](.env.example)), then run `dotnet run --project src/Sajed.Api`. Startup applies migrations and imports the canonical seed snapshot. Database errors are surfaced; there is no mock fallback.

The storefront API adapter uses a 60-second Next.js revalidation window for product information, prices, and stock. This is time-based caching, not a strict freshness guarantee; future catalogue administration should add explicit invalidation. Checkout must always revalidate price and stock against the authoritative backend.
