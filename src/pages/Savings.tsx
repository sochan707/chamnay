import { useMemo, useState, type FormEvent } from 'react'
import { Armchair, CarFront, CheckCircle2, GraduationCap, House, Laptop, Pencil, Plane, Plus, ShieldCheck, Target, Trash2, X, type LucideIcon } from 'lucide-react'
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

function goalSymbol(name: string): { Icon: LucideIcon; tone: 'accent' | 'companion' } {
  const text = name.toLowerCase()
  if (/car|vehicle/.test(text)) return { Icon: CarFront, tone: 'accent' }
  if (/sofa|furniture|couch/.test(text)) return { Icon: Armchair, tone: 'accent' }
  if (/trip|travel|flight|holiday/.test(text)) return { Icon: Plane, tone: 'companion' }
  if (/home|house/.test(text)) return { Icon: House, tone: 'companion' }
  if (/school|tuition|education/.test(text)) return { Icon: GraduationCap, tone: 'companion' }
  if (/laptop|computer/.test(text)) return { Icon: Laptop, tone: 'accent' }
  if (/emergency/.test(text)) return { Icon: ShieldCheck, tone: 'companion' }
  return { Icon: Target, tone: 'accent' }
}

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

  function editSavedGoal() {
    if (!savedDialogGoal) return
    const goal = savedDialogGoal
    setSavedDialogGoal(null)
    openEditDialog(goal)
  }

  function deleteSavedGoal() {
    if (!savedDialogGoal) return
    setDeleteTarget(savedDialogGoal)
    setSavedDialogGoal(null)
  }

  function confirmDelete() {
    if (!deleteTarget) return
    onDeleteGoal(deleteTarget.id)
    setDeleteTarget(null)
  }

  return (
    <>
      <div className="savings-page">
        <header className="savings-header">
          <div>
            <h1>Savings goals</h1>
            <p>Set targets, update what you have set aside, and track your progress.</p>
          </div>
          <Button type="button" className="add-entry savings-add" onClick={openAddDialog}>
            <Plus size={16} aria-hidden="true" />Add goal
          </Button>
        </header>

        <section className="savings-overview" aria-label="Savings summary">
          <div className="savings-overview-main">
            <span>Total saved across goals</span>
            <strong>{formatMoney(totals.totalSaved)}</strong>
            <p>{goals.length === 0 ? 'Create a goal to start tracking.' : `${goals.length} ${goals.length === 1 ? 'goal' : 'goals'} · ${totals.reachedCount} reached`}</p>
          </div>
          <div className="savings-overview-plan">
            <div className="plan-values">
              <div><span>Combined target</span><strong>{formatMoney(totals.totalTarget)}</strong></div>
              <div><span>Overall progress</span><strong>{totals.percent}%</strong></div>
            </div>
            <div className="savings-progress large" aria-hidden="true"><span style={{ width: `${totals.clampedPercent}%` }} /></div>
          </div>
        </section>

        <section className="savings-section" aria-labelledby="goals-list-title">
          <div className="activity-heading">
            <h2 id="goals-list-title">Your goals</h2>
          </div>
          {goals.length === 0 ? (
            <div className="goals-empty">
              <span className="goals-empty-icon" aria-hidden="true"><Target size={24} /></span>
              <h3>Your goals start here</h3>
              <p>Add a savings target to track your progress.</p>
              <Button type="button" className="add-entry" onClick={openAddDialog}><Plus size={16} aria-hidden="true" />Add your first goal</Button>
            </div>
          ) : (
            <div className="goals-list">
              {goals.map(goal => {
                const progress = getGoalProgress(goal)
                const { Icon, tone } = goalSymbol(goal.name)
                return (
                  <article className="goal-card" key={goal.id}>
                    <span className="goal-symbol" data-tone={tone} aria-hidden="true">
                      {progress.reached ? <CheckCircle2 size={25} /> : <Icon size={25} />}
                    </span>
                    <div className="goal-card-content">
                      <div className="goal-card-heading">
                        <h3>{goal.name}</h3>
                        <p className="goal-card-amount">{formatMoney(goal.savedAmount)}<span> / {formatMoney(goal.targetAmount)}</span></p>
                      </div>
                      <div className="goal-card-subline">
                        <span>{progress.reached ? 'Goal reached' : `${formatMoney(progress.remaining)} to go`}</span>
                        <button type="button" className="goal-card-update" aria-label={`Update ${goal.name}`} onClick={() => openSavedDialog(goal)}>
                          <Pencil size={16} aria-hidden="true" />
                        </button>
                      </div>
                      <div className="goal-card-progress" role="progressbar" aria-label={`${goal.name} progress`} aria-valuemin={0} aria-valuemax={goal.targetAmount} aria-valuenow={Math.min(goal.savedAmount, goal.targetAmount)} aria-valuetext={`${formatMoney(goal.savedAmount)} of ${formatMoney(goal.targetAmount)}`}>
                        <span style={{ width: `${progress.clampedPercent}%` }} />
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      </div>

      {goalDialogOpen && (
        <div
          className="dialog-backdrop"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setGoalDialogOpen(false)
          }}
        >
          <section
            className="entry-dialog savings-dialog"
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
              <p className="dialog-subtitle">Give this goal a name and an amount to work toward.</p>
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
                  Already saved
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
            className="entry-dialog savings-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="saved-dialog-title"
          >
            <div className="dialog-heading">
              <h2 id="saved-dialog-title">Update your progress</h2>
              <button type="button" aria-label="Close" onClick={() => setSavedDialogGoal(null)}>
                <X size={18} />
              </button>
            </div>
            <form noValidate onSubmit={handleSavedSubmit}>
              <p className="dialog-subtitle">
                <strong>{savedDialogGoal.name}</strong> · Target {formatMoney(savedDialogGoal.targetAmount)}
              </p>

              <label>
                Total saved so far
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

              <div className="quick-add-row" aria-label="Add to total saved">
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
              <div className="savings-dialog-tools">
                <button type="button" onClick={editSavedGoal}><Pencil size={15} aria-hidden="true" /> Edit goal</button>
                <button type="button" onClick={deleteSavedGoal}><Trash2 size={15} aria-hidden="true" /> Delete goal</button>
              </div>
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
            className="entry-dialog confirm-dialog savings-dialog"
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
