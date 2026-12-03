import { Link } from '@tanstack/react-router'
import type { Category } from '@/lib/catalog'
import { categorySearchDefaults } from '@/lib/search'

export function SiteHeader({ categories }: { categories: Category[] }) {
  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link to="/" className="brand" aria-label="Summit Sources home">
          <span className="brand-mark" aria-hidden="true">
            ▲
          </span>
          <span>Summit Sources</span>
        </Link>

        <nav className="site-nav" aria-label="Primary navigation">
          {categories.map((category) => (
            <Link
              key={category.slug}
              to="/$category"
              params={{ category: category.slug }}
              search={categorySearchDefaults}
              activeProps={{ 'aria-current': 'page' }}
            >
              {category.name}
            </Link>
          ))}
          <Link to="/info" activeProps={{ 'aria-current': 'page' }}>
            Info
          </Link>
        </nav>
      </div>
    </header>
  )
}
