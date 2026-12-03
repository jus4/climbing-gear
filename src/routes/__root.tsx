import type { ReactNode } from 'react'
import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRoute,
  type ErrorComponentProps,
} from '@tanstack/react-router'
import { SiteHeader } from '@/components/site-header'
import { SiteFooter } from '@/components/site-footer'
import { errorMessage } from '@/lib/format'
import { getCategories } from '@/server/catalog.functions'
import appCss from '../styles.css?url'

export const Route = createRootRoute({
  loader: async () => ({ categories: await getCategories() }),
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { name: 'theme-color', content: '#f4efe4' },
      {
        title: 'Summit Sources — find climbing gear across every shop',
      },
      {
        name: 'description',
        content:
          'A simple, daily-updated index of climbing shoes, ropes, harnesses and protection, with links to the shops that sell them.',
      },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
    ],
  }),
  shellComponent: RootShell,
  component: RootLayout,
  notFoundComponent: NotFound,
  errorComponent: RootError,
})

function RootShell({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}

function RootLayout() {
  const { categories } = Route.useLoaderData()

  return (
    <div className="site">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <SiteHeader categories={categories} />
      <main id="main" className="container main">
        <Outlet />
      </main>
      <SiteFooter />
    </div>
  )
}

function NotFound() {
  return (
    <section className="state-card">
      <p className="eyebrow">404</p>
      <h1>That page is not on the route</h1>
      <p>
        The category or product you are looking for does not exist in the
        current catalog. Categories change when the daily catalog updates.
      </p>
      <div className="state-actions">
        <Link to="/" className="button">
          Browse categories
        </Link>
        <Link to="/info" className="button button-ghost">
          How this works
        </Link>
      </div>
    </section>
  )
}

function RootError({ error, reset }: ErrorComponentProps) {
  return (
    <section className="state-card">
      <p className="eyebrow">Something broke</p>
      <h1>The catalog could not be loaded</h1>
      <p>{errorMessage(error)}</p>
      <div className="state-actions">
        <button type="button" className="button" onClick={reset}>
          Try again
        </button>
        <Link to="/info" className="button button-ghost">
          Read about the data
        </Link>
      </div>
    </section>
  )
}
