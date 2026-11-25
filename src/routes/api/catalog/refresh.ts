import { createFileRoute } from '@tanstack/react-router'
import { refreshCatalog } from '@/server/catalog.cache.server'
import { isValidRefreshToken } from '@/server/catalog.auth.server'

export const Route = createFileRoute('/api/catalog/refresh')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isValidRefreshToken(request.headers.get('authorization') ?? '')) {
          return Response.json(
            { error: 'Unauthorized' },
            { status: 401, headers: { 'Cache-Control': 'no-store' } },
          )
        }

        const force = new URL(request.url).searchParams.get('force') === '1'

        try {
          const result = await refreshCatalog({ force })
          return Response.json(result, {
            status: 200,
            headers: { 'Cache-Control': 'no-store' },
          })
        } catch (error) {
          return Response.json(
            {
              refreshed: false,
              error:
                error instanceof Error
                  ? error.message
                  : 'Catalog refresh failed',
            },
            { status: 502, headers: { 'Cache-Control': 'no-store' } },
          )
        }
      },
      GET: async () => {
        return Response.json(
          { error: 'Use POST to refresh the catalog.' },
          {
            status: 405,
            headers: { Allow: 'POST', 'Cache-Control': 'no-store' },
          },
        )
      },
    },
  },
})
