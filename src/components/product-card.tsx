import { Link } from '@tanstack/react-router'
import type { ProductSummary } from '@/lib/catalog'
import { formatMoney, productInitials } from '@/lib/format'

export function ProductCard({ product }: { product: ProductSummary }) {
  const productLink = (
    <Link
      to="/$category/$productId"
      params={{ category: product.categorySlug, productId: product.id }}
    >
      {product.name}
    </Link>
  )

  return (
    <article className="product-card">
      <div className="product-media" aria-hidden="true">
        {product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt=""
            loading="lazy"
            decoding="async"
            width={640}
            height={420}
          />
        ) : (
          <span className="product-placeholder">
            {productInitials(product.name)}
          </span>
        )}
      </div>

      <div className="product-body">
        <p className="product-brand">{product.brand}</p>
        <h3 className="product-name">{productLink}</h3>

        <div className="product-meta">
          <span className="product-price">
            {product.bestPrice === null ? (
              'No current offers'
            ) : (
              <>
                <span className="muted">from </span>
                {formatMoney(product.bestPrice, product.currency)}
              </>
            )}
          </span>
          <span className="source-count">
            {product.sourceCount}{' '}
            {product.sourceCount === 1 ? 'shop' : 'shops'}
          </span>
        </div>
      </div>
    </article>
  )
}
