import '@tanstack/react-start/server-only'
import { timingSafeEqual } from 'node:crypto'

const BEARER_PREFIX = 'Bearer '

/**
 * Constant-time check for the refresh endpoint token. When the token is not
 * configured the endpoint stays disabled rather than accepting any request.
 */
export function isValidRefreshToken(authorizationHeader: string): boolean {
  const expected = process.env.CATALOG_REFRESH_TOKEN

  if (!expected || !authorizationHeader.startsWith(BEARER_PREFIX)) {
    return false
  }

  const actualBuffer = Buffer.from(
    authorizationHeader.slice(BEARER_PREFIX.length),
    'utf8',
  )
  const expectedBuffer = Buffer.from(expected, 'utf8')

  if (actualBuffer.length !== expectedBuffer.length) {
    return false
  }

  return timingSafeEqual(actualBuffer, expectedBuffer)
}
