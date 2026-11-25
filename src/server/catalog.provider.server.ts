import '@tanstack/react-start/server-only'
import { z } from 'zod'
import type { Category, Offer, OfferAvailability } from '@/lib/catalog'
import { mockCatalog } from './fixtures/catalog'

export const CATALOG_SERVER_SENTINEL =
  'SERVER_ONLY_CATALOG_SENTINEL_7f3c1a9e-do-not-ship-to-browser'

export type ProviderProduct = {
  /** URL-safe product identifier; also used as the product page segment. */
  id: string
  name: string
  brand: string
  categorySlug: string
  description: string
  specs: Record<string, string>
  imageUrl?: string
  updatedAt: string
  offers: Offer[]
}

export type ProviderCatalog = {
  updatedAt: string
  categories: Category[]
  products: ProviderProduct[]
}

export type CatalogProviderKind = 'mock' | 'http'

export type CatalogProvider = {
  kind: CatalogProviderKind
  fetchCatalog: () => Promise<ProviderCatalog>
}

const httpUrlSchema = z.string().refine((value) => {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}, 'Expected an absolute HTTP(S) URL')

const timestampSchema = z.string().min(1)

const externalOfferSchema = z.object({
  sourceName: z.string().trim().min(1).max(80),
  url: httpUrlSchema,
  price: z.coerce.number().int().nonnegative(),
  currency: z.string().trim().min(3).max(3).default('EUR'),
  availability: z.string().max(40).optional(),
  shippingCost: z.coerce.number().int().nonnegative().optional(),
  condition: z.string().trim().max(40).optional(),
  lastCheckedAt: timestampSchema.optional(),
})

const externalProductSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Product id must be a URL-safe slug'),
  name: z.string().trim().min(1).max(160),
  brand: z.string().trim().min(1).max(80),
  categorySlug: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Category slug must be URL-safe'),
  description: z.string().trim().max(4000).default(''),
  specs: z.record(z.string(), z.string()).default({}),
  imageUrl: httpUrlSchema.optional(),
  updatedAt: timestampSchema.optional(),
  offers: z.array(externalOfferSchema).max(30).default([]),
})

const externalCategorySchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Category slug must be URL-safe'),
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).default(''),
})

const externalCatalogSchema = z.object({
  updatedAt: timestampSchema,
  categories: z.array(externalCategorySchema).min(1).max(100),
  products: z.array(externalProductSchema).max(5000),
})

function toIsoDate(value: string | undefined, fallback: string): string {
  if (!value) return fallback

  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? fallback : date.toISOString()
}

function normalizeAvailability(value: string | undefined): OfferAvailability {
  const normalized = (value ?? '')
    .toLowerCase()
    .replaceAll('_', '-')
    .replace(/\s+/g, ' ')
    .trim()

  if (
    ['out-of-stock', 'out of stock', 'sold-out', 'sold out', 'unavailable', 'discontinued'].some(
      (candidate) => normalized.includes(candidate),
    )
  ) {
    return 'out-of-stock'
  }

  if (
    ['low-stock', 'low stock', 'few left', 'almost gone'].some((candidate) =>
      normalized.includes(candidate),
    )
  ) {
    return 'low-stock'
  }

  if (
    ['in-stock', 'instock', 'in stock', 'available'].some((candidate) =>
      normalized.includes(candidate),
    )
  ) {
    return 'in-stock'
  }

  return 'unknown'
}

function normalizeCatalog(
  raw: z.infer<typeof externalCatalogSchema>,
): ProviderCatalog {
  const catalogUpdatedAt = toIsoDate(raw.updatedAt, new Date().toISOString())
  const categories: Category[] = []
  const categorySlugs = new Set<string>()

  for (const category of raw.categories) {
    if (categorySlugs.has(category.slug)) {
      console.warn(`[catalog] skipping duplicate category "${category.slug}"`)
      continue
    }

    categorySlugs.add(category.slug)
    categories.push({
      slug: category.slug,
      name: category.name,
      description: category.description,
    })
  }

  const products: ProviderProduct[] = []
  const seenProducts = new Set<string>()

  for (const product of raw.products) {
    if (!categorySlugs.has(product.categorySlug)) {
      console.warn(
        `[catalog] skipping product "${product.id}" with unknown category "${product.categorySlug}"`,
      )
      continue
    }

    if (seenProducts.has(product.id)) {
      console.warn(`[catalog] skipping duplicate product "${product.id}"`)
      continue
    }

    seenProducts.add(product.id)

    const offers: Offer[] = []
    const seenUrls = new Set<string>()

    for (const offer of product.offers) {
      if (seenUrls.has(offer.url)) continue
      seenUrls.add(offer.url)

      offers.push({
        sourceName: offer.sourceName,
        url: offer.url,
        price: offer.price,
        currency: offer.currency.toUpperCase(),
        availability: normalizeAvailability(offer.availability),
        shippingCost: offer.shippingCost,
        condition: offer.condition,
        lastCheckedAt: toIsoDate(
          offer.lastCheckedAt,
          product.updatedAt
            ? toIsoDate(product.updatedAt, catalogUpdatedAt)
            : catalogUpdatedAt,
        ),
      })
    }

    offers.sort(
      (left, right) =>
        left.price + (left.shippingCost ?? 0) -
        (right.price + (right.shippingCost ?? 0)),
    )

    products.push({
      id: product.id,
      name: product.name,
      brand: product.brand,
      categorySlug: product.categorySlug,
      description: product.description,
      specs: product.specs,
      imageUrl: product.imageUrl,
      updatedAt: toIsoDate(product.updatedAt, catalogUpdatedAt),
      offers,
    })
  }

  return {
    updatedAt: catalogUpdatedAt,
    categories,
    products,
  }
}

function parseCatalog(payload: unknown): ProviderCatalog {
  const parsed = externalCatalogSchema.safeParse(payload)

  if (!parsed.success) {
    const issues = parsed.error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join('.') || '<root>'}: ${issue.message}`)
      .join('; ')
    throw new Error(`Catalog API response failed validation: ${issues}`)
  }

  return normalizeCatalog(parsed.data)
}

class MockCatalogProvider implements CatalogProvider {
  readonly kind = 'mock' as const
  private fetchCount = 0

  async fetchCatalog(): Promise<ProviderCatalog> {
    this.fetchCount += 1
    console.info(`[catalog] mock fetch #${this.fetchCount}`)

    // Keep a small delay so local development exercises pending and
    // streaming states instead of resolving everything synchronously.
    await new Promise((resolve) => setTimeout(resolve, 180))

    return parseCatalog(mockCatalog)
  }

  getFetchCount(): number {
    return this.fetchCount
  }
}

class HttpCatalogProvider implements CatalogProvider {
  readonly kind = 'http' as const
  private readonly url: string
  private readonly token?: string

  constructor(url: string, token?: string) {
    this.url = url
    this.token = token
  }

  async fetchCatalog(): Promise<ProviderCatalog> {
    const headers = new Headers({
      accept: 'application/json',
      'user-agent': 'climbing-products-catalog/1.0',
    })

    if (this.token) {
      headers.set('authorization', `Bearer ${this.token}`)
    }

    const response = await fetch(this.url, {
      headers,
      signal: AbortSignal.timeout(10_000),
    })

    if (!response.ok) {
      throw new Error(
        `Catalog API request failed with ${response.status} ${response.statusText}`,
      )
    }

    return parseCatalog(await response.json())
  }
}

let provider: CatalogProvider | undefined

export function getCatalogProvider(): CatalogProvider {
  if (provider) return provider

  const mode =
    process.env.CATALOG_PROVIDER ??
    (process.env.CATALOG_API_URL ? 'http' : 'mock')

  if (mode === 'mock') {
    provider = new MockCatalogProvider()
    return provider
  }

  if (mode !== 'http') {
    throw new Error(
      `Unsupported CATALOG_PROVIDER "${mode}". Expected "mock" or "http".`,
    )
  }

  const url = process.env.CATALOG_API_URL
  if (!url) {
    throw new Error('CATALOG_API_URL is required when CATALOG_PROVIDER=http')
  }

  provider = new HttpCatalogProvider(url, process.env.CATALOG_API_TOKEN)
  return provider
}

export function getMockFetchCount(): number | undefined {
  return provider instanceof MockCatalogProvider
    ? provider.getFetchCount()
    : undefined
}
