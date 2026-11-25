import { Link, createFileRoute } from '@tanstack/react-router'
import { CategoryGrid } from '@/components/category-grid'
import { Freshness } from '@/components/freshness'
import { getHome } from '@/server/catalog.functions'

export const Route = createFileRoute('/')({
  ssr: true,
  loader: () => getHome(),
  head: () => ({
    meta: [
      { title: 'Summit Sources — find climbing gear across every shop' },
      {
        name: 'description',
        content:
          'Browse climbing shoes, ropes, harnesses and protection, then jump straight to the shops that stock them. Updated once a day.',
      },
      { property: 'og:title', content: 'Summit Sources' },
      {
        property: 'og:description',
        content:
          'A daily index of climbing gear and the external shops that sell it.',
      },
      { property: 'og:type', content: 'website' },
    ],
  }),
  component: HomePage,
})

function HomePage() {
  const data = Route.useLoaderData()

  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Climbing gear, without the checkout</p>
          <h1>
            Find the gear.
            <br />
            Then choose your shop.
          </h1>
          <p className="hero-lede">
            Summit Sources keeps a simple, daily index of climbing products and
            links you straight to the external shops that sell them. No cart, no
            account, no middleman.
          </p>
          <div className="hero-actions">
            <a className="button" href="#categories">
              Browse categories
            </a>
            <Link className="button button-ghost" to="/info">
              How the index works
            </Link>
          </div>
        </div>

        <dl className="stat-strip" aria-label="Catalog summary">
          <div>
            <dt>Categories</dt>
            <dd>{data.categoryCount}</dd>
          </div>
          <div>
            <dt>Products</dt>
            <dd>{data.productCount}</dd>
          </div>
          <div>
            <dt>External shops</dt>
            <dd>{data.sourceCount}</dd>
          </div>
        </dl>
      </section>

      <section className="section" id="categories" aria-labelledby="categories-title">
        <div className="section-heading">
          <div>
            <p className="eyebrow">The index</p>
            <h2 id="categories-title">Browse by category</h2>
          </div>
          <Freshness updatedAt={data.updatedAt} fetchedAt={data.fetchedAt} />
        </div>

        <CategoryGrid categories={data.categories} />
      </section>

      <section className="section how-it-works" aria-labelledby="how-title">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Simple by design</p>
            <h2 id="how-title">How it works</h2>
          </div>
        </div>

        <ol className="steps">
          <li>
            <span className="step-number">01</span>
            <h3>Pick a category</h3>
            <p>
              Shoes, ropes, harnesses, protection and accessories. Categories
              come from the external catalog and can change over time.
            </p>
          </li>
          <li>
            <span className="step-number">02</span>
            <h3>Open a product</h3>
            <p>
              Each product page lists every external shop in the current
              catalog, with the listed price, shipping and availability.
            </p>
          </li>
          <li>
            <span className="step-number">03</span>
            <h3>Buy at the source</h3>
            <p>
              Links open the external shop in a new tab. The shop handles stock,
              payment, delivery and returns.
            </p>
          </li>
        </ol>
      </section>

      <aside className="callout callout-note">
        <strong>Prices are a snapshot.</strong>
        <p>
          The catalog is fetched once a day. Always confirm the final price,
          size and availability on the external shop before buying.
        </p>
      </aside>
    </>
  )
}
