import { Link } from '@tanstack/react-router'

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div>
          <p className="footer-brand">Summit Sources</p>
          <p className="muted">
            A simple index of climbing gear and the shops that sell it. We do
            not sell products or process orders.
          </p>
        </div>

        <div className="footer-links">
          <Link to="/info">How this works</Link>
          <a
            href="https://example.com/contact"
            rel="noopener noreferrer"
            target="_blank"
          >
            Contact
          </a>
        </div>
      </div>

      <div className="container footer-disclosure">
        <p>
          Some outbound links may be affiliate links. Prices and availability
          are indicative and can change; the external shop is always the
          authoritative source.
        </p>
      </div>
    </footer>
  )
}
