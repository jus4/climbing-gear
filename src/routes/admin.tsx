import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'
import { Freshness } from '@/components/freshness'
import {
  adminLogin,
  adminLogout,
  adminRefresh,
  getAdminState,
} from '@/server/admin.functions'

export const Route = createFileRoute('/admin')({
  ssr: true,
  loader: () => getAdminState(),
  head: () => ({
    meta: [
      { title: 'Catalog admin | Summit Sources' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
  }),
  component: AdminPage,
})

function AdminPage() {
  const state = Route.useLoaderData()
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  if (!state.configured) {
    return (
      <article className="prose-page">
        <p className="eyebrow">Restricted</p>
        <h1>Catalog admin</h1>
        <div className="callout callout-warning" role="status">
          <strong>Admin access is not configured.</strong>
          <p>
            Set <code>CATALOG_ADMIN_PASSWORD</code> and{' '}
            <code>CATALOG_ADMIN_SECRET</code> in the server environment to
            enable this page.
          </p>
        </div>
      </article>
    )
  }

  if (!state.authenticated) {
    async function handleLogin(event: FormEvent<HTMLFormElement>) {
      event.preventDefault()
      setError('')
      setNotice('')
      setPending(true)

      const formData = new FormData(event.currentTarget)
      const password = String(formData.get('password') ?? '')

      try {
        const result = await adminLogin({ data: { password } })

        if (!result.ok) {
          setError(result.error)
          return
        }

        await router.invalidate()
      } catch {
        setError('Sign-in failed. Please try again.')
      } finally {
        setPending(false)
      }
    }

    return (
      <article className="prose-page">
        <p className="eyebrow">Restricted</p>
        <h1>Catalog admin</h1>
        <p className="lede">
          Sign in to refresh the catalog snapshot. This does not trigger shop
          scraping.
        </p>

        <form className="admin-form" onSubmit={handleLogin}>
          <label className="field">
            <span>Admin password</span>
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              required
              disabled={pending}
            />
          </label>

          <div className="filter-actions">
            <button type="submit" className="button" disabled={pending}>
              {pending ? 'Signing in…' : 'Sign in'}
            </button>
          </div>
        </form>

        {error ? (
          <div className="callout callout-warning" role="alert">
            <strong>Could not sign in.</strong>
            <p>{error}</p>
          </div>
        ) : null}
      </article>
    )
  }

  async function handleRefresh() {
    setError('')
    setNotice('')
    setPending(true)

    try {
      const result = await adminRefresh()

      if (!result.ok) {
        setError(result.error)
        return
      }

      const { productCount, sourceCount, categoryCount, updatedAt } =
        result.result

      await router.invalidate()
      setNotice(
        `Refreshed ${productCount} products, ${sourceCount} shop listings and ${categoryCount} categories. Upstream update: ${updatedAt}.`,
      )
    } catch {
      setError('The refresh request failed. Please try again.')
    } finally {
      setPending(false)
    }
  }

  async function handleLogout() {
    setPending(true)

    try {
      await adminLogout()
      await router.invalidate()
    } finally {
      setPending(false)
    }
  }

  return (
    <article className="prose-page">
      <p className="eyebrow">Restricted</p>
      <h1>Catalog admin</h1>
      <p className="lede">
        Refresh the frontend catalog snapshot from the notification-service
        API. Shop scraping is managed separately in the backend.
      </p>

      {state.meta ? (
        <Freshness
          updatedAt={state.meta.updatedAt}
          fetchedAt={state.meta.fetchedAt}
          label="Catalog last updated"
        />
      ) : (
        <div className="callout callout-warning" role="status">
          <strong>No catalog snapshot is loaded.</strong>
          <p>Use the refresh button to load it.</p>
        </div>
      )}

      {state.meta ? (
        <dl className="spec-list">
          <div>
            <dt>Products</dt>
            <dd>{state.meta.productCount}</dd>
          </div>
          <div>
            <dt>Shop listings</dt>
            <dd>{state.meta.sourceCount}</dd>
          </div>
          <div>
            <dt>Categories</dt>
            <dd>{state.meta.categoryCount}</dd>
          </div>
        </dl>
      ) : null}

      <div className="state-actions">
        <button
          type="button"
          className="button"
          onClick={handleRefresh}
          disabled={pending}
        >
          {pending ? 'Refreshing…' : 'Refresh catalog now'}
        </button>
        <button
          type="button"
          className="button button-ghost"
          onClick={handleLogout}
          disabled={pending}
        >
          Sign out
        </button>
      </div>

      {error ? (
        <div className="callout callout-warning" role="alert">
          <strong>Refresh failed.</strong>
          <p>{error}</p>
        </div>
      ) : null}

      {notice ? (
        <div className="callout" role="status">
          <strong>Catalog refreshed.</strong>
          <p>{notice}</p>
        </div>
      ) : null}
    </article>
  )
}
