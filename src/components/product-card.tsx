import { Link } from '@tanstack/react-router'
import type { ProductSummary } from '@/lib/catalog'
import { formatMoneyRange, productInitials } from '@/lib/format'

export function ProductCard({ product }: { product: ProductSummary }) {
  const hasPriceRange =
    product.priceMin !== null &&
    product.priceMax !== null &&
    product.priceMax !== product.priceMin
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
            {product.priceMin === null ? (
              'No current offers'
            ) : (
              <>
                {hasPriceRange ? <span className="muted">from </span> : null}
                {formatMoneyRange(
                  product.priceMin,
                  product.priceMax,
                  product.currency,
                )}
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
