import type { Transaction } from '@/data/demo'
import { defaultCategories, findCategory } from '@/lib/categories'

export type ReportPeriodKind = 'weekly' | 'monthly'

export type PeriodRange = {
  kind: ReportPeriodKind
  startDate: string
  endDate: string
  label: string
  fileSlug: string
}

export type CategoryBreakdown = {
  category: string
  amount: number
  count: number
  share: number
}

export type ReportEntry = Transaction & {
  normalizedDate: string
}

export type BudgetReport = {
  period: PeriodRange
  entries: ReportEntry[]
  income: number
  expenses: number
  netChange: number
  spendingByCategory: CategoryBreakdown[]
}

const roundMoney = (value: number) => Math.round(value * 100) / 100

export function formatIsoDate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function parseIsoDate(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function formatDisplayDate(iso: string): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00Z`))
}

export function formatMoney(amount: number): string {
  return `$${Math.abs(amount).toFixed(2)}`
}

export function formatSignedMoney(amount: number): string {
  if (amount > 0) return `+${formatMoney(amount)}`
  if (amount < 0) return `-${formatMoney(amount)}`
  return '$0.00'
}

/**
 * Resolves demo relative dates ("Today...", "Yesterday") and ISO dates into YYYY-MM-DD.
 */
export function normalizeEntryDate(value: string, referenceDate = new Date()): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  if (value.toLowerCase().startsWith('yesterday')) {
    const yesterday = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate() - 1)
    return formatIsoDate(yesterday)
  }
  return formatIsoDate(referenceDate)
}

/**
 * Returns the Monday–Sunday week range containing the given YYYY-MM-DD date.
 */
export function getWeekRange(anchorIso: string): PeriodRange {
  const anchor = /^\d{4}-\d{2}-\d{2}$/.test(anchorIso) ? parseIsoDate(anchorIso) : new Date()
  const offsetToMonday = (anchor.getDay() + 6) % 7
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - offsetToMonday)
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6)
  const startDate = formatIsoDate(start)
  const endDate = formatIsoDate(end)
  return {
    kind: 'weekly',
    startDate,
    endDate,
    label: `${formatDisplayDate(startDate)} – ${formatDisplayDate(endDate)}`,
    fileSlug: `week-${startDate}-to-${endDate}`,
  }
}

/**
 * Returns the calendar month range for a YYYY-MM string.
 */
export function getMonthRange(monthIso: string): PeriodRange {
  const match = /^(\d{4})-(\d{2})$/.exec(monthIso)
  const now = new Date()
  const year = match ? Number(match[1]) : now.getFullYear()
  const monthIndex = match ? Number(match[2]) - 1 : now.getMonth()
  const start = new Date(year, monthIndex, 1)
  const end = new Date(year, monthIndex + 1, 0)
  const startDate = formatIsoDate(start)
  const endDate = formatIsoDate(end)
  const monthTitle = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, monthIndex, 1)))

  return {
    kind: 'monthly',
    startDate,
    endDate,
    label: `${monthTitle} (${formatDisplayDate(startDate)} – ${formatDisplayDate(endDate)})`,
    fileSlug: `month-${year}-${String(monthIndex + 1).padStart(2, '0')}`,
  }
}

export function buildBudgetReport(
  entries: Transaction[],
  period: PeriodRange,
  referenceDate = new Date(),
): BudgetReport {
  const periodEntries: ReportEntry[] = entries
    .map(entry => ({
      ...entry,
      normalizedDate: normalizeEntryDate(entry.date, referenceDate),
    }))
    .filter(entry => entry.normalizedDate >= period.startDate && entry.normalizedDate <= period.endDate)
    .sort((a, b) => b.normalizedDate.localeCompare(a.normalizedDate))

  let income = 0
  let expenses = 0
  const categoryMap = new Map<string, { amount: number; count: number }>()

  for (const entry of periodEntries) {
    if (entry.kind === 'income') {
      income += entry.amount
    } else {
      expenses += entry.amount
      const categoryName = findCategory(defaultCategories, entry.categoryId).name
      const prev = categoryMap.get(categoryName) ?? { amount: 0, count: 0 }
      categoryMap.set(categoryName, {
        amount: roundMoney(prev.amount + entry.amount),
        count: prev.count + 1,
      })
    }
  }

  income = roundMoney(income)
  expenses = roundMoney(expenses)
  const netChange = roundMoney(income - expenses)

  const spendingByCategory: CategoryBreakdown[] = Array.from(categoryMap.entries())
    .map(([category, data]) => ({
      category,
      amount: data.amount,
      count: data.count,
      share: expenses > 0 ? Math.round((data.amount / expenses) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category))

  return {
    period,
    entries: periodEntries,
    income,
    expenses,
    netChange,
    spendingByCategory,
  }
}
