/** Currency used throughout the platform (NPR = Nepalese Rupee). */
export const DEFAULT_CURRENCY = 'NPR' as const

/** Minor units per major unit for NPR (1 rupee = 100 paisa). */
export const MINOR_UNITS_PER_MAJOR = 100

/** Tenant slug reserved words — these cannot be used as tenant slugs. */
export const RESERVED_SLUGS = [
  'admin',
  'api',
  'www',
  'superadmin',
  'app',
  'mail',
  'static',
  'assets',
  'health',
  'status',
  'auth',
  'login',
  'signup',
  'billing',
  'help',
  'support',
  'docs',
] as const

export type ReservedSlug = (typeof RESERVED_SLUGS)[number]

/** Regex for a valid tenant slug: lowercase alphanumeric and hyphens, 3-32 chars. */
export const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$/

/** Default over-limit grace period in days before suspension. */
export const DEFAULT_OVER_LIMIT_GRACE_DAYS = 14

/** Default unpaid invoice grace period in days before suspension. */
export const DEFAULT_UNPAID_GRACE_DAYS = 7
