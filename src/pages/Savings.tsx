import { useMemo, useState, type FormEvent } from 'react'
import { CheckCircle2, Pencil, Plus, Target, Trash2, Wallet, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatMoney } from '@/lib/report'
import {
  getGoalProgress,
  validateGoalForm,
  validateSavedAmount,
  type GoalFormErrors,
  type GoalFormValues,
  type SavingsGoal,
} from '@/lib/savings'

type SavingsProps = {
  goals: SavingsGoal[]
  onAddGoal: (input: { name: string; targetAmount: number; savedAmount: number }) => void
  onUpdateGoal: (id: string, input: { name: string; targetAmount: number; savedAmount: number }) => void
  onUpdateSavedAmount: (id: string, savedAmount: number) => void
  onDeleteGoal: (id: string) => void
}

const emptyGoalForm = (): GoalFormValues => ({
  name: '',
  targetAmount: '',
  savedAmount: '0',
})

export function Savings({
  goals,
  onAddGoal,
  onUpdateGoal,
  onUpdateSavedAmount,
  onDeleteGoal,
}: SavingsProps) {
  const [goalDialogOpen, setGoalDialogOpen] = useState(false)
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null)
  const [goalForm, setGoalForm] = useState<GoalFormValues>(emptyGoalForm)
  const [goalErrors, setGoalErrors] = useState<GoalFormErrors>({})

  const [savedDialogGoal, setSavedDialogGoal] = useState<SavingsGoal | null>(null)
  const [savedInput, setSavedInput] = useState('')
  const [savedError, setSavedError] = useState<string | undefined>(undefined)

  const [deleteTarget, setDeleteTarget] = useState<SavingsGoal | null>(null)

  const totals = useMemo(() => {
    const totalSaved = goals.reduce((sum, goal) => sum + goal.savedAmount, 0)
    const totalTarget = goals.reduce((sum, goal) => sum + goal.targetAmount, 0)
    const reachedCount = goals.filter(goal => goal.savedAmount >= goal.targetAmount).length
    const progress = totalTarget > 0 ? getGoalProgress({ savedAmount: totalSaved, targetAmount: totalTarget }) : null
    return {
      totalSaved,
      totalTarget,
      reachedCount,
      percent: progress?.percent ?? 0,
      clampedPercent: progress?.clampedPercent ?? 0,
    }
  }, [goals])

  function openAddDialog() {
    setEditingGoalId(null)
    setGoalForm(emptyGoalForm())
    setGoalErrors({})
    setGoalDialogOpen(true)
  }

  function openEditDialog(goal: SavingsGoal) {
    setEditingGoalId(goal.id)
    setGoalForm({
      name: goal.name,
      targetAmount: String(goal.targetAmount),
      savedAmount: String(goal.savedAmount),
    })
    setGoalErrors({})
    setGoalDialogOpen(true)
  }

  function handleGoalSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = validateGoalForm(goalForm)
    setGoalErrors(result.errors)
    if (!result.parsed) return

    if (editingGoalId) {
      onUpdateGoal(editingGoalId, result.parsed)
    } else {
      onAddGoal(result.parsed)
    }
    setGoalDialogOpen(false)
  }

  function openSavedDialog(goal: SavingsGoal) {
    setSavedDialogGoal(goal)
    setSavedInput(String(goal.savedAmount))
    setSavedError(undefined)
  }

  function adjustSavedInput(delta: number) {
    const current = Number(savedInput)
    const base = Number.isFinite(current) && current >= 0 ? current : 0
    const next = Math.round((base + delta) * 100) / 100
    setSavedInput(String(next))
    setSavedError(undefined)
  }

  function handleSavedSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!savedDialogGoal) return
    const result = validateSavedAmount(savedInput)
    if (result.error !== undefined || result.parsed === undefined) {
      setSavedError(result.error)
      return
    }
    onUpdateSavedAmount(savedDialogGoal.id, result.parsed)
    setSavedDialogGoal(null)
  }

  function confirmDelete() {
    if (!deleteTarget) return
    onDeleteGoal(deleteTarget.id)
    setDeleteTarget(null)
  }

  return (
    <>
      <div className="intro">
        <div>
          <p className="greeting">Savings goals</p>
          <h1>Save at your own pace.</h1>
          <p className="subtitle">Set targets, update what you have set aside, and track your progress.</p>
        </div>
        <div className="intro-actions">
          <Button type="button" className="add-entry" onClick={openAddDialog}>
            <Plus size={16} />
            <span>Add goal</span>
          </Button>
        </div>
      </div>

      <section className="savings-overview" aria-label="Savings goals summary">
        <div className="savings-overview-main">
          <span>Total saved across goals</span>
          <strong>{formatMoney(totals.totalSaved)}</strong>
          <p>
            {goals.length === 0
              ? 'Create a savings goal to start tracking.'
              : `${goals.length} ${goals.length === 1 ? 'goal' : 'goals'} · ${totals.reachedCount} reached`}
          </p>
        </div>
        <div className="savings-overview-plan">
          <div className="plan-values">
            <div>
              <span>Combined target</span>
              <strong>{formatMoney(totals.totalTarget)}</strong>
            </div>
            <div>
              <span>Overall progress</span>
              <strong>{totals.percent}%</strong>
            </div>
          </div>
          <div className="savings-progress large" aria-hidden="true">
            <span style={{ width: `${totals.clampedPercent}%` }} />
          </div>
        </div>
      </section>

      <section className="savings-section" aria-labelledby="goals-list-title">
        <div className="activity-heading">
          <div>
            <h2 id="goals-list-title">Your goals</h2>
            <p>Changes are saved automatically in this browser.</p>
          </div>
        </div>

        {goals.length === 0 ? (
          <div className="goals-empty">
            <span className="goals-empty-icon" aria-hidden="true">
              <Target size={22} />
            </span>
            <h3>No savings goals yet</h3>
            <p>Add a goal with a name and target amount above zero to start seeing your progress.</p>
            <Button type="button" className="add-entry" onClick={openAddDialog}>
              <Plus size={16} />
              <span>Add your first goal</span>
            </Button>
          </div>
        ) : (
          <div className="goals-grid">
            {goals.map(goal => {
              const progress = getGoalProgress(goal)
              return (
                <article className="goal-card" key={goal.id}>
                  <div className="goal-card-top">
                    <div className="goal-title-group">
                      <span className={`goal-badge${progress.reached ? ' reached' : ''}`}>
                        {progress.reached ? (
                          <>
                            <CheckCircle2 size={13} />
                            <span>Goal reached</span>
                          </>
                        ) : (
                          <span>{progress.percent}% saved</span>
                        )}
                      </span>
                      <h3>{goal.name}</h3>
                    </div>
                    <div className="entry-actions">
                      <button
                        type="button"
                        aria-label={`Edit ${goal.name}`}
                        onClick={() => openEditDialog(goal)}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${goal.name}`}
                        onClick={() => setDeleteTarget(goal)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  <div className="goal-amounts">
                    <strong>{formatMoney(goal.savedAmount)}</strong>
                    <span>of {formatMoney(goal.targetAmount)}</span>
                  </div>

                  <div
                    className="savings-progress"
                    role="progressbar"
                    aria-label={`${goal.name} progress`}
                    aria-valuemin={0}
                    aria-valuemax={goal.targetAmount}
                    aria-valuenow={goal.savedAmount}
                  >
                    <span style={{ width: `${progress.clampedPercent}%` }} />
                  </div>

                  <div className="goal-card-footer">
                    <small>
                      {progress.reached
                        ? `Target met (${formatMoney(goal.savedAmount)} saved)`
                        : `${formatMoney(progress.remaining)} left to go`}
                    </small>
                    <Button
                      type="button"
                      variant="outline"
                      className="update-saved-btn"
                      onClick={() => openSavedDialog(goal)}
                    >
                      <Wallet size={14} />
                      <span>Update saved</span>
                    </Button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {goalDialogOpen && (
        <div
          className="dialog-backdrop"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setGoalDialogOpen(false)
          }}
        >
          <section
            className="entry-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="goal-dialog-title"
          >
            <div className="dialog-heading">
              <h2 id="goal-dialog-title">{editingGoalId ? 'Edit savings goal' : 'Add savings goal'}</h2>
              <button type="button" aria-label="Close" onClick={() => setGoalDialogOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form noValidate onSubmit={handleGoalSubmit}>
              <label>
                Goal name
                <input
                  autoFocus
                  value={goalForm.name}
                  onChange={event => {
                    setGoalForm({ ...goalForm, name: event.target.value })
                    setGoalErrors(old => ({ ...old, name: undefined }))
                  }}
                  placeholder="e.g. Emergency fund"
                  aria-invalid={Boolean(goalErrors.name)}
                  aria-describedby={goalErrors.name ? 'goal-name-error' : undefined}
                />
                {goalErrors.name && (
                  <small id="goal-name-error" className="field-error">
                    {goalErrors.name}
                  </small>
                )}
              </label>

              <div className="form-row">
                <label>
                  Target amount
                  <input
                    min="0.01"
                    step="0.01"
                    type="number"
                    inputMode="decimal"
                    value={goalForm.targetAmount}
                    onChange={event => {
                      setGoalForm({ ...goalForm, targetAmount: event.target.value })
                      setGoalErrors(old => ({ ...old, targetAmount: undefined }))
                    }}
                    placeholder="0.00"
                    aria-invalid={Boolean(goalErrors.targetAmount)}
                    aria-describedby={goalErrors.targetAmount ? 'goal-target-error' : undefined}
                  />
                  {goalErrors.targetAmount && (
                    <small id="goal-target-error" className="field-error">
                      {goalErrors.targetAmount}
                    </small>
                  )}
                </label>

                <label>
                  Amount saved
                  <input
                    min="0"
                    step="0.01"
                    type="number"
                    inputMode="decimal"
                    value={goalForm.savedAmount}
                    onChange={event => {
                      setGoalForm({ ...goalForm, savedAmount: event.target.value })
                      setGoalErrors(old => ({ ...old, savedAmount: undefined }))
                    }}
                    placeholder="0.00"
                    aria-invalid={Boolean(goalErrors.savedAmount)}
                    aria-describedby={goalErrors.savedAmount ? 'goal-saved-error' : undefined}
                  />
                  {goalErrors.savedAmount && (
                    <small id="goal-saved-error" className="field-error">
                      {goalErrors.savedAmount}
                    </small>
                  )}
                </label>
              </div>

              <Button type="submit" className="save-entry">
                {editingGoalId ? 'Save changes' : 'Create goal'}
              </Button>
            </form>
          </section>
        </div>
      )}

      {savedDialogGoal && (
        <div
          className="dialog-backdrop"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setSavedDialogGoal(null)
          }}
        >
          <section
            className="entry-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="saved-dialog-title"
          >
            <div className="dialog-heading">
              <h2 id="saved-dialog-title">Update saved amount</h2>
              <button type="button" aria-label="Close" onClick={() => setSavedDialogGoal(null)}>
                <X size={18} />
              </button>
            </div>
            <form noValidate onSubmit={handleSavedSubmit}>
              <p className="dialog-subtitle">
                Recording progress for <strong>{savedDialogGoal.name}</strong> (target{' '}
                {formatMoney(savedDialogGoal.targetAmount)}).
              </p>

              <label>
                Amount saved
                <input
                  autoFocus
                  min="0"
                  step="0.01"
                  type="number"
                  inputMode="decimal"
                  value={savedInput}
                  onChange={event => {
                    setSavedInput(event.target.value)
                    setSavedError(undefined)
                  }}
                  placeholder="0.00"
                  aria-invalid={Boolean(savedError)}
                  aria-describedby={savedError ? 'saved-amount-error' : undefined}
                />
                {savedError && (
                  <small id="saved-amount-error" className="field-error">
                    {savedError}
                  </small>
                )}
              </label>

              <div className="quick-add-row" aria-label="Quick add amounts">
                {[10, 25, 50].map(step => (
                  <button
                    key={step}
                    type="button"
                    className="quick-add-chip"
                    onClick={() => adjustSavedInput(step)}
                  >
                    +${step}
                  </button>
                ))}
              </div>

              <Button type="submit" className="save-entry">
                Save progress
              </Button>
            </form>
          </section>
        </div>
      )}

      {deleteTarget && (
        <div
          className="dialog-backdrop"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setDeleteTarget(null)
          }}
        >
          <section
            className="entry-dialog confirm-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-dialog-title"
          >
            <div className="dialog-heading">
              <h2 id="delete-dialog-title">Delete savings goal?</h2>
              <button type="button" aria-label="Close" onClick={() => setDeleteTarget(null)}>
                <X size={18} />
              </button>
            </div>
            <p className="dialog-subtitle">
              Are you sure you want to delete <strong>{deleteTarget.name}</strong>? This will remove
              your {formatMoney(deleteTarget.savedAmount)} progress and cannot be undone.
            </p>
            <div className="confirm-actions">
              <Button
                type="button"
                variant="outline"
                className="cancel-btn"
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                className="danger-btn"
                onClick={confirmDelete}
              >
                Delete goal
              </Button>
            </div>
          </section>
        </div>
      )}
    </>
  )
}
