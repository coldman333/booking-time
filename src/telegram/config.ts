import { getSupportTelegram } from '@/site/contacts'

/** The bot runs only when both secrets are set; everything else works the same without them. */
export function getTelegramBot() {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim()
  const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim()
  if (!token || !webhookSecret) return null
  const supportChatId = process.env.TELEGRAM_SUPPORT_CHAT_ID?.trim()
  return {
    token, webhookSecret,
    supportChatId: supportChatId && /^-\d+$/.test(supportChatId) ? supportChatId : undefined,
    username: getSupportTelegram()?.split('/').pop()?.toLowerCase(),
  }
}

/** A deep link that opens the bot with a start parameter, or null while the bot or its address is not set. */
export function telegramStartURL(parameter: string) {
  const address = getTelegramBot() && getSupportTelegram()
  return address ? `${address}?start=${parameter}` : null
}
