import { getTelegramBot } from './config'

export type TelegramFailure = {
  ok: false
  code: number
  description: string
  retryAfter?: number
  /** `refused`: Telegram did not take the request. `unknown`: it may have been carried out. */
  outcome: 'refused' | 'unknown'
}
export type TelegramResult<T> = { ok: true; result: T } | TelegramFailure

// These fail before a request leaves the server, so repeating them cannot send a message twice.
const notSent = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'UND_ERR_CONNECT_TIMEOUT', 'ENETUNREACH', 'EHOSTUNREACH'])

/** Calls the Bot API. The address contains the token, so errors never carry the original message. */
export async function callTelegram<T = unknown>(method: string, params: Record<string, unknown>): Promise<TelegramResult<T>> {
  const bot = getTelegramBot()
  if (!bot) return { ok: false, code: 0, description: 'The bot is not configured.', outcome: 'refused' }
  let response: Response
  try {
    response = await fetch(`https://api.telegram.org/bot${bot.token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(15_000),
    })
  } catch (error) {
    const code = (error as { cause?: { code?: string } })?.cause?.code ?? ''
    return {
      ok: false, code: 0, description: `Telegram is unreachable (${code || 'no response'}).`,
      outcome: notSent.has(code) ? 'refused' : 'unknown',
    }
  }
  const body = await response.json().catch(() => null) as
    { ok?: boolean; result?: T; description?: string; parameters?: { retry_after?: number } } | null
  if (response.ok && body?.ok) return { ok: true, result: body.result as T }
  return {
    ok: false, code: response.status, description: body?.description ?? `HTTP ${response.status}`,
    retryAfter: body?.parameters?.retry_after,
    outcome: body?.ok === false ? 'refused' : 'unknown',
  }
}

export function isRetryable(failure: TelegramFailure) {
  return failure.outcome === 'refused' && (failure.code === 0 || failure.code === 429 || failure.code >= 500)
}

/** The person blocked the bot, deleted the account or never opened the chat. */
export function isUnreachable(failure: TelegramFailure) {
  return failure.code === 403 || (failure.code === 400 && /chat not found|user is deactivated/i.test(failure.description))
}
