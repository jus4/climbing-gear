import { z } from 'zod'

export const categorySortValues = [
  'best-price',
  'price-asc',
  'price-desc',
  'name',
] as const

export type CategorySort = (typeof categorySortValues)[number]

export const categorySearchSchema = z.object({
  q: z.string().trim().max(80).catch('').default(''),
  brand: z.string().trim().max(60).catch('all').default('all'),
  sort: z.enum(categorySortValues).catch('best-price').default('best-price'),
  page: z.coerce.number().int().min(1).max(999).catch(1).default(1),
})

export type CategorySearch = z.infer<typeof categorySearchSchema>

export const categorySearchDefaults: CategorySearch = {
  q: '',
  brand: 'all',
  sort: 'best-price',
  page: 1,
}

export const homeSearchSchema = z.object({
  page: z.coerce.number().int().min(1).max(999).catch(1).optional(),
})

export type HomeSearch = z.infer<typeof homeSearchSchema>

export const homeSearchDefaults: HomeSearch = {
  page: 1,
}

export const PAGE_SIZE = 12
