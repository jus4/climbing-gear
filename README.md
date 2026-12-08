# Summit Sources

A small TanStack Start catalog for climbing gear. It does not sell products: it
indexes a daily catalog snapshot and links each product to the external shops
that currently list it.

## What is in the app

| Route | Description |
| --- | --- |
| `/` | Front page with a plain product grid and pagination |
| `/info` | How the index works, update cadence and affiliate disclosure |
| `/$category` | Category listing, e.g. `/climbing-shoes` |
| `/$category/$productId` | Product page with every external shop offer |
| `POST /api/catalog/refresh` | Token-protected catalog refresh endpoint |

Categories are dynamic. They come from `GET /product-categories` and are shown
in the site header, so a new category works the next time the catalog is fetched
without a rebuild.

## NixOS setup

The project includes `shell.nix`, pinned to the system nixpkgs channel:

```bash
nix-shell
pnpm install
pnpm dev
```

The shell provides Node.js 24.19, pnpm 11.27, git, curl and jq. Vite 8 and
Wrangler's workerd runtime use prebuilt native binaries; the existing nix-ld
setup on this machine handles them.

The app talks to the notification-service API and obtains a short-lived JWT
before every catalog request. Set `CATALOG_API_PASSWORD` to the backend
`APP_PASSWORD`.

## Environment variables

Copy `.env.example` to `.env` or export variables in the shell. `pnpm dev` and
`pnpm preview` load `.env` automatically for local workerd development.
Production non-secrets live in `wrangler.jsonc`; production secrets are set
with `pnpm exec wrangler secret put`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `CATALOG_API_URL` | `http://localhost:8000/api/v1` | Catalog API base URL |
| `CATALOG_API_PASSWORD` | — | App password used to obtain the JWT |
| `CATALOG_REFRESH_TOKEN` | — | Bearer token for the refresh endpoint |
| `CATALOG_ADMIN_PASSWORD` | — | Password for the `/admin` refresh page; empty disables it |
| `CATALOG_ADMIN_SECRET` | — | Signs the admin session cookie (32+ random chars) |
| `CATALOG_CACHE_TTL_MS` | `86400000` | Snapshot lifetime (24 hours) |

## Scripts

```bash
pnpm dev          # workerd development server on http://localhost:3000
pnpm typecheck    # tsc --noEmit
pnpm build        # production build + typecheck
pnpm preview      # preview the built Worker locally in workerd
pnpm run deploy   # build and deploy to Cloudflare Workers
pnpm cf-typegen   # generate Cloudflare binding types
pnpm smoke        # HTTP smoke test against a running server
```

## External catalog API

The provider authenticates with:

```bash
POST {CATALOG_API_URL}/auth/token
{ "password": "<CATALOG_API_PASSWORD>" }
```

The returned `access_token` is cached in memory until shortly before
`expires_in` elapses. A `401` drops the cached token and retries the request
once.

Catalog data comes from:

| Endpoint | Used for |
| --- | --- |
| `GET /product-categories` | Category list |
| `GET /products?per_page=100&page=N` | Product summaries and pagination |
| `GET /products/{id}` | Product detail, sizes, sources and timestamps |

Notes:

- Product IDs are treated as opaque strings, so a future slug-based identifier
  works without frontend changes.
- Prices arrive as decimal strings (`"94.98"`) and are converted to integer
  cents for the UI. Product summaries expose `price_min`/`price_max`, and each
  shop source exposes its own `price_min`/`price_max` pair.
- `availability` values such as `in_stock` are normalized to `in-stock`,
  `low-stock`, `out-of-stock` or `unknown`.
- Offers are deduplicated by URL, ordered with available offers first, then by
  lowest price.
- The UI shows a price range when a shop's variant prices differ; otherwise it
  shows a single price.
- Products without a known category are skipped with a warning.
- Responses are validated with Zod before they reach the application.
- Product detail (including its shop sources) is fetched lazily with a single
  request and cached with the same TTL as the snapshot.

## Daily refresh

The catalog is cached in memory for 24 hours. Concurrent requests share one
refresh, and a failed refresh falls back to the previous snapshot when one
exists.

On Cloudflare Workers this cache is per isolate, not global. Each isolate
fetches the catalog lazily when its 24-hour snapshot expires; the refresh
endpoint and `/admin` only warm the isolate that serves the request. That is
acceptable for the current catalog size. A shared snapshot would need Workers
KV.

An external cron can force a refresh through:

```bash
curl -X POST \
  -H "Authorization: Bearer $CATALOG_REFRESH_TOKEN" \
  "https://your-host.example.com/api/catalog/refresh"
```

Without `?force=1`, the endpoint returns `{ "refreshed": false }` while the
snapshot is still fresh. Use `?force=1` to bypass the TTL. Missing or invalid
tokens receive `401`; upstream failures receive `502`.

## Protected manual refresh

`/admin` provides the same forced refresh for a human without exposing the
API token. It is not linked in the public navigation and is marked
`noindex, nofollow`.

- Set `CATALOG_ADMIN_PASSWORD` and `CATALOG_ADMIN_SECRET` to enable it.
- The password is checked server-side with a constant-time comparison and a
  small per-IP rate limit (per isolate on Workers).
- A signed, HttpOnly session cookie lasts eight hours.
- The page shows the current snapshot counts and timestamps.
- Refreshing updates the in-memory catalog snapshot used by all pages; it does
  **not** scrape the external shops.

Shop scraping is a separate operation in the notification-service backend.

## Server-only boundary

- `src/server/*.server.ts` begin with `import '@tanstack/react-start/server-only'`.
- API tokens and provider logic exist only in those modules.
- `src/server/catalog.functions.ts` exposes typed `createServerFn` wrappers with
  Zod-validated inputs.
- Routes and components import the server functions, never the `.server.ts`
  modules directly.
- `src/start.ts` registers the CSRF middleware for server functions.

## SSR and streaming

All public pages explicitly use `ssr: true`. This is an SEO-driven link index,
so server-rendered category and product content is the correct default.

`__root.tsx` uses `shellComponent` to render the complete document
(`<html>`, `<head>`, `HeadContent`, `<body>`, `Scripts`), so even a future
route with a more restrictive SSR mode still gets a full document shell.

The product loader returns the core product immediately and defers the offer
list:

```ts
offers: defer(getOffers({ data: { productId: product.id } }))
```

`<Await>` renders a skeleton first and streams the offers table when the
promise resolves. TanStack Start intentionally waits for all content when the
request looks like a bot, so `curl` and Node's default user-agent may receive a
single buffered response. Use a browser user-agent to observe chunked
streaming.

## Deployment

The app runs on Cloudflare Workers through the official Cloudflare Vite plugin.
`pnpm build` produces the Worker and the generated Wrangler deployment config.

1. Log in to Cloudflare:

   ```bash
   pnpm exec wrangler login
   ```

2. Build once so Wrangler can find the generated deployment config, then set
   the production secrets. Values are entered interactively:

   ```bash
   pnpm build

   pnpm exec wrangler secret put CATALOG_API_PASSWORD
   pnpm exec wrangler secret put CATALOG_REFRESH_TOKEN
   # optional admin page
   pnpm exec wrangler secret put CATALOG_ADMIN_PASSWORD
   pnpm exec wrangler secret put CATALOG_ADMIN_SECRET
   ```

   `CATALOG_API_URL` and `CATALOG_CACHE_TTL_MS` are non-secret Worker variables
   in `wrangler.jsonc`. Do not put secrets there.

3. Validate the package, then deploy:

   ```bash
   pnpm exec wrangler deploy --dry-run
   pnpm run deploy
   ```

   Use `pnpm run deploy`, not `pnpm deploy`; the latter is pnpm's built-in
   deploy command. Let Wrangler use the generated
   `.wrangler/deploy/config.json`; do not pass `--config wrangler.jsonc`.

The first deploy creates a URL such as
`https://climbing-products.<account>.workers.dev`.

### Free-tier notes

Workers Free includes 100,000 dynamic requests per day and 10 ms of CPU time per
request. Static assets are free and unlimited. Server-side rendering is heavier
than a typical API Worker, so watch `wrangler tail` and Workers Analytics for
CPU errors (1102) after the first deploy. If the app consistently exceeds the
CPU limit, cache rendered public pages or prerender them; the alternative is the
Workers Paid plan.

```bash
pnpm exec wrangler tail
```

The catalog cache is per isolate. Each isolate fetches the catalog lazily after
its 24-hour snapshot expires, and the refresh endpoint or `/admin` only warms
the isolate that serves the request. For a globally shared snapshot, add
Workers KV.

## Verification

Preview the built Worker locally, then run the smoke test:

```bash
pnpm preview --port 3100
# in another shell:
CATALOG_REFRESH_TOKEN=dev-secret SMOKE_BASE_URL=http://localhost:3100 pnpm smoke
```

Against a deployed Worker:

```bash
CATALOG_REFRESH_TOKEN=dev-secret \
  SMOKE_BASE_URL=https://climbing-products.<account>.workers.dev pnpm smoke
```

The smoke test checks:

- full-document SSR, head and hydration scripts,
- server-rendered categories, products and disclosures,
- search-param sanitization and filtering,
- 404s for unknown categories and products,
- safe external links,
- refresh-endpoint auth,
- multi-chunk HTML streaming with a browser user-agent,
- absence of the server-only sentinel from client assets.

## Scope

This is intentionally not a shop. There is no cart, checkout, account,
inventory or payment flow. The external shop is authoritative for price, stock,
delivery, returns and warranty. The info page includes the affiliate and
external-link disclosure.
