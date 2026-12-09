import type { ThemeTokens } from '@storefront/theme-engine'

interface ThemeData {
  templateId: string
  tokens: ThemeTokens
  cssVars: string
}

/** Returns the active theme and a computed style object for CSS variable injection. */
export function useTheme() {
  const theme = useState<ThemeData | null>('theme', () => null)

  const cssVars = computed<Record<string, string>>(() => {
    if (!theme.value) {
      // Defaults matching the Tailwind config
      return {
        '--color-primary': '#1a73e8',
        '--color-primary-hover': '#1557b0',
        '--color-secondary': '#f8fafc',
        '--color-accent': '#f59e0b',
        '--color-background': '#ffffff',
        '--color-text': '#111827',
        '--font-sans': "'Inter', ui-sans-serif, system-ui, sans-serif",
        '--radius-button': '0.375rem',
      }
    }

    const t = theme.value.tokens
    return {
      '--color-primary': t.colorPrimary,
      '--color-primary-hover': darken(t.colorPrimary),
      '--color-secondary': t.colorSecondary,
      '--color-accent': t.colorAccent,
      '--color-background': t.colorBackground,
      '--color-text': t.colorText,
      '--font-sans': `'${t.fontFamily}', ui-sans-serif, system-ui, sans-serif`,
      '--radius-button': t.radiusButton,
    }
  })

  const googleFontUrl = computed(() => {
    const fontFamily = theme.value?.tokens.fontFamily ?? 'Inter'
    const encoded = encodeURIComponent(fontFamily)
    return `https://fonts.googleapis.com/css2?family=${encoded}:wght@400;500;600;700&display=swap`
  })

  const templateId = computed(() => theme.value?.templateId ?? 'default')

  return { theme, cssVars, googleFontUrl, templateId }
}

/** Darken a hex color by roughly 15% for hover states. */
function darken(hex: string): string {
  const factor = 0.85
  const r = Math.round(parseInt(hex.slice(1, 3), 16) * factor)
  const g = Math.round(parseInt(hex.slice(3, 5), 16) * factor)
  const b = Math.round(parseInt(hex.slice(5, 7), 16) * factor)
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`
}
