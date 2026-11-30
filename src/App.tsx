import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router'
import { ArrowRight, BellRing, Pencil, PieChart, Plus, Trash2, X, Zap } from 'lucide-react'
import { demoBudget, demoTransactions, type Transaction } from './data/demo'
import { deleteEntry, filterEntries, getSummary, localDate, saveEntry, validateEntry, type EntryForm, type FormErrors } from './lib/expenses'
import { Button } from '@/components/ui/button'
import SpendingHistory from './SpendingHistory'
import { Bills } from './components/Bills'
import { isBillReminders, type BillReminder } from './lib/bills'
import { defaultProfile, loadProfile, persistProfile, validateProfile, type Profile, type ProfileErrors } from './lib/profile'
import { isLowBalance, parseThreshold, validThreshold } from './lib/lowBalance'
import './home.css'

const icon = (n: number) => `/figma/icon-${n}.svg`
const money = (n: number) => `${n < 0 ? '−' : ''}$${Math.abs(n).toFixed(2)}`
const storageKey = 'chamnay.ledger.v1'
const lowBalanceKey = 'chamnay.low-balance-threshold.v1'
type Ledger = { entries: Transaction[]; startingEntries: Transaction[] }
type ExpenseShortcut = { id: string; title: string; category: string; amount: number }
type ShortcutDraft = Omit<ExpenseShortcut, 'id' | 'amount'> & { amount: string }
const categories = ['Food', 'Transport', 'Bills', 'Shopping', 'Income', 'Other']
const shortcutsStorageKey = 'chamnay.expense-shortcuts.v1'
const nav = [
  { label: 'Home', to: '/', icon: 16 },
  { label: 'Spending', to: '/history', icon: null },
  { label: 'Bills', to: '/bills', icon: 17 },
  { label: 'Savings', to: '/savings', icon: 18 },
  { label: 'Settings', to: '/settings', icon: 19 },
]

function isTransactions(value: unknown): value is Transaction[] {
  return Array.isArray(value) && value.every(item => item && typeof item.id === 'string' && typeof item.title === 'string' && typeof item.category === 'string' && typeof item.date === 'string' && typeof item.amount === 'number' && Number.isFinite(item.amount) && (item.kind === 'expense' || item.kind === 'income'))
}

function isExpenseShortcuts(value: unknown): value is ExpenseShortcut[] {
  return Array.isArray(value) && value.every(item => item && typeof item.id === 'string' && typeof item.title === 'string' && typeof item.category === 'string' && typeof item.amount === 'number' && Number.isFinite(item.amount) && item.amount > 0)
}

function readExpenseShortcuts(): ExpenseShortcut[] {
  try {
    const saved = localStorage.getItem(shortcutsStorageKey)
    if (!saved) return []
    const parsed: unknown = JSON.parse(saved)
    return isExpenseShortcuts(parsed) ? parsed : []
  } catch { return [] }
}

function readProfile(): Profile {
  try { return loadProfile(localStorage) } catch { return defaultProfile }
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase() ?? '').join('') || 'U'
}

function readLedger(): Ledger {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved) {
      const parsed: unknown = JSON.parse(saved)
      if (parsed && typeof parsed === 'object' && 'entries' in parsed && 'startingEntries' in parsed && isTransactions(parsed.entries) && isTransactions(parsed.startingEntries)) return { entries: parsed.entries, startingEntries: parsed.startingEntries }
    }
  } catch { /* Browser storage may be disabled. */ }
  return { entries: demoTransactions, startingEntries: demoTransactions }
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
  return <Link className="brand" to="/" aria-label="Chamnay home"><span className="brand-mark"><img src={icon(15)} alt="" /><i /></span><span className="brand-name">chamnay<span>.</span></span></Link>
}

function Navigation({ mobile = false }: { mobile?: boolean }) {
  return <nav className={mobile ? 'mobile-nav' : 'side-nav'} aria-label="Main navigation">{nav.map(item => <NavLink key={item.to} to={item.to} end={item.to === '/'} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>{item.icon === null ? <PieChart aria-hidden="true" /> : <img src={icon(item.icon)} alt="" />}<span>{item.label}</span></NavLink>)}</nav>
}

function Shell() {
  const [ledger, setLedger] = useState<Ledger>(readLedger)
  const [profile, setProfile] = useState<Profile>(readProfile)
  const [lowBalanceThreshold, setLowBalanceThreshold] = useState<number | null>(readLowBalanceThreshold)
  const setEntries = (update: (entries: Transaction[]) => Transaction[]) => setLedger(old => ({ ...old, entries: update(old.entries) }))
  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(ledger)) } catch { /* Browser storage may be disabled. */ }
  }, [ledger])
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
  const location = useLocation()
  const page = nav.find(item => item.to === location.pathname)?.label ?? 'Home'
  return <div className="app-shell"><aside className="sidebar"><Brand /><p className="tagline">A little space for your money</p><Navigation /><div className="sidebar-note"><span><img src={icon(20)} alt="" /></span><strong>Small steps count.</strong><small>One clear day at a time.</small></div></aside><div className="main-shell"><header className="topbar"><div className="mobile-brand"><Brand /></div><div className="breadcrumb">Your space <span>/</span> {page}</div><div className="profile"><span>{profile.displayName}</span>{profile.avatar ? <img className="profile-photo" src={profile.avatar} alt="" /> : <b>{initials(profile.displayName)}</b>}</div></header><main className={`page${location.pathname === '/settings' ? ' page-settings' : ''}`}><Routes><Route path="/" element={<Home ledger={ledger} setEntries={setEntries} lowBalanceThreshold={lowBalanceThreshold} />} /><Route path="/history" element={<Home historyOnly ledger={ledger} setEntries={setEntries} lowBalanceThreshold={lowBalanceThreshold} />} /><Route path="/bills" element={null} /><Route path="/savings" element={<Planned title="Savings" />} /><Route path="/settings" element={<SettingsPage profile={profile} onSave={saveProfileChanges} threshold={lowBalanceThreshold} onThresholdChange={setLowBalanceThreshold} />} /><Route path="*" element={<Planned title="Page not found" />} /></Routes><Bills active={location.pathname === '/bills'} /></main></div><Navigation mobile /></div>
}

function Planned({ title }: { title: string }) {
  return <section className="planned"><h1>{title}</h1><p>This part of Chamnay is planned for a future prototype step.</p><Link to="/">Back to Home</Link></section>
}

function SettingsPage({ profile, onSave, threshold, onThresholdChange }: { profile: Profile; onSave: (profile: Profile) => boolean; threshold: number | null; onThresholdChange: (value: number | null) => void }) {
  const [draft, setDraft] = useState(profile)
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

  return <section className="settings-page" aria-labelledby="settings-title">
    <header className="settings-heading">
      <h1 id="settings-title">Settings</h1>
    </header>

    <div className="settings-container">
      <section className="settings-section" aria-labelledby="settings-profile-title">
        <div className="settings-section-heading">
          <div><h2 id="settings-profile-title">Your profile</h2>
          </div>
          <button ref={editButton} className="settings-action settings-edit-button" type="button" onClick={() => { setDraft(profile); setErrors({}); setNotice(''); setEditOpen(true) }}>Edit profile</button>
        </div>
        <div className="settings-profile-summary">
          <div className="settings-profile-identity">
            {profile.avatar ? <img className="settings-avatar" src={profile.avatar} alt="Profile picture" /> : <span className="settings-avatar" aria-hidden="true">{initials(profile.displayName)}</span>}
            <div className="settings-profile-copy"><strong>{profile.displayName}</strong></div>
          </div>
          <div className="settings-profile-handle"><span>Username</span><strong>@{profile.username}</strong></div>
        </div>
        {notice && <p className="settings-profile-notice" role="status">{notice}</p>}
      </section>

      <section className="settings-section settings-appearance" aria-labelledby="settings-appearance-title">
        <div className="settings-section-heading">
          <div><h2 id="settings-appearance-title">Appearance</h2>
          <p>Make your space feel like yours.</p></div>
        </div>
        <div className="settings-theme-row">
          <div className="settings-theme-copy">
            <strong>Color theme</strong>
            <span>Pick an accent color for Chamnay.</span>
            <span className="settings-coming-soon">Coming soon</span>
          </div>
          <div className="settings-theme-preview" aria-hidden="true"><i /><i /><i /><i /></div>
          <small>Theme choices will be designed in a later ticket.</small>
        </div>
      </section>
      <LowBalanceSettings threshold={threshold} onChange={onThresholdChange} />
    </div>

    <dialog ref={editDialog} className="settings-edit-dialog" aria-labelledby="edit-profile-title" onCancel={event => { event.preventDefault(); closeEditor() }} onClick={event => { if (event.target === event.currentTarget) closeEditor() }}>
      <div className="settings-edit-heading">
        <div><h2 id="edit-profile-title">Edit profile</h2></div>
        <button className="settings-dialog-close" type="button" aria-label="Close edit profile" onClick={closeEditor}><X size={18} /></button>
      </div>
      <form className="settings-edit-form" onSubmit={saveProfile} noValidate>
        <div className="settings-picture-row">
          {draft.avatar ? <img className="settings-avatar" src={draft.avatar} alt="Profile preview" /> : <span className="settings-avatar" aria-hidden="true">{initials(draft.displayName)}</span>}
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
  </section>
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

function Summary({ balance, spent }: { balance: number; spent: number }) {
  const percent = Math.round(spent / demoBudget.monthlyBudget * 100)
  return <section className="summary" aria-label="Monthly money summary"><div className="balance"><div className="balance-copy"><span>Available balance</span><strong>{money(balance)}</strong><p>Here’s what you have left to work with.</p></div><div className="balance-art" aria-hidden="true"><img src={icon(2)} alt="" /><i className="bubble small" /><i className="bubble medium" /><i className="bubble large" /></div></div><div className="plan"><div className="plan-values"><div><span>Spent this month</span><strong>{money(spent)}</strong></div><div><span>Monthly plan</span><strong>{money(demoBudget.monthlyBudget)}</strong></div></div><div className="progress-label"><span>Budget used</span><strong>{percent}%</strong></div><div className="progress"><span style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} /></div></div></section>
}

function displayDate(date: string, today: string) {
  if (date === today) return 'Today'
  const yesterday = new Date(`${today}T12:00:00`)
  yesterday.setDate(yesterday.getDate() - 1)
  if (date === localDate(yesterday)) return 'Yesterday'
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

const fullDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

function readNextBill(): BillReminder | null {
  try {
    const saved = localStorage.getItem('chamnay.bill-reminders.v1')
    if (!saved) return null
    const parsed: unknown = JSON.parse(saved)
    return isBillReminders(parsed) ? parsed.filter(bill => bill.status === 'upcoming').sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0] ?? null : null
  } catch { return null }
}

function QuickExpenses({ shortcuts, onChoose, onManage }: { shortcuts: ExpenseShortcut[]; onChoose: (shortcut: ExpenseShortcut) => void; onManage: () => void }) {
  return <section className="quick-expenses" aria-labelledby="quick-expenses-title">
    <div className="quick-expenses-heading"><div><span className="quick-expenses-icon"><Zap size={16} aria-hidden="true" /></span><div><h2 id="quick-expenses-title">Quick expenses</h2><p>Common expenses, ready when you are.</p></div></div><Button type="button" className="manage-shortcuts" onClick={onManage}><Pencil size={14} aria-hidden="true" />Manage</Button></div>
    {shortcuts.length ? <div className="quick-expenses-list">{shortcuts.map(shortcut => <button className="quick-expense" key={shortcut.id} type="button" onClick={() => onChoose(shortcut)}><span><strong>{shortcut.title}</strong><small>{shortcut.category}</small></span><b>{money(shortcut.amount)}</b></button>)}</div> : <p className="quick-expenses-empty">Save a shortcut for an expense you make often.</p>}
  </section>
}

function Home({ historyOnly = false, ledger, setEntries, lowBalanceThreshold }: { historyOnly?: boolean; ledger: Ledger; setEntries: (update: (entries: Transaction[]) => Transaction[]) => void; lowBalanceThreshold: number | null }) {
  const { entries, startingEntries } = ledger
  const [nextBill] = useState(readNextBill)
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [editId, setEditId] = useState<string | null>(null)
  const [form, setForm] = useState<EntryForm>({ title: '', category: '', amount: '', kind: 'expense', date: localDate() })
  const [errors, setErrors] = useState<FormErrors>({})
  const [dialog, setDialog] = useState(false)
  const [fromShortcut, setFromShortcut] = useState(false)
  const [shortcuts, setShortcuts] = useState<ExpenseShortcut[]>(readExpenseShortcuts)
  const [shortcutManagerOpen, setShortcutManagerOpen] = useState(false)
  const [shortcutFormOpen, setShortcutFormOpen] = useState(false)
  const [shortcutEditId, setShortcutEditId] = useState<string | null>(null)
  const [shortcutDraft, setShortcutDraft] = useState<ShortcutDraft>({ title: '', category: '', amount: '' })
  const [shortcutError, setShortcutError] = useState('')
  const [shortcutSearch, setShortcutSearch] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null)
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
  const month = today.slice(0, 7)
  const summary = getSummary(entries, startingEntries, demoBudget.balance, month)
  const visible = filterEntries(entries, today, today, categoryFilter)
  const filtersActive = categoryFilter !== 'all'
  const shown = visible
  const matchingShortcuts = shortcuts.filter(shortcut => `${shortcut.title} ${shortcut.category}`.toLowerCase().includes(shortcutSearch.trim().toLowerCase()))

  useEffect(() => {
    try { localStorage.setItem(shortcutsStorageKey, JSON.stringify(shortcuts)) } catch { /* Browser storage may be disabled. */ }
  }, [shortcuts])

  function clearFilters() {
    setCategoryFilter('all')
  }

  function open(entry?: Transaction) {
    setFromShortcut(false)
    setEditId(entry?.id ?? null)
    setForm(entry
      ? { title: entry.title, category: entry.category, amount: String(entry.amount), kind: entry.kind, date: entry.date }
      : { title: '', category: '', amount: '', kind: 'expense', date: today })
    setErrors({})
    setDialog(true)
  }

  function chooseShortcut(shortcut: ExpenseShortcut) {
    setFromShortcut(true)
    setEditId(null)
    setForm({ title: shortcut.title, category: shortcut.category, amount: String(shortcut.amount), kind: 'expense', date: today })
    setErrors({})
    setDialog(true)
  }

  function openShortcutManager(shortcut?: ExpenseShortcut) {
    setShortcutEditId(shortcut?.id ?? null)
    setShortcutDraft(shortcut ? { title: shortcut.title, category: shortcut.category, amount: String(shortcut.amount) } : { title: '', category: '', amount: '' })
    setShortcutError('')
    setShortcutFormOpen(!!shortcut)
    setShortcutManagerOpen(true)
  }

  function startNewShortcut() {
    setShortcutEditId(null)
    setShortcutDraft({ title: '', category: '', amount: '' })
    setShortcutError('')
    setShortcutFormOpen(true)
  }

  function saveShortcut(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const amount = Number(shortcutDraft.amount)
    if (!shortcutDraft.title.trim() || !shortcutDraft.category || !/^\d+(\.\d{1,2})?$/.test(shortcutDraft.amount.trim()) || !Number.isFinite(amount) || amount <= 0) {
      setShortcutError('Enter a name, choose a category, and enter an amount above zero (up to two decimal places).')
      return
    }
    const shortcut = { id: shortcutEditId ?? crypto.randomUUID(), title: shortcutDraft.title.trim(), category: shortcutDraft.category, amount }
    setShortcuts(current => shortcutEditId ? current.map(item => item.id === shortcutEditId ? shortcut : item) : [...current, shortcut])
    setShortcutDraft({ title: '', category: '', amount: '' })
    setShortcutEditId(null)
    setShortcutError('')
    setShortcutFormOpen(false)
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextErrors = validateEntry(form)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return
    setEntries(old => saveEntry(old, form, editId ?? crypto.randomUUID()))
    setDialog(false)
  }

  function confirmDelete() {
    if (deleteTarget) setEntries(old => deleteEntry(old, deleteTarget.id))
    setDeleteTarget(null)
  }

  return <>
    {historyOnly ? <SpendingHistory entries={entries} onEdit={open} onDelete={setDeleteTarget} /> : <>
    <Summary {...summary} />
    <QuickExpenses shortcuts={shortcuts} onChoose={chooseShortcut} onManage={() => openShortcutManager()} />
    {lowBalanceThreshold !== null && isLowBalance(summary.balance, lowBalanceThreshold) && <div className="low-balance-alert" role="alert"><BellRing size={20} aria-hidden="true" /><div><strong>Low balance</strong><p>Your available balance of {money(summary.balance)} is below your {money(lowBalanceThreshold)} alert threshold.</p></div><Link to="/settings">Change alert</Link></div>}
    <div className="lower"><section className="activity" aria-labelledby="activity-title"><div className="activity-heading"><h2 id="activity-title">Money in & out</h2><Button className="add-entry" onClick={() => open()}><img src={icon(3)} alt="" />Add entry</Button></div>
      <div className="filters"><div className="filter-group"><div className="filter today-date" aria-label={`Showing today, ${fullDate(today)}`}><img src={icon(4)} alt="" /><time dateTime={today}>{fullDate(today)}</time></div><label className="filter"><select aria-label="Filter by category" value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)}><option value="all">All categories</option>{categories.map(item => <option key={item}>{item}</option>)}</select><img className="chevron" src={icon(5)} alt="" /></label></div></div>
      <div className="entry-list" aria-label="Today's entries">{shown.length ? shown.map(entry => <div className="entry" key={entry.id}><span className={`entry-icon ${entry.kind}`}><img src={icon(entry.kind === 'income' ? 9 : 6)} alt="" /></span><div className="entry-info"><strong>{entry.title}</strong><small>{entry.kind === 'income' ? 'Income source' : entry.category} · <time dateTime={entry.date} title={entry.date}>{displayDate(entry.date, today)}</time></small></div><strong className={`entry-amount ${entry.kind}`}>{entry.kind === 'income' ? '+' : '−'}{money(entry.amount)}</strong><div className="entry-actions"><button aria-label={`Edit ${entry.title}`} onClick={() => open(entry)}><img src={icon(7)} alt="" /></button><button aria-label={`Delete ${entry.title}`} onClick={() => setDeleteTarget(entry)}><img src={icon(8)} alt="" /></button></div></div>) : <div className="entry-empty"><p>{entries.length ? `No ${categoryFilter === 'all' ? '' : `${categoryFilter} `}entries for today.` : 'No entries yet. Add your first entry to get started.'}</p>{filtersActive && <button type="button" onClick={clearFilters}>Clear filters</button>}</div>}</div>
      <div className="activity-footer"><Link className="view-history" to="/history">View all spending <ArrowRight aria-hidden="true" size={15} /></Link></div>
    </section>{!historyOnly && <aside className="ahead" aria-labelledby="ahead-title"><div className="ahead-heading"><h2 id="ahead-title">A little look ahead</h2><img src={icon(10)} alt="" /></div><div className="ahead-grid"><article className="ahead-card bill"><span className="ahead-icon"><img src={icon(11)} alt="" /></span><small>{nextBill ? 'Coming up' : 'Bill reminders'}</small><h3>{nextBill?.name ?? 'No bills yet'}</h3><p>{nextBill ? `Due ${displayDate(nextBill.dueDate, today)}` : 'Plan your next payment'}</p>{nextBill && <strong className="bill-amount">{money(nextBill.amount)}</strong>}<Link to="/bills">{nextBill ? 'View bills' : 'Add a reminder'} <img src={icon(12)} alt="" /></Link></article><article className="ahead-card savings"><span className="ahead-icon"><img src={icon(13)} alt="" /></span><small>Savings goal</small><h3>$180.00 <span>of $300.00</span></h3><div className="savings-progress"><span /></div><Link to="/savings">See your goal <img src={icon(14)} alt="" /></Link></article></div></aside>}</div>
    <p className="sample-note">Sample starting figures for this prototype. Your changes are saved in this browser.</p></>}
    {shortcutManagerOpen && <div className="dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setShortcutManagerOpen(false) }}><section className="entry-dialog shortcut-dialog" role="dialog" aria-modal="true" aria-labelledby="shortcut-dialog-title"><div className="dialog-heading"><div><h2 id="shortcut-dialog-title">Manage quick expenses</h2><p>Shortcuts save a name, category, and amount for next time.</p></div><button type="button" aria-label="Close" onClick={() => setShortcutManagerOpen(false)}><X size={18} /></button></div>
      {!shortcutFormOpen && <>
        {shortcuts.length > 4 && <label className="shortcut-search">Search shortcuts<input type="search" value={shortcutSearch} onChange={event => setShortcutSearch(event.target.value)} placeholder="Name or category" /></label>}
        {shortcuts.length === 0 && <p className="shortcut-manager-empty">No quick expenses yet. Add one for an expense you make often.</p>}
        {shortcuts.length > 0 && <div className="shortcut-manage-list" aria-label="Saved shortcuts">{matchingShortcuts.length ? matchingShortcuts.map(shortcut => <div className="shortcut-manage-item" key={shortcut.id}><span><strong>{shortcut.title}</strong><small>{shortcut.category} · {money(shortcut.amount)}</small></span><div><button type="button" aria-label={`Edit ${shortcut.title} shortcut`} onClick={() => openShortcutManager(shortcut)}><Pencil size={15} /></button><button type="button" aria-label={`Delete ${shortcut.title} shortcut`} onClick={() => { setShortcuts(current => current.filter(item => item.id !== shortcut.id)); if (shortcutEditId === shortcut.id) { setShortcutEditId(null); setShortcutDraft({ title: '', category: '', amount: '' }); setShortcutFormOpen(false) } }}><Trash2 size={15} /></button></div></div>) : <p className="shortcut-no-results">No shortcuts match that search.</p>}</div>}
      </>}
      {!shortcutFormOpen ? <Button type="button" className="shortcut-add-trigger" onClick={startNewShortcut}><Plus size={15} aria-hidden="true" />Add shortcut</Button> : <form noValidate onSubmit={saveShortcut}><h3>{shortcutEditId ? 'Edit shortcut' : 'New shortcut'}</h3><label>Expense name<input autoFocus value={shortcutDraft.title} onChange={event => { setShortcutDraft(current => ({ ...current, title: event.target.value })); setShortcutError('') }} placeholder="e.g. Morning coffee" /></label><label>Category<select value={shortcutDraft.category} onChange={event => { setShortcutDraft(current => ({ ...current, category: event.target.value })); setShortcutError('') }}><option value="">Choose a category</option>{categories.filter(item => item !== 'Income').map(item => <option key={item}>{item}</option>)}</select></label><label>Amount<input type="number" min="0.01" step="0.01" inputMode="decimal" value={shortcutDraft.amount} onChange={event => { setShortcutDraft(current => ({ ...current, amount: event.target.value })); setShortcutError('') }} placeholder="0.00" /></label>{shortcutError && <small className="field-error" role="alert">{shortcutError}</small>}<div className="shortcut-form-actions"><Button type="submit" className="save-entry">{shortcutEditId ? 'Save shortcut' : 'Add shortcut'}</Button><Button type="button" onClick={() => { setShortcutEditId(null); setShortcutDraft({ title: '', category: '', amount: '' }); setShortcutError(''); setShortcutFormOpen(false) }}>Cancel</Button></div></form>}</section></div>}
    {dialog && <div className="dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setDialog(false) }}><section className="entry-dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title"><div className="dialog-heading"><h2 id="dialog-title">{editId ? historyOnly ? 'Edit expense' : 'Edit entry' : fromShortcut ? 'Review quick expense' : historyOnly ? 'Add expense' : form.kind === 'income' ? 'Add income' : 'Add entry'}</h2><button aria-label="Close" onClick={() => setDialog(false)}><X size={18} /></button></div><form noValidate onSubmit={save}><label>{form.kind === 'income' ? 'Where did it come from?' : 'Title'}<input autoFocus value={form.title} aria-invalid={!!errors.title} aria-describedby={errors.title ? 'title-error' : undefined} onChange={e => { setForm({ ...form, title: e.target.value }); setErrors(old => ({ ...old, title: undefined })) }} placeholder={form.kind === 'income' ? 'e.g. Monthly allowance' : 'What was it for?'} />{errors.title && <small className="field-error" id="title-error">{errors.title}</small>}</label>
      <div className="form-row"><label>Amount<input type="number" min="0.01" step="0.01" inputMode="decimal" value={form.amount} aria-invalid={!!errors.amount} aria-describedby={errors.amount ? 'amount-error' : undefined} onChange={e => { setForm({ ...form, amount: e.target.value }); setErrors(old => ({ ...old, amount: undefined })) }} placeholder="0.00" />{errors.amount && <small className="field-error" id="amount-error">{errors.amount}</small>}</label><label>Date<input type="date" max={today} value={form.date} aria-invalid={!!errors.date} aria-describedby={errors.date ? 'date-error' : undefined} onChange={e => { setForm({ ...form, date: e.target.value }); setErrors(old => ({ ...old, date: undefined })) }} />{errors.date && <small className="field-error" id="date-error">{errors.date}</small>}</label></div>
      <div className={historyOnly ? 'form-row single' : 'form-row'}>{!historyOnly && <label>Type<select value={form.kind} onChange={e => { const kind = e.target.value as Transaction['kind']; setForm({ ...form, kind, category: kind === 'income' ? 'Income' : form.category === 'Income' ? '' : form.category }) }}><option value="expense">Expense</option><option value="income">Income</option></select></label>}<label>Category<select value={form.category} aria-invalid={!!errors.category} aria-describedby={errors.category ? 'category-error' : undefined} onChange={e => setForm({ ...form, category: e.target.value })}><option value="">Choose a category</option>{(form.kind === 'income' ? ['Income'] : categories.filter(item => item !== 'Income')).map(item => <option key={item}>{item}</option>)}</select>{errors.category && <small className="field-error" id="category-error">{errors.category}</small>}</label></div>
      <Button type="submit" className="save-entry">{editId ? 'Save changes' : fromShortcut || historyOnly ? 'Save expense' : form.kind === 'income' ? 'Save income' : 'Save entry'}</Button></form></section></div>}
    {deleteTarget && <div className="dialog-backdrop"><section className="entry-dialog confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-description"><h2 id="confirm-title">Delete entry?</h2><p id="confirm-description">Delete “{deleteTarget.title}”? This cannot be undone.</p><div className="confirm-actions"><Button type="button" onClick={() => setDeleteTarget(null)}>Cancel</Button><Button type="button" className="delete-confirm" onClick={confirmDelete}>Delete entry</Button></div></section></div>}
  </>
}

export default Shell
