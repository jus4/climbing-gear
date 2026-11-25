import { createServerFn } from '@tanstack/react-start'
import { setResponseHeaders } from '@tanstack/react-start/server'
import { notFound } from '@tanstack/react-router'
import { z } from 'zod'
import {
  getCatalogMeta as readCatalogMeta,
  getCategory as readCategory,
  getCategoryPage as readCategoryPage,
  getHomeData,
  getOffersForProduct,
  getProduct as readProduct,
} from './catalog.cache.server'
import { categorySortValues } from '@/lib/search'

// Inputs from the URL are intentionally lenient. Unknown or malformed slugs
// should produce a 404/empty result, not a server-function validation error.
const slugSchema = z.string().trim().min(1).max(120)
const productIdSchema = z.string().trim().min(1).max(160)

const categoryInputSchema = z.object({
  category: slugSchema,
})

const categoryPageInputSchema = z.object({
  category: slugSchema,
  q: z.string().trim().max(80).default(''),
  brand: z.string().trim().max(60).default('all'),
  sort: z.enum([...categorySortValues]).default('best-price'),
  page: z.number().int().min(1).max(999).default(1),
})

const productInputSchema = z.object({
  category: slugSchema,
  productId: productIdSchema,
})

const offersInputSchema = z.object({
  productId: productIdSchema,
})

function setCatalogPageCacheHeaders(): void {
  setResponseHeaders(
    new Headers({
      'Cache-Control':
        'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400',
    }),
  )
}

export const getHome = createServerFn({ method: 'GET' }).handler(async () => {
  setCatalogPageCacheHeaders()
  return getHomeData()
})

export const getCatalogMeta = createServerFn({ method: 'GET' }).handler(
  async () => {
    try {
      return await readCatalogMeta()
    } catch (error) {
      // The info page should still render if the catalog is cold and the
      // upstream API is temporarily unavailable.
      console.error('[catalog] metadata unavailable', error)
      return null
    }
  },
)

export const getCategory = createServerFn({ method: 'GET' })
  .validator(categoryInputSchema)
  .handler(async ({ data }) => readCategory(data.category))

export const getCategoryPage = createServerFn({ method: 'GET' })
  .validator(categoryPageInputSchema)
  .handler(async ({ data }) => {
    setCatalogPageCacheHeaders()

    const result = await readCategoryPage(data)

    if (!result) {
      throw notFound()
    }

    return result
  })

export const getProduct = createServerFn({ method: 'GET' })
  .validator(productInputSchema)
  .handler(async ({ data }) => {
    setCatalogPageCacheHeaders()

    const result = await readProduct(data)

    if (!result) {
      throw notFound()
    }

    return result
  })

export const getOffers = createServerFn({ method: 'GET' })
  .validator(offersInputSchema)
  .handler(async ({ data }) => getOffersForProduct(data.productId))
