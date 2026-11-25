import { Link, createFileRoute } from '@tanstack/react-router'
import { Freshness } from '@/components/freshness'
import { getCatalogMeta } from '@/server/catalog.functions'

export const Route = createFileRoute('/info')({
  ssr: true,
  loader: () => getCatalogMeta(),
  head: () => ({
    meta: [
      { title: 'How Summit Sources works' },
      {
        name: 'description',
        content:
          'How the Summit Sources climbing gear index works, where the data comes from, how often it updates, and how external shop links are handled.',
      },
      { property: 'og:title', content: 'How Summit Sources works' },
      {
        property: 'og:description',
        content:
          'A daily index of climbing gear with direct links to external shops. No checkout, no accounts.',
      },
      { property: 'og:type', content: 'article' },
    ],
  }),
  component: InfoPage,
})

function InfoPage() {
  const meta = Route.useLoaderData()

  return (
    <article className="prose-page">
      <p className="eyebrow">About the index</p>
      <h1>A directory, not a shop</h1>
      <p className="lede">
        Summit Sources helps you find climbing gear and compare which external
        shops currently list it. We do not sell products, take payments, hold
        stock or process orders.
      </p>

      {meta ? (
        <Freshness
          updatedAt={meta.updatedAt}
          fetchedAt={meta.fetchedAt}
          label="Catalog last updated"
        />
      ) : (
        <div className="callout callout-warning" role="status">
          <strong>Catalog metadata is temporarily unavailable.</strong>
          <p>
            The index will retry on the next request. Nothing else on this page
            depends on the external catalog.
          </p>
        </div>
      )}

      <section aria-labelledby="data-title">
        <h2 id="data-title">Where the data comes from</h2>
        <p>
          Product names, categories and shop offers are provided by an external
          catalog backend. The app fetches that catalog at most once every 24
          hours, keeps a snapshot on the server, and uses it to build every
          category and product page.
        </p>
        <p>
          If a refresh fails, the previous snapshot is served instead so the
          index stays available. The freshness line above shows both the
          upstream update time and the time our server fetched the snapshot.
        </p>
      </section>

      <section aria-labelledby="shops-title">
        <h2 id="shops-title">External shops</h2>
        <p>
          Every product page lists the external shops in the current catalog.
          Clicking a shop link opens that shop in a new tab. The shop is the
          authoritative source for price, size, shipping, stock, returns and
          warranty.
        </p>
        <p>
          Prices can change between daily updates. Always confirm the final
          price at checkout on the external shop.
        </p>
      </section>

      <section aria-labelledby="affiliate-title">
        <h2 id="affiliate-title">Affiliate disclosure</h2>
        <p>
          Some outbound links may be affiliate links. If you buy through one,
          this site may earn a small commission at no extra cost to you. The
          presence of an affiliate link does not change the order of the shop
          list; offers are shown cheapest first.
        </p>
        <p>
          This is a demo project, and the mock catalog uses example shop URLs.
          Replace the provider configuration with a real catalog API before
          publishing.
        </p>
      </section>

      <section aria-labelledby="corrections-title">
        <h2 id="corrections-title">Corrections</h2>
        <p>
          If a product or shop link looks wrong, the quickest fix is usually to
          correct it in the external catalog backend. The site will pick up the
          change on the next daily refresh, or immediately after an authorised
          refresh request.
        </p>
      </section>

      <div className="state-actions">
        <Link to="/" className="button">
          Browse categories
        </Link>
        <a
          className="button button-ghost"
          href="https://example.com/contact"
          target="_blank"
          rel="noopener noreferrer"
        >
          Contact
        </a>
      </div>
    </article>
  )
}
