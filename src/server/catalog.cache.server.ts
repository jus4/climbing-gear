import '@tanstack/react-start/server-only'
import type {
  CatalogMeta,
  Category,
  CategoryPageData,
  HomeData,
  Offer,
  OffersResult,
  Product,
  ProductSummary,
} from '@/lib/catalog'
import { PAGE_SIZE, type CategorySearch } from '@/lib/search'
import {
  getCatalogProvider,
  getMockFetchCount,
  type ProviderCatalog,
  type ProviderProduct,
} from './catalog.provider.server'

const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000

type Snapshot = {
  fetchedAt: string
  updatedAt: string
  categories: Category[]
  products: ProviderProduct[]
  summaries: ProductSummary[]
}

export type RefreshResult = CatalogMeta & {
  refreshed: boolean
  mockFetches?: number
}

let snapshot: Snapshot | undefined
let pending: Promise<Snapshot> | undefined

function getTtlMs(): number {
  const configured = Number(process.env.CATALOG_CACHE_TTL_MS)
  return Number.isFinite(configured) && configured > 0
    ? configured
    : DEFAULT_TTL_MS
}

function offerTotal(offer: Offer): number {
  return offer.price + (offer.shippingCost ?? 0)
}

function bestOffer(product: ProviderProduct): Offer | undefined {
  return product.offers.reduce<Offer | undefined>((best, offer) => {
    if (!best) return offer
    return offerTotal(offer) < offerTotal(best) ? offer : best
  }, undefined)
}

function summarize(product: ProviderProduct): ProductSummary {
  const best = bestOffer(product)

  return {
    id: product.id,
    name: product.name,
    brand: product.brand,
    categorySlug: product.categorySlug,
    imageUrl: product.imageUrl,
    bestPrice: best?.price ?? null,
    currency: best?.currency ?? 'EUR',
    sourceCount: new Set(product.offers.map((offer) => offer.sourceName)).size,
    updatedAt: product.updatedAt,
  }
}

function toProduct(product: ProviderProduct): Product {
  return {
    ...summarize(product),
    description: product.description,
    specs: product.specs,
  }
}

function buildSnapshot(catalog: ProviderCatalog): Snapshot {
  return {
    fetchedAt: new Date().toISOString(),
    updatedAt: catalog.updatedAt,
    categories: catalog.categories,
    products: catalog.products,
    summaries: catalog.products.map(summarize),
  }
}

function isFresh(candidate: Snapshot): boolean {
  const fetchedAt = Date.parse(candidate.fetchedAt)
  return Number.isFinite(fetchedAt) && Date.now() - fetchedAt < getTtlMs()
}

async function fetchAndStore(): Promise<Snapshot> {
  const provider = getCatalogProvider()
  const catalog = await provider.fetchCatalog()
  const next = buildSnapshot(catalog)

  snapshot = next
  console.info(
    `[catalog] loaded ${next.products.length} products in ${next.categories.length} categories (updated ${next.updatedAt})`,
  )

  return next
}

export async function getSnapshot(): Promise<Snapshot> {
  if (snapshot && isFresh(snapshot)) {
    return snapshot
  }

  if (!pending) {
    pending = fetchAndStore().finally(() => {
      pending = undefined
    })
  }

  try {
    return await pending
  } catch (error) {
    if (snapshot) {
      console.error('[catalog] refresh failed, serving stale snapshot', error)
      return snapshot
    }
    throw error
  }
}

function metaFromSnapshot(candidate: Snapshot): CatalogMeta {
  return {
    updatedAt: candidate.updatedAt,
    fetchedAt: candidate.fetchedAt,
    productCount: candidate.products.length,
    sourceCount: new Set(
      candidate.products.flatMap((product) =>
        product.offers.map((offer) => offer.sourceName),
      ),
    ).size,
    categoryCount: candidate.categories.length,
  }
}

export async function getHomeData(): Promise<HomeData> {
  const current = await getSnapshot()

  return {
    ...metaFromSnapshot(current),
    categories: current.categories,
  }
}

export async function getCatalogMeta(): Promise<CatalogMeta> {
  return metaFromSnapshot(await getSnapshot())
}

export async function getCategory(slug: string): Promise<Category | null> {
  const current = await getSnapshot()
  const normalized = slug.trim().toLowerCase()

  return (
    current.categories.find((category) => category.slug === normalized) ?? null
  )
}

function matchesQuery(product: ProviderProduct, query: string): boolean {
  if (!query) return true

  const haystack =
    `${product.name} ${product.brand} ${product.description}`.toLowerCase()
  return haystack.includes(query)
}

function sortProducts(
  products: ProductSummary[],
  sort: CategorySearch['sort'],
): ProductSummary[] {
  const sorted = [...products]

  switch (sort) {
    case 'price-asc':
      sorted.sort(
        (left, right) =>
          (left.bestPrice ?? Number.POSITIVE_INFINITY) -
          (right.bestPrice ?? Number.POSITIVE_INFINITY),
      )
      break
    case 'price-desc':
      sorted.sort(
        (left, right) =>
          (right.bestPrice ?? Number.NEGATIVE_INFINITY) -
          (left.bestPrice ?? Number.NEGATIVE_INFINITY),
      )
      break
    case 'name':
      sorted.sort((left, right) => left.name.localeCompare(right.name))
      break
    case 'best-price':
    default:
      sorted.sort(
        (left, right) =>
          (left.bestPrice ?? Number.POSITIVE_INFINITY) -
          (right.bestPrice ?? Number.POSITIVE_INFINITY),
      )
      break
  }

  return sorted
}

export async function getCategoryPage(input: {
  category: string
  q: string
  brand: string
  sort: CategorySearch['sort']
  page: number
}): Promise<CategoryPageData | null> {
  const current = await getSnapshot()
  const category = current.categories.find(
    (candidate) => candidate.slug === input.category.toLowerCase(),
  )

  if (!category) return null

  const query = input.q.toLowerCase()
  const brand = input.brand.toLowerCase()

  const filtered = current.products.filter((product) => {
    if (product.categorySlug !== category.slug) return false
    if (brand !== 'all' && product.brand.toLowerCase() !== brand) return false
    return matchesQuery(product, query)
  })

  const brands = Array.from(
    new Set(
      current.products
        .filter((product) => product.categorySlug === category.slug)
        .map((product) => product.brand),
    ),
  ).sort((left, right) => left.localeCompare(right))

  const sorted = sortProducts(filtered.map(summarize), input.sort)
  const total = sorted.length
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const offset = (input.page - 1) * PAGE_SIZE

  return {
    category,
    products: sorted.slice(offset, offset + PAGE_SIZE),
    total,
    page: input.page,
    pageCount,
    brands,
    updatedAt: current.updatedAt,
    fetchedAt: current.fetchedAt,
  }
}

export async function getProduct(input: {
  category: string
  productId: string
}): Promise<{
  product: Product
  updatedAt: string
  fetchedAt: string
} | null> {
  const current = await getSnapshot()
  const product = current.products.find(
    (candidate) =>
      candidate.id === input.productId &&
      candidate.categorySlug === input.category.toLowerCase(),
  )

  if (!product) return null

  return {
    product: toProduct(product),
    updatedAt: current.updatedAt,
    fetchedAt: current.fetchedAt,
  }
}

export async function getOffersForProduct(
  productId: string,
): Promise<OffersResult> {
  try {
    const current = await getSnapshot()
    const product = current.products.find(
      (candidate) => candidate.id === productId,
    )

    if (!product) {
      return { status: 'error', message: 'Product not found.' }
    }

    if (getCatalogProvider().kind === 'mock') {
      const configuredDelay = Number(process.env.MOCK_OFFERS_DELAY_MS)
      const delay = Number.isFinite(configuredDelay)
        ? Math.max(0, configuredDelay)
        : 450
      await new Promise((resolve) => setTimeout(resolve, delay))
    }

    return { status: 'ok', offers: product.offers }
  } catch (error) {
    console.error('[catalog] could not load offers', error)
    return {
      status: 'error',
      message: 'The source list is temporarily unavailable. Please try again.',
    }
  }
}

export async function refreshCatalog(options: {
  force?: boolean
} = {}): Promise<RefreshResult> {
  if (pending) {
    await pending.catch(() => undefined)
  }

  if (!options.force && snapshot && isFresh(snapshot)) {
    return {
      ...metaFromSnapshot(snapshot),
      refreshed: false,
      mockFetches: getMockFetchCount(),
    }
  }

  const next = await fetchAndStore()

  return {
    ...metaFromSnapshot(next),
    refreshed: true,
    mockFetches: getMockFetchCount(),
  }
}
