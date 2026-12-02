import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { defaultCategories, findCategory } from '@/lib/categories'
import {
  formatDisplayDate,
  formatMoney,
  formatSignedMoney,
  type BudgetReport,
} from '@/lib/report'

type AutoTableDoc = jsPDF & { lastAutoTable?: { finalY: number } }

const INK: [number, number, number] = [53, 47, 53]
const SOFT: [number, number, number] = [111, 104, 112]
const ROSE: [number, number, number] = [199, 137, 151]
const LINE: [number, number, number] = [234, 226, 220]
const DIVIDER: [number, number, number] = [208, 198, 192]
const PAPER: [number, number, number] = [255, 253, 249]

const sanitizePdfText = (value: string) =>
  value.replace(/[\u202f\u00a0]/g, ' ').replace(/\u2013/g, '-')

export function getReportFilename(report: BudgetReport): string {
  return `chamnay-budget-report-${report.period.fileSlug}.pdf`
}

export function createBudgetReportPdf(report: BudgetReport): jsPDF {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' }) as AutoTableDoc
  const pageWidth = doc.internal.pageSize.getWidth()
  const margin = 40
  const contentWidth = pageWidth - margin * 2

  const periodTitle = report.period.kind === 'weekly' ? 'Weekly Budget Report' : 'Monthly Budget Report'
  const generatedAt = sanitizePdfText(
    new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date()),
  )

  // Header
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(20)
  doc.setTextColor(...INK)
  doc.text('chamnay.', margin, 48)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(11)
  doc.setTextColor(...SOFT)
  doc.text(periodTitle, margin, 68)
  doc.text(sanitizePdfText(`Period: ${report.period.label}`), margin, 85)
  doc.text(
    sanitizePdfText(`Dates: ${report.period.startDate} to ${report.period.endDate}  |  Generated: ${generatedAt}`),
    margin,
    101,
  )

  doc.setDrawColor(...LINE)
  doc.setLineWidth(1)
  doc.line(margin, 114, pageWidth - margin, 114)

  // Summary cards
  const cardGap = 12
  const cardWidth = (contentWidth - cardGap * 2) / 3
  const cardY = 128
  const cardHeight = 58
  const summaryCards = [
    { label: 'Income', value: formatMoney(report.income) },
    { label: 'Expenses', value: formatMoney(report.expenses) },
    { label: 'Net change', value: formatSignedMoney(report.netChange) },
  ]

  summaryCards.forEach((card, index) => {
    const x = margin + index * (cardWidth + cardGap)
    doc.setFillColor(...PAPER)
    doc.setDrawColor(...LINE)
    doc.roundedRect(x, cardY, cardWidth, cardHeight, 8, 8, 'FD')

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9.5)
    doc.setTextColor(...SOFT)
    doc.text(card.label, x + 12, cardY + 20)

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(15)
    doc.setTextColor(...INK)
    doc.text(card.value, x + 12, cardY + 42)
  })

  let cursorY = cardY + cardHeight + 26

  // Spending by category
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.setTextColor(...INK)
  doc.text('Spending by category', margin, cursorY)
  cursorY += 10

  if (report.spendingByCategory.length === 0) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10.5)
    doc.setTextColor(...SOFT)
    doc.text('No expenses recorded for this period.', margin, cursorY + 14)
    cursorY += 34
  } else {
    const categoryWidth = contentWidth
    const totalExpenseEntries = report.spendingByCategory.reduce((sum, item) => sum + item.count, 0)
    autoTable(doc, {
      startY: cursorY,
      margin: { left: margin, right: margin },
      tableWidth: categoryWidth,
      theme: 'plain',
      showHead: 'everyPage',
      head: [['Category', 'Entries', 'Amount', 'Share']],
      body: report.spendingByCategory.map(item => [
        sanitizePdfText(item.category),
        String(item.count),
        formatMoney(item.amount),
        `${item.share.toFixed(1)}%`,
      ]),
      foot: [['Total', String(totalExpenseEntries), formatMoney(report.expenses), '100.0%']],
      styles: {
        font: 'helvetica',
        fontSize: 10,
        textColor: INK,
        valign: 'middle',
        cellPadding: { top: 8, right: 10, bottom: 8, left: 10 },
        lineColor: DIVIDER,
        lineWidth: { top: 0, right: 0, bottom: 0.75, left: 0 },
        overflow: 'linebreak',
      },
      headStyles: {
        fillColor: ROSE,
        textColor: [53, 35, 44],
        fontStyle: 'bold',
        valign: 'middle',
        lineColor: ROSE,
        lineWidth: { top: 0, right: 0, bottom: 0.75, left: 0 },
      },
      footStyles: {
        fillColor: [248, 232, 229],
        textColor: INK,
        fontStyle: 'bold',
        valign: 'middle',
        lineColor: DIVIDER,
        lineWidth: { top: 0.75, right: 0, bottom: 0.75, left: 0 },
      },
      alternateRowStyles: {
        fillColor: PAPER,
      },
      columnStyles: {
        0: { cellWidth: categoryWidth * 0.44, halign: 'left' },
        1: { cellWidth: categoryWidth * 0.16, halign: 'right' },
        2: { cellWidth: categoryWidth * 0.22, halign: 'right' },
        3: { cellWidth: categoryWidth * 0.18, halign: 'right' },
      },
      didParseCell: data => {
        if ((data.section === 'head' || data.section === 'foot') && data.column.index >= 1) {
          data.cell.styles.halign = 'right'
        }
      },
    })
    cursorY = (doc.lastAutoTable?.finalY ?? cursorY) + 26
  }

  // Entries for the period
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.setTextColor(...INK)
  doc.text(`Entries (${report.entries.length})`, margin, cursorY)
  cursorY += 10

  if (report.entries.length === 0) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10.5)
    doc.setTextColor(...SOFT)
    doc.text('No entries recorded for this period.', margin, cursorY + 14)
  } else {
    const entriesWidth = contentWidth
    autoTable(doc, {
      startY: cursorY,
      margin: { left: margin, right: margin },
      tableWidth: entriesWidth,
      theme: 'plain',
      showHead: 'everyPage',
      head: [['Date', 'Title', 'Category', 'Type', 'Amount']],
      body: report.entries.map(entry => [
        sanitizePdfText(formatDisplayDate(entry.normalizedDate)),
        sanitizePdfText(entry.title),
        sanitizePdfText(entry.kind === 'income' ? 'Income' : findCategory(defaultCategories, entry.categoryId).name),
        entry.kind === 'income' ? 'Income' : 'Expense',
        entry.kind === 'income' ? `+${formatMoney(entry.amount)}` : `-${formatMoney(entry.amount)}`,
      ]),
      styles: {
        font: 'helvetica',
        fontSize: 9.5,
        textColor: INK,
        valign: 'middle',
        cellPadding: { top: 7, right: 8, bottom: 7, left: 8 },
        lineColor: DIVIDER,
        lineWidth: { top: 0, right: 0, bottom: 0.75, left: 0 },
        overflow: 'linebreak',
      },
      headStyles: {
        fillColor: [248, 232, 229],
        textColor: INK,
        fontStyle: 'bold',
        valign: 'middle',
        lineColor: DIVIDER,
        lineWidth: { top: 0.75, right: 0, bottom: 0.75, left: 0 },
      },
      alternateRowStyles: {
        fillColor: PAPER,
      },
      columnStyles: {
        0: { cellWidth: entriesWidth * 0.17, halign: 'left' },
        1: { cellWidth: entriesWidth * 0.35, halign: 'left' },
        2: { cellWidth: entriesWidth * 0.17, halign: 'left' },
        3: { cellWidth: entriesWidth * 0.13, halign: 'left' },
        4: { cellWidth: entriesWidth * 0.18, halign: 'right' },
      },
      didParseCell: data => {
        if (data.section === 'head' && data.column.index === 4) {
          data.cell.styles.halign = 'right'
        }
      },
    })
  }

  return doc
}

export function downloadBudgetReportPdf(report: BudgetReport): string {
  const filename = getReportFilename(report)
  const doc = createBudgetReportPdf(report)
  doc.save(filename)
  return filename
}
