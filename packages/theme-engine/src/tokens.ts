import { z } from 'zod'

/**
 * Theme tokens that every template consumes via CSS variables.
 * Values are stored per-tenant and injected as CSS custom properties at render time.
 */
export const themeTokensSchema = z.object({
  /** Logo image object key (resolved to URL via ASSET_BASE_URL). */
  logoKey: z.string().nullable().default(null),
  /** Favicon image object key. */
  faviconKey: z.string().nullable().default(null),
  /** Primary brand color as hex (e.g. "#1a73e8"). */
  colorPrimary: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#1a73e8'),
  /** Secondary color. */
  colorSecondary: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#f8fafc'),
  /** Accent color. */
  colorAccent: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#f59e0b'),
  /** Background color. */
  colorBackground: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#ffffff'),
  /** Body text color. */
  colorText: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#111827'),
  /** Google Fonts family name (from curated list). */
  fontFamily: z.string().default('Inter'),
  /** Button border radius token (e.g. "0.375rem", "9999px" for pill). */
  radiusButton: z.string().default('0.375rem'),
  /** Button style variant. */
  buttonStyle: z.enum(['solid', 'outline', 'ghost']).default('solid'),
})

export type ThemeTokens = z.infer<typeof themeTokensSchema>

/** Curated Google Fonts available for tenant selection. */
export const AVAILABLE_FONTS = [
  'Inter',
  'Poppins',
  'Roboto',
  'Open Sans',
  'Lato',
  'Nunito',
  'Montserrat',
  'Raleway',
] as const

export type AvailableFont = (typeof AVAILABLE_FONTS)[number]

/** Convert ThemeTokens to a CSS variable block string for injection. */
export function tokensToCssVars(tokens: ThemeTokens): string {
  const hexToRgb = (hex: string): string => {
    const r = parseInt(hex.slice(1, 3), 16)
    const g = parseInt(hex.slice(3, 5), 16)
    const b = parseInt(hex.slice(5, 7), 16)
    return `${r} ${g} ${b}`
  }

  return [
    `--color-primary: ${hexToRgb(tokens.colorPrimary)};`,
    `--color-secondary: ${hexToRgb(tokens.colorSecondary)};`,
    `--color-accent: ${hexToRgb(tokens.colorAccent)};`,
    `--color-background: ${hexToRgb(tokens.colorBackground)};`,
    `--color-text: ${hexToRgb(tokens.colorText)};`,
    `--font-sans: '${tokens.fontFamily}', ui-sans-serif, system-ui, sans-serif;`,
    `--radius-button: ${tokens.radiusButton};`,
  ].join('\n  ')
}
