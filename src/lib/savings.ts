import { demoBudget } from '@/data/demo'

export type SavingsGoal = {
  id: string
  name: string
  targetAmount: number
  savedAmount: number
  updatedAt: string
}

export type GoalFormValues = {
  name: string
  targetAmount: string
  savedAmount: string
}

export type GoalFormErrors = Partial<Record<'name' | 'targetAmount' | 'savedAmount', string>>

const STORAGE_KEY = 'chamnay.savingsGoals.v1'

const roundMoney = (value: number) => Math.round(value * 100) / 100

const createDefaultGoals = (): SavingsGoal[] => [
  {
    id: 'sg-default-1',
    name: 'Emergency fund',
    targetAmount: demoBudget.savingsTarget,
    savedAmount: demoBudget.savingsCurrent,
    updatedAt: new Date().toISOString(),
  },
]

function isValidGoal(item: unknown): item is SavingsGoal {
  if (!item || typeof item !== 'object') return false
  const record = item as Record<string, unknown>
  return (
    typeof record.id === 'string' &&
    record.id.length > 0 &&
    typeof record.name === 'string' &&
    record.name.trim().length > 0 &&
    typeof record.targetAmount === 'number' &&
    Number.isFinite(record.targetAmount) &&
    record.targetAmount > 0 &&
    typeof record.savedAmount === 'number' &&
    Number.isFinite(record.savedAmount) &&
    record.savedAmount >= 0
  )
}

/**
 * Loads savings goals from localStorage, seeding a default goal on first visit.
 */
export function loadSavingsGoals(): SavingsGoal[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw === null) {
      const initial = createDefaultGoals()
      saveSavingsGoals(initial)
      return initial
    }
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isValidGoal).map(goal => ({
      ...goal,
      name: goal.name.trim(),
      targetAmount: roundMoney(goal.targetAmount),
      savedAmount: roundMoney(goal.savedAmount),
      updatedAt: typeof goal.updatedAt === 'string' ? goal.updatedAt : new Date().toISOString(),
    }))
  } catch {
    return createDefaultGoals()
  }
}

export function saveSavingsGoals(goals: SavingsGoal[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(goals))
  } catch {
    // Ignore storage quota or private browsing errors.
  }
}

export function getGoalProgress(goal: Pick<SavingsGoal, 'targetAmount' | 'savedAmount'>) {
  const safeTarget = goal.targetAmount > 0 ? goal.targetAmount : 1
  const rawPercent = Math.round((goal.savedAmount / safeTarget) * 100)
  const clampedPercent = Math.min(100, Math.max(0, rawPercent))
  const remaining = roundMoney(Math.max(0, goal.targetAmount - goal.savedAmount))
  const reached = goal.savedAmount >= goal.targetAmount

  return {
    percent: Math.max(0, rawPercent),
    clampedPercent,
    remaining,
    reached,
  }
}

export function validateGoalForm(values: GoalFormValues): {
  errors: GoalFormErrors
  parsed?: { name: string; targetAmount: number; savedAmount: number }
} {
  const errors: GoalFormErrors = {}
  const name = values.name.trim()
  const targetAmount = Number(values.targetAmount)
  const savedText = values.savedAmount.trim()
  const savedAmount = savedText === '' ? 0 : Number(savedText)

  if (!name) {
    errors.name = 'Enter a name for this savings goal.'
  }

  if (!values.targetAmount.trim() || !Number.isFinite(targetAmount) || targetAmount <= 0) {
    errors.targetAmount = 'Enter a target amount greater than zero.'
  }

  if (!Number.isFinite(savedAmount) || savedAmount < 0) {
    errors.savedAmount = 'Saved amount must be zero or greater.'
  }

  if (Object.keys(errors).length > 0) {
    return { errors }
  }

  return {
    errors,
    parsed: {
      name,
      targetAmount: roundMoney(targetAmount),
      savedAmount: roundMoney(savedAmount),
    },
  }
}

export function validateSavedAmount(value: string): {
  error?: string
  parsed?: number
} {
  const trimmed = value.trim()
  const amount = Number(trimmed)
  if (!trimmed || !Number.isFinite(amount) || amount < 0) {
    return { error: 'Enter a saved amount of zero or greater.' }
  }
  return { parsed: roundMoney(amount) }
}
