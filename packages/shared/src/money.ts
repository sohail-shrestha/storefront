import { MINOR_UNITS_PER_MAJOR } from './constants.js'

/**
 * Represents a monetary value as integer minor units (paisa for NPR).
 * Always store and pass money as this type — never use floating-point.
 */
export type Paisa = number & { readonly __brand: 'Paisa' }

/** Cast a raw integer to Paisa (use only when reading from DB or trusted sources). */
export function toPaisa(value: number): Paisa {
  if (!Number.isInteger(value)) {
    throw new Error(`Paisa must be an integer, got: ${value}`)
  }
  return value as Paisa
}

/** Convert rupees (decimal string or number) to paisa integer. */
export function rupeesToPaisa(rupees: number | string): Paisa {
  const n = typeof rupees === 'string' ? parseFloat(rupees) : rupees
  if (!isFinite(n)) throw new Error(`Invalid rupee amount: ${rupees}`)
  return Math.round(n * MINOR_UNITS_PER_MAJOR) as Paisa
}

/** Convert paisa integer to rupees number. */
export function paisaToRupees(paisa: Paisa): number {
  return paisa / MINOR_UNITS_PER_MAJOR
}

/** Format paisa as a locale string (e.g. "NPR 1,234.56"). */
export function formatMoney(paisa: Paisa, currency = 'NPR', locale = 'ne-NP'): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
  }).format(paisaToRupees(paisa))
}

/** Add two Paisa values. */
export function addPaisa(a: Paisa, b: Paisa): Paisa {
  return (a + b) as Paisa
}

/** Subtract b from a. Throws if result is negative. */
export function subtractPaisa(a: Paisa, b: Paisa): Paisa {
  const result = a - b
  if (result < 0) throw new Error(`Paisa subtraction resulted in negative: ${a} - ${b}`)
  return result as Paisa
}

/** Multiply Paisa by a factor (e.g. for quantity). */
export function multiplyPaisa(paisa: Paisa, factor: number): Paisa {
  return Math.round(paisa * factor) as Paisa
}
