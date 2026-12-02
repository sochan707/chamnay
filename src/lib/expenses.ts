import type { Transaction } from '../data/demo'

export type EntryForm = {
  title: string
  amount: string
  categoryId: string
  date: string
  kind: Transaction['kind']
}

export type FormErrors = Partial<Record<keyof EntryForm, string>>

export function localDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function validateEntry(form: EntryForm): FormErrors {
  const errors: FormErrors = {}
  const amount = Number(form.amount)
  if (!form.title.trim()) errors.title = 'Enter a title.'
  if (!/^\d+(\.\d{1,2})?$/.test(form.amount.trim()) || !Number.isFinite(amount) || amount <= 0) errors.amount = 'Enter an amount above zero, with up to two decimal places.'
  if (form.kind === 'expense' && !form.categoryId.trim()) errors.categoryId = 'Choose a category.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date) || Number.isNaN(new Date(`${form.date}T12:00:00`).getTime()) || localDate(new Date(`${form.date}T12:00:00`)) !== form.date) errors.date = 'Choose a valid date.'
  else if (form.date > localDate()) errors.date = 'Choose today or an earlier date.'
  return errors
}

export function saveEntry(entries: Transaction[], form: EntryForm, id: string): Transaction[] {
  const entry: Transaction = { id, title: form.title.trim(), amount: Number(form.amount), categoryId: form.kind === 'expense' ? form.categoryId : null, date: form.date, kind: form.kind }
  return entries.some(item => item.id === id)
    ? entries.map(item => item.id === id ? entry : item)
    : [entry, ...entries]
}

export function deleteEntry(entries: Transaction[], id: string): Transaction[] {
  return entries.filter(item => item.id !== id)
}

// ISO calendar dates sort lexically; the stable sort keeps the newest saved
// entry first when several entries share a date.
export function newestFirst(entries: Transaction[]): Transaction[] {
  return [...entries].sort((a, b) => b.date.localeCompare(a.date))
}

export function isWithinDateRange(date: string, from: string, to: string): boolean {
  return (!from || date >= from) && (!to || date <= to)
}

const total = (entries: Transaction[], kind: Transaction['kind'], month?: string) =>
  entries.filter(entry => entry.kind === kind && (!month || entry.date.startsWith(month))).reduce((sum, entry) => sum + entry.amount, 0)

export function monthlySpending(entries: Transaction[], month: string): number {
  return Math.round(total(entries, 'expense', month) * 100) / 100
}

// 'YYYY-MM' of the month before; January rolls back to December of the year before.
export function previousMonth(month: string): string {
  const [year, number] = month.split('-').map(Number)
  return number === 1 ? `${year - 1}-12` : `${year}-${String(number - 1).padStart(2, '0')}`
}

export type CategoryComparison = { name: string; current: number; previous: number; difference: number }

const cents = (amount: number) => Math.round(amount * 100) / 100

// Expense totals for a month against the month before, overall and per category name.
// difference is current minus previous: above zero means more was spent this month.
export function compareMonths(entries: Transaction[], month: string, nameOf: (entry: Transaction) => string) {
  const before = previousMonth(month)
  const byName = new Map<string, CategoryComparison>()
  for (const entry of entries) {
    if (entry.kind !== 'expense') continue
    const side = entry.date.startsWith(month) ? 'current' : entry.date.startsWith(before) ? 'previous' : null
    if (!side) continue
    const name = nameOf(entry)
    const row = byName.get(name) ?? { name, current: 0, previous: 0, difference: 0 }
    row[side] += entry.amount
    byName.set(name, row)
  }
  const categories = [...byName.values()]
    .map(row => ({ ...row, current: cents(row.current), previous: cents(row.previous), difference: cents(row.current - row.previous) }))
    .sort((a, b) => Math.max(b.current, b.previous) - Math.max(a.current, a.previous) || a.name.localeCompare(b.name))
  const current = monthlySpending(entries, month)
  const previous = monthlySpending(entries, before)
  return { month, previousMonth: before, current, previous, difference: cents(current - previous), categories }
}

export function getSummary(entries: Transaction[], startingEntries: Transaction[], startingBalance: number, month: string) {
  const incomeDelta = total(entries, 'income') - total(startingEntries, 'income')
  const expenseDelta = total(entries, 'expense') - total(startingEntries, 'expense')
  return {
    balance: Math.round((startingBalance + incomeDelta - expenseDelta) * 100) / 100,
    spent: monthlySpending(entries, month),
  }
}

export type DateRange = 'all' | 'today' | 'yesterday' | 'week' | 'month' | 'custom'
export const DATE_RANGE_LABELS: Record<DateRange, string> = {
  all: 'All dates',
  today: 'Today',
  yesterday: 'Yesterday',
  week: 'This week',
  month: 'This month',
  custom: 'Choose dates…',
}
export type EntryFilters = { range: DateRange; from: string; to: string; categoryIds: string[] }
export const NO_FILTERS: EntryFilters = { range: 'all', from: '', to: '', categoryIds: [] }

function shiftDays(date: string, days: number) {
  const day = new Date(`${date}T12:00:00`)
  day.setDate(day.getDate() + days)
  return localDate(day)
}

// Inclusive [start, end] for a range; '' means no bound. Weeks run Monday to Sunday.
export function rangeBounds(filters: EntryFilters, today: string): [string, string] {
  switch (filters.range) {
    case 'today': return [today, today]
    case 'yesterday': { const day = shiftDays(today, -1); return [day, day] }
    case 'week': { const start = shiftDays(today, -((new Date(`${today}T12:00:00`).getDay() + 6) % 7)); return [start, shiftDays(start, 6)] }
    case 'month': return [`${today.slice(0, 7)}-01`, `${today.slice(0, 7)}-31`]
    case 'custom': return filters.from && filters.to && filters.from > filters.to ? [filters.to, filters.from] : [filters.from, filters.to]
    default: return ['', '']
  }
}

// Newest date first; entries on the same date keep their saved order (newest added first).
export function filterEntries(entries: Transaction[], filters: EntryFilters, today: string): Transaction[] {
  const [start, end] = rangeBounds(filters, today)
  return entries
    .filter(entry => (!start || entry.date >= start) && (!end || entry.date <= end)
      && (!filters.categoryIds.length || (entry.categoryId !== null && filters.categoryIds.includes(entry.categoryId))))
    .sort((a, b) => b.date.localeCompare(a.date))
}

export const hasFilters = (filters: EntryFilters) =>
  filters.range !== 'all' || filters.categoryIds.length > 0
