import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

const baseUrl = (process.env.SMOKE_BASE_URL ?? 'http://127.0.0.1:3100').replace(
  /\/$/,
  '',
)
const browserUserAgent =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'
const refreshToken = process.env.CATALOG_REFRESH_TOKEN

let failures = 0
let passes = 0

let categorySlug = ''
let productPath = ''

async function check(name, fn) {
  try {
    await fn()
    passes += 1
    console.log(`PASS ${name}`)
  } catch (error) {
    failures += 1
    console.error(`FAIL ${name}`)
    console.error(`     ${error instanceof Error ? error.message : error}`)
  }
}

async function get(pathname, options = {}) {
  return fetch(`${baseUrl}${pathname}`, {
    ...options,
    headers: {
      'user-agent': browserUserAgent,
      ...options.headers,
    },
  })
}

console.log(`Smoke testing ${baseUrl}\n`)

await check('home renders a full SSR document with products', async () => {
  const response = await get('/')
  assert.equal(response.status, 200)
  const html = await response.text()
  assert.ok(html.startsWith('<!DOCTYPE html>'), 'missing doctype')
  assert.ok(html.includes('<html lang="en">'), 'missing html lang')
  assert.ok(html.includes('<head>'), 'missing head')
  assert.ok(html.includes('<body>'), 'missing body')
  assert.ok(html.includes('data-tsr-stream-part'), 'missing hydration script')
  assert.ok(html.includes('product-grid'), 'missing product grid')
  assert.ok(html.includes('Summit Sources'), 'missing site chrome')

  const match = html.match(/href="\/([a-z0-9-]+)\/([a-z0-9-]+)"/)
  assert.ok(match, 'no product links on the home page')
  categorySlug = match[1]
  productPath = `/${match[1]}/${match[2]}`
  assert.ok(
    html.includes(`href="/${categorySlug}"`),
    'header is missing category links',
  )
})

await check('info page renders the disclosure', async () => {
  const response = await get('/info')
  assert.equal(response.status, 200)
  const html = await response.text()
  assert.ok(html.includes('A directory, not a shop'))
  assert.ok(html.includes('Affiliate disclosure'))
  assert.ok(html.includes('Catalog last updated'))
})

await check('admin page is reachable but not linked publicly', async () => {
  const response = await get('/admin')
  assert.equal(response.status, 200)
  const html = await response.text()
  assert.ok(html.includes('Catalog admin'))
  assert.ok(html.includes('noindex'))

  const home = await (await get('/')).text()
  assert.ok(!home.includes('href="/admin"'), 'admin page is linked publicly')
})

await check('category page renders products server-side', async () => {
  const response = await get(`/${categorySlug}`)
  assert.equal(response.status, 200)
  const html = await response.text()
  assert.ok(html.includes('product-grid'))
  assert.ok(html.includes('Search products or brands'))
  assert.ok(
    html.includes(`href="/${categorySlug}/`),
    'category page is missing product links',
  )
})

await check('invalid search params are sanitized', async () => {
  const response = await get(`/${categorySlug}?page=abc&sort=nope&q=`)
  assert.equal(response.status, 200)
  const html = await response.text()
  assert.ok(!html.includes('page=abc'), 'invalid page leaked into rendered URL')
})

await check('search filter handles an empty result set', async () => {
  const response = await get(`/${categorySlug}?q=zzzz-no-such-product`)
  assert.equal(response.status, 200)
  const html = await response.text()
  assert.ok(html.includes('No matching products'))
})

await check('product page renders offers and safe external links', async () => {
  const response = await get(productPath)
  assert.equal(response.status, 200)
  const html = await response.text()
  assert.ok(html.includes('Where to buy'))
  assert.ok(html.includes('We do not sell this product'))

  if (html.includes('offer-table')) {
    assert.ok(
      html.includes('rel="sponsored nofollow noopener noreferrer"'),
      'external links missing rel attributes',
    )
    assert.ok(
      html.includes('target="_blank"'),
      'external links missing target=_blank',
    )
    assert.ok(html.includes('Visit shop'))
  }
})

await check('unknown category returns 404', async () => {
  const response = await get('/not-a-category')
  assert.equal(response.status, 404)
  const html = await response.text()
  assert.ok(html.includes('That page is not on the route'))
})

await check('unknown product returns 404', async () => {
  const response = await get(`/${categorySlug}/not-a-product`)
  assert.equal(response.status, 404)
  const html = await response.text()
  assert.ok(html.includes('That page is not on the route'))
})

await check('refresh endpoint rejects unauthenticated requests', async () => {
  const response = await get('/api/catalog/refresh', { method: 'POST' })
  assert.equal(response.status, 401)
})

if (refreshToken) {
  await check('refresh endpoint accepts a valid token', async () => {
    const response = await get('/api/catalog/refresh', {
      method: 'POST',
      headers: { authorization: `Bearer ${refreshToken}` },
    })
    assert.equal(response.status, 200)
    const body = await response.json()
    assert.equal(typeof body.refreshed, 'boolean')
    assert.ok(body.fetchedAt)
  })
} else {
  console.log('SKIP refresh success check (CATALOG_REFRESH_TOKEN unset)')
}

await check('product page includes deferred offer content', async () => {
  const started = performance.now()
  const response = await get(productPath)
  assert.equal(response.status, 200)

  const reader = response.body?.getReader()
  assert.ok(reader, 'missing response body')

  const decoder = new TextDecoder()
  let text = ''
  let firstChunkAt = null
  let offersAt = null
  let chunks = 0

  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks += 1
    const elapsed = performance.now() - started
    text += decoder.decode(value, { stream: true })
    if (firstChunkAt === null) firstChunkAt = elapsed
    if (
      offersAt === null &&
      (text.includes('Visit shop') || text.includes('No current offers'))
    ) {
      offersAt = elapsed
    }
  }

  assert.ok(offersAt !== null, 'offers never arrived')
  assert.ok(chunks >= 1, 'missing response chunks')
  assert.ok(
    text.includes('offer-skeleton') ||
      text.includes('Visit shop') ||
      text.includes('No current offers'),
  )

  console.log(
    `     chunks=${chunks} first=${firstChunkAt.toFixed(0)}ms offers=${offersAt.toFixed(0)}ms`,
  )
})

await check('server-only catalog code is absent from client assets', async () => {
  const publicDir = path.resolve('.output/public')
  const files = await readdir(publicDir, { recursive: true })
  const sentinel = 'SERVER_ONLY_CATALOG_SENTINEL_7f3c1a9e-do-not-ship-to-browser'

  for (const file of files) {
    if (!/\.(js|mjs|css|html)$/.test(file)) continue
    const contents = await readFile(path.join(publicDir, file), 'utf8')
    assert.ok(!contents.includes(sentinel), `sentinel leaked into ${file}`)
    assert.ok(
      !contents.includes('CATALOG_API_PASSWORD'),
      `password env name leaked into ${file}`,
    )
  }
})

console.log(`\n${passes} passed, ${failures} failed`)

if (failures > 0) {
  process.exitCode = 1
}
