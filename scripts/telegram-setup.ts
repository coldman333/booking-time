// Registers the webhook and the command list of the BookTime bot for the environment it runs in.
// Run with Node's --import=tsx/esm. It reads the same variables as the app and never prints the token.
//   check   show the bot, its webhook and the last delivery error, without changing anything
//   apply   register the webhook and the commands
import { callTelegram } from '../src/telegram/api.js'
import { getTelegramBot } from '../src/telegram/config.js'
import { getServerSideURL } from '../src/utilities/getURL.js'

async function call<T>(method: string, params: Record<string, unknown> = {}) {
  const response = await callTelegram<T>(method, params)
  if (!response.ok) throw new Error(`${method}: ${response.description}`)
  return response.result
}

const news = {
  uk: [
    { command: 'start', description: 'Почати' },
    { command: 'bookings_off', description: 'Вимкнути сповіщення про записи' },
    { command: 'bookings_on', description: 'Увімкнути сповіщення про записи' },
    { command: 'stop', description: 'Відписатися від новин BookTime' },
    { command: 'subscribe', description: 'Отримувати новини BookTime' },
  ],
  en: [
    { command: 'start', description: 'Start' },
    { command: 'bookings_off', description: 'Turn off booking notifications' },
    { command: 'bookings_on', description: 'Turn on booking notifications' },
    { command: 'stop', description: 'Unsubscribe from BookTime news' },
    { command: 'subscribe', description: 'Get BookTime news' },
  ],
}

async function main() {
  const mode = process.argv[2]
  if (mode !== 'check' && mode !== 'apply') throw new Error('Choose check or apply.')
  const bot = getTelegramBot()
  if (!bot) throw new Error('Set TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET.')
  if (!/^[\w-]{16,256}$/.test(bot.webhookSecret)) {
    throw new Error('TELEGRAM_WEBHOOK_SECRET needs 16-256 letters, digits, _ or -.')
  }
  const webhook = new URL('/api/telegram/webhook', getServerSideURL())
  if (webhook.protocol !== 'https:') throw new Error(`Telegram needs an HTTPS address, not ${webhook.origin}. Set NEXT_PUBLIC_SERVER_URL.`)

  const me = await call<{ username: string }>('getMe')
  console.log(`Bot: @${me.username}`)
  if (bot.username !== me.username.toLowerCase()) {
    throw new Error(`Set BOOKTIME_TELEGRAM_URL=https://t.me/${me.username}, or connect links will open another bot.`)
  }
  console.log(`Support group: ${bot.supportChatId ?? 'not set; send /id in the group'}`)

  if (mode === 'apply') {
    const current = await call<{ url: string }>('getWebhookInfo')
    if (current.url && current.url !== webhook.href) {
      throw new Error(`This bot already serves ${new URL(current.url).origin}. Use a separate bot for every environment.`)
    }
    await call('setWebhook', {
      url: webhook.href, secret_token: bot.webhookSecret, allowed_updates: ['message', 'callback_query', 'my_chat_member'],
    })
    await call('setMyCommands', { commands: news.en, scope: { type: 'all_private_chats' } })
    for (const language of ['uk', 'ru']) {
      await call('setMyCommands', { commands: news.uk, scope: { type: 'all_private_chats' }, language_code: language })
    }
    if (bot.supportChatId) {
      await call('setMyCommands', {
        commands: [
          { command: 'broadcast', description: 'Розіслати повідомлення, на яке ви відповідаєте' },
          { command: 'id', description: 'Показати номер цієї групи' },
        ],
        scope: { type: 'chat', chat_id: bot.supportChatId },
      })
    }
    console.log('Applied')
  }

  const info = await call<{ url: string; pending_update_count: number; last_error_message?: string }>('getWebhookInfo')
  console.log(`Webhook: ${info.url || 'not registered'}; waiting updates: ${info.pending_update_count}; last error: ${info.last_error_message ?? 'none'}`)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Failed')
  process.exit(1)
})
