import '@tanstack/react-start/server-only'
import type {
  CatalogMeta,
  Category,
  CategoryPageData,
  HomeData,
  OffersResult,
  Product,
  ProductSummary,
} from '@/lib/catalog'
import { PAGE_SIZE, type CategorySearch } from '@/lib/search'
import {
  getCatalogProvider,
  type ProviderProductDetail,
  type ProviderProductSummary,
  type ProviderCatalog,
} from './catalog.provider.server'

const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000

type Snapshot = {
  fetchedAt: string
  updatedAt: string
  categories: Category[]
  products: ProviderProductSummary[]
}

type CacheEntry<T> = {
  expiresAt: number
  value: T
}

export type RefreshResult = CatalogMeta & {
  refreshed: boolean
}

let snapshot: Snapshot | undefined
let pending: Promise<Snapshot> | undefined

const productCache = new Map<string, CacheEntry<ProviderProductDetail>>()
const productPending = new Map<string, Promise<ProviderProductDetail>>()

function getTtlMs(): number {
  const configured = Number(process.env.CATALOG_CACHE_TTL_MS)
  return Number.isFinite(configured) && configured > 0
    ? configured
    : DEFAULT_TTL_MS
}

function buildSnapshot(catalog: ProviderCatalog): Snapshot {
  return {
    fetchedAt: new Date().toISOString(),
    updatedAt: catalog.updatedAt,
    categories: catalog.categories,
    products: catalog.products,
  }
}

function isFresh(candidate: Snapshot): boolean {
  const fetchedAt = Date.parse(candidate.fetchedAt)
  return Number.isFinite(fetchedAt) && Date.now() - fetchedAt < getTtlMs()
}

function clearDerivedCaches(): void {
  productCache.clear()
}

async function fetchAndStore(): Promise<Snapshot> {
  const provider = getCatalogProvider()
  const catalog = await provider.fetchCatalog()
  const next = buildSnapshot(catalog)

  snapshot = next
  clearDerivedCaches()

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

async function loadProduct(id: string): Promise<ProviderProductDetail> {
  const cached = productCache.get(id)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value
  }

  const existing = productPending.get(id)
  if (existing) return existing

  const request = getCatalogProvider()
    .fetchProduct(id)
    .then((detail) => {
      if (!detail) {
        throw new Error(`Product ${id} was not found in the catalog API`)
      }

      productCache.set(id, {
        value: detail,
        expiresAt: Date.now() + getTtlMs(),
      })

      return detail
    })
    .finally(() => {
      productPending.delete(id)
    })

  productPending.set(id, request)
  return request
}

function metaFromSnapshot(candidate: Snapshot): CatalogMeta {
  return {
    updatedAt: candidate.updatedAt,
    fetchedAt: candidate.fetchedAt,
    productCount: candidate.products.length,
    sourceCount: candidate.products.reduce(
      (total, product) => total + product.sourceCount,
      0,
    ),
    categoryCount: candidate.categories.length,
  }
}

export async function getHomeData(page: number): Promise<HomeData> {
  const current = await getSnapshot()
  const total = current.products.length
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const safePage = Math.min(Math.max(1, page), pageCount)
  const offset = (safePage - 1) * PAGE_SIZE

  return {
    products: current.products.slice(offset, offset + PAGE_SIZE),
    total,
    page: safePage,
    pageCount,
    updatedAt: current.updatedAt,
    fetchedAt: current.fetchedAt,
  }
}

export async function getCatalogMeta(): Promise<CatalogMeta> {
  return metaFromSnapshot(await getSnapshot())
}

export async function getCategories(): Promise<Category[]> {
  return (await getSnapshot()).categories
}

export async function getCategory(slug: string): Promise<Category | null> {
  const current = await getSnapshot()
  const normalized = slug.trim().toLowerCase()

  return (
    current.categories.find((category) => category.slug === normalized) ?? null
  )
}

function matchesQuery(product: ProviderProductSummary, query: string): boolean {
  if (!query) return true

  const haystack = `${product.name} ${product.brand}`.toLowerCase()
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
          (left.priceMin ?? Number.POSITIVE_INFINITY) -
          (right.priceMin ?? Number.POSITIVE_INFINITY),
      )
      break
    case 'price-desc':
      sorted.sort((left, right) => {
        const leftMax = left.priceMax ?? left.priceMin
        const rightMax = right.priceMax ?? right.priceMin

        if (leftMax === null) return rightMax === null ? 0 : 1
        if (rightMax === null) return -1
        return rightMax - leftMax
      })
      break
    case 'name':
      sorted.sort((left, right) => left.name.localeCompare(right.name))
      break
    case 'best-price':
    default:
      sorted.sort(
        (left, right) =>
          (left.priceMin ?? Number.POSITIVE_INFINITY) -
          (right.priceMin ?? Number.POSITIVE_INFINITY),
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

  const sorted = sortProducts(filtered, input.sort)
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
  const summary = current.products.find(
    (candidate) =>
      candidate.id === input.productId &&
      candidate.categorySlug === input.category.toLowerCase(),
  )

  if (!summary) return null

  const detail = await loadProduct(summary.id)

  if (detail.categorySlug !== summary.categorySlug) return null

  const { offers: _offers, ...product } = detail

  return {
    product,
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

    const detail = await loadProduct(product.id)
    return { status: 'ok', offers: detail.offers }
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
    }
  }

  const next = await fetchAndStore()

  return {
    ...metaFromSnapshot(next),
    refreshed: true,
  }
}
