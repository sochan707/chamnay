import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router'
import { FileDown, X } from 'lucide-react'
import { demoBudget, demoTransactions, type Transaction } from './data/demo'
import { Button } from '@/components/ui/button'
import {
  buildBudgetReport,
  formatMoney,
  formatSignedMoney,
  getMonthRange,
  getWeekRange,
  type ReportPeriodKind,
} from '@/lib/report'
import { downloadBudgetReportPdf } from '@/lib/pdfReport'
import {
  getGoalProgress,
  loadSavingsGoals,
  saveSavingsGoals,
  type SavingsGoal,
} from '@/lib/savings'
import { Savings } from '@/pages/Savings'
import './home.css'

const icon = (n: number) => `/figma/icon-${n}.svg`
const money = (n: number) => `$${n.toFixed(2)}`
const nav = [
  { label: 'Home', to: '/', icon: 16 },
  { label: 'Bills', to: '/bills', icon: 17 },
  { label: 'Savings', to: '/savings', icon: 18 },
  { label: 'Settings', to: '/settings', icon: 19 },
]

function Brand() { return <Link className="brand" to="/" aria-label="Chamnay home"><span className="brand-mark"><img src={icon(15)} alt="" /><i /></span><span className="brand-name">chamnay<span>.</span></span></Link> }
function Navigation({ mobile = false }: { mobile?: boolean }) { return <nav className={mobile ? 'mobile-nav' : 'side-nav'} aria-label="Main navigation">{nav.map(item => <NavLink key={item.to} to={item.to} end={item.to === '/'} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}><img src={icon(item.icon)} alt="" /><span>{item.label}</span></NavLink>)}</nav> }

function Shell() {
  const location = useLocation()
  const page = nav.find(item => item.to === location.pathname)?.label ?? 'Home'
  const [savingsGoals, setSavingsGoals] = useState<SavingsGoal[]>(loadSavingsGoals)

  useEffect(() => {
    saveSavingsGoals(savingsGoals)
  }, [savingsGoals])

  function addSavingsGoal(input: { name: string; targetAmount: number; savedAmount: number }) {
    const next: SavingsGoal = {
      id: `sg-${Date.now()}`,
      name: input.name,
      targetAmount: input.targetAmount,
      savedAmount: input.savedAmount,
      updatedAt: new Date().toISOString(),
    }
    setSavingsGoals(old => [next, ...old])
  }

  function updateSavingsGoal(
    id: string,
    input: { name: string; targetAmount: number; savedAmount: number },
  ) {
    const updatedAt = new Date().toISOString()
    setSavingsGoals(old =>
      old.map(goal => (goal.id === id ? { ...goal, ...input, updatedAt } : goal)),
    )
  }

  function updateSavedAmount(id: string, savedAmount: number) {
    const updatedAt = new Date().toISOString()
    setSavingsGoals(old =>
      old.map(goal => (goal.id === id ? { ...goal, savedAmount, updatedAt } : goal)),
    )
  }

  function deleteSavingsGoal(id: string) {
    setSavingsGoals(old => old.filter(goal => goal.id !== id))
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <p className="tagline">A little space for your money</p>
        <Navigation />
        <div className="sidebar-note">
          <span><img src={icon(20)} alt="" /></span>
          <strong>Small steps count.</strong>
          <small>One clear day at a time.</small>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="mobile-brand"><Brand /></div>
          <div className="breadcrumb">Your space <span>/</span> {page}</div>
          <div className="profile"><span>Sarin Meas</span><b>SM</b></div>
        </header>
        <main className="page">
          <Routes>
            <Route path="/" element={<Home savingsGoals={savingsGoals} />} />
            <Route path="/bills" element={<Planned title="Bills" />} />
            <Route
              path="/savings"
              element={
                <Savings
                  goals={savingsGoals}
                  onAddGoal={addSavingsGoal}
                  onUpdateGoal={updateSavingsGoal}
                  onUpdateSavedAmount={updateSavedAmount}
                  onDeleteGoal={deleteSavingsGoal}
                />
              }
            />
            <Route path="/settings" element={<Planned title="Settings" />} />
            <Route path="*" element={<Planned title="Page not found" />} />
          </Routes>
        </main>
      </div>
      <Navigation mobile />
    </div>
  )
}
function Planned({ title }: { title: string }) { return <section className="planned"><h1>{title}</h1><p>This part of Chamnay is planned for a future prototype step.</p><Link to="/">Back to Home</Link></section> }

function Summary({ balance }: { balance: number }) {
  const percent = Math.round(demoBudget.spent / demoBudget.monthlyBudget * 100)
  return <section className="summary" aria-label="Monthly money summary"><div className="balance"><div className="balance-copy"><span>Available balance</span><strong>{money(balance)}</strong><p>Here’s what you have left to work with.</p></div><div className="balance-art" aria-hidden="true"><img src={icon(2)} alt="" /><i className="bubble small" /><i className="bubble medium" /><i className="bubble large" /></div></div><div className="plan"><div className="plan-values"><div><span>Spent this month</span><strong>{money(demoBudget.spent)}</strong></div><div><span>Monthly plan</span><strong>{money(demoBudget.monthlyBudget)}</strong></div></div><div className="progress-label"><span>Budget used</span><strong>{percent}%</strong></div><div className="progress"><span style={{ width: `${percent}%` }} /></div></div></section>
}

type EntryForm = { title: string; category: string; amount: string; kind: Transaction['kind']; date: string }
type FormErrors = Partial<Record<'title' | 'amount' | 'date', string>>
const today = () => { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` }
const emptyForm = (): EntryForm => ({ title: '', category: 'Income', amount: '', kind: 'income', date: today() })
function formDate(date: string) { if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date; if (date.toLowerCase().startsWith('yesterday')) { const d = new Date(); d.setDate(d.getDate() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` } return today() }
function displayDate(value: string) { if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value.split(',')[0]; return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`)) }
function Home({ savingsGoals }: { savingsGoals: SavingsGoal[] }) {
  const [entries, setEntries] = useState<Transaction[]>(demoTransactions)
  const [date, setDate] = useState('all')
  const [category, setCategory] = useState('all')
  const [editId, setEditId] = useState<string | null>(null)
  const [form, setForm] = useState<EntryForm>(emptyForm())
  const [errors, setErrors] = useState<FormErrors>({})
  const [dialog, setDialog] = useState(false)
  const [reportDialog, setReportDialog] = useState(false)
  const [reportKind, setReportKind] = useState<ReportPeriodKind>('weekly')
  const [reportWeekDate, setReportWeekDate] = useState(today)
  const [reportMonth, setReportMonth] = useState(() => today().slice(0, 7))
  const selectedPeriod = useMemo(
    () => (reportKind === 'weekly' ? getWeekRange(reportWeekDate) : getMonthRange(reportMonth)),
    [reportKind, reportWeekDate, reportMonth],
  )
  const report = useMemo(() => buildBudgetReport(entries, selectedPeriod), [entries, selectedPeriod])
  const visible = useMemo(() => entries.filter(e => (date === 'all' || e.date.toLowerCase().startsWith(date) || (date === 'today' && e.date === today()) || (date === 'yesterday' && e.date === formDate('Yesterday'))) && (category === 'all' || e.category === category)), [entries, date, category])
  const primaryGoal = savingsGoals[0] ?? null
  const primaryGoalProgress = primaryGoal ? getGoalProgress(primaryGoal) : null
  const originalNet = demoTransactions.reduce((total, item) => total + (item.kind === 'income' ? item.amount : -item.amount), 0)
  const currentNet = entries.reduce((total, item) => total + (item.kind === 'income' ? item.amount : -item.amount), 0)
  const balance = demoBudget.balance + currentNet - originalNet
  function open(entry?: Transaction, kind: Transaction['kind'] = 'income') { setEditId(entry?.id ?? null); setErrors({}); setForm(entry ? { title: entry.title, category: entry.category, amount: String(entry.amount), kind: entry.kind, date: formDate(entry.date) } : { ...emptyForm(), kind, category: kind === 'income' ? 'Income' : 'Food' }); setDialog(true) }
  function save(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const amount = Number(form.amount); const nextErrors: FormErrors = {}; if (!form.title.trim()) nextErrors.title = form.kind === 'income' ? 'Enter where this income came from.' : 'Enter a title for this entry.'; if (!form.amount.trim() || !Number.isFinite(amount) || amount <= 0) nextErrors.amount = 'Enter an amount greater than zero.'; if (!form.date) nextErrors.date = 'Choose a date for this entry.'; setErrors(nextErrors); if (Object.keys(nextErrors).length) return; const next: Transaction = { id: editId ?? `t${Date.now()}`, title: form.title.trim(), category: form.kind === 'income' ? 'Income' : form.category, amount, kind: form.kind, date: form.date }; setEntries(old => editId ? old.map(e => e.id === editId ? next : e) : [next, ...old]); setDialog(false) }
  return <><div className="intro"><div><p className="greeting">Hi, Sarin <img src="/figma/sparkle-small.svg" alt="" /></p><h1>Your money, in view.</h1><p className="subtitle">A calm look at what came in and went out.</p></div><div className="intro-actions"><Button type="button" className="export-pdf" onClick={() => setReportDialog(true)}><FileDown size={15} /><span>Export PDF</span></Button><div className="month"><img src={icon(1)} alt="" /><span>October 2026</span></div></div></div><Summary balance={balance} /><div className="lower"><section className="activity" aria-labelledby="activity-title"><div className="activity-heading"><div><h2 id="activity-title">Money in &amp; out</h2><p>All your recent activity, in one place.</p></div><div className="activity-actions"><Button className="add-income" onClick={() => open(undefined, 'income')}><img src={icon(3)} alt="" />Add income</Button><Button className="add-entry" onClick={() => open(undefined, 'expense')}><img src={icon(3)} alt="" />Add entry</Button></div></div><div className="filters"><label className="filter"><img src={icon(4)} alt="" /><select aria-label="Filter by date" value={date} onChange={e => setDate(e.target.value)}><option value="all">All dates</option><option value="today">Today</option><option value="yesterday">Yesterday</option></select><img className="chevron" src={icon(5)} alt="" /></label><label className="filter"><select aria-label="Filter by category" value={category} onChange={e => setCategory(e.target.value)}><option value="all">All categories</option><option>Food</option><option>Income</option><option>Transport</option><option>Other</option></select><img className="chevron" src={icon(5)} alt="" /></label></div><div className="entry-list">{visible.length ? visible.map(e => <div className="entry" key={e.id}><span className={`entry-icon ${e.kind}`}><img src={icon(e.kind === 'income' ? 9 : 6)} alt="" /></span><div className="entry-info"><strong>{e.title}</strong><small>{e.kind === 'income' ? 'Income source' : e.category} · {displayDate(e.date)}</small></div><strong className={`entry-amount ${e.kind}`}>{e.kind === 'income' ? '+' : '−'}{money(e.amount)}</strong><div className="entry-actions"><button aria-label={`Edit ${e.title}`} onClick={() => open(e)}><img src={icon(7)} alt="" /></button><button aria-label={`Delete ${e.title}`} onClick={() => setEntries(old => old.filter(item => item.id !== e.id))}><img src={icon(8)} alt="" /></button></div></div>) : <p className="entry-empty">No entries match these filters.</p>}</div></section><aside className="ahead" aria-labelledby="ahead-title"><div className="ahead-heading"><h2 id="ahead-title">A little look ahead</h2><img src={icon(10)} alt="" /></div><div className="ahead-grid"><article className="ahead-card bill"><span className="ahead-icon"><img src={icon(11)} alt="" /></span><small>Coming up</small><h3>Phone bill</h3><p>Due Nov 3</p><strong className="bill-amount">$18.00</strong><Link to="/bills">View bills <img src={icon(12)} alt="" /></Link></article><article className="ahead-card savings"><span className="ahead-icon"><img src={icon(13)} alt="" /></span><small>{primaryGoal ? primaryGoal.name : 'Savings goal'}</small>{primaryGoal ? <><h3>{money(primaryGoal.savedAmount)} <span>of {money(primaryGoal.targetAmount)}</span></h3><div className="savings-progress"><span style={{ width: `${primaryGoalProgress?.clampedPercent ?? 0}%` }} /></div></> : <><h3>No goal yet</h3><p>Set a target to track your progress.</p></>}<Link to="/savings">{primaryGoal ? (savingsGoals.length > 1 ? `See all ${savingsGoals.length} goals` : 'See your goal') : 'Set a goal'} <img src={icon(14)} alt="" /></Link></article></div></aside></div><p className="sample-note">Sample data for this prototype. Entries reset when you refresh.</p>{dialog && <div className="dialog-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setDialog(false) }}><section className="entry-dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title"><div className="dialog-heading"><h2 id="dialog-title">{editId ? 'Edit entry' : form.kind === 'income' ? 'Add income' : 'Add entry'}</h2><button aria-label="Close" onClick={() => setDialog(false)}><X size={18} /></button></div><form noValidate onSubmit={save}><label>{form.kind === 'income' ? 'Where did it come from?' : 'Title'}<input autoFocus value={form.title} onChange={e => { setForm({ ...form, title: e.target.value }); setErrors(old => ({ ...old, title: undefined })) }} placeholder={form.kind === 'income' ? 'e.g. Monthly allowance' : 'What was it for?'} aria-invalid={Boolean(errors.title)} aria-describedby={errors.title ? 'title-error' : undefined} />{errors.title && <small id="title-error" className="field-error">{errors.title}</small>}</label><div className="form-row"><label>Amount<input min="0.01" step="0.01" type="number" inputMode="decimal" value={form.amount} onChange={e => { setForm({ ...form, amount: e.target.value }); setErrors(old => ({ ...old, amount: undefined })) }} placeholder="0.00" aria-invalid={Boolean(errors.amount)} aria-describedby={errors.amount ? 'amount-error' : undefined} />{errors.amount && <small id="amount-error" className="field-error">{errors.amount}</small>}</label><label>Date<input type="date" value={form.date} onChange={e => { setForm({ ...form, date: e.target.value }); setErrors(old => ({ ...old, date: undefined })) }} aria-invalid={Boolean(errors.date)} aria-describedby={errors.date ? 'date-error' : undefined} />{errors.date && <small id="date-error" className="field-error">{errors.date}</small>}</label></div>{form.kind === 'expense' && <label>Category<select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}><option>Food</option><option>Transport</option><option>Other</option></select></label>}<Button type="submit" className="save-entry">{editId ? 'Save changes' : form.kind === 'income' ? 'Save income' : 'Save entry'}</Button></form></section></div>}{reportDialog && <div className="dialog-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setReportDialog(false) }}><section className="entry-dialog report-dialog" role="dialog" aria-modal="true" aria-labelledby="report-dialog-title"><div className="dialog-heading"><h2 id="report-dialog-title">Export budget report</h2><button aria-label="Close" onClick={() => setReportDialog(false)}><X size={18} /></button></div><div className="report-controls"><div className="period-tabs" role="tablist" aria-label="Report period"><button type="button" role="tab" aria-selected={reportKind === 'weekly'} className={reportKind === 'weekly' ? 'active' : ''} onClick={() => setReportKind('weekly')}>Weekly</button><button type="button" role="tab" aria-selected={reportKind === 'monthly'} className={reportKind === 'monthly' ? 'active' : ''} onClick={() => setReportKind('monthly')}>Monthly</button></div>{reportKind === 'weekly' ? <label>Week containing<input type="date" value={reportWeekDate} onChange={e => setReportWeekDate(e.target.value || today())} /></label> : <label>Month<input type="month" value={reportMonth} onChange={e => setReportMonth(e.target.value || today().slice(0, 7))} /></label>}</div><div className="report-period-meta"><strong>{report.period.label}</strong><span>{report.entries.length} {report.entries.length === 1 ? 'entry' : 'entries'}</span></div><div className="report-summary-grid"><div><span>Income</span><strong>{formatMoney(report.income)}</strong></div><div><span>Expenses</span><strong>{formatMoney(report.expenses)}</strong></div><div><span>Net change</span><strong>{formatSignedMoney(report.netChange)}</strong></div></div><div className="report-categories"><h3>Spending by category</h3>{report.entries.length === 0 ? <p className="report-empty">No entries recorded for this period. You can still download the PDF report.</p> : report.spendingByCategory.length === 0 ? <p className="report-empty">No expenses recorded for this period.</p> : <ul>{report.spendingByCategory.map(item => <li key={item.category}><span>{item.category} ({item.count})</span><strong>{formatMoney(item.amount)}</strong></li>)}</ul>}</div><Button type="button" className="save-entry report-download" onClick={() => { downloadBudgetReportPdf(report); setReportDialog(false) }}><FileDown size={16} />Download PDF</Button></section></div>}</>
}
export default Shell
