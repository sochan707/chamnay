import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { transformWithOxc } from 'vite'

const source = readFileSync(new URL('../src/lib/expenses.ts', import.meta.url), 'utf8')
const { code } = await transformWithOxc(source, 'expenses.ts')
const { validateEntry, saveEntry, deleteEntry, getSummary, monthlySpending, previousMonth, compareMonths, newestFirst, isWithinDateRange, filterEntries, rangeBounds, localDate, NO_FILTERS } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)

const base = [
  { id: 'income', title: 'Allowance', categoryId: null, date: '2026-11-01', amount: 200, kind: 'income' },
  { id: 'expense', title: 'Lunch', categoryId: 'food', date: '2026-11-02', amount: 10, kind: 'expense' },
]
const form = { title: 'Coffee', categoryId: 'food', amount: '4.50', date: '2026-11-04', kind: 'expense' }
const summary = entries => getSummary(entries, base, 300, '2026-11')

test('validates blank details, invalid dates, and amounts that are not above zero', () => {
  assert.deepEqual(validateEntry({ ...form, title: ' ', categoryId: '', amount: '0', date: '' }), {
    title: 'Enter a title.', amount: 'Enter an amount above zero, with up to two decimal places.', categoryId: 'Choose a category.', date: 'Choose a valid date.',
  })
  for (const amount of ['-1', 'abc', '', '0.001']) assert.ok(validateEntry({ ...form, amount }).amount)
  assert.ok(validateEntry({ ...form, date: '2026-02-30' }).date)
  assert.deepEqual(validateEntry(form), {})
})

test('entries can use today but cannot be saved with a future date', () => {
  const today = new Date()
  const tomorrow = new Date(today)
  tomorrow.setDate(today.getDate() + 1)
  assert.equal(validateEntry({ ...form, date: localDate(today) }).date, undefined)
  assert.equal(validateEntry({ ...form, date: localDate(tomorrow) }).date, 'Choose today or an earlier date.')
})

test('adding, editing, and deleting an expense update balance and monthly spending', () => {
  const added = saveEntry(base, form, 'new')
  assert.deepEqual(summary(added), { balance: 295.5, spent: 14.5 })
  const edited = saveEntry(added, { ...form, title: 'Dinner', amount: '8', categoryId: 'other', date: '2026-11-05' }, 'new')
  assert.equal(edited.find(item => item.id === 'new').title, 'Dinner')
  assert.equal(edited.find(item => item.id === 'new').categoryId, 'other')
  assert.equal(edited.find(item => item.id === 'new').date, '2026-11-05')
  assert.deepEqual(summary(edited), { balance: 292, spent: 18 })
  assert.deepEqual(summary(deleteEntry(edited, 'new')), { balance: 300, spent: 10 })
})

test('editing an existing expense and moving an expense to another month recalculate totals', () => {
  const edited = saveEntry(base, { ...form, amount: '6', date: '2026-10-20' }, 'expense')
  assert.deepEqual(summary(edited), { balance: 304, spent: 0 })
  assert.deepEqual(summary(deleteEntry(base, 'expense')), { balance: 310, spent: 0 })
})

test('income changes balance without changing spending', () => {
  const added = saveEntry(base, { ...form, kind: 'income', categoryId: '', amount: '25' }, 'extra-income')
  assert.equal(added[0].categoryId, null)
  assert.deepEqual(summary(added), { balance: 325, spent: 10 })
})

test('home summary and Spending use the same recorded expense total', () => {
  const entries = saveEntry(base, form, 'new')
  assert.equal(summary(entries).spent, monthlySpending(entries, '2026-11'))
  assert.equal(monthlySpending(entries, '2026-10'), 0)
  assert.equal(monthlySpending(deleteEntry(entries, 'expense'), '2026-11'), 4.5)
})

test('history shows saved entries newest first without changing their stored order', () => {
  const older = { ...base[1], id: 'older', date: '2026-10-30' }
  const sameDay = { ...base[1], id: 'same-day', date: '2026-11-04' }
  const saved = saveEntry([older, sameDay, ...base], form, 'new')
  assert.deepEqual(newestFirst(saved).map(entry => entry.id), ['new', 'same-day', 'expense', 'income', 'older'])
  assert.deepEqual(saved.map(entry => entry.id), ['new', 'older', 'same-day', 'income', 'expense'])
})

test('date range includes both selected days and works across months', () => {
  assert.equal(isWithinDateRange('2026-10-31', '2026-10-31', '2026-11-02'), true)
  assert.equal(isWithinDateRange('2026-11-02', '2026-10-31', '2026-11-02'), true)
  assert.equal(isWithinDateRange('2026-10-30', '2026-10-31', '2026-11-02'), false)
  assert.equal(isWithinDateRange('2026-11-03', '2026-10-31', '2026-11-02'), false)
  assert.equal(isWithinDateRange('2026-11-03', '', ''), true)
})


test('lists entries newest date first, keeping saved order within a day', () => {
  const entries = [
    { id: 'old', title: 'Old', categoryId: 'food', date: '2026-11-01', amount: 1, kind: 'expense' },
    { id: 'late', title: 'Late add', categoryId: 'food', date: '2026-11-10', amount: 1, kind: 'expense' },
    { id: 'mid', title: 'Mid', categoryId: 'food', date: '2026-11-05', amount: 1, kind: 'expense' },
    { id: 'late2', title: 'Same day', categoryId: 'food', date: '2026-11-10', amount: 1, kind: 'expense' },
  ]
  assert.deepEqual(filterEntries(entries, NO_FILTERS, '2026-11-17').map(e => e.id), ['late', 'late2', 'mid', 'old'])
})

test('date ranges: this week runs Monday to Sunday, this month, and chosen dates in either order', () => {
  // 2026-11-17 is a Tuesday
  assert.deepEqual(rangeBounds({ ...NO_FILTERS, range: 'week' }, '2026-11-17'), ['2026-11-16', '2026-11-22'])
  assert.deepEqual(rangeBounds({ ...NO_FILTERS, range: 'week' }, '2026-11-22'), ['2026-11-16', '2026-11-22'])
  assert.deepEqual(rangeBounds({ ...NO_FILTERS, range: 'month' }, '2026-11-17'), ['2026-11-01', '2026-11-31'])
  assert.deepEqual(rangeBounds({ ...NO_FILTERS, range: 'custom', from: '2026-11-10', to: '2026-11-02' }, '2026-11-17'), ['2026-11-02', '2026-11-10'])
  const entries = [
    { id: 'a', title: 'A', categoryId: 'food', date: '2026-11-15', amount: 1, kind: 'expense' },
    { id: 'b', title: 'B', categoryId: 'food', date: '2026-11-16', amount: 1, kind: 'expense' },
    { id: 'c', title: 'C', categoryId: 'food', date: '2026-10-31', amount: 1, kind: 'expense' },
  ]
  assert.deepEqual(filterEntries(entries, { ...NO_FILTERS, range: 'week' }, '2026-11-17').map(e => e.id), ['b'])
  assert.deepEqual(filterEntries(entries, { ...NO_FILTERS, range: 'month' }, '2026-11-17').map(e => e.id), ['b', 'a'])
  assert.deepEqual(filterEntries(entries, { ...NO_FILTERS, range: 'custom', from: '2026-11-01', to: '' }, '2026-11-17').map(e => e.id), ['b', 'a'])
})

test('category filter shows entries from any picked category and leaves out income', () => {
  const entries = [
    { id: 'food', title: 'Food', categoryId: 'food', date: '2026-11-03', amount: 1, kind: 'expense' },
    { id: 'bus', title: 'Bus', categoryId: 'transport', date: '2026-11-02', amount: 1, kind: 'expense' },
    { id: 'gift', title: 'Gift', categoryId: 'gifts', date: '2026-11-01', amount: 1, kind: 'expense' },
    { id: 'pay', title: 'Pay', categoryId: null, date: '2026-11-04', amount: 1, kind: 'income' },
  ]
  assert.deepEqual(filterEntries(entries, { ...NO_FILTERS, categoryIds: ['food', 'transport'] }, '2026-11-17').map(e => e.id), ['food', 'bus'])
  assert.equal(filterEntries(entries, { ...NO_FILTERS, categoryIds: ['food'], range: 'today' }, '2026-11-17').length, 0)
})

test('previous month rolls back across the year', () => {
  assert.equal(previousMonth('2026-11'), '2026-10')
  assert.equal(previousMonth('2026-01'), '2025-12')
})

test('compares two months overall and by category, including a month with no expenses', () => {
  const nameOf = entry => entry.categoryId
  const entries = [
    { id: 'a', title: 'Lunch', categoryId: 'food', date: '2026-11-03', amount: 10.1, kind: 'expense' },
    { id: 'b', title: 'Dinner', categoryId: 'food', date: '2026-10-20', amount: 4, kind: 'expense' },
    { id: 'c', title: 'Bus', categoryId: 'transport', date: '2026-10-05', amount: 3, kind: 'expense' },
    { id: 'd', title: 'Pay', categoryId: null, date: '2026-11-01', amount: 500, kind: 'income' },
    { id: 'e', title: 'Old', categoryId: 'food', date: '2026-09-30', amount: 99, kind: 'expense' },
  ]
  const result = compareMonths(entries, '2026-11', nameOf)
  assert.equal(result.previousMonth, '2026-10')
  assert.deepEqual([result.current, result.previous, result.difference], [10.1, 7, 3.1])
  assert.deepEqual(result.categories, [
    { name: 'food', current: 10.1, previous: 4, difference: 6.1 },
    { name: 'transport', current: 0, previous: 3, difference: -3 },
  ])
  const empty = compareMonths(entries, '2026-12', nameOf)
  assert.deepEqual([empty.current, empty.previous, empty.difference], [0, 10.1, -10.1])
  assert.deepEqual(compareMonths([], '2026-11', nameOf).categories, [])
})
