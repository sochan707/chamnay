import type { Transaction } from '../data/demo'

// Monthly spending limit per expense category id, in dollars.
export type BudgetLimits = Record<string, number>

export function validateMonthlyPlan(amount: string): string | undefined {
  const value = Number(amount)
  if (!/^\d+(\.\d{1,2})?$/.test(amount.trim()) || !Number.isFinite(value) || value <= 0) return 'Enter an amount above zero, with up to two decimal places.'
}

export function validateLimit(amount: string): string | undefined {
  const value = Number(amount)
  if (!/^\d+(\.\d{1,2})?$/.test(amount.trim()) || !Number.isFinite(value) || value <= 0) return 'Enter a limit above zero, with up to two decimal places.'
}

export function setLimit(limits: BudgetLimits, categoryId: string, amount: number): BudgetLimits {
  return { ...limits, [categoryId]: amount }
}

export function removeLimit(limits: BudgetLimits, categoryId: string): BudgetLimits {
  const { [categoryId]: _removed, ...rest } = limits
  return rest
}

// Keeps only positive amounts for categories that still exist.
export function normalizeLimits(value: unknown, categoryIds: Set<string>): BudgetLimits {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return Object.fromEntries(Object.entries(value).filter(([id, amount]) => categoryIds.has(id) && typeof amount === 'number' && Number.isFinite(amount) && amount > 0))
}

// month is 'YYYY-MM'.
export function limitStatus(entries: Transaction[], categoryId: string, limit: number, month: string) {
  const spent = Math.round(entries.filter(entry => entry.kind === 'expense' && entry.categoryId === categoryId && entry.date.startsWith(month)).reduce((sum, entry) => sum + entry.amount, 0) * 100) / 100
  const remaining = Math.round((limit - spent) * 100) / 100
  return { spent, remaining, percent: Math.round(spent / limit * 100) }
}
