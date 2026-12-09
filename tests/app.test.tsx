import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import { demoTransactions } from '../src/data/demo'
import { addCustomCategory, defaultCategories } from '../src/lib/categories'
import { createInitialLedger, LEDGER_KEY_V2 } from '../src/lib/ledger'

function renderApp(route = '/') {
  return render(<MemoryRouter initialEntries={[route]}><App /></MemoryRouter>)
}

describe('expense category experience', () => {
  it('offers ready-made categories and displays the selected category name and icon on an expense', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.click(screen.getByRole('button', { name: /add entry/i }))
    const dialog = screen.getByRole('dialog', { name: /add entry/i })
    expect(within(dialog).getByRole('option', { name: 'Food' })).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Title'), 'Study snack')
    await user.type(within(dialog).getByLabelText('Amount'), '3.50')
    await user.selectOptions(within(dialog).getByLabelText('Category'), 'food')
    await user.click(within(dialog).getByRole('button', { name: /save entry/i }))
    const row = screen.getByText('Study snack').closest('.entry')!
    expect(within(row as HTMLElement).getByText(/Food/)).toBeInTheDocument()
    expect(row.querySelector('.category-mark svg')).toBeInTheDocument()
  })

  it('adds, validates, and edits a personal category from Settings', async () => {
    const user = userEvent.setup()
    renderApp('/settings')
    await user.click(screen.getByRole('button', { name: /add category/i }))
    const dialog = screen.getByRole('dialog', { name: /add category/i })
    await user.click(within(dialog).getByRole('button', { name: /add category/i }))
    expect(await within(dialog).findByText('Enter a category name.')).toBeInTheDocument()
    await user.type(within(dialog).getByRole('textbox', { name: /name/i }), 'Study supplies')
    await user.click(within(dialog).getByRole('button', { name: 'Education' }))
    await user.click(within(dialog).getByRole('button', { name: 'Blue' }))
    await user.click(within(dialog).getByRole('button', { name: /add category/i }))
    expect(screen.getByText('Study supplies')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /edit Study supplies/i }))
    const editDialog = screen.getByRole('dialog', { name: /edit category/i })
    await user.clear(within(editDialog).getByRole('textbox', { name: /name/i }))
    await user.type(within(editDialog).getByRole('textbox', { name: /name/i }), 'Course materials')
    await user.click(within(editDialog).getByRole('button', { name: /save changes/i }))
    expect(screen.getByText('Course materials')).toBeInTheDocument()
  })

  it('asks for a destination and reassigns linked expenses before deleting a personal category', async () => {
    const user = userEvent.setup()
    const ledger = createInitialLedger()
    ledger.categories = addCustomCategory(defaultCategories, { name: 'Study supplies', icon: 'book', color: 'blue' }, 'study')
    ledger.entries = [{ id: 'notebook', title: 'Notebook', categoryId: 'study', date: '2026-11-04', amount: 4, kind: 'expense' }]
    ledger.startingEntries = ledger.entries.map(entry => ({ ...entry }))
    localStorage.setItem(LEDGER_KEY_V2, JSON.stringify(ledger))
    renderApp('/settings')
    await user.click(screen.getByRole('button', { name: /delete Study supplies/i }))
    const dialog = screen.getByRole('alertdialog', { name: /where should these expenses go/i })
    expect(within(dialog).getByText(/used by 1 expense/i)).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Move expenses to')).toHaveValue('uncategorized')
    await user.click(within(dialog).getByRole('button', { name: /move and delete/i }))
    expect(screen.queryByText('Study supplies')).not.toBeInTheDocument()
    await user.click(screen.getAllByRole('link', { name: /home/i })[0])
    expect(screen.getByText(/Uncategorized ·/)).toBeInTheDocument()
  })

  it('keeps a personal category when deletion is canceled and warns before discarding a dirty entry', async () => {
    const user = userEvent.setup()
    const ledger = createInitialLedger()
    ledger.categories = addCustomCategory(defaultCategories, { name: 'Study supplies', icon: 'book', color: 'blue' }, 'study')
    localStorage.setItem(LEDGER_KEY_V2, JSON.stringify(ledger))
    renderApp('/settings')
    await user.click(screen.getByRole('button', { name: /delete Study supplies/i }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByText('Study supplies')).toBeInTheDocument()
    await user.click(screen.getAllByRole('link', { name: /home/i })[0])
    await user.click(screen.getByRole('button', { name: /add entry/i }))
    await user.type(screen.getByLabelText('Title'), 'Draft')
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await user.click(screen.getByRole('button', { name: /manage categories/i }))
    expect(confirm).toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: /add entry/i })).toBeInTheDocument()
    confirm.mockRestore()
  })
})

describe('current balance', () => {
  it('shows zero when reopening an untouched sample ledger', () => {
    const ledger = createInitialLedger()
    ledger.startingBalance = 384.5
    ledger.entries = demoTransactions.map(entry => ({ ...entry }))
    ledger.startingEntries = demoTransactions.map(entry => ({ ...entry }))
    localStorage.setItem(LEDGER_KEY_V2, JSON.stringify(ledger))
    renderApp()
    expect(screen.getByTestId('balance-amount')).toHaveTextContent('$0.00')
    expect(screen.queryByText('Lunch at Green Bowl')).not.toBeInTheDocument()
  })

  it('hides and shows the balance, and flags a balance below zero', async () => {
    const user = userEvent.setup()
    renderApp()
    const amount = screen.getByTestId('balance-amount')
    expect(amount).toHaveTextContent('$0.00')
    await user.click(screen.getByRole('button', { name: 'Hide balance' }))
    expect(amount).toHaveTextContent('$••••')
    await user.click(screen.getByRole('button', { name: 'Show balance' }))
    expect(amount).toHaveTextContent('$0.00')

    await user.click(screen.getByRole('button', { name: /add entry/i }))
    const dialog = screen.getByRole('dialog', { name: /add entry/i })
    await user.type(within(dialog).getByLabelText('Title'), 'Laptop')
    await user.type(within(dialog).getByLabelText('Amount'), '500')
    await user.selectOptions(within(dialog).getByLabelText('Category'), 'food')
    await user.click(within(dialog).getByRole('button', { name: /save entry/i }))
    expect(amount).toHaveTextContent('−$500.00')
    expect(screen.getByText(/below zero/i)).toBeInTheDocument()
  })
})

describe('monthly plan', () => {
  it('edits the plan, updates budget used, and keeps the amount after reopening', async () => {
    const user = userEvent.setup()
    const { unmount } = renderApp()
    expect(screen.getByTestId('monthly-plan-amount')).toHaveTextContent('$500.00')
    await user.click(screen.getByRole('button', { name: /add entry/i }))
    const entryDialog = screen.getByRole('dialog', { name: /add entry/i })
    await user.type(within(entryDialog).getByLabelText('Title'), 'Supplies')
    await user.type(within(entryDialog).getByLabelText('Amount'), '100')
    await user.selectOptions(within(entryDialog).getByLabelText('Category'), 'food')
    await user.click(within(entryDialog).getByRole('button', { name: /save entry/i }))
    expect(screen.getByText('20%')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Edit monthly plan' }))
    const planDialog = screen.getByRole('dialog', { name: 'Edit monthly plan' })
    const amount = within(planDialog).getByLabelText('Monthly plan amount')
    await user.clear(amount)
    await user.type(amount, '0')
    await user.click(within(planDialog).getByRole('button', { name: 'Save plan' }))
    expect(within(planDialog).getByRole('alert')).toHaveTextContent(/above zero/i)
    await user.clear(amount)
    await user.type(amount, '200')
    await user.click(within(planDialog).getByRole('button', { name: 'Save plan' }))
    expect(screen.getByTestId('monthly-plan-amount')).toHaveTextContent('$200.00')
    expect(screen.getByText('50%')).toBeInTheDocument()
    expect(screen.getByTestId('balance-amount')).toHaveTextContent('−$100.00')

    unmount()
    renderApp()
    expect(screen.getByTestId('monthly-plan-amount')).toHaveTextContent('$200.00')
    expect(screen.getByText('50%')).toBeInTheDocument()
  })
})

describe('appearance', () => {
  it('switches to dark mode at once and keeps the choice after reopening', async () => {
    const user = userEvent.setup()
    const { unmount } = renderApp('/settings')
    expect(screen.getByRole('button', { name: 'Device setting' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: 'Dark' }))
    expect(document.documentElement).toHaveClass('dark')
    expect(localStorage.getItem('chamnay.theme')).toBe('dark')

    unmount()
    renderApp('/settings')
    expect(screen.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true')
    expect(document.documentElement).toHaveClass('dark')

    await user.click(screen.getByRole('button', { name: 'Light' }))
    expect(document.documentElement).not.toHaveClass('dark')
  })

  it('switches between light and dark from the top bar', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.click(screen.getByRole('button', { name: 'Switch to dark mode' }))
    expect(document.documentElement).toHaveClass('dark')
    await user.click(screen.getByRole('button', { name: 'Switch to light mode' }))
    expect(document.documentElement).not.toHaveClass('dark')
    expect(localStorage.getItem('chamnay.theme')).toBe('light')
  })

  it('applies a color theme at once and keeps it after reopening', async () => {
    const user = userEvent.setup()
    localStorage.setItem('chamnay.palette', 'not-a-palette')
    const { unmount } = renderApp('/settings')
    expect(screen.getByRole('button', { name: 'Rose' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: 'Ocean' }))
    expect(document.documentElement.dataset.palette).toBe('ocean')
    expect(localStorage.getItem('chamnay.palette')).toBe('ocean')

    unmount()
    renderApp('/settings')
    expect(screen.getByRole('button', { name: 'Ocean' })).toHaveAttribute('aria-pressed', 'true')
    expect(document.documentElement.dataset.palette).toBe('ocean')
  })
})

describe('spending history filters', () => {
  it('filters by several categories, shows a message when nothing matches, and clears all filters', async () => {
    const user = userEvent.setup()
    const ledger = createInitialLedger()
    ledger.entries = demoTransactions
    ledger.startingEntries = demoTransactions
    localStorage.setItem(LEDGER_KEY_V2, JSON.stringify(ledger))
    renderApp()
    const list = () => document.querySelector('.entry-list') as HTMLElement
    const total = within(list()).getAllByRole('button', { name: /^Edit / }).length
    await user.click(screen.getByText('All categories'))
    await user.click(screen.getByRole('checkbox', { name: 'Food' }))
    await user.click(screen.getByRole('checkbox', { name: 'Transport' }))
    expect(within(list()).getByText('Lunch at Green Bowl')).toBeInTheDocument()
    expect(within(list()).getByText('Tuk-tuk ride')).toBeInTheDocument()
    expect(within(list()).queryByText('Monthly allowance')).not.toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Filter by date'), 'custom')
    await user.type(screen.getByLabelText('From'), '2000-01-01')
    await user.type(screen.getByLabelText('To'), '2000-01-02')
    expect(screen.getByText('No entries match these filters.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(within(list()).getAllByRole('button', { name: /^Edit / })).toHaveLength(total)
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument()
  })

  it('puts a back-dated entry below newer ones', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.click(screen.getByRole('button', { name: /add entry/i }))
    const dialog = screen.getByRole('dialog', { name: /add entry/i })
    await user.type(within(dialog).getByLabelText('Title'), 'Old receipt')
    await user.type(within(dialog).getByLabelText('Amount'), '2')
    await user.selectOptions(within(dialog).getByLabelText('Category'), 'food')
    const date = within(dialog).getByLabelText('Date')
    await user.clear(date)
    await user.type(date, '2000-01-01')
    await user.click(within(dialog).getByRole('button', { name: /save entry/i }))
    const titles = [...document.querySelectorAll('.entry-info strong')].map(node => node.textContent)
    expect(titles.at(-1)).toBe('Old receipt')
  })
})

describe('monthly limits', () => {
  it('sets a limit, updates it as expenses change, and removes it', async () => {
    const user = userEvent.setup()
    const ledger = createInitialLedger()
    ledger.entries = []
    ledger.startingEntries = []
    localStorage.setItem(LEDGER_KEY_V2, JSON.stringify(ledger))
    renderApp('/settings')
    expect(screen.getByText(/no limits yet/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /set limit/i }))
    const dialog = screen.getByRole('dialog', { name: /set limit/i })
    await user.selectOptions(within(dialog).getByLabelText('Category'), 'food')
    await user.type(within(dialog).getByRole('spinbutton'), '0')
    await user.click(within(dialog).getByRole('button', { name: /save limit/i }))
    expect(within(dialog).getByRole('alert')).toHaveTextContent(/above zero/i)
    await user.clear(within(dialog).getByRole('spinbutton'))
    await user.type(within(dialog).getByRole('spinbutton'), '10')
    await user.click(within(dialog).getByRole('button', { name: /save limit/i }))
    const panel = () => screen.getByRole('region', { name: /monthly limits/i })
    expect(within(panel()).getByText('$0.00 of $10.00')).toBeInTheDocument()
    expect(within(panel()).getByText('$10.00 left')).toBeInTheDocument()

    await user.click(screen.getAllByRole('link', { name: 'Home' })[0])
    await user.click(screen.getByRole('button', { name: /add entry/i }))
    const entry = screen.getByRole('dialog', { name: /add entry/i })
    await user.type(within(entry).getByLabelText('Title'), 'Big lunch')
    await user.type(within(entry).getByLabelText('Amount'), '12.50')
    await user.selectOptions(within(entry).getByLabelText('Category'), 'food')
    await user.click(within(entry).getByRole('button', { name: /save entry/i }))
    await user.click(screen.getAllByRole('link', { name: 'Settings' })[0])
    expect(within(panel()).getByText('$2.50 over')).toBeInTheDocument()

    await user.click(screen.getAllByRole('link', { name: 'Home' })[0])
    await user.click(screen.getByRole('button', { name: /delete Big lunch/i }))
    await user.click(screen.getByRole('button', { name: /delete entry/i }))
    await user.click(screen.getAllByRole('link', { name: 'Settings' })[0])
    expect(within(panel()).getByText('$0.00 of $10.00')).toBeInTheDocument()
    expect(within(panel()).getByText('$10.00 left')).toBeInTheDocument()

    await user.click(within(panel()).getByRole('button', { name: /remove Food limit/i }))
    expect(within(panel()).getByText(/no limits yet/i)).toBeInTheDocument()
  })
})

describe('month comparison', () => {
  it('compares this month with last month and updates when an expense is deleted', async () => {
    const user = userEvent.setup()
    const pad = (n: number) => String(n).padStart(2, '0')
    const now = new Date()
    const last = new Date(now.getFullYear(), now.getMonth() - 1, 15)
    const thisDay = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`
    const lastDay = `${last.getFullYear()}-${pad(last.getMonth() + 1)}-15`
    const ledger = createInitialLedger()
    ledger.startingEntries = []
    ledger.entries = [
      { id: 'n1', title: 'Noodles', categoryId: 'food', date: thisDay, amount: 12, kind: 'expense' },
      { id: 'l1', title: 'Rice', categoryId: 'food', date: lastDay, amount: 5, kind: 'expense' },
      { id: 'l2', title: 'Bus pass', categoryId: 'transport', date: lastDay, amount: 3, kind: 'expense' },
    ]
    localStorage.setItem(LEDGER_KEY_V2, JSON.stringify(ledger))
    renderApp('/history')
    const panel = screen.getByRole('region', { name: /compared with last month/i })
    expect(within(panel).getByText('$4.00 more')).toBeInTheDocument()
    const food = within(panel).getByRole('row', { name: /^Food/ })
    expect(within(food).getByText('$7.00 more')).toBeInTheDocument()
    const transport = within(panel).getByRole('row', { name: /^Transport/ })
    expect(within(transport).getByText('$3.00 less')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /delete Noodles/i }))
    await user.click(screen.getByRole('button', { name: /delete entry/i }))
    expect(within(panel).getByText('No expenses')).toBeInTheDocument()
    expect(within(panel).getByText('$8.00 less')).toBeInTheDocument()
  })
})
