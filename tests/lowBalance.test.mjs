import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { transformWithOxc } from 'vite'

async function loadModule(path) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8')
  const { code } = await transformWithOxc(source, path)
  return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)
}

const { parseThreshold, validThreshold, isLowBalance } = await loadModule('../src/lib/lowBalance.ts')
const { saveEntry, deleteEntry, getSummary } = await loadModule('../src/lib/expenses.ts')

test('thresholds must be positive amounts with at most two decimal places', () => {
  for (const input of ['', '0', '-1', 'abc', '12.345', '1e3', 'Infinity']) assert.equal(parseThreshold(input), null)
  assert.equal(parseThreshold(' 0.01 '), 0.01)
  assert.equal(parseThreshold('12.29'), 12.29)
  assert.equal(validThreshold(12.29), true)
  assert.equal(validThreshold(-1), false)
  assert.equal(validThreshold(0.001), false)
})

test('alert uses a strict threshold and turns off when no threshold is set', () => {
  assert.equal(isLowBalance(49.99, 50), true)
  assert.equal(isLowBalance(50, 50), false)
  assert.equal(isLowBalance(51, 50), false)
  assert.equal(isLowBalance(-5, 50), true)
  assert.equal(isLowBalance(20, null), false)
})

test('income and expense edits update the low-balance decision from the current ledger', () => {
  const base = []
  const balance = entries => getSummary(entries, base, 100, '2026-11').balance
  const expense = { title: 'Groceries', category: 'Food', amount: '60', date: '2026-11-28', kind: 'expense' }
  const income = { title: 'Allowance', category: 'Income', amount: '30', date: '2026-11-28', kind: 'income' }

  const spent = saveEntry(base, expense, 'expense')
  assert.equal(isLowBalance(balance(spent), 50), true)

  const corrected = saveEntry(spent, { ...expense, amount: '40' }, 'expense')
  assert.equal(isLowBalance(balance(corrected), 50), false)

  const moreSpent = saveEntry(corrected, { ...expense, amount: '80' }, 'expense')
  assert.equal(isLowBalance(balance(moreSpent), 50), true)

  const withIncome = saveEntry(moreSpent, income, 'income')
  assert.equal(isLowBalance(balance(withIncome), 50), false)

  const reducedIncome = saveEntry(withIncome, { ...income, amount: '10' }, 'income')
  assert.equal(isLowBalance(balance(reducedIncome), 50), true)
  assert.equal(isLowBalance(balance(deleteEntry(reducedIncome, 'expense')), 50), false)
})
