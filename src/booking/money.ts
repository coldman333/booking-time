export function currencyScale(currency: string): number {
  const { maximumFractionDigits } = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
  return 10 ** (maximumFractionDigits ?? 2)
}

export function toMinorUnits(price: number | null | undefined, currency: string): number | null {
  if (price == null || !Number.isFinite(price) || price <= 0) return null
  const scale = currencyScale(currency)
  const minor = Math.round(price * scale)
  return minor > 0 && minor <= 2_147_483_647 && minor / scale === price ? minor : null
}
