export type Category = {
  slug: string
  name: string
  description: string
}

export type OfferAvailability =
  | 'in-stock'
  | 'low-stock'
  | 'out-of-stock'
  | 'unknown'

export type Offer = {
  sourceName: string
  url: string
  priceMin: number
  priceMax: number
  currency: string
  availability: OfferAvailability
  sizes: string[]
  condition?: string
  lastCheckedAt: string
}

export type ProductSummary = {
  /** Stable product identifier, also used as the URL segment. */
  id: string
  name: string
  brand: string
  categorySlug: string
  imageUrl?: string
  priceMin: number | null
  priceMax: number | null
  currency: string
  sourceCount: number
  updatedAt: string
}

export type Product = ProductSummary & {
  description: string
  specs: Record<string, string>
}

export type CatalogMeta = {
  updatedAt: string
  fetchedAt: string
  productCount: number
  sourceCount: number
  categoryCount: number
}

export type HomeData = {
  products: ProductSummary[]
  total: number
  page: number
  pageCount: number
  updatedAt: string
  fetchedAt: string
}

export type CategoryPageData = {
  category: Category
  products: ProductSummary[]
  total: number
  page: number
  pageCount: number
  brands: string[]
  updatedAt: string
  fetchedAt: string
}

export type OffersResult =
  | { status: 'ok'; offers: Offer[] }
  | { status: 'error'; message: string }
