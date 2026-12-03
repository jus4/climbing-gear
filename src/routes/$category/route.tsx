import { Link, Outlet, createFileRoute, notFound } from '@tanstack/react-router'
import { getCategory } from '@/server/catalog.functions'
import { humanizeSlug } from '@/lib/format'

export const Route = createFileRoute('/$category')({
  ssr: true,
  beforeLoad: async ({ params }) => {
    const category = await getCategory({ data: { category: params.category } })

    if (!category) {
      throw notFound()
    }

    return { category }
  },
  head: ({ params }) => ({
    meta: [
      {
        title: `${humanizeSlug(params.category)} — Summit Sources`,
      },
    ],
  }),
  component: CategoryLayout,
})

function CategoryLayout() {
  const { category } = Route.useRouteContext()

  return (
    <section className="category-shell">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link to="/">Home</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{category.name}</span>
      </nav>

      <header className="category-hero">
        <p className="eyebrow">Category</p>
        <h1>{category.name}</h1>
        {category.description ? (
          <p className="lede">{category.description}</p>
        ) : null}
      </header>

      <Outlet />
    </section>
  )
}
