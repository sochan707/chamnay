import { describe, expect, it } from 'vitest'
import type { Transaction } from '../src/data/demo'
import { limitStatus, normalizeLimits, removeLimit, setLimit, validateLimit } from '../src/lib/budgets'
import { createInitialLedger, LEDGER_KEY_V2, readLedger } from '../src/lib/ledger'

const entries: Transaction[] = [
  { id: 'a', title: 'Lunch', categoryId: 'food', date: '2026-11-03', amount: 30, kind: 'expense' },
  { id: 'b', title: 'Dinner', categoryId: 'food', date: '2026-11-20', amount: 15.5, kind: 'expense' },
  { id: 'c', title: 'Old lunch', categoryId: 'food', date: '2026-10-31', amount: 99, kind: 'expense' },
  { id: 'd', title: 'Bus', categoryId: 'transport', date: '2026-11-04', amount: 5, kind: 'expense' },
  { id: 'e', title: 'Pay', categoryId: null, date: '2026-11-01', amount: 200, kind: 'income' },
]

describe('monthly limits', () => {
  it('accepts only amounts above zero with up to two decimals', () => {
    expect(validateLimit('50')).toBeUndefined()
    expect(validateLimit('12.34')).toBeUndefined()
    for (const bad of ['', '0', '-5', '1.234', 'abc']) expect(validateLimit(bad)).toBeDefined()
  })

  it('counts only this month\'s expenses in the category and reports remaining or over', () => {
    expect(limitStatus(entries, 'food', 50, '2026-11')).toEqual({ spent: 45.5, remaining: 4.5, percent: 91 })
    expect(limitStatus(entries, 'food', 40, '2026-11').remaining).toBe(-5.5)
    expect(limitStatus(entries, 'food', 50, '2026-10').spent).toBe(99)
  })

  it('sets, changes, and removes a limit', () => {
    const limits = setLimit(setLimit({}, 'food', 50), 'food', 80)
    expect(limits).toEqual({ food: 80 })
    expect(removeLimit(limits, 'food')).toEqual({})
  })

  it('drops invalid stored limits and loads older ledgers without limits', () => {
    expect(normalizeLimits({ food: 50, transport: 0, gone: 10, bills: 'x' }, new Set(['food', 'transport', 'bills']))).toEqual({ food: 50 })
    const { limits: _limits, ...old } = createInitialLedger()
    localStorage.setItem(LEDGER_KEY_V2, JSON.stringify(old))
    expect(readLedger().limits).toEqual({})
  })
})
