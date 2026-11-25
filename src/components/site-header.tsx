import { Link } from '@tanstack/react-router'

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link to="/" className="brand" aria-label="Summit Sources home">
          <span className="brand-mark" aria-hidden="true">
            ▲
          </span>
          <span>Summit Sources</span>
        </Link>

        <nav className="site-nav" aria-label="Primary navigation">
          <Link
            to="/"
            activeOptions={{ exact: true }}
            activeProps={{ 'aria-current': 'page' }}
          >
            Home
          </Link>
          <Link to="/info" activeProps={{ 'aria-current': 'page' }}>
            Info
          </Link>
        </nav>
      </div>
    </header>
  )
}
