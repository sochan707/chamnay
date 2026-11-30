export function validThreshold(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && Number.isSafeInteger(Math.round(value * 100)) && Math.abs(value * 100 - Math.round(value * 100)) < 0.0000001
}

export function parseThreshold(amount: string): number | null {
  const trimmed = amount.trim()
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null
  const value = Number(trimmed)
  return validThreshold(value) ? value : null
}

export function isLowBalance(balance: number, threshold: number | null): boolean {
  return threshold !== null && validThreshold(threshold) && balance < threshold
}
