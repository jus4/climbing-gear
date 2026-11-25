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

await check('home renders a full SSR document', async () => {
  const response = await get('/')
  assert.equal(response.status, 200)
  const html = await response.text()
  assert.ok(html.startsWith('<!DOCTYPE html>'), 'missing doctype')
  assert.ok(html.includes('<html lang="en">'), 'missing html lang')
  assert.ok(html.includes('<head>'), 'missing head')
  assert.ok(html.includes('<body>'), 'missing body')
  assert.ok(html.includes('data-tsr-stream-part'), 'missing hydration script')
  assert.ok(html.includes('Climbing Shoes'), 'missing category from catalog')
  assert.ok(html.includes('Summit Sources'), 'missing site chrome')
})

await check('info page renders the disclosure', async () => {
  const response = await get('/info')
  assert.equal(response.status, 200)
  const html = await response.text()
  assert.ok(html.includes('A directory, not a shop'))
  assert.ok(html.includes('Affiliate disclosure'))
  assert.ok(html.includes('Catalog last updated'))
})

await check('category page renders products server-side', async () => {
  const response = await get('/shoes')
  assert.equal(response.status, 200)
  const html = await response.text()
  assert.ok(html.includes('Climbing Shoes'))
  assert.ok(html.includes('La Sportiva Tarantula'))
  assert.ok(html.includes('Search products or brands'))
})

await check('invalid search params are sanitized', async () => {
  const response = await get('/shoes?page=abc&sort=nope&q=')
  assert.equal(response.status, 200)
  const html = await response.text()
  assert.ok(html.includes('La Sportiva Tarantula'))
  assert.ok(!html.includes('page=abc'), 'invalid page leaked into rendered URL')
})

await check('search filter narrows the result set', async () => {
  const response = await get('/shoes?q=scarpa')
  assert.equal(response.status, 200)
  const html = await response.text()
  assert.ok(html.includes('Scarpa Vapor V'))
  assert.ok(!html.includes('La Sportiva Tarantula'))
})

await check('product page renders offers and safe external links', async () => {
  const response = await get('/shoes/la-sportiva-tarantula')
  assert.equal(response.status, 200)
  const html = await response.text()
  assert.ok(html.includes('La Sportiva Tarantula'))
  assert.ok(html.includes('Where to buy'))
  assert.ok(html.includes('Crag Supply'))
  assert.ok(
    html.includes('rel="sponsored nofollow noopener noreferrer"'),
    'external links missing rel attributes',
  )
  assert.ok(
    html.includes('target="_blank"'),
    'external links missing target=_blank',
  )
})

await check('unknown category returns 404', async () => {
  const response = await get('/not-a-category')
  assert.equal(response.status, 404)
  const html = await response.text()
  assert.ok(html.includes('That page is not on the route'))
})

await check('unknown product returns 404', async () => {
  const response = await get('/shoes/not-a-product')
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

await check('product page streams the shell before offers', async () => {
  const started = performance.now()
  const response = await get('/shoes/la-sportiva-tarantula')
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
    if (offersAt === null && text.includes('Crag Supply')) offersAt = elapsed
  }

  const totalAt = performance.now() - started
  assert.ok(text.includes('offer-skeleton') || text.includes('Crag Supply'))
  assert.ok(offersAt !== null, 'offers never arrived')
  assert.ok(chunks > 1, `expected multiple chunks, received ${chunks}`)
  assert.ok(
    firstChunkAt + 100 < totalAt,
    `shell arrived too late (first=${firstChunkAt.toFixed(0)}ms total=${totalAt.toFixed(0)}ms)`,
  )

  console.log(
    `     chunks=${chunks} first=${firstChunkAt.toFixed(0)}ms offers=${offersAt.toFixed(0)}ms total=${totalAt.toFixed(0)}ms`,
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
    assert.ok(!contents.includes('CATALOG_API_TOKEN'), `token name leaked into ${file}`)
  }
})

console.log(`\n${passes} passed, ${failures} failed`)

if (failures > 0) {
  process.exitCode = 1
}
