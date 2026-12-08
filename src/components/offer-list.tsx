import type { Offer, OffersResult } from '@/lib/catalog'
import { formatDate, formatMoneyRange } from '@/lib/format'

const availabilityLabels: Record<Offer['availability'], string> = {
  'in-stock': 'In stock',
  'low-stock': 'Low stock',
  'out-of-stock': 'Out of stock',
  unknown: 'Check shop',
}

export function OfferList({ result }: { result: OffersResult }) {
  if (result.status === 'error') {
    return (
      <div className="callout callout-warning" role="status">
        <strong>Source list unavailable.</strong>
        <p>{result.message}</p>
        <p className="muted">
          The product information above is still valid. Reload the page to
          retry the shop list.
        </p>
      </div>
    )
  }

  if (result.offers.length === 0) {
    return (
      <div className="callout" role="status">
        <strong>No current offers.</strong>
        <p>
          This product has no active shop links right now. Check back after the
          next daily update.
        </p>
      </div>
    )
  }

  const bestOffer = result.offers.find(
    (offer) => offer.availability !== 'out-of-stock',
  )

  return (
    <div className="offer-table-wrap">
      <table className="offer-table">
        <caption className="visually-hidden">
          Shops currently listing this product
        </caption>
        <thead>
          <tr>
            <th scope="col">Shop</th>
            <th scope="col">Price</th>
            <th scope="col">Availability</th>
            <th scope="col">Checked</th>
            <th scope="col">
              <span className="visually-hidden">Link</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {result.offers.map((offer) => (
            <tr key={`${offer.sourceName}-${offer.url}`}>
              <td>
                <span className="offer-source">{offer.sourceName}</span>
                {offer === bestOffer ? (
                  <span className="best-price-badge">Best price</span>
                ) : null}
                {offer.condition ? (
                  <span className="offer-condition">{offer.condition}</span>
                ) : null}
                {offer.sizes.length > 0 && offer.availability !== 'out-of-stock' ? (
                  <span className="offer-sizes">
                    <span className="offer-sizes-label">Sizes</span>
                    {offer.sizes.join(', ')}
                  </span>
                ) : null}
              </td>
              <td>
                <span className="offer-price">
                  {formatMoneyRange(
                    offer.priceMin,
                    offer.priceMax,
                    offer.currency,
                  )}
                </span>
              </td>
              <td>
                <span
                  className={`availability availability-${offer.availability}`}
                >
                  {availabilityLabels[offer.availability]}
                </span>
              </td>
              <td>
                <time dateTime={offer.lastCheckedAt}>
                  {formatDate(offer.lastCheckedAt)}
                </time>
              </td>
              <td className="offer-action">
                <a
                  className="button button-small"
                  href={offer.url}
                  target="_blank"
                  rel="sponsored nofollow noopener noreferrer"
                >
                  Visit shop
                  <span className="visually-hidden">
                    {' '}
                    (opens in a new tab)
                  </span>
                </a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function OfferListFallback() {
  return (
    <div className="offer-skeleton" role="status" aria-live="polite">
      <span className="visually-hidden">Loading shop offers…</span>
      <div className="skeleton-line skeleton-line-wide" />
      <div className="skeleton-line" />
      <div className="skeleton-line skeleton-line-short" />
      <p className="muted">
        Checking the external shops for current prices and stock…
      </p>
    </div>
  )
}
