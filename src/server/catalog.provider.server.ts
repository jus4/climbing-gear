import '@tanstack/react-start/server-only'
import { z } from 'zod'
import type { Category, Offer, OfferAvailability } from '@/lib/catalog'
import { humanizeSlug } from '@/lib/format'

export const CATALOG_SERVER_SENTINEL =
  'SERVER_ONLY_CATALOG_SENTINEL_7f3c1a9e-do-not-ship-to-browser'

export type ProviderProductSummary = {
  /** Opaque product identifier; also used as the product page segment. */
  id: string
  name: string
  brand: string
  categorySlug: string
  description: string
  specs: Record<string, string>
  imageUrl?: string
  priceMin: number | null
  priceMax: number | null
  currency: string
  sourceCount: number
  updatedAt: string
}

export type ProviderProductDetail = ProviderProductSummary & {
  offers: Offer[]
}

export type ProviderCatalog = {
  updatedAt: string
  categories: Category[]
  products: ProviderProductSummary[]
}

export type CatalogProvider = {
  fetchCatalog: () => Promise<ProviderCatalog>
  fetchProduct: (id: string) => Promise<ProviderProductDetail | null>
}

const moneySchema = z.union([z.string(), z.number()]).nullish()

const manufacturerSchema = z
  .object({
    id: z.number().int(),
    name: z.string().trim().min(1).max(120),
    slug: z.string().trim().min(1).max(120),
  })
  .nullish()

const categoryRefSchema = z
  .object({
    id: z.number().int(),
    name: z.string().trim().min(1).max(120),
    slug: z.string().trim().min(1).max(120),
  })
  .nullish()

const sourceItemSchema = z.object({
  id: z.number().int(),
  source: z.object({
    id: z.number().int(),
    slug: z.string().trim().min(1).max(120),
  }),
  url: z.string().trim().min(1),
  price_min: moneySchema,
  price_max: moneySchema,
  // Legacy field kept for a staggered API rollout.
  price: moneySchema,
  currency: z.string().nullish(),
  availability: z.string().nullish(),
  sizes: z.array(z.string()).default([]),
  last_scraped_at: z.string().nullish(),
})

const productListItemSchema = z.object({
  id: z.number().int(),
  title: z.string().trim().min(1).max(255),
  image_url: z.string().nullish(),
  manufacturer: manufacturerSchema,
  category: categoryRefSchema,
  source_count: z.number().int().nonnegative().default(0),
  price_min: moneySchema,
  price_max: moneySchema,
  // Legacy field kept for a staggered API rollout.
  lowest_price: moneySchema,
  currency: z.string().nullish(),
  last_scraped_at: z.string().nullish(),
})

const productDetailSchema = productListItemSchema.extend({
  sizes: z.array(z.string()).default([]),
  sources: z.array(sourceItemSchema).default([]),
  created_at: z.string().nullish(),
  updated_at: z.string().nullish(),
})

const productListResponseSchema = z.object({
  items: z.array(productListItemSchema).default([]),
  total: z.number().int().nonnegative().default(0),
  page: z.number().int().min(1).default(1),
  per_page: z.number().int().min(1).default(24),
  pages: z.number().int().nonnegative().default(0),
})

const categoryItemSchema = z.object({
  id: z.number().int(),
  name: z.string().trim().min(1).max(120),
  slug: z.string().trim().min(1).max(120),
  product_count: z.number().int().nonnegative().default(0),
})

const categoriesResponseSchema = z.object({
  items: z.array(categoryItemSchema).default([]),
})

const tokenResponseSchema = z.object({
  access_token: z.string().min(1),
  token_type: z.string().optional(),
  expires_in: z.coerce.number().int().positive().default(3600),
})

const TOKEN_SAFETY_MARGIN_MS = 60_000
const REQUEST_TIMEOUT_MS = 15_000
const PRODUCTS_PER_PAGE = 100

function toCents(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null

  const amount = typeof value === 'number' ? value : Number.parseFloat(value)
  if (!Number.isFinite(amount)) return null

  return Math.round(amount * 100)
}

function firstPrice(
  ...values: Array<string | number | null | undefined>
): number | null {
  for (const value of values) {
    const cents = toCents(value)
    if (cents !== null) return cents
  }

  return null
}

function toIsoDate(value: string | null | undefined, fallback: string): string {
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

function parsePayload<T>(schema: z.ZodType<T>, payload: unknown, label: string): T {
  const parsed = schema.safeParse(payload)

  if (!parsed.success) {
    const issues = parsed.error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join('.') || '<root>'}: ${issue.message}`)
      .join('; ')
    throw new Error(`${label} failed validation: ${issues}`)
  }

  return parsed.data
}

function summarize(
  item: z.infer<typeof productListItemSchema>,
  fallbackUpdatedAt: string,
): ProviderProductSummary {
  const priceMin = firstPrice(item.price_min, item.lowest_price)

  return {
    id: String(item.id),
    name: item.title,
    brand: item.manufacturer?.name ?? 'Unknown',
    categorySlug: item.category?.slug ?? '',
    description: '',
    specs: {},
    imageUrl: item.image_url || undefined,
    priceMin,
    priceMax: firstPrice(item.price_max) ?? priceMin,
    currency: (item.currency ?? 'EUR').toUpperCase(),
    sourceCount: item.source_count,
    updatedAt: toIsoDate(item.last_scraped_at, fallbackUpdatedAt),
  }
}

const availabilityRank: Record<OfferAvailability, number> = {
  'in-stock': 0,
  'low-stock': 0,
  unknown: 1,
  'out-of-stock': 2,
}

function toOffers(
  items: z.infer<typeof sourceItemSchema>[],
  now: string,
): Offer[] {
  const offers: Offer[] = []
  const seenUrls = new Set<string>()

  for (const item of items) {
    const priceMin = firstPrice(item.price_min, item.price)

    if (priceMin === null) {
      console.warn(
        `[catalog] skipping source "${item.source.slug}" without a price`,
      )
      continue
    }

    if (seenUrls.has(item.url)) continue
    seenUrls.add(item.url)

    offers.push({
      sourceName: humanizeSlug(item.source.slug),
      url: item.url,
      priceMin,
      priceMax: firstPrice(item.price_max) ?? priceMin,
      currency: (item.currency ?? 'EUR').toUpperCase(),
      availability: normalizeAvailability(item.availability ?? undefined),
      sizes: item.sizes,
      lastCheckedAt: toIsoDate(item.last_scraped_at, now),
    })
  }

  offers.sort((left, right) => {
    const rank =
      availabilityRank[left.availability] - availabilityRank[right.availability]
    return rank === 0 ? left.priceMin - right.priceMin : rank
  })

  return offers
}

function priceRangeFromOffers(
  offers: Offer[],
  fallbackMin: number | null,
  fallbackMax: number | null,
): Pick<ProviderProductSummary, 'priceMin' | 'priceMax'> {
  const available = offers.filter(
    (offer) => offer.availability !== 'out-of-stock',
  )

  if (available.length === 0) {
    return { priceMin: fallbackMin, priceMax: fallbackMax }
  }

  return {
    priceMin: Math.min(...available.map((offer) => offer.priceMin)),
    priceMax: Math.max(...available.map((offer) => offer.priceMax)),
  }
}

class ApiCatalogProvider implements CatalogProvider {
  readonly kind = 'api' as const
  private readonly baseUrl: string
  private readonly password: string
  private token: { value: string; expiresAt: number } | undefined
  private tokenRequest: Promise<string> | undefined

  constructor(baseUrl: string, password: string) {
    this.baseUrl = baseUrl
    this.password = password
  }

  async fetchCatalog(): Promise<ProviderCatalog> {
    const categoriesPayload = await this.getJson('/product-categories')
    const categoriesParsed = parsePayload(
      categoriesResponseSchema,
      categoriesPayload,
      'Catalog categories response',
    )

    const categories: Category[] = categoriesParsed.items.map((category) => ({
      slug: category.slug,
      name: category.name,
      description: '',
    }))

    const firstPage = await this.getProductsPage(1)
    const pages = [firstPage]

    for (let page = 2; page <= firstPage.pages; page += 1) {
      pages.push(await this.getProductsPage(page))
    }

    const now = new Date().toISOString()
    const products: ProviderProductSummary[] = []
    const seenProducts = new Set<string>()
    const categorySlugs = new Set(categories.map((category) => category.slug))
    let newest: string | undefined

    for (const page of pages) {
      for (const item of page.items) {
        const categorySlug = item.category?.slug

        if (!categorySlug || !categorySlugs.has(categorySlug)) {
          console.warn(
            `[catalog] skipping product "${item.title}" without a known category`,
          )
          continue
        }

        const id = String(item.id)
        if (seenProducts.has(id)) continue
        seenProducts.add(id)

        const summary = summarize(item, now)
        if (
          !newest ||
          Date.parse(summary.updatedAt) > Date.parse(newest)
        ) {
          newest = summary.updatedAt
        }

        products.push(summary)
      }
    }

    return {
      updatedAt: newest ?? now,
      categories,
      products,
    }
  }

  async fetchProduct(id: string): Promise<ProviderProductDetail | null> {
    const response = await this.request(`/products/${encodeURIComponent(id)}`)

    if (response.status === 404) return null

    if (!response.ok) {
      throw new Error(
        `Catalog API product request failed with ${response.status} ${response.statusText}`,
      )
    }

    const detail = parsePayload(
      productDetailSchema,
      await response.json(),
      'Catalog product response',
    )

    const now = new Date().toISOString()
    const offers = toOffers(detail.sources, now)
    const summary = summarize(detail, now)

    return {
      ...summary,
      ...priceRangeFromOffers(offers, summary.priceMin, summary.priceMax),
      offers,
    }
  }

  private async getProductsPage(
    page: number,
  ): Promise<z.infer<typeof productListResponseSchema>> {
    const payload = await this.getJson(
      `/products?per_page=${PRODUCTS_PER_PAGE}&page=${page}`,
    )

    return parsePayload(
      productListResponseSchema,
      payload,
      'Catalog products response',
    )
  }

  private async getJson(path: string): Promise<unknown> {
    const response = await this.request(path)

    if (!response.ok) {
      throw new Error(
        `Catalog API request to ${path} failed with ${response.status} ${response.statusText}`,
      )
    }

    return response.json()
  }

  private async request(path: string): Promise<Response> {
    let response = await this.send(path, false)

    if (response.status === 401) {
      this.token = undefined
      response = await this.send(path, true)
    }

    return response
  }

  private async send(path: string, forceNewToken: boolean): Promise<Response> {
    const token = await this.getToken(forceNewToken)

    return fetch(`${this.baseUrl}${path}`, {
      headers: {
        accept: 'application/json',
        authorization: `Bearer ${token}`,
        'user-agent': 'climbing-products-catalog/1.0',
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
  }

  private async getToken(forceNewToken = false): Promise<string> {
    if (
      !forceNewToken &&
      this.token &&
      Date.now() < this.token.expiresAt
    ) {
      return this.token.value
    }

    if (!this.tokenRequest) {
      this.tokenRequest = this.login().finally(() => {
        this.tokenRequest = undefined
      })
    }

    return this.tokenRequest
  }

  private async login(): Promise<string> {
    const response = await fetch(`${this.baseUrl}/auth/token`, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'user-agent': 'climbing-products-catalog/1.0',
      },
      body: JSON.stringify({ password: this.password }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })

    if (!response.ok) {
      throw new Error(
        `Catalog API login failed with ${response.status} ${response.statusText}`,
      )
    }

    const payload = parsePayload(
      tokenResponseSchema,
      await response.json(),
      'Catalog auth response',
    )

    const ttlMs = Math.max(
      0,
      payload.expires_in * 1000 - TOKEN_SAFETY_MARGIN_MS,
    )

    this.token = {
      value: payload.access_token,
      expiresAt: Date.now() + ttlMs,
    }

    return payload.access_token
  }
}

let provider: CatalogProvider | undefined

export function getCatalogProvider(): CatalogProvider {
  if (provider) return provider

  const baseUrl = (
    process.env.CATALOG_API_URL ?? 'http://localhost:8000/api/v1'
  ).replace(/\/+$/, '')

  try {
    const url = new URL(baseUrl)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new Error('unsupported protocol')
    }
  } catch {
    throw new Error(
      `CATALOG_API_URL must be an absolute HTTP(S) URL, received "${baseUrl}"`,
    )
  }

  const password = process.env.CATALOG_API_PASSWORD
  if (!password) {
    throw new Error(
      'CATALOG_API_PASSWORD is required to authenticate against the catalog API',
    )
  }

  provider = new ApiCatalogProvider(baseUrl, password)
  return provider
}
