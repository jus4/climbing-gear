import '@tanstack/react-start/server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import {
  deleteCookie,
  getCookie,
  getRequest,
  getRequestIP,
  getRequestProtocol,
  setCookie,
} from '@tanstack/react-start/server'

export const ADMIN_COOKIE_NAME = 'catalog_admin'

const SESSION_TTL_MS = 8 * 60 * 60 * 1000
const LOGIN_WINDOW_MS = 15 * 60 * 1000
const MAX_LOGIN_ATTEMPTS = 5

type LoginAttempt = {
  count: number
  resetAt: number
}

const loginAttempts = new Map<string, LoginAttempt>()

function getPassword(): string | undefined {
  return process.env.CATALOG_ADMIN_PASSWORD
}

function getSecret(): string | undefined {
  return process.env.CATALOG_ADMIN_SECRET
}

export function isAdminConfigured(): boolean {
  return Boolean(getPassword() && getSecret())
}

function sign(expiresAt: number, secret: string): string {
  return createHmac('sha256', secret)
    .update(`catalog-admin:${expiresAt}`)
    .digest('base64url')
}

function createSessionValue(secret: string): string {
  const expiresAt = Date.now() + SESSION_TTL_MS
  return `${expiresAt}.${sign(expiresAt, secret)}`
}

function verifySessionValue(value: string | undefined, secret: string): boolean {
  if (!value) return false

  const separator = value.indexOf('.')
  if (separator <= 0) return false

  const expiresAt = Number(value.slice(0, separator))
  const providedSignature = value.slice(separator + 1)

  if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) return false

  const expected = Buffer.from(sign(expiresAt, secret))
  const actual = Buffer.from(providedSignature)

  return (
    actual.length === expected.length && timingSafeEqual(actual, expected)
  )
}

export function isAdminAuthenticated(): boolean {
  const secret = getSecret()
  if (!getPassword() || !secret) return false

  return verifySessionValue(getCookie(ADMIN_COOKIE_NAME), secret)
}

function attemptKey(): string {
  // Cloudflare Workers expose the client address as a header rather than on
  // the Request object, which is what getRequestIP() reads.
  return (
    getRequest().headers.get('cf-connecting-ip') ??
    getRequestIP() ??
    'unknown'
  )
}

function isRateLimited(key: string): boolean {
  const attempt = loginAttempts.get(key)
  if (!attempt) return false

  if (Date.now() > attempt.resetAt) {
    loginAttempts.delete(key)
    return false
  }

  return attempt.count >= MAX_LOGIN_ATTEMPTS
}

function recordFailure(key: string): void {
  const attempt = loginAttempts.get(key)

  if (!attempt || Date.now() > attempt.resetAt) {
    loginAttempts.set(key, {
      count: 1,
      resetAt: Date.now() + LOGIN_WINDOW_MS,
    })
    return
  }

  attempt.count += 1
}

export type AdminLoginResult =
  | { ok: true }
  | { ok: false; error: string }

export function loginAdmin(password: string): AdminLoginResult {
  const expectedPassword = getPassword()
  const secret = getSecret()

  if (!expectedPassword || !secret) {
    return { ok: false, error: 'Admin access is not configured.' }
  }

  const key = attemptKey()

  if (isRateLimited(key)) {
    return {
      ok: false,
      error: 'Too many failed attempts. Try again in a few minutes.',
    }
  }

  const provided = Buffer.from(password)
  const expected = Buffer.from(expectedPassword)

  const matches =
    provided.length === expected.length && timingSafeEqual(provided, expected)

  if (!matches) {
    recordFailure(key)
    return { ok: false, error: 'Invalid password.' }
  }

  loginAttempts.delete(key)

  setCookie(ADMIN_COOKIE_NAME, createSessionValue(secret), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: getRequestProtocol({ xForwardedProto: true }) === 'https',
    maxAge: SESSION_TTL_MS / 1000,
  })

  return { ok: true }
}

export function logoutAdmin(): void {
  deleteCookie(ADMIN_COOKIE_NAME, { path: '/' })
}
