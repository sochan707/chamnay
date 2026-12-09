import { demoBudget, demoTransactions, legacyStartingBalance, type Transaction } from '../data/demo'
import { categoryIdFromLegacyName, defaultCategories, isCategory, type Category } from './categories'
import { localDate } from './expenses'
import { normalizeLimits, type BudgetLimits } from './budgets'

export const LEDGER_KEY_V1 = 'chamnay.ledger.v1'
export const LEDGER_KEY_V2 = 'chamnay.ledger.v2'

export type LedgerV2 = {
  version: 2
  entries: Transaction[]
  startingEntries: Transaction[]
  startingBalance: number
  monthlyPlan: number
  startingMonth: string
  categories: Category[]
  limits: BudgetLimits
}

type StorageReader = Pick<Storage, 'getItem'>
type StorageWriter = Pick<Storage, 'setItem'>

function isBaseTransaction(value: unknown): value is Omit<Transaction, 'categoryId'> & { categoryId?: unknown; category?: unknown } {
  if (!value || typeof value !== 'object') return false
  const item = value as Partial<Transaction>
  return typeof item.id === 'string' && typeof item.title === 'string' && typeof item.date === 'string'
    && typeof item.amount === 'number' && Number.isFinite(item.amount)
    && (item.kind === 'expense' || item.kind === 'income')
}

function normalizeV2Transactions(value: unknown, categoryIds: Set<string>): Transaction[] | null {
  if (!Array.isArray(value) || !value.every(isBaseTransaction)) return null
  return value.map(item => ({
    id: item.id,
    title: item.title,
    date: item.date,
    amount: item.amount,
    kind: item.kind,
    categoryId: item.kind === 'income' ? null : typeof item.categoryId === 'string' && categoryIds.has(item.categoryId) ? item.categoryId : 'uncategorized',
  }))
}

function normalizeV1Transactions(value: unknown): Transaction[] | null {
  if (!Array.isArray(value) || !value.every(isBaseTransaction)) return null
  return value.map(item => {
    const legacyCategory = typeof item.category === 'string' ? item.category : ''
    return {
      id: item.id,
      title: item.title,
      date: item.date,
      amount: item.amount,
      kind: item.kind,
      categoryId: item.kind === 'income' ? null : categoryIdFromLegacyName(legacyCategory),
    }
  })
}

export function createInitialLedger(): LedgerV2 {
  return {
    version: 2,
    entries: [],
    startingEntries: [],
    startingBalance: 0,
    monthlyPlan: demoBudget.monthlyBudget,
    startingMonth: localDate().slice(0, 7),
    categories: defaultCategories.map(category => ({ ...category })),
    limits: {},
  }
}

function resetUntouchedDemo(ledger: LedgerV2): LedgerV2 {
  const { entries, startingEntries } = ledger
  // An empty ledger is a fresh $0 starting point. This also clears the old
  // sample opening balance that could remain after its entries were deleted.
  if (entries.length === 0) {
    return { ...ledger, startingEntries: [], startingBalance: 0 }
  }
  if (ledger.startingBalance !== legacyStartingBalance) return ledger
  const unchanged = entries.length === startingEntries.length && entries.every((entry, index) => {
    const original = startingEntries[index]
    return entry.id === original.id && entry.title === original.title && entry.categoryId === original.categoryId
      && entry.date === original.date && entry.amount === original.amount && entry.kind === original.kind
  })
  if (!unchanged) return ledger
  const stillSample = entries.length === 0 || (entries.length === demoTransactions.length && entries.every((entry, index) => {
    const sample = demoTransactions[index]
    return entry.id === sample.id && entry.title === sample.title && entry.categoryId === sample.categoryId
      && entry.amount === sample.amount && entry.kind === sample.kind
  }))
  return stillSample ? { ...ledger, entries: [], startingEntries: [], startingBalance: 0 } : ledger
}

export function parseLedgerV2(value: unknown): LedgerV2 | null {
  if (!value || typeof value !== 'object') return null
  const item = value as Partial<LedgerV2>
  if (item.version !== 2 || typeof item.startingMonth !== 'string' || !Array.isArray(item.categories)) return null
  const customCategories = item.categories.filter(isCategory).filter(category => category.source === 'custom' && !defaultCategories.some(system => system.id === category.id))
  const categories = [...defaultCategories.map(category => ({ ...category })), ...customCategories]
  const categoryIds = new Set(categories.map(category => category.id))
  const entries = normalizeV2Transactions(item.entries, categoryIds)
  const startingEntries = normalizeV2Transactions(item.startingEntries, categoryIds)
  if (!entries || !startingEntries) return null
  const startingBalance = typeof item.startingBalance === 'number' && Number.isFinite(item.startingBalance)
    ? item.startingBalance : legacyStartingBalance
  const monthlyPlan = typeof item.monthlyPlan === 'number' && Number.isFinite(item.monthlyPlan) && item.monthlyPlan > 0
    ? item.monthlyPlan : demoBudget.monthlyBudget
  return resetUntouchedDemo({ version: 2, entries, startingEntries, startingBalance, monthlyPlan, startingMonth: item.startingMonth, categories, limits: normalizeLimits(item.limits, categoryIds) })
}

export function migrateLedgerV1(value: unknown): LedgerV2 | null {
  if (!value || typeof value !== 'object') return null
  const item = value as { entries?: unknown; startingEntries?: unknown; startingMonth?: unknown }
  if (typeof item.startingMonth !== 'string') return null
  const entries = normalizeV1Transactions(item.entries)
  const startingEntries = normalizeV1Transactions(item.startingEntries)
  if (!entries || !startingEntries) return null
  return resetUntouchedDemo({ version: 2, entries, startingEntries, startingBalance: legacyStartingBalance, monthlyPlan: demoBudget.monthlyBudget, startingMonth: item.startingMonth, categories: defaultCategories.map(category => ({ ...category })), limits: {} })
}

export function readLedger(storage: StorageReader = localStorage): LedgerV2 {
  try {
    const v2 = storage.getItem(LEDGER_KEY_V2)
    if (v2) {
      const parsed = parseLedgerV2(JSON.parse(v2))
      if (parsed) return parsed
    }
    const v1 = storage.getItem(LEDGER_KEY_V1)
    if (v1) {
      const migrated = migrateLedgerV1(JSON.parse(v1))
      if (migrated) return migrated
    }
  } catch { /* Browser storage may be disabled or contain invalid JSON. */ }
  return createInitialLedger()
}

export function writeLedger(ledger: LedgerV2, storage: StorageWriter = localStorage): void {
  try { storage.setItem(LEDGER_KEY_V2, JSON.stringify(ledger)) } catch { /* Browser storage may be disabled. */ }
}
