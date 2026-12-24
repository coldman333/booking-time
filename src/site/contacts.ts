export const supportEmail = 'info@booktime.site'

/** The public Telegram address, or null until BOOKTIME_TELEGRAM_URL is set to a t.me link. */
export function getSupportTelegram(): string | null {
  const url = process.env.BOOKTIME_TELEGRAM_URL?.trim().replace(/\/$/, '')
  return url && /^https:\/\/t\.me\/[A-Za-z0-9_]{5,32}$/.test(url) ? url : null
}
