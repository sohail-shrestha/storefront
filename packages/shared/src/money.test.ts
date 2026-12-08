import { describe, it, expect } from 'vitest'
import { rupeesToPaisa, paisaToRupees, addPaisa, subtractPaisa, multiplyPaisa, toPaisa } from './money.js'

describe('money utils', () => {
  it('converts rupees to paisa', () => {
    expect(rupeesToPaisa(10)).toBe(1000)
    expect(rupeesToPaisa(10.5)).toBe(1050)
    expect(rupeesToPaisa('99.99')).toBe(9999)
  })

  it('converts paisa to rupees', () => {
    expect(paisaToRupees(toPaisa(1000))).toBe(10)
    expect(paisaToRupees(toPaisa(9999))).toBeCloseTo(99.99)
  })

  it('adds paisa values', () => {
    expect(addPaisa(toPaisa(500), toPaisa(300))).toBe(800)
  })

  it('subtracts paisa values', () => {
    expect(subtractPaisa(toPaisa(1000), toPaisa(300))).toBe(700)
  })

  it('throws on negative subtraction', () => {
    expect(() => subtractPaisa(toPaisa(100), toPaisa(200))).toThrow()
  })

  it('multiplies paisa by factor', () => {
    expect(multiplyPaisa(toPaisa(100), 3)).toBe(300)
    expect(multiplyPaisa(toPaisa(100), 1.5)).toBe(150)
  })

  it('toPaisa throws on non-integer', () => {
    expect(() => toPaisa(10.5)).toThrow()
  })
})
