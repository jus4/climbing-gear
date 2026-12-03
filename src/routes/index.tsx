import { Link, createFileRoute, stripSearchParams } from '@tanstack/react-router'
import { ProductCard } from '@/components/product-card'
import { getHome } from '@/server/catalog.functions'
import { homeSearchDefaults, homeSearchSchema } from '@/lib/search'

export const Route = createFileRoute('/')({
  ssr: true,
  validateSearch: (search: Record<string, unknown>) =>
    homeSearchSchema.parse(search),
  search: {
    middlewares: [stripSearchParams(homeSearchDefaults)],
  },
  loaderDeps: ({ search }) => ({ page: search.page ?? 1 }),
  loader: ({ deps }) => getHome({ data: { page: deps.page } }),
  head: () => ({
    meta: [
      { title: 'Summit Sources' },
      {
        name: 'description',
        content: 'A daily index of climbing gear and the shops that sell it.',
      },
    ],
  }),
  component: HomePage,
})

function HomePage() {
  const data = Route.useLoaderData()

  return (
    <>
      {data.products.length > 0 ? (
        <div className="product-grid">
          {data.products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <p className="muted">No products yet.</p>
      )}

      {data.pageCount > 1 ? (
        <nav className="pagination" aria-label="Pagination">
          {data.page > 1 ? (
            <Link
              className="button button-ghost button-small"
              to="/"
              search={{ page: data.page - 1 }}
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
              to="/"
              search={{ page: data.page + 1 }}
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
    </>
  )
}
