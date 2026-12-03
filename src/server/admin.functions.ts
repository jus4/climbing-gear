import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import type { CatalogMeta } from '@/lib/catalog'
import {
  isAdminAuthenticated,
  isAdminConfigured,
  loginAdmin,
  logoutAdmin,
  type AdminLoginResult,
} from './admin.auth.server'
import {
  getCatalogMeta as readCatalogMeta,
  refreshCatalog,
} from './catalog.cache.server'

export type AdminState = {
  configured: boolean
  authenticated: boolean
  meta: CatalogMeta | null
}

export type AdminRefreshResult =
  | {
      ok: true
      result: Awaited<ReturnType<typeof refreshCatalog>>
    }
  | { ok: false; error: string }

const loginInputSchema = z.object({
  password: z.string().min(1).max(256),
})

export const getAdminState = createServerFn({ method: 'GET' }).handler(
  async (): Promise<AdminState> => {
    const configured = isAdminConfigured()
    const authenticated = isAdminAuthenticated()

    let meta: CatalogMeta | null = null

    if (authenticated) {
      try {
        meta = await readCatalogMeta()
      } catch (error) {
        console.error('[admin] catalog metadata unavailable', error)
      }
    }

    return { configured, authenticated, meta }
  },
)

export const adminLogin = createServerFn({ method: 'POST' })
  .validator(loginInputSchema)
  .handler(async ({ data }): Promise<AdminLoginResult> => {
    return loginAdmin(data.password)
  })

export const adminLogout = createServerFn({ method: 'POST' }).handler(
  async () => {
    logoutAdmin()
    return { ok: true as const }
  },
)

export const adminRefresh = createServerFn({ method: 'POST' }).handler(
  async (): Promise<AdminRefreshResult> => {
    if (!isAdminAuthenticated()) {
      return { ok: false, error: 'Unauthorized.' }
    }

    try {
      return { ok: true, result: await refreshCatalog({ force: true }) }
    } catch (error) {
      console.error('[admin] catalog refresh failed', error)

      return {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : 'The catalog refresh failed.',
      }
    }
  },
)
