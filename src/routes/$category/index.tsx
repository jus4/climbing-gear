import {
  Link,
  createFileRoute,
  stripSearchParams,
  type ErrorComponentProps,
} from '@tanstack/react-router'
import { ProductCard } from '@/components/product-card'
import { Freshness } from '@/components/freshness'
import { getCategoryPage } from '@/server/catalog.functions'
import {
  categorySearchDefaults,
  categorySearchSchema,
  type CategorySearch,
} from '@/lib/search'
import { errorMessage, humanizeSlug } from '@/lib/format'

export const Route = createFileRoute('/$category/')({
  ssr: true,
  validateSearch: (search: Record<string, unknown>) =>
    categorySearchSchema.parse(search),
  search: {
    middlewares: [stripSearchParams(categorySearchDefaults)],
  },
  loaderDeps: ({ search }) => search,
  loader: ({ params, deps }) =>
    getCategoryPage({
      data: {
        category: params.category,
        ...deps,
      },
    }),
  head: ({ loaderData, params }) => {
    const name = loaderData?.category.name ?? humanizeSlug(params.category)
    const description =
      loaderData?.category.description ??
      `Browse ${name.toLowerCase()} in the Summit Sources climbing gear index.`

    return {
      meta: [
        { title: `${name} — prices across shops | Summit Sources` },
        { name: 'description', content: description },
        { property: 'og:title', content: `${name} | Summit Sources` },
        { property: 'og:description', content: description },
        { property: 'og:type', content: 'website' },
      ],
      links: [
        {
          rel: 'canonical',
          href: `/${loaderData?.category.slug ?? params.category}`,
        },
      ],
    }
  },
  component: CategoryPage,
  pendingComponent: CategoryPending,
  errorComponent: CategoryError,
})

function CategoryPage() {
  const data = Route.useLoaderData()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()

  const activeBrand = data.brands.includes(search.brand)
    ? search.brand
    : 'all'
  const hasFilters =
    search.q !== '' ||
    search.brand !== 'all' ||
    search.sort !== 'best-price' ||
    search.page !== 1
  const visibleProducts = data.products
  const pageIsPastEnd = data.products.length === 0 && data.total > 0

  const updateSearch = (patch: Partial<CategorySearch>) => {
    void navigate({
      search: (previous) => ({
        ...categorySearchDefaults,
        ...previous,
        ...patch,
      }),
    })
  }

  return (
    <div className="category-content">
      <div className="listing-toolbar">
        <Freshness
          updatedAt={data.updatedAt}
          fetchedAt={data.fetchedAt}
          label="Prices updated"
        />
        <p className="result-count" aria-live="polite">
          {data.total} {data.total === 1 ? 'product' : 'products'}
          {data.pageCount > 1 && data.page <= data.pageCount
            ? ` · page ${data.page} of ${data.pageCount}`
            : ''}
        </p>
      </div>

      <form
        className="filters"
        onSubmit={(event) => {
          event.preventDefault()
          const formData = new FormData(event.currentTarget)
          const q = String(formData.get('q') ?? '')
          updateSearch({ q, page: 1 })
        }}
      >
        <label className="field field-search">
          <span>Search</span>
          <input
            key={search.q}
            type="search"
            name="q"
            defaultValue={search.q}
            maxLength={80}
            placeholder="Search products or brands"
          />
        </label>

        <label className="field">
          <span>Brand</span>
          <select
            value={activeBrand}
            onChange={(event) =>
              updateSearch({ brand: event.target.value, page: 1 })
            }
          >
            <option value="all">All brands</option>
            {data.brands.map((brand) => (
              <option key={brand} value={brand}>
                {brand}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Sort</span>
          <select
            value={search.sort}
            onChange={(event) =>
              updateSearch({
                sort: event.target.value as CategorySearch['sort'],
                page: 1,
              })
            }
          >
            <option value="best-price">Best price</option>
            <option value="price-asc">Price: low to high</option>
            <option value="price-desc">Price: high to low</option>
            <option value="name">Name A–Z</option>
          </select>
        </label>

        <div className="filter-actions">
          <button type="submit" className="button button-small">
            Apply
          </button>
          {hasFilters ? (
            <button
              type="button"
              className="button button-ghost button-small"
              onClick={() => void navigate({ search: categorySearchDefaults })}
            >
              Reset
            </button>
          ) : null}
        </div>
      </form>

      {visibleProducts.length > 0 ? (
        <div className="product-grid">
          {visibleProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <h2>{pageIsPastEnd ? 'This page is empty' : 'No matching products'}</h2>
          <p>
            {pageIsPastEnd
              ? 'The catalog has fewer pages than this URL requested. Return to the first page to see the current products.'
              : 'Try a different search term, brand or sort order.'}
          </p>
          <button
            type="button"
            className="button button-small"
            onClick={() => void navigate({ search: categorySearchDefaults })}
          >
            Show all products
          </button>
        </div>
      )}

      {data.pageCount > 1 ? (
        <nav className="pagination" aria-label="Pagination">
          {data.page > 1 ? (
            <Link
              className="button button-ghost button-small"
              to="/$category"
              params={{ category: data.category.slug }}
              search={(previous) => ({
                ...categorySearchDefaults,
                ...previous,
                page: data.page - 1,
              })}
            >
              ← Previous
            </Link>
          ) : (
            <span className="button button-ghost button-small is-disabled">
              ← Previous
            </span>
          )}

          <span className="pagination-status">
            Page {data.page} of {data.pageCount}
          </span>

          {data.page < data.pageCount ? (
            <Link
              className="button button-ghost button-small"
              to="/$category"
              params={{ category: data.category.slug }}
              search={(previous) => ({
                ...categorySearchDefaults,
                ...previous,
                page: data.page + 1,
              })}
            >
              Next →
            </Link>
          ) : (
            <span className="button button-ghost button-small is-disabled">
              Next →
            </span>
          )}
        </nav>
      ) : null}
    </div>
  )
}

function CategoryPending() {
  return (
    <div className="category-content" aria-busy="true">
      <div className="skeleton-line skeleton-line-short" />
      <div className="filters skeleton-block" />
      <div className="product-grid">
        {Array.from({ length: 6 }, (_, index) => (
          <div className="product-card skeleton-card" key={index}>
            <div className="skeleton-media" />
            <div className="skeleton-line" />
            <div className="skeleton-line skeleton-line-short" />
          </div>
        ))}
      </div>
    </div>
  )
}

function CategoryError({ error, reset }: ErrorComponentProps) {
  return (
    <div className="state-card">
      <p className="eyebrow">Catalog unavailable</p>
      <h2>We could not load this category</h2>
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
