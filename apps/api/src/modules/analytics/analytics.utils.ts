import { createHash } from 'crypto'

/** Common bot user-agent patterns. */
const BOT_RE =
  /bot|crawl|slurp|spider|mediapartners|google|baidu|bing|yandex|wget|curl|python-requests|java\//i

/** Returns true if the user-agent string looks like a bot or scraper. */
export function isBot(userAgent: string): boolean {
  if (!userAgent) return false
  return BOT_RE.test(userAgent)
}

/**
 * Derive an anonymous visitor ID from request metadata.
 * Used as fallback when no first-party cookie is present.
 * Input is hashed so no raw IP is stored.
 */
export function hashVisitorId(ip: string, ua: string, tenantId: string, dateStr: string): string {
  return createHash('sha256')
    .update(`${ip}:${ua}:${tenantId}:${dateStr}`)
    .digest('hex')
    .slice(0, 32)
}

/** Format a Date as YYYY-MM-DD (UTC). */
export function toDateStr(d: Date): string {
  return d.toISOString().slice(0, 10)
}

/** Redis key for HyperLogLog unique visitor counter. */
export function uvKey(tenantId: string, dateStr: string): string {
  return `analytics:uv:${tenantId}:${dateStr}`
}

/** Redis key for page view INCR counter. */
export function pvKey(tenantId: string, dateStr: string): string {
  return `analytics:pv:${tenantId}:${dateStr}`
}
