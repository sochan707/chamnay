import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router'
import {
  ArrowRight, BellRing, BookOpen, Bus, Coffee, Gamepad2, Gauge, Gift, HeartPulse, House, Pencil, PieChart, Plus,
  ReceiptText, Shapes, ShoppingBag, Tag, Trash2, Utensils, X, type LucideIcon,
} from 'lucide-react'
import { type Transaction } from './data/demo'
import {
  CATEGORY_COLOR_KEYS, CATEGORY_ICON_KEYS, addCustomCategory, categoryIdFromLegacyName, findCategory,
  removeCustomCategory, updateCustomCategory, validateCategory,
  type Category, type CategoryColorKey, type CategoryErrors, type CategoryIconKey, type CategoryInput,
} from './lib/categories'
import { DATE_RANGE_LABELS, deleteEntry, filterEntries, getSummary, hasFilters, localDate, NO_FILTERS, saveEntry, validateEntry, type DateRange, type EntryFilters, type EntryForm, type FormErrors } from './lib/expenses'
import { readLedger, writeLedger, type LedgerV2 } from './lib/ledger'
import { limitStatus, removeLimit, setLimit, validateLimit, validateMonthlyPlan, type BudgetLimits } from './lib/budgets'
import { Button } from '@/components/ui/button'
import { Eye, EyeOff, Monitor, Moon, Sun } from 'lucide-react'
import { applyPalette, applyTheme, PALETTES, readPalette, readTheme, savePalette, saveTheme, systemPrefersDark, type Palette, type ThemeChoice } from './lib/theme'
import SpendingHistory from './SpendingHistory'
import { Bills } from './components/Bills'
import { isBillReminders, type BillReminder } from './lib/bills'
import { defaultProfile, loadProfile, persistProfile, validateProfile, type Profile, type ProfileErrors } from './lib/profile'
import { isLowBalance, parseThreshold, validThreshold } from './lib/lowBalance'
import { getGoalProgress, loadSavingsGoals, saveSavingsGoals, type SavingsGoal } from './lib/savings'
import { Savings } from './pages/Savings'
import './home.css'

const figmaIcon = (n: number) => `/figma/icon-${n}.svg`
const money = (n: number) => `${n < 0 ? '−' : ''}$${Math.abs(n).toFixed(2)}`
const lowBalanceKey = 'chamnay.low-balance-threshold.v1'
const shortcutsStorageKey = 'chamnay.expense-shortcuts.v1'
type ExpenseShortcut = { id: string; title: string; categoryId: string; amount: number }
type ShortcutDraft = Omit<ExpenseShortcut, 'id' | 'amount'> & { amount: string }
const nav: { label: string; to: string; icon: number | null }[] = [
  { label: 'Home', to: '/', icon: 16 },
  { label: 'Spending', to: '/history', icon: null },
  { label: 'Bills', to: '/bills', icon: 17 },
  { label: 'Savings', to: '/savings', icon: 18 },
  { label: 'Settings', to: '/settings', icon: 19 },
]

const categoryIcons: Record<CategoryIconKey, LucideIcon> = {
  tag: Tag, utensils: Utensils, bus: Bus, receipt: ReceiptText, 'shopping-bag': ShoppingBag, shapes: Shapes,
  heart: HeartPulse, book: BookOpen, gamepad: Gamepad2, home: House, gift: Gift, coffee: Coffee,
}

const iconLabels: Record<CategoryIconKey, string> = {
  tag: 'Tag', utensils: 'Food', bus: 'Transport', receipt: 'Receipt', 'shopping-bag': 'Shopping', shapes: 'Shapes',
  heart: 'Health', book: 'Education', gamepad: 'Entertainment', home: 'Home', gift: 'Gift', coffee: 'Coffee',
}

const colorLabels: Record<CategoryColorKey, string> = {
  rose: 'Rose', peach: 'Peach', amber: 'Amber', sage: 'Sage', blue: 'Blue', lavender: 'Lavender',
}

// Shortcuts saved before categories had ids store a category name; map it to the matching ready-made id.
function readExpenseShortcuts(): ExpenseShortcut[] {
  try {
    const saved = localStorage.getItem(shortcutsStorageKey)
    const parsed: unknown = saved ? JSON.parse(saved) : []
    if (!Array.isArray(parsed)) return []
    return parsed.flatMap(item => item && typeof item.id === 'string' && typeof item.title === 'string' && typeof item.amount === 'number' && Number.isFinite(item.amount) && item.amount > 0
      ? [{ id: item.id, title: item.title, amount: item.amount, categoryId: typeof item.categoryId === 'string' ? item.categoryId : categoryIdFromLegacyName(typeof item.category === 'string' ? item.category : '') }]
      : [])
  } catch { return [] }
}

function readProfile(): Profile {
  try { return loadProfile(localStorage) } catch { return defaultProfile }
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase() ?? '').join('') || 'U'
}

function readLowBalanceThreshold(): number | null {
  try {
    const saved = localStorage.getItem(lowBalanceKey)
    if (saved === null) return null
    const value: unknown = JSON.parse(saved)
    return validThreshold(value) ? value : null
  } catch { return null }
}

function Brand() {
  return <Link className="brand" to="/" aria-label="Chamnay home"><span className="brand-mark"><img src={figmaIcon(15)} alt="" /><i /></span><span className="brand-name">chamnay<span>.</span></span></Link>
}

function Navigation({ mobile = false }: { mobile?: boolean }) {
  return <nav className={mobile ? 'mobile-nav' : 'side-nav'} aria-label="Main navigation">{nav.map(item => <NavLink key={item.to} to={item.to} end={item.to === '/'} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>{item.icon === null ? <PieChart aria-hidden="true" /> : <img src={figmaIcon(item.icon)} alt="" />}<span>{item.label}</span></NavLink>)}</nav>
}

function Modal({ children, onClose, labelledBy, describedBy, role = 'dialog', className = '' }: {
  children: ReactNode
  onClose: () => void
  labelledBy: string
  describedBy?: string
  role?: 'dialog' | 'alertdialog'
  className?: string
}) {
  const panelRef = useRef<HTMLElement>(null)
  const onCloseRef = useRef(onClose)
  useEffect(() => { onCloseRef.current = onClose }, [onClose])
  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null
    const panel = panelRef.current
    const focusable = () => Array.from(panel?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])') ?? [])
    const focusTimer = window.setTimeout(() => (panel?.querySelector<HTMLElement>('[data-autofocus]') ?? focusable()[0] ?? panel)?.focus(), 0)
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') { event.preventDefault(); onCloseRef.current(); return }
      if (event.key !== 'Tab') return
      const items = focusable()
      if (!items.length) return
      const first = items[0]
      const last = items.at(-1)!
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      window.clearTimeout(focusTimer)
      document.removeEventListener('keydown', handleKeyDown)
      previousFocus?.focus()
    }
  }, [])
  return <div className="dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}><section ref={panelRef} tabIndex={-1} className={`entry-dialog ${className}`.trim()} role={role} aria-modal="true" aria-labelledby={labelledBy} aria-describedby={describedBy}>{children}</section></div>
}

function CategoryMark({ category, size = 'normal' }: { category: Category; size?: 'normal' | 'small' }) {
  const Icon = categoryIcons[category.icon]
  return <span className={`category-mark ${size === 'small' ? 'small' : ''}`} data-color={category.color} aria-hidden="true"><Icon /></span>
}

function Shell() {
  const location = useLocation()
  const page = nav.find(item => item.to === location.pathname)?.label ?? 'Home'
  const [ledger, setLedger] = useState<LedgerV2>(readLedger)
  useEffect(() => writeLedger(ledger), [ledger])
  const [profile, setProfile] = useState<Profile>(readProfile)
  const [profileAvatarFailed, setProfileAvatarFailed] = useState(false)
  useEffect(() => setProfileAvatarFailed(false), [profile.avatar])
  const [lowBalanceThreshold, setLowBalanceThreshold] = useState<number | null>(readLowBalanceThreshold)
  useEffect(() => {
    try {
      if (lowBalanceThreshold === null) localStorage.removeItem(lowBalanceKey)
      else localStorage.setItem(lowBalanceKey, JSON.stringify(lowBalanceThreshold))
    } catch { /* Browser storage may be disabled. */ }
  }, [lowBalanceThreshold])
  const saveProfileChanges = (next: Profile) => {
    try {
      persistProfile(localStorage, next)
      setProfile(next)
      return true
    } catch { return false }
  }
  const [theme, setTheme] = useState<ThemeChoice>(readTheme)
  const [systemDark, setSystemDark] = useState(systemPrefersDark)
  const isDark = theme === 'dark' || (theme === 'system' && systemDark)
  useEffect(() => {
    saveTheme(theme)
    applyTheme(theme)
    if (theme !== 'system' || typeof window.matchMedia !== 'function') return
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    const follow = () => { applyTheme('system', query.matches); setSystemDark(query.matches) }
    query.addEventListener('change', follow)
    return () => query.removeEventListener('change', follow)
  }, [theme])
  const [palette, setPalette] = useState<Palette>(readPalette)
  useEffect(() => { savePalette(palette); applyPalette(palette) }, [palette])
  const [savingsGoals, setSavingsGoals] = useState<SavingsGoal[]>(loadSavingsGoals)
  useEffect(() => { saveSavingsGoals(savingsGoals) }, [savingsGoals])
  function addSavingsGoal(input: { name: string; targetAmount: number; savedAmount: number }) {
    const next: SavingsGoal = { id: `sg-${Date.now()}`, ...input, updatedAt: new Date().toISOString() }
    setSavingsGoals(old => [next, ...old])
  }
  function updateSavingsGoal(id: string, input: { name: string; targetAmount: number; savedAmount: number }) {
    const updatedAt = new Date().toISOString()
    setSavingsGoals(old => old.map(goal => (goal.id === id ? { ...goal, ...input, updatedAt } : goal)))
  }
  function updateSavedAmount(id: string, savedAmount: number) {
    const updatedAt = new Date().toISOString()
    setSavingsGoals(old => old.map(goal => (goal.id === id ? { ...goal, savedAmount, updatedAt } : goal)))
  }
  function deleteSavingsGoal(id: string) {
    setSavingsGoals(old => old.filter(goal => goal.id !== id))
  }
  return <div className="app-shell"><aside className="sidebar"><Brand /><Navigation /><div className="sidebar-note"><span><img src={figmaIcon(20)} alt="" /></span><strong>Small steps count.</strong><small>One clear day at a time.</small></div></aside><div className="main-shell"><header className="topbar"><div className="mobile-brand"><Brand /></div><div className="breadcrumb">Your space <span>/</span> {page}</div><div className="profile"><button type="button" className="theme-toggle" aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={() => setTheme(isDark ? 'light' : 'dark')}>{isDark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}</button><span>{profile.displayName}</span>{profile.avatar && !profileAvatarFailed ? <img className="profile-photo" src={profile.avatar} alt="" onError={() => setProfileAvatarFailed(true)} /> : <b>{initials(profile.displayName)}</b>}</div></header><main className={`page${location.pathname === '/settings' ? ' page-settings' : ''}`}><Routes><Route path="/" element={<Home ledger={ledger} setLedger={setLedger} lowBalanceThreshold={lowBalanceThreshold} savingsGoals={savingsGoals} />} /><Route path="/history" element={<Home historyOnly ledger={ledger} setLedger={setLedger} lowBalanceThreshold={lowBalanceThreshold} />} /><Route path="/settings" element={<Settings ledger={ledger} setLedger={setLedger} theme={theme} setTheme={setTheme} palette={palette} setPalette={setPalette} profile={profile} onSaveProfile={saveProfileChanges} threshold={lowBalanceThreshold} onThresholdChange={setLowBalanceThreshold} />} /><Route path="/bills" element={null} /><Route path="/savings" element={<Savings goals={savingsGoals} onAddGoal={addSavingsGoal} onUpdateGoal={updateSavingsGoal} onUpdateSavedAmount={updateSavedAmount} onDeleteGoal={deleteSavingsGoal} />} /><Route path="*" element={<Planned title="Page not found" />} /></Routes><Bills active={location.pathname === '/bills'} /></main></div><Navigation mobile /></div>
}

function Planned({ title }: { title: string }) {
  return <section className="planned"><h1>{title}</h1><p>This part of Chamnay is planned for a future prototype step.</p><Link to="/">Back to Home</Link></section>
}

function Summary({ balance, spent, monthlyPlan, onMonthlyPlanChange }: { balance: number; spent: number; monthlyPlan: number; onMonthlyPlanChange: (amount: number) => void }) {
  const percent = Math.round(spent / monthlyPlan * 100)
  const [hidden, setHidden] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | undefined>()
  const negative = balance < 0
  function savePlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextError = validateMonthlyPlan(draft)
    setError(nextError)
    if (nextError) return
    onMonthlyPlanChange(Number(draft))
    setEditing(false)
  }
  return <>
    <section className="summary" aria-label="Monthly money summary"><div className={`balance${negative ? ' negative' : ''}`}><div className="balance-copy"><span>Available balance <button type="button" className="balance-toggle" aria-pressed={hidden} aria-label={hidden ? 'Show balance' : 'Hide balance'} onClick={() => setHidden(h => !h)}>{hidden ? <Eye size={16} aria-hidden="true" /> : <EyeOff size={16} aria-hidden="true" />}</button></span><strong data-testid="balance-amount">{hidden ? '$••••' : money(balance)}</strong><p>{hidden ? 'Balance hidden.' : negative ? 'You’re below zero. Spending is more than income.' : 'Here’s what you have left to work with.'}</p></div><div className="balance-art" aria-hidden="true"><img src={figmaIcon(2)} alt="" /><i className="bubble small" /><i className="bubble medium" /><i className="bubble large" /></div></div><div className="plan"><div className="plan-values"><div><span>Spent this month</span><strong>{money(spent)}</strong></div><div><span className="plan-value-label">Monthly plan <button type="button" className="edit-plan" aria-label="Edit monthly plan" onClick={() => { setDraft(monthlyPlan.toFixed(2)); setError(undefined); setEditing(true) }}><Pencil size={14} aria-hidden="true" /></button></span><strong data-testid="monthly-plan-amount">{money(monthlyPlan)}</strong></div></div><div className="progress-label"><span>Budget used</span><strong>{percent}%</strong></div><div className="progress"><span style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} /></div></div></section>
    {editing && <Modal onClose={() => setEditing(false)} labelledBy="monthly-plan-dialog-title"><div className="dialog-heading"><h2 id="monthly-plan-dialog-title">Edit monthly plan</h2><button type="button" aria-label="Close" onClick={() => setEditing(false)}><X size={18} /></button></div><form noValidate onSubmit={savePlan}><label>Monthly plan amount<input data-autofocus type="number" inputMode="decimal" min="0.01" step="0.01" value={draft} aria-invalid={!!error} aria-describedby={error ? 'monthly-plan-error' : undefined} onChange={event => { setDraft(event.target.value); setError(undefined) }} /></label>{error && <small className="field-error" id="monthly-plan-error" role="alert">{error}</small>}<div className="plan-edit-actions"><Button type="button" onClick={() => setEditing(false)}>Cancel</Button><Button type="submit" className="save-entry">Save plan</Button></div></form></Modal>}
  </>
}

function displayDate(date: string, today: string) {
  if (date === today) return 'Today'
  const yesterday = new Date(`${today}T12:00:00`)
  yesterday.setDate(yesterday.getDate() - 1)
  if (date === localDate(yesterday)) return 'Yesterday'
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function emptyEntry(today: string): EntryForm {
  return { title: '', categoryId: '', amount: '', kind: 'expense', date: today }
}

function readNextBill(): BillReminder | null {
  try {
    const saved = localStorage.getItem('chamnay.bill-reminders.v1')
    if (!saved) return null
    const parsed: unknown = JSON.parse(saved)
    return isBillReminders(parsed) ? parsed.filter(bill => bill.status === 'upcoming').sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0] ?? null : null
  } catch { return null }
}

function QuickExpenses({ shortcuts, categories, onChoose, onManage }: { shortcuts: ExpenseShortcut[]; categories: Category[]; onChoose: (shortcut: ExpenseShortcut) => void; onManage: () => void }) {
  return <section className="quick-expenses" aria-labelledby="quick-expenses-title">
    <div className="quick-expenses-heading"><h2 id="quick-expenses-title">Quick expenses</h2><Button type="button" className="manage-shortcuts" onClick={onManage}>Manage shortcuts</Button></div>
    {shortcuts.length ? <div className="quick-expenses-list">{shortcuts.map(shortcut => <button className="quick-expense" key={shortcut.id} type="button" onClick={() => onChoose(shortcut)}><span><strong>{shortcut.title}</strong><small>{findCategory(categories, shortcut.categoryId).name}</small></span><b>{money(shortcut.amount)}</b></button>)}</div> : <p className="quick-expenses-empty">Save a shortcut for an expense you make often.</p>}
  </section>
}

const emptyShortcut: ShortcutDraft = { title: '', categoryId: '', amount: '' }

function Home({ historyOnly = false, ledger, setLedger, lowBalanceThreshold, savingsGoals = [] }: { historyOnly?: boolean; ledger: LedgerV2; setLedger: React.Dispatch<React.SetStateAction<LedgerV2>>; lowBalanceThreshold: number | null; savingsGoals?: SavingsGoal[] }) {
  const navigate = useNavigate()
  const primaryGoal = savingsGoals[0] ?? null
  const primaryGoalProgress = primaryGoal ? getGoalProgress(primaryGoal) : null
  const { entries, startingEntries, categories } = ledger
  const setEntries = (update: (entries: Transaction[]) => Transaction[]) => setLedger(old => ({ ...old, entries: update(old.entries) }))
  const [nextBill] = useState(readNextBill)
  const [filters, setFilters] = useState<EntryFilters>(NO_FILTERS)
  const [editId, setEditId] = useState<string | null>(null)
  const [form, setForm] = useState<EntryForm>(() => emptyEntry(localDate()))
  const [errors, setErrors] = useState<FormErrors>({})
  const [dialog, setDialog] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null)
  const [fromShortcut, setFromShortcut] = useState(false)
  const [shortcuts, setShortcuts] = useState<ExpenseShortcut[]>(readExpenseShortcuts)
  const [shortcutManagerOpen, setShortcutManagerOpen] = useState(false)
  const [shortcutFormOpen, setShortcutFormOpen] = useState(false)
  const [shortcutEditId, setShortcutEditId] = useState<string | null>(null)
  const [shortcutDraft, setShortcutDraft] = useState<ShortcutDraft>(emptyShortcut)
  const [shortcutError, setShortcutError] = useState('')
  const [shortcutSearch, setShortcutSearch] = useState('')
  const [today, setToday] = useState(localDate)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const refreshDate = () => {
      clearTimeout(timer)
      const now = new Date()
      setToday(localDate(now))
      timer = setTimeout(refreshDate, new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime())
    }
    refreshDate()
    document.addEventListener('visibilitychange', refreshDate)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', refreshDate)
    }
  }, [])
  useEffect(() => {
    try { localStorage.setItem(shortcutsStorageKey, JSON.stringify(shortcuts)) } catch { /* Browser storage may be disabled. */ }
  }, [shortcuts])
  const month = today.slice(0, 7)
  const summary = getSummary(entries, startingEntries, ledger.startingBalance, month)
  const matchingShortcuts = shortcuts.filter(shortcut => `${shortcut.title} ${findCategory(categories, shortcut.categoryId).name}`.toLowerCase().includes(shortcutSearch.trim().toLowerCase()))
  // Drop picks for categories deleted in Settings so they cannot hide every entry.
  const activeFilters = useMemo(() => ({ ...filters, categoryIds: filters.categoryIds.filter(id => categories.some(category => category.id === id)) }), [filters, categories])
  const visible = useMemo(() => filterEntries(entries, activeFilters, today), [entries, activeFilters, today])
  const toggleCategory = (id: string) => setFilters(old => ({ ...old, categoryIds: old.categoryIds.includes(id) ? old.categoryIds.filter(item => item !== id) : [...old.categoryIds, id] }))
  const categoryMenu = useRef<HTMLDetailsElement>(null)
  const dateMenu = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const close = (event: Event) => {
      const cat = categoryMenu.current
      if (cat?.open && (event instanceof KeyboardEvent ? event.key === 'Escape' : !cat.contains(event.target as Node))) cat.open = false
      const date = dateMenu.current
      if (date?.open && (event instanceof KeyboardEvent ? event.key === 'Escape' : !date.contains(event.target as Node))) date.open = false
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close) }
  }, [])
  const pickedCount = activeFilters.categoryIds.length
  const categoryLabel = pickedCount === 0 ? 'All categories' : pickedCount === 1 ? findCategory(categories, activeFilters.categoryIds[0]).name : `${pickedCount} categories`

  function open(entry?: Transaction) {
    setFromShortcut(false)
    setEditId(entry?.id ?? null)
    setForm(entry ? { title: entry.title, categoryId: entry.categoryId ?? '', amount: String(entry.amount), kind: entry.kind, date: entry.date } : emptyEntry(today))
    setErrors({})
    setDialog(true)
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextErrors = validateEntry(form)
    if (form.kind === 'expense' && form.categoryId && !categories.some(category => category.id === form.categoryId)) nextErrors.categoryId = 'Choose an available category.'
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return
    setEntries(old => saveEntry(old, form, editId ?? crypto.randomUUID()))
    setDialog(false)
  }

  function confirmDelete() {
    if (deleteTarget) setEntries(old => deleteEntry(old, deleteTarget.id))
    setDeleteTarget(null)
  }

  function chooseShortcut(shortcut: ExpenseShortcut) {
    setFromShortcut(true)
    setEditId(null)
    setForm({ title: shortcut.title, categoryId: shortcut.categoryId, amount: String(shortcut.amount), kind: 'expense', date: today })
    setErrors({})
    setDialog(true)
  }

  function openShortcutManager(shortcut?: ExpenseShortcut) {
    setShortcutEditId(shortcut?.id ?? null)
    setShortcutDraft(shortcut ? { title: shortcut.title, categoryId: shortcut.categoryId, amount: String(shortcut.amount) } : emptyShortcut)
    setShortcutError('')
    setShortcutFormOpen(!!shortcut)
    setShortcutManagerOpen(true)
  }

  function closeShortcutForm() {
    setShortcutEditId(null)
    setShortcutDraft(emptyShortcut)
    setShortcutError('')
    setShortcutFormOpen(false)
  }

  function saveShortcut(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const amount = Number(shortcutDraft.amount)
    if (!shortcutDraft.title.trim() || !categories.some(category => category.id === shortcutDraft.categoryId) || !/^\d+(\.\d{1,2})?$/.test(shortcutDraft.amount.trim()) || !Number.isFinite(amount) || amount <= 0) {
      setShortcutError('Enter a name, choose a category, and enter an amount above zero (up to two decimal places).')
      return
    }
    const shortcut = { id: shortcutEditId ?? crypto.randomUUID(), title: shortcutDraft.title.trim(), categoryId: shortcutDraft.categoryId, amount }
    setShortcuts(current => shortcutEditId ? current.map(item => item.id === shortcutEditId ? shortcut : item) : [...current, shortcut])
    closeShortcutForm()
  }

  function manageCategories() {
    const blank = emptyEntry(today)
    const isDirty = form.title !== blank.title || form.amount !== blank.amount || form.categoryId !== blank.categoryId || form.kind !== blank.kind || form.date !== blank.date
    if (isDirty && !window.confirm('Discard this entry and manage categories?')) return
    setDialog(false)
    navigate('/settings#categories')
  }

  const selectedCategory = form.categoryId ? findCategory(categories, form.categoryId) : null
  return <>
    {historyOnly ? <SpendingHistory entries={entries} categories={categories} onEdit={open} onDelete={setDeleteTarget} /> : <>
    <Summary {...summary} monthlyPlan={ledger.monthlyPlan} onMonthlyPlanChange={amount => setLedger(old => ({ ...old, monthlyPlan: amount }))} />
    <QuickExpenses shortcuts={shortcuts} categories={categories} onChoose={chooseShortcut} onManage={() => openShortcutManager()} />
    {lowBalanceThreshold !== null && isLowBalance(summary.balance, lowBalanceThreshold) && <div className="low-balance-alert" role="alert"><BellRing size={20} aria-hidden="true" /><div><strong>Low balance</strong><p>Your available balance of {money(summary.balance)} is below your {money(lowBalanceThreshold)} alert threshold.</p></div><Link to="/settings">Change alert</Link></div>}
    <div className="lower"><section className="activity" aria-labelledby="activity-title"><div className="activity-heading"><h2 id="activity-title">Money in &amp; out</h2><Button className="add-entry" onClick={() => open()}><img src={figmaIcon(3)} alt="" />Add entry</Button></div><div className="filters"><div className="filter-group"><details ref={dateMenu} className="filter date-filter"><summary aria-label={`Filter by date: ${DATE_RANGE_LABELS[filters.range]}`}><img src={figmaIcon(4)} alt="" /><span>{DATE_RANGE_LABELS[filters.range]}</span><img className="chevron" src={figmaIcon(5)} alt="" /></summary><div className="filter-options" role="listbox" aria-label="Date ranges">{(Object.entries(DATE_RANGE_LABELS) as [DateRange, string][]).map(([rangeKey, label]) => <button key={rangeKey} type="button" role="option" aria-selected={filters.range === rangeKey} className={`filter-option ${filters.range === rangeKey ? 'active' : ''}`} onClick={() => { setFilters(old => ({ ...old, range: rangeKey })); if (dateMenu.current) dateMenu.current.open = false }}><span>{label}</span></button>)}</div><select className="sr-only" aria-label="Filter by date" value={filters.range} onChange={event => setFilters(old => ({ ...old, range: event.target.value as DateRange }))}>{(Object.entries(DATE_RANGE_LABELS) as [DateRange, string][]).map(([rangeKey, label]) => <option key={rangeKey} value={rangeKey}>{label}</option>)}</select></details><details ref={categoryMenu} className="filter category-filter"><summary aria-label={`Filter by category: ${categoryLabel}`}>{categoryLabel}<img className="chevron" src={figmaIcon(5)} alt="" /></summary><fieldset><legend className="sr-only">Show categories</legend>{categories.map(category => <label key={category.id}><input type="checkbox" checked={activeFilters.categoryIds.includes(category.id)} onChange={() => toggleCategory(category.id)} />{category.name}</label>)}</fieldset></details>{hasFilters(activeFilters) && <button type="button" className="clear-filters" onClick={() => setFilters(NO_FILTERS)}>Clear filters</button>}</div><div className="month"><img src={figmaIcon(1)} alt="" /><span>{new Date(`${today}T12:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</span></div></div>{filters.range === 'custom' && <div className="date-range"><label>From<input type="date" value={filters.from} onChange={event => setFilters(old => ({ ...old, from: event.target.value }))} /></label><label>To<input type="date" value={filters.to} onChange={event => setFilters(old => ({ ...old, to: event.target.value }))} /></label></div>}<div className="entry-list">{visible.length ? visible.map(entry => {
      const category = findCategory(categories, entry.categoryId)
      return <div className="entry" key={entry.id}>{entry.kind === 'income' ? <span className="entry-icon income"><img src={figmaIcon(9)} alt="" /></span> : <CategoryMark category={category} />}<div className="entry-info"><strong>{entry.title}</strong><small>{entry.kind === 'income' ? 'Income source' : category.name} · {displayDate(entry.date, today)}</small></div><strong className={`entry-amount ${entry.kind}`}>{entry.kind === 'income' ? '+' : '−'}{money(entry.amount)}</strong><div className="entry-actions"><button aria-label={`Edit ${entry.title}`} onClick={() => open(entry)}><img src={figmaIcon(7)} alt="" /></button><button aria-label={`Delete ${entry.title}`} onClick={() => setDeleteTarget(entry)}><img src={figmaIcon(8)} alt="" /></button></div></div>
    }) : <p className="entry-empty">No entries match these filters.</p>}</div><div className="activity-footer"><Link className="view-history" to="/history">View all spending <ArrowRight aria-hidden="true" size={15} /></Link></div></section><aside className="ahead" aria-labelledby="ahead-title"><div className="ahead-heading"><h2 id="ahead-title">A little look ahead</h2><img src={figmaIcon(10)} alt="" /></div><div className="ahead-grid"><article className="ahead-card bill"><span className="ahead-icon"><img src={figmaIcon(11)} alt="" /></span><small>{nextBill ? 'Coming up' : 'Bill reminders'}</small><h3>{nextBill?.name ?? 'No bills yet'}</h3><p>{nextBill ? `Due ${displayDate(nextBill.dueDate, today)}` : 'Plan your next payment'}</p>{nextBill && <strong className="bill-amount">{money(nextBill.amount)}</strong>}<Link to="/bills">{nextBill ? 'View bills' : 'Add a reminder'} <img src={figmaIcon(12)} alt="" /></Link></article><article className="ahead-card savings"><span className="ahead-icon"><img src={figmaIcon(13)} alt="" /></span><small>{primaryGoal ? primaryGoal.name : 'Savings goal'}</small>{primaryGoal ? <><h3>{money(primaryGoal.savedAmount)} <span>of {money(primaryGoal.targetAmount)}</span></h3><div className="savings-progress"><span style={{ width: `${primaryGoalProgress?.clampedPercent ?? 0}%` }} /></div></> : <><h3>No goal yet</h3><p>Set a target to track your progress.</p></>}<Link to="/savings">{primaryGoal ? (savingsGoals.length > 1 ? `See all ${savingsGoals.length} goals` : 'See your goal') : 'Set a goal'} <img src={figmaIcon(14)} alt="" /></Link></article></div></aside></div>
    <p className="sample-note">Your entries are saved in this browser.</p></>}
    {shortcutManagerOpen && <Modal onClose={() => setShortcutManagerOpen(false)} labelledBy="shortcut-dialog-title" className="shortcut-dialog"><div className="dialog-heading"><div><h2 id="shortcut-dialog-title">Manage quick expenses</h2><p>Shortcuts save a name, category, and amount for next time.</p></div><button type="button" aria-label="Close" onClick={() => setShortcutManagerOpen(false)}><X size={18} /></button></div>
      {!shortcutFormOpen && <>
        {shortcuts.length > 4 && <label className="shortcut-search">Search shortcuts<input type="search" value={shortcutSearch} onChange={event => setShortcutSearch(event.target.value)} placeholder="Name or category" /></label>}
        {shortcuts.length === 0 && <p className="shortcut-manager-empty">No quick expenses yet. Add one for an expense you make often.</p>}
        {shortcuts.length > 0 && <div className="shortcut-manage-list" aria-label="Saved shortcuts">{matchingShortcuts.length ? matchingShortcuts.map(shortcut => <div className="shortcut-manage-item" key={shortcut.id}><span><strong>{shortcut.title}</strong><small>{findCategory(categories, shortcut.categoryId).name} · {money(shortcut.amount)}</small></span><div><button type="button" aria-label={`Edit ${shortcut.title} shortcut`} onClick={() => openShortcutManager(shortcut)}><Pencil size={15} /></button><button type="button" aria-label={`Delete ${shortcut.title} shortcut`} onClick={() => { setShortcuts(current => current.filter(item => item.id !== shortcut.id)); if (shortcutEditId === shortcut.id) closeShortcutForm() }}><Trash2 size={15} /></button></div></div>) : <p className="shortcut-no-results">No shortcuts match that search.</p>}</div>}
      </>}
      {!shortcutFormOpen ? <Button type="button" className="shortcut-add-trigger" onClick={() => { closeShortcutForm(); setShortcutFormOpen(true) }}><Plus size={15} aria-hidden="true" />Add shortcut</Button> : <form noValidate onSubmit={saveShortcut}><h3>{shortcutEditId ? 'Edit shortcut' : 'New shortcut'}</h3><label>Expense name<input autoFocus value={shortcutDraft.title} onChange={event => { setShortcutDraft(current => ({ ...current, title: event.target.value })); setShortcutError('') }} placeholder="e.g. Morning coffee" /></label><label>Category<select value={shortcutDraft.categoryId} onChange={event => { setShortcutDraft(current => ({ ...current, categoryId: event.target.value })); setShortcutError('') }}><option value="">Choose a category</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label><label>Amount<input type="number" min="0.01" step="0.01" inputMode="decimal" value={shortcutDraft.amount} onChange={event => { setShortcutDraft(current => ({ ...current, amount: event.target.value })); setShortcutError('') }} placeholder="0.00" /></label>{shortcutError && <small className="field-error" role="alert">{shortcutError}</small>}<div className="shortcut-form-actions"><Button type="submit" className="save-entry">{shortcutEditId ? 'Save shortcut' : 'Add shortcut'}</Button><Button type="button" onClick={closeShortcutForm}>Cancel</Button></div></form>}</Modal>}
    {dialog && <EntryDialog editId={editId} fromShortcut={fromShortcut} form={form} setForm={setForm} errors={errors} setErrors={setErrors} categories={categories} selectedCategory={selectedCategory} onClose={() => setDialog(false)} onSubmit={save} onManage={manageCategories} />}
    {deleteTarget && <Modal onClose={() => setDeleteTarget(null)} labelledBy="confirm-title" describedBy="confirm-description" role="alertdialog" className="confirm-dialog"><h2 id="confirm-title">Delete entry?</h2><p id="confirm-description">Delete “{deleteTarget.title}”? This cannot be undone.</p><div className="confirm-actions"><Button type="button" onClick={() => setDeleteTarget(null)}>Cancel</Button><Button type="button" className="delete-confirm" onClick={confirmDelete}>Delete entry</Button></div></Modal>}
  </>
}

function Limits({ entries, categories, limits, month, setLimits }: {
  entries: Transaction[]
  categories: Category[]
  limits: BudgetLimits
  month: string
  setLimits: (update: (limits: BudgetLimits) => BudgetLimits) => void
}) {
  const [editor, setEditor] = useState<{ categoryId: string; amount: string; editing: boolean } | null>(null)
  const [error, setError] = useState<string>()
  const monthLabel = new Date(`${month}-01T12:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  const limited = categories.filter(category => limits[category.id] !== undefined)

  function openEditor(categoryId?: string) {
    setError(undefined)
    const id = categoryId ?? categories.find(category => limits[category.id] === undefined)?.id ?? categories[0].id
    setEditor({ categoryId: id, amount: limits[id] !== undefined ? String(limits[id]) : '', editing: !!categoryId })
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editor) return
    const nextError = validateLimit(editor.amount)
    setError(nextError)
    if (nextError) return
    setLimits(old => setLimit(old, editor.categoryId, Number(editor.amount)))
    setEditor(null)
  }

  return <section className="category-panel limits" aria-labelledby="limits-title"><div className="category-panel-heading"><div><h2 id="limits-title">Monthly limits</h2><p>Spending in {monthLabel} · resets on the 1st</p></div></div><div className="limits-content"><div className="settings-card-heading"><span className="settings-icon"><Gauge size={20} aria-hidden="true" /></span><div><h3>Category spending</h3></div><Button className="limits-set-button" onClick={() => openEditor()}>Set limit</Button></div><div className="entry-list">{limited.length ? limited.map(category => {
    const limit = limits[category.id]
    const { spent, remaining, percent } = limitStatus(entries, category.id, limit, month)
    const state = remaining < 0 ? 'over' : percent >= 80 ? 'near' : 'ok'
    return <div className="entry limit-row" key={category.id} data-state={state}><CategoryMark category={category} /><div className="entry-info"><strong>{category.name}</strong><small>{money(spent)} of {money(limit)}{state === 'near' ? ' · near limit' : ''}</small><div className="progress" role="progressbar" aria-label={`${category.name} limit used`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, percent)}><span style={{ width: `${Math.min(100, percent)}%` }} /></div></div><strong className="entry-amount">{remaining < 0 ? `${money(-remaining)} over` : `${money(remaining)} left`}</strong><div className="entry-actions"><button aria-label={`Edit ${category.name} limit`} onClick={() => openEditor(category.id)}><img src={figmaIcon(7)} alt="" /></button><button aria-label={`Remove ${category.name} limit`} onClick={() => setLimits(old => removeLimit(old, category.id))}><img src={figmaIcon(8)} alt="" /></button></div></div>
  }) : <p className="entry-empty">No limits yet. Set one to see when a category is near or over its limit.</p>}</div></div>
    {editor && <Modal onClose={() => setEditor(null)} labelledBy="limit-dialog-title"><div className="dialog-heading"><h2 id="limit-dialog-title">{editor.editing ? 'Edit limit' : 'Set limit'}</h2><button aria-label="Close" onClick={() => setEditor(null)}><X size={18} /></button></div><form noValidate onSubmit={save}><label>Category<select value={editor.categoryId} disabled={editor.editing} onChange={event => setEditor({ ...editor, categoryId: event.target.value, amount: limits[event.target.value] !== undefined ? String(limits[event.target.value]) : editor.amount })}>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label><label>Monthly limit<input data-autofocus type="number" inputMode="decimal" min="0.01" step="0.01" value={editor.amount} aria-invalid={!!error} aria-describedby={error ? 'limit-error' : undefined} onChange={event => { setEditor({ ...editor, amount: event.target.value }); setError(undefined) }} placeholder="0.00" />{error && <small className="field-error" id="limit-error" role="alert">{error}</small>}</label><Button type="submit" className="save-entry">Save limit</Button></form></Modal>}
  </section>
}

function EntryDialog({ editId, fromShortcut, form, setForm, errors, setErrors, categories, selectedCategory, onClose, onSubmit, onManage }: {
  editId: string | null
  fromShortcut: boolean
  form: EntryForm
  setForm: React.Dispatch<React.SetStateAction<EntryForm>>
  errors: FormErrors
  setErrors: React.Dispatch<React.SetStateAction<FormErrors>>
  categories: Category[]
  selectedCategory: Category | null
  onClose: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onManage: () => void
}) {
  return <Modal onClose={onClose} labelledBy="dialog-title"><div className="dialog-heading"><h2 id="dialog-title">{editId ? 'Edit entry' : fromShortcut ? 'Review quick expense' : 'Add entry'}</h2><button aria-label="Close" onClick={onClose}><X size={18} /></button></div><form noValidate onSubmit={onSubmit}><label>Title<input data-autofocus value={form.title} aria-invalid={!!errors.title} aria-describedby={errors.title ? 'title-error' : undefined} onChange={event => { setForm({ ...form, title: event.target.value }); setErrors(old => ({ ...old, title: undefined })) }} placeholder="What was it for?" />{errors.title && <small className="field-error" id="title-error" role="alert">{errors.title}</small>}</label><div className="form-row"><label>Amount<input type="number" inputMode="decimal" min="0.01" step="0.01" value={form.amount} aria-invalid={!!errors.amount} aria-describedby={errors.amount ? 'amount-error' : undefined} onChange={event => { setForm({ ...form, amount: event.target.value }); setErrors(old => ({ ...old, amount: undefined })) }} placeholder="0.00" />{errors.amount && <small className="field-error" id="amount-error" role="alert">{errors.amount}</small>}</label><label>Type<select value={form.kind} onChange={event => setForm({ ...form, kind: event.target.value as Transaction['kind'], categoryId: event.target.value === 'income' ? '' : form.categoryId })}><option value="expense">Expense</option><option value="income">Income</option></select></label></div>{form.kind === 'expense' && <div className="category-field"><div className="category-label-row"><label htmlFor="entry-category">Category</label><button type="button" className="manage-categories-link" onClick={onManage}>Manage categories</button></div><div className="category-select-row">{selectedCategory && <CategoryMark category={selectedCategory} size="small" />}<select id="entry-category" value={form.categoryId} aria-invalid={!!errors.categoryId} aria-describedby={errors.categoryId ? 'category-error' : undefined} onChange={event => { setForm({ ...form, categoryId: event.target.value }); setErrors(old => ({ ...old, categoryId: undefined })) }}><option value="">Choose a category</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></div>{errors.categoryId && <small className="field-error" id="category-error" role="alert">{errors.categoryId}</small>}</div>}<label>Date<input type="date" max={localDate()} value={form.date} aria-invalid={!!errors.date} aria-describedby={errors.date ? 'date-error' : undefined} onChange={event => { setForm({ ...form, date: event.target.value }); setErrors(old => ({ ...old, date: undefined })) }} />{errors.date && <small className="field-error" id="date-error" role="alert">{errors.date}</small>}</label><Button type="submit" className="save-entry">{editId ? 'Save changes' : fromShortcut ? 'Save expense' : 'Save entry'}</Button></form></Modal>
}

function ProfileSettings({ profile, onSave }: { profile: Profile; onSave: (profile: Profile) => boolean }) {
  const [draft, setDraft] = useState(profile)
  const [avatarFailed, setAvatarFailed] = useState(false)
  useEffect(() => setAvatarFailed(false), [profile.avatar, draft.avatar])
  const [errors, setErrors] = useState<ProfileErrors>({})
  const [notice, setNotice] = useState('')
  const [editOpen, setEditOpen] = useState(false)
  const [photoPending, setPhotoPending] = useState(false)
  const photoInput = useRef<HTMLInputElement>(null)
  const displayNameInput = useRef<HTMLInputElement>(null)
  const editButton = useRef<HTMLButtonElement>(null)
  const editDialog = useRef<HTMLDialogElement>(null)
  const photoRequest = useRef(0)
  useEffect(() => {
    const dialog = editDialog.current
    if (editOpen && dialog && !dialog.open) {
      dialog.showModal()
      displayNameInput.current?.focus()
    } else if (!editOpen && dialog?.open) {
      dialog.close()
      editButton.current?.focus()
    }
  }, [editOpen])

  function closeEditor() {
    photoRequest.current += 1
    setPhotoPending(false)
    setEditOpen(false)
  }

  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextErrors = { ...validateProfile(draft), avatar: errors.avatar }
    if (photoPending) nextErrors.avatar = 'Wait for the photo to finish loading.'
    setErrors(nextErrors)
    if (Object.values(nextErrors).some(Boolean)) return
    const saved = { ...draft, displayName: draft.displayName.trim(), username: draft.username.trim() }
    if (!onSave(saved)) {
      setErrors({ save: 'Could not save your profile in this browser. Check that storage is available and try again.' })
      return
    }
    setDraft(saved)
    setNotice('Profile saved in this browser.')
    closeEditor()
  }

  function choosePhoto(file?: File) {
    if (!file) return
    const request = ++photoRequest.current
    setPhotoPending(false)
    if (!['image/jpeg', 'image/png'].includes(file.type)) { setErrors(old => ({ ...old, avatar: 'Choose a JPG or PNG image.' })); return }
    if (file.size > 5 * 1024 * 1024) { setErrors(old => ({ ...old, avatar: 'Choose an image smaller than 5 MB.' })); return }
    setPhotoPending(true)
    setErrors(old => ({ ...old, avatar: undefined }))
    const reader = new FileReader()
    reader.onload = () => {
      if (request !== photoRequest.current) return
      if (typeof reader.result !== 'string') { setErrors(old => ({ ...old, avatar: 'This image could not be opened.' })); setPhotoPending(false); return }
      const image = new Image()
      image.onload = () => {
        if (request !== photoRequest.current) return
        try {
          const scale = Math.min(1, 512 / Math.max(image.width, image.height))
          const canvas = document.createElement('canvas')
          canvas.width = Math.max(1, Math.round(image.width * scale))
          canvas.height = Math.max(1, Math.round(image.height * scale))
          const context = canvas.getContext('2d')
          if (!context) throw new Error('Canvas is unavailable')
          context.drawImage(image, 0, 0, canvas.width, canvas.height)
          setDraft(old => ({ ...old, avatar: canvas.toDataURL(file.type) }))
          setErrors(old => ({ ...old, avatar: undefined }))
        } catch { setErrors(old => ({ ...old, avatar: 'This image could not be processed.' })) }
        setPhotoPending(false)
      }
      image.onerror = () => { if (request === photoRequest.current) { setErrors(old => ({ ...old, avatar: 'This image could not be opened.' })); setPhotoPending(false) } }
      image.src = reader.result
    }
    reader.onerror = () => { if (request === photoRequest.current) { setErrors(old => ({ ...old, avatar: 'This image could not be read.' })); setPhotoPending(false) } }
    try { reader.readAsDataURL(file) } catch { setErrors(old => ({ ...old, avatar: 'This image could not be read.' })); setPhotoPending(false) }
  }

  function removePhoto() {
    photoRequest.current += 1
    setPhotoPending(false)
    setDraft(old => ({ ...old, avatar: null }))
    setErrors(old => ({ ...old, avatar: undefined }))
  }

  return <div className="settings-container">
      <section className="settings-section" aria-labelledby="settings-profile-title">
        <div className="settings-section-heading">
          <div><h2 id="settings-profile-title">Your profile</h2>
          </div>
          <button ref={editButton} className="settings-action settings-edit-button" type="button" onClick={() => { setDraft(profile); setErrors({}); setNotice(''); setEditOpen(true) }}>Edit profile</button>
        </div>
        <div className="settings-profile-summary">
          <div className="settings-profile-identity">
            {profile.avatar && !avatarFailed ? <img className="settings-avatar" src={profile.avatar} alt="Profile picture" onError={() => setAvatarFailed(true)} /> : <span className="settings-avatar" aria-hidden="true">{initials(profile.displayName)}</span>}
            <div className="settings-profile-copy"><strong>{profile.displayName}</strong></div>
          </div>
          <div className="settings-profile-handle"><span>Username</span><strong>@{profile.username}</strong></div>
        </div>
        {notice && <p className="settings-profile-notice" role="status">{notice}</p>}
      </section>


    <dialog ref={editDialog} className="settings-edit-dialog" aria-labelledby="edit-profile-title" onCancel={event => { event.preventDefault(); closeEditor() }} onClick={event => { if (event.target === event.currentTarget) closeEditor() }}>
      <div className="settings-edit-heading">
        <div><h2 id="edit-profile-title">Edit profile</h2></div>
        <button className="settings-dialog-close" type="button" aria-label="Close edit profile" onClick={closeEditor}><X size={18} /></button>
      </div>
      <form className="settings-edit-form" onSubmit={saveProfile} noValidate>
        <div className="settings-picture-row">
          {draft.avatar && !avatarFailed ? <img className="settings-avatar" src={draft.avatar} alt="Profile preview" onError={() => setAvatarFailed(true)} /> : <span className="settings-avatar" aria-hidden="true">{initials(draft.displayName)}</span>}
          <div className="settings-picture-copy"><strong>Profile picture</strong><small>JPG or PNG, up to 5 MB</small></div>
          <input ref={photoInput} className="settings-file-input" type="file" accept="image/jpeg,image/png" aria-label="Choose a profile picture" onChange={event => { choosePhoto(event.currentTarget.files?.[0]); event.currentTarget.value = '' }} />
          <button className="settings-action" type="button" onClick={() => photoInput.current?.click()}>Change photo</button>
        </div>
        {errors.avatar && <p className="settings-error" role="alert">{errors.avatar}</p>}
        {draft.avatar && <button className="settings-text-action" type="button" onClick={removePhoto}>Remove photo</button>}
        <div className="settings-fields">
          <label>Display name<input ref={displayNameInput} value={draft.displayName} maxLength={60} aria-invalid={!!errors.displayName} onChange={event => { setDraft(old => ({ ...old, displayName: event.target.value })); setErrors(old => ({ ...old, displayName: undefined })) }} />{errors.displayName && <small className="settings-error">{errors.displayName}</small>}</label>
          <label>Username<input value={draft.username} maxLength={20} aria-invalid={!!errors.username} onChange={event => { setDraft(old => ({ ...old, username: event.target.value })); setErrors(old => ({ ...old, username: undefined })) }} />{errors.username && <small className="settings-error">{errors.username}</small>}</label>
        </div>
        {errors.save && <p className="settings-error" role="alert">{errors.save}</p>}
        <div className="settings-edit-actions">
          <button className="settings-action" type="button" onClick={closeEditor}>Cancel</button>
          <button className="settings-save" type="submit" disabled={photoPending}>{photoPending ? 'Loading photo…' : 'Save changes'}</button>
        </div>
      </form>
    </dialog>
  </div>
}

function LowBalanceSettings({ threshold, onChange }: { threshold: number | null; onChange: (value: number | null) => void }) {
  const [amount, setAmount] = useState(threshold === null ? '' : String(threshold))
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  function saveThreshold(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = parseThreshold(amount)
    if (value === null) {
      setError('Enter an amount above zero, with up to two decimal places.')
      setMessage('')
      return
    }
    onChange(value)
    setAmount(String(value))
    setError('')
    setMessage('Low-balance alert saved.')
  }

  function turnOff() {
    onChange(null)
    setAmount('')
    setError('')
    setMessage('Low-balance alert turned off.')
  }

  return <section className="settings-section" aria-labelledby="balance-alert-title"><div className="settings-section-heading"><div><h2 id="balance-alert-title">Low-balance alert</h2><p>Choose when Chamnay should warn you that your available money is running low.</p></div></div><div className="settings-card"><div className="settings-card-heading"><span className="settings-icon"><BellRing size={20} aria-hidden="true" /></span><div><h3>{threshold === null ? 'Off' : `On · Alerts below ${money(threshold)}`}</h3></div></div><form onSubmit={saveThreshold} noValidate><label htmlFor="balance-threshold">Alert me when my balance is below</label><div className="threshold-field"><span aria-hidden="true">$</span><input id="balance-threshold" type="number" min="0.01" step="0.01" inputMode="decimal" value={amount} placeholder="0.00" aria-invalid={!!error} aria-describedby={error ? 'threshold-error' : 'threshold-help'} onChange={event => { setAmount(event.target.value); setError(''); setMessage('') }} /></div>{error ? <small className="field-error" id="threshold-error" role="alert">{error}</small> : <small id="threshold-help">Enter an amount above zero.</small>}<div className="settings-actions"><Button type="submit" className="save-threshold">{threshold === null ? 'Turn on alert' : 'Save'}</Button>{threshold !== null && <Button type="button" className="disable-threshold" onClick={turnOff}>Turn off alert</Button>}</div></form>{message && <p className="settings-message" role="status">{message}</p>}</div></section>
}

const emptyCategoryInput: CategoryInput = { name: '', icon: 'tag', color: 'rose' }

const themeOptions: { value: ThemeChoice; label: string; Icon: LucideIcon }[] = [
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
  { value: 'system', label: 'Device setting', Icon: Monitor },
]

const paletteLabels: Record<Palette, string> = { rose: 'Rose', sage: 'Sage', ocean: 'Ocean', honey: 'Honey', lavender: 'Lavender' }

function Settings({ ledger, setLedger, theme, setTheme, palette, setPalette, profile, onSaveProfile, threshold, onThresholdChange }: {
  ledger: LedgerV2
  setLedger: React.Dispatch<React.SetStateAction<LedgerV2>>
  theme: ThemeChoice
  setTheme: (theme: ThemeChoice) => void
  palette: Palette
  setPalette: (palette: Palette) => void
  profile: Profile
  onSaveProfile: (profile: Profile) => boolean
  threshold: number | null
  onThresholdChange: (value: number | null) => void
}) {
  const [editor, setEditor] = useState<{ id: string | null; input: CategoryInput } | null>(null)
  const [errors, setErrors] = useState<CategoryErrors>({})
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null)
  const [destinationId, setDestinationId] = useState('uncategorized')
  const customCount = ledger.categories.filter(category => category.source === 'custom').length
  const affectedCount = deleteTarget ? ledger.entries.filter(entry => entry.kind === 'expense' && entry.categoryId === deleteTarget.id).length : 0

  function openEditor(category?: Category) {
    setErrors({})
    setEditor(category ? { id: category.id, input: { name: category.name, icon: category.icon, color: category.color } } : { id: null, input: emptyCategoryInput })
  }

  function saveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editor) return
    const nextErrors = validateCategory(editor.input, ledger.categories, editor.id ?? undefined)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return
    setLedger(old => ({ ...old, categories: editor.id ? updateCustomCategory(old.categories, editor.id, editor.input) : addCustomCategory(old.categories, editor.input, crypto.randomUUID()) }))
    setEditor(null)
  }

  function askDelete(category: Category) {
    setDestinationId('uncategorized')
    setDeleteTarget(category)
  }

  function confirmCategoryDelete() {
    if (!deleteTarget) return
    setLedger(old => {
      const next = removeCustomCategory(old.categories, old.entries, deleteTarget.id, destinationId)
      const startingEntries = old.startingEntries.map(entry => entry.kind === 'expense' && entry.categoryId === deleteTarget.id ? { ...entry, categoryId: destinationId } : entry)
      return { ...old, categories: next.categories, entries: next.entries, startingEntries, limits: removeLimit(old.limits, deleteTarget.id) }
    })
    setDeleteTarget(null)
  }

  return <section className="settings-page" aria-labelledby="settings-title"><header className="settings-heading"><div><h1 id="settings-title">Make every expense feel familiar.</h1><p>Use ready-made categories or add your own, so each entry is easy to spot later.</p></div></header><ProfileSettings profile={profile} onSave={onSaveProfile} /><div className="category-panel categories-panel" id="categories"><div className="category-panel-heading"><div><h2>Expense categories</h2><p>{ledger.categories.length} categories · {customCount} personal</p></div><Button className="add-category" onClick={() => openEditor()}><Plus size={17} aria-hidden="true" />Add category</Button></div><div className="category-list">{ledger.categories.map(category => <div className="category-row" key={category.id}><CategoryMark category={category} /><div className="category-row-copy"><strong>{category.name}</strong><small>{category.source === 'system' ? 'Ready-made' : 'Personal category'}</small></div>{category.source === 'custom' && <div className="category-actions"><button aria-label={`Edit ${category.name}`} onClick={() => openEditor(category)}><Pencil size={16} /></button><button aria-label={`Delete ${category.name}`} onClick={() => askDelete(category)}><Trash2 size={16} /></button></div>}</div>)}</div></div><Limits entries={ledger.entries} categories={ledger.categories} limits={ledger.limits} month={localDate().slice(0, 7)} setLimits={update => setLedger(old => ({ ...old, limits: update(old.limits) }))} /><div className="category-panel appearance-panel" id="appearance"><div className="category-panel-heading"><div><h2 id="appearance-title">Appearance</h2><p>Choose how Chamnay looks on this device.</p></div></div><div className="theme-choices" role="group" aria-labelledby="appearance-title">{themeOptions.map(({ value, label, Icon }) => <button key={value} type="button" aria-pressed={theme === value} onClick={() => setTheme(value)}><Icon size={18} aria-hidden="true" />{label}</button>)}</div><h3 className="palette-title" id="palette-title">Color theme</h3><div className="theme-choices palette-choices" role="group" aria-labelledby="palette-title">{PALETTES.map(value => <button key={value} type="button" aria-pressed={palette === value} onClick={() => setPalette(value)}><span className="palette-swatch" data-swatch={value} aria-hidden="true" />{paletteLabels[value]}</button>)}</div></div><div className="settings-container"><LowBalanceSettings threshold={threshold} onChange={onThresholdChange} /></div>
    {editor && <CategoryEditor editor={editor} setEditor={setEditor} errors={errors} setErrors={setErrors} onClose={() => setEditor(null)} onSubmit={saveCategory} />}
    {deleteTarget && <Modal onClose={() => setDeleteTarget(null)} labelledBy="delete-category-title" describedBy="delete-category-description" role="alertdialog" className="confirm-dialog"><h2 id="delete-category-title">Where should these expenses go?</h2><p id="delete-category-description">“{deleteTarget.name}” is used by {affectedCount} {affectedCount === 1 ? 'expense' : 'expenses'}. Choose a new category before deleting it.</p><label className="reassign-field">Move expenses to<select data-autofocus value={destinationId} onChange={event => setDestinationId(event.target.value)}>{ledger.categories.filter(category => category.id !== deleteTarget.id).map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label><div className="confirm-actions"><Button type="button" onClick={() => setDeleteTarget(null)}>Cancel</Button><Button type="button" className="delete-confirm" onClick={confirmCategoryDelete}>Move and delete</Button></div></Modal>}
  </section>
}

function CategoryEditor({ editor, setEditor, errors, setErrors, onClose, onSubmit }: {
  editor: { id: string | null; input: CategoryInput }
  setEditor: React.Dispatch<React.SetStateAction<{ id: string | null; input: CategoryInput } | null>>
  errors: CategoryErrors
  setErrors: React.Dispatch<React.SetStateAction<CategoryErrors>>
  onClose: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}) {
  return <Modal onClose={onClose} labelledBy="category-dialog-title"><div className="dialog-heading"><h2 id="category-dialog-title">{editor.id ? 'Edit category' : 'Add category'}</h2><button aria-label="Close" onClick={onClose}><X size={18} /></button></div><form noValidate onSubmit={onSubmit}><label>Name<input data-autofocus maxLength={30} value={editor.input.name} aria-invalid={!!errors.name} aria-describedby={errors.name ? 'category-name-error' : 'category-name-help'} onChange={event => { setEditor({ ...editor, input: { ...editor.input, name: event.target.value } }); setErrors(old => ({ ...old, name: undefined })) }} placeholder="e.g. Study supplies" /><small id="category-name-help" className="field-help">Up to 30 characters</small>{errors.name && <small className="field-error" id="category-name-error" role="alert">{errors.name}</small>}</label><fieldset className="choice-field"><legend>Icon</legend><div className="icon-choices">{CATEGORY_ICON_KEYS.map(iconKey => {
    const Icon = categoryIcons[iconKey]
    return <button key={iconKey} type="button" aria-label={iconLabels[iconKey]} aria-pressed={editor.input.icon === iconKey} onClick={() => setEditor({ ...editor, input: { ...editor.input, icon: iconKey } })}><Icon /></button>
  })}</div>{errors.icon && <small className="field-error" role="alert">{errors.icon}</small>}</fieldset><fieldset className="choice-field"><legend>Color</legend><div className="color-choices">{CATEGORY_COLOR_KEYS.map(colorKey => <button key={colorKey} type="button" data-color={colorKey} aria-label={colorLabels[colorKey]} aria-pressed={editor.input.color === colorKey} onClick={() => setEditor({ ...editor, input: { ...editor.input, color: colorKey } })}><span /></button>)}</div>{errors.color && <small className="field-error" role="alert">{errors.color}</small>}</fieldset><div className="category-preview"><span>Preview</span><CategoryMark category={{ id: 'preview', ...editor.input, source: 'custom' }} /><strong>{editor.input.name.trim() || 'New category'}</strong></div><Button type="submit" className="save-entry">{editor.id ? 'Save changes' : 'Add category'}</Button></form></Modal>
}

export default Shell
