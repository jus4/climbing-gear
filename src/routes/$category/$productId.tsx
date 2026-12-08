import {
  Await,
  Link,
  createFileRoute,
  defer,
  type ErrorComponentProps,
} from '@tanstack/react-router'
import { Freshness } from '@/components/freshness'
import {
  OfferList,
  OfferListFallback,
} from '@/components/offer-list'
import { getOffers, getProduct } from '@/server/catalog.functions'
import {
  errorMessage,
  formatDate,
  formatMoneyRange,
  productInitials,
} from '@/lib/format'
import { categorySearchDefaults } from '@/lib/search'

export const Route = createFileRoute('/$category/$productId')({
  ssr: true,
  loader: async ({ params }) => {
    const data = await getProduct({
      data: {
        category: params.category,
        productId: params.productId,
      },
    })

    return {
      ...data,
      offers: defer(getOffers({ data: { productId: data.product.id } })),
    }
  },
  head: ({ loaderData }) => {
    const product = loaderData?.product
    const title = product
      ? `${product.name} — prices and shops | Summit Sources`
      : 'Product | Summit Sources'
    const description = product
      ? `${product.name} by ${product.brand}. Compare ${product.sourceCount} external shop listings, prices and availability.`
      : 'Climbing gear product details.'

    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:type', content: 'product' },
      ],
      links: product
        ? [
            {
              rel: 'canonical',
              href: `/${product.categorySlug}/${product.id}`,
            },
          ]
        : undefined,
    }
  },
  component: ProductPage,
  pendingComponent: ProductPending,
  errorComponent: ProductError,
})

function ProductPage() {
  const { product, offers, updatedAt, fetchedAt } = Route.useLoaderData()
  const { category } = Route.useRouteContext()
  const specEntries = Object.entries(product.specs)
  const hasPriceRange =
    product.priceMin !== null &&
    product.priceMax !== null &&
    product.priceMax !== product.priceMin
  const priceRange = formatMoneyRange(
    product.priceMin,
    product.priceMax,
    product.currency,
  )

  return (
    <article className="product-page">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link to="/">Home</Link>
        <span aria-hidden="true">/</span>
        <Link
          to="/$category"
          params={{ category: category.slug }}
          search={categorySearchDefaults}
        >
          {category.name}
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{product.name}</span>
      </nav>

      <header className="product-hero">
        <div className="product-hero-media">
          {product.imageUrl ? (
            <img
              src={product.imageUrl}
              alt={product.name}
              width={800}
              height={600}
              decoding="async"
            />
          ) : (
            <span className="product-placeholder product-placeholder-large">
              {productInitials(product.name)}
            </span>
          )}
        </div>

        <div className="product-hero-copy">
          <p className="eyebrow">{product.brand}</p>
          <h1>{product.name}</h1>
          {product.description ? (
            <p className="lede">{product.description}</p>
          ) : null}

          <div className="product-price-panel">
            <div>
              <span className="panel-label">Price range</span>
              <strong className="panel-price">
                {product.priceMin === null ? (
                  'No current offers'
                ) : (
                  <>
                    {hasPriceRange ? null : 'from '}
                    {priceRange}
                  </>
                )}
              </strong>
              <span className="muted">
                across {product.sourceCount}{' '}
                {product.sourceCount === 1 ? 'shop' : 'shops'}
              </span>
            </div>
            <Freshness
              updatedAt={updatedAt}
              fetchedAt={fetchedAt}
              label="Catalog updated"
            />
          </div>

          <p className="fine-print">
            Shipping and availability are set by each external shop. Confirm
            everything on the shop page before buying.
          </p>
        </div>
      </header>

      {specEntries.length > 0 ? (
        <section className="section" aria-labelledby="specs-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Details</p>
              <h2 id="specs-title">Specifications</h2>
            </div>
          </div>

          <dl className="spec-list">
            {specEntries.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      <section className="section" aria-labelledby="offers-title">
        <div className="section-heading">
          <div>
            <p className="eyebrow">External shops</p>
            <h2 id="offers-title">Where to buy</h2>
          </div>
          <p className="section-note">
            Available offers first, then lowest price. Links open in a new tab.
          </p>
        </div>

        <Await promise={offers} fallback={<OfferListFallback />}>
          {(result) => <OfferList result={result} />}
        </Await>
      </section>

      <aside className="callout callout-note">
        <strong>We do not sell this product.</strong>
        <p>
          Summit Sources only indexes external shop listings. The shop handles
          payment, delivery, returns and warranty. Prices were last checked at{' '}
          {formatDate(product.updatedAt)}.
        </p>
      </aside>
    </article>
  )
}

function ProductPending() {
  return (
    <div className="product-page" aria-busy="true">
      <div className="skeleton-line skeleton-line-short" />
      <div className="product-hero">
        <div className="skeleton-media skeleton-media-large" />
        <div>
          <div className="skeleton-line skeleton-line-short" />
          <div className="skeleton-line skeleton-line-wide" />
          <div className="skeleton-line" />
          <div className="skeleton-line" />
          <div className="skeleton-block" />
        </div>
      </div>
    </div>
  )
}

function ProductError({ error, reset }: ErrorComponentProps) {
  return (
    <div className="state-card">
      <p className="eyebrow">Product unavailable</p>
      <h2>We could not load this product</h2>
      <p>{errorMessage(error)}</p>
      <div className="state-actions">
        <button type="button" className="button" onClick={reset}>
          Try again
        </button>
        <Link to="/" className="button button-ghost">
          All categories
        </Link>
      </div>
    </div>
  )
}
