import { Link } from '@tanstack/react-router'
import type { Category } from '@/lib/catalog'
import { categorySearchDefaults } from '@/lib/search'

export function CategoryGrid({ categories }: { categories: Category[] }) {
  return (
    <div className="category-grid">
      {categories.map((category, index) => (
        <Link
          key={category.slug}
          to="/$category"
          params={{ category: category.slug }}
          search={categorySearchDefaults}
          className="category-card"
        >
          <span className="category-index" aria-hidden="true">
            {String(index + 1).padStart(2, '0')}
          </span>
          <span className="category-copy">
            <span className="category-name">{category.name}</span>
            <span className="category-description">{category.description}</span>
          </span>
          <span className="category-arrow" aria-hidden="true">
            →
          </span>
        </Link>
      ))}
    </div>
  )
}
