import { createHash, timingSafeEqual } from 'node:crypto'
import config from '@payload-config'
import { getPayload } from 'payload'

import { handleTelegramUpdate, type TelegramUpdate } from '@/telegram/bot'
import { getTelegramBot } from '@/telegram/config'

const digest = (value: string) => createHash('sha256').update(value).digest()

export async function POST(request: Request) {
  const bot = getTelegramBot()
  if (!bot) return new Response(null, { status: 404 })
  const secret = request.headers.get('x-telegram-bot-api-secret-token') ?? ''
  if (!timingSafeEqual(digest(secret), digest(bot.webhookSecret))) return new Response(null, { status: 401 })

  const update = await request.json().catch(() => null) as TelegramUpdate | null
  if (!update || !Number.isSafeInteger(update.update_id)) return new Response(null, { status: 400 })
  const handled = await handleTelegramUpdate(await getPayload({ config }), update)
  return new Response(null, { status: handled ? 200 : 503 })
}
