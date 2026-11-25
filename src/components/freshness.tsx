import { formatDate } from '@/lib/format'

export function Freshness({
  updatedAt,
  fetchedAt,
  label = 'Catalog updated',
}: {
  updatedAt: string
  fetchedAt: string
  label?: string
}) {
  return (
    <p className="freshness">
      <span className="freshness-dot" aria-hidden="true" />
      <span>
        {label} <time dateTime={updatedAt}>{formatDate(updatedAt)}</time>
      </span>
      <span className="freshness-separator" aria-hidden="true">
        ·
      </span>
      <span className="muted">Fetched {formatDate(fetchedAt)}</span>
    </p>
  )
}
