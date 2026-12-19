import type { PayloadEmailAdapter, SendEmailOptions } from 'payload'

type BrevoResponse = { messageId: string }
type BrevoRecipient = { email: string; name?: string }

function recipients(value: SendEmailOptions['to']): BrevoRecipient[] {
  const entries = Array.isArray(value) ? value : value ? [value] : []
  return entries.flatMap((entry) => {
    if (typeof entry !== 'string') return [{ email: entry.address, name: entry.name }]
    return entry.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).flatMap<BrevoRecipient>((part) => {
      const address = part.trim()
      if (!address) return []
      const named = /^(.*?)<([^<>]+)>$/.exec(address)
      return named
        ? [{ email: named[2].trim(), name: named[1].trim().replace(/^"|"$/g, '') }]
        : [{ email: address }]
    })
  })
}

export function brevoAdapter(config: {
  apiKey: string
  fromAddress: string
  fromName: string
}): PayloadEmailAdapter<BrevoResponse> {
  return () => ({
    name: 'brevo',
    defaultFromAddress: config.fromAddress,
    defaultFromName: config.fromName,
    async sendEmail(message) {
      const to = recipients(message.to)
      if (!to.length || !message.subject) throw new Error('Brevo requires a recipient and subject.')
      if ((message.html != null && typeof message.html !== 'string') ||
          (message.text != null && typeof message.text !== 'string') ||
          message.attachments?.length) {
        throw new Error('Brevo adapter supports string email content without attachments.')
      }
      const cc = recipients(message.cc)
      const bcc = recipients(message.bcc)
      const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': config.apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
        signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({
          sender: { email: config.fromAddress, name: config.fromName },
          to,
          cc: cc.length ? cc : undefined,
          bcc: bcc.length ? bcc : undefined,
          replyTo: recipients(message.replyTo)[0],
          subject: message.subject,
          htmlContent: message.html,
          textContent: message.text,
        }),
      })
      if (response.status !== 201) throw new Error(`Brevo rejected email (HTTP ${response.status}).`)
      const result = await response.json() as Partial<BrevoResponse>
      if (!result.messageId) throw new Error('Brevo returned no message ID.')
      return { messageId: result.messageId }
    },
  })
}
