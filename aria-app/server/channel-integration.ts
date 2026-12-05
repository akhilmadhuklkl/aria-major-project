import { createHmac, timingSafeEqual } from 'node:crypto'

export const channelSignatureToleranceSeconds = 300
export type ChannelAuthenticationMode = 'token' | 'signature' | 'either'

export function getChannelAuthenticationMode(value: string | undefined): ChannelAuthenticationMode | undefined {
  const normalized = value?.trim().toLowerCase() || 'either'
  return normalized === 'token' || normalized === 'signature' || normalized === 'either' ? normalized : undefined
}

export type InboundChannelMessage = {
  channel: string
  message: string
  conversationId: number
  language: 'en' | 'hi' | 'es'
  customerName: string
  externalMessageId?: string
}

export function isUsableChannelSecret(value: string | undefined) {
  return Boolean(value?.trim() && value.trim().length >= 16)
}

export function matchesChannelToken(expected: string | undefined, provided: string | undefined) {
  if (!isUsableChannelSecret(expected) || !provided?.trim()) return false
  const expectedBuffer = Buffer.from(expected!.trim())
  const providedBuffer = Buffer.from(provided.trim())
  return expectedBuffer.length === providedBuffer.length && timingSafeEqual(expectedBuffer, providedBuffer)
}

export function createChannelSignature(secret: string, timestamp: string | number, rawBody: string | Buffer) {
  const body = typeof rawBody === 'string' ? Buffer.from(rawBody) : rawBody
  const digest = createHmac('sha256', secret.trim())
    .update(Buffer.from(`${timestamp}.`))
    .update(body)
    .digest('hex')
  return `sha256=${digest}`
}

export function matchesChannelSignature(
  secret: string | undefined,
  timestamp: string | undefined,
  rawBody: string | Buffer | undefined,
  provided: string | undefined,
  now = Date.now(),
) {
  if (!isUsableChannelSecret(secret) || !timestamp?.trim() || !rawBody || !provided?.trim()) return false
  const timestampSeconds = Number(timestamp)
  if (!Number.isSafeInteger(timestampSeconds) || timestampSeconds <= 0 || Math.abs(now - timestampSeconds * 1000) > channelSignatureToleranceSeconds * 1000) return false

  const providedDigest = provided.trim().replace(/^sha256=/i, '')
  if (!/^[a-f0-9]{64}$/i.test(providedDigest)) return false
  const expectedDigest = createChannelSignature(secret!, timestampSeconds, rawBody).slice('sha256='.length)
  const expectedBuffer = Buffer.from(expectedDigest, 'hex')
  const providedBuffer = Buffer.from(providedDigest, 'hex')
  return expectedBuffer.length === providedBuffer.length && timingSafeEqual(expectedBuffer, providedBuffer)
}

export type SlackInboundEvent =
  | { type: 'challenge'; challenge: string }
  | { type: 'message'; channelId: string; message: string; customerName: string; externalMessageId: string }

export function createSlackSignature(secret: string, timestamp: string | number, rawBody: string | Buffer) {
  const body = typeof rawBody === 'string' ? Buffer.from(rawBody) : rawBody
  const digest = createHmac('sha256', secret.trim())
    .update(Buffer.from(`v0:${timestamp}:`))
    .update(body)
    .digest('hex')
  return `v0=${digest}`
}

export function matchesSlackSignature(
  secret: string | undefined,
  timestamp: string | undefined,
  rawBody: string | Buffer | undefined,
  provided: string | undefined,
  now = Date.now(),
) {
  if (!isUsableChannelSecret(secret) || !timestamp?.trim() || !rawBody || !provided?.trim()) return false
  const timestampSeconds = Number(timestamp)
  if (!Number.isSafeInteger(timestampSeconds) || timestampSeconds <= 0 || Math.abs(now - timestampSeconds * 1000) > channelSignatureToleranceSeconds * 1000) return false
  if (!/^v0=[a-f0-9]{64}$/i.test(provided.trim())) return false
  const expectedDigest = createSlackSignature(secret!, timestampSeconds, rawBody).slice('v0='.length)
  const providedDigest = provided.trim().slice('v0='.length)
  const expectedBuffer = Buffer.from(expectedDigest, 'hex')
  const providedBuffer = Buffer.from(providedDigest, 'hex')
  return expectedBuffer.length === providedBuffer.length && timingSafeEqual(expectedBuffer, providedBuffer)
}

export function parseSlackEvent(value: unknown): SlackInboundEvent | undefined {
  if (!value || typeof value !== 'object') return undefined
  const body = value as Record<string, unknown>
  if (body.type === 'url_verification' && typeof body.challenge === 'string' && body.challenge.trim()) {
    return { type: 'challenge', challenge: body.challenge.trim().slice(0, 4000) }
  }

  if (body.type !== 'event_callback' || !body.event || typeof body.event !== 'object') return undefined
  const event = body.event as Record<string, unknown>
  const channelId = typeof event.channel === 'string' ? event.channel.trim() : ''
  const message = typeof event.text === 'string' ? event.text.trim() : ''
  const eventId = typeof body.event_id === 'string' ? body.event_id.trim() : ''
  const timestamp = typeof event.ts === 'string' ? event.ts.trim() : ''
  const subtype = typeof event.subtype === 'string' ? event.subtype.trim() : ''
  const botId = typeof event.bot_id === 'string' ? event.bot_id.trim() : ''
  if (event.type !== 'message' || subtype || botId || !channelId || !message || message.length > 4000 || !timestamp) return undefined

  const profile = event.user_profile && typeof event.user_profile === 'object'
    ? event.user_profile as Record<string, unknown>
    : undefined
  const displayName = typeof profile?.display_name === 'string' ? profile.display_name.trim() : ''
  const userId = typeof event.user === 'string' ? event.user.trim() : ''
  return {
    type: 'message',
    channelId,
    message,
    customerName: displayName || (userId ? `Slack user ${userId}` : 'Slack Customer'),
    externalMessageId: eventId || `${channelId}:${timestamp}`,
  }
}

export function createWhatsAppSignature(secret: string, rawBody: string | Buffer) {
  const body = typeof rawBody === 'string' ? Buffer.from(rawBody) : rawBody
  return `sha256=${createHmac('sha256', secret.trim()).update(body).digest('hex')}`
}

export function matchesWhatsAppSignature(secret: string | undefined, rawBody: string | Buffer | undefined, provided: string | undefined) {
  if (!isUsableChannelSecret(secret) || !rawBody || !provided?.trim() || !/^sha256=[a-f0-9]{64}$/i.test(provided.trim())) return false
  const expectedDigest = createWhatsAppSignature(secret!, rawBody).slice('sha256='.length)
  const providedDigest = provided.trim().slice('sha256='.length)
  const expectedBuffer = Buffer.from(expectedDigest, 'hex')
  const providedBuffer = Buffer.from(providedDigest, 'hex')
  return expectedBuffer.length === providedBuffer.length && timingSafeEqual(expectedBuffer, providedBuffer)
}

export type WhatsAppInboundMessage = {
  phoneNumberId: string
  from: string
  message: string
  customerName: string
  externalMessageId: string
}

export function parseWhatsAppMessages(value: unknown): WhatsAppInboundMessage[] {
  if (!value || typeof value !== 'object') return []
  const body = value as Record<string, unknown>
  const entries = Array.isArray(body.entry) ? body.entry : []
  const messages: WhatsAppInboundMessage[] = []

  for (const entryValue of entries) {
    if (!entryValue || typeof entryValue !== 'object') continue
    const entry = entryValue as Record<string, unknown>
    const changes = Array.isArray(entry.changes) ? entry.changes : []
    for (const changeValue of changes) {
      if (!changeValue || typeof changeValue !== 'object') continue
      const change = changeValue as Record<string, unknown>
      const payload = change.value && typeof change.value === 'object' ? change.value as Record<string, unknown> : undefined
      const metadata = payload?.metadata && typeof payload.metadata === 'object' ? payload.metadata as Record<string, unknown> : undefined
      const phoneNumberId = typeof metadata?.phone_number_id === 'string' ? metadata.phone_number_id.trim() : ''
      const contacts = Array.isArray(payload?.contacts) ? payload.contacts : []
      const contact = contacts[0] && typeof contacts[0] === 'object' ? contacts[0] as Record<string, unknown> : undefined
      const profile = contact?.profile && typeof contact.profile === 'object' ? contact.profile as Record<string, unknown> : undefined
      const profileName = typeof profile?.name === 'string' ? profile.name.trim() : ''
      const incomingMessages = Array.isArray(payload?.messages) ? payload.messages : []

      for (const messageValue of incomingMessages) {
        if (!messageValue || typeof messageValue !== 'object') continue
        const incoming = messageValue as Record<string, unknown>
        const text = incoming.text && typeof incoming.text === 'object' ? incoming.text as Record<string, unknown> : undefined
        const from = typeof incoming.from === 'string' ? incoming.from.trim() : ''
        const message = typeof text?.body === 'string' ? text.body.trim() : ''
        const externalMessageId = typeof incoming.id === 'string' ? incoming.id.trim() : ''
        if (incoming.type !== 'text' || !phoneNumberId || !from || !message || message.length > 4000 || !externalMessageId) continue
        messages.push({
          phoneNumberId,
          from,
          message,
          customerName: profileName || `WhatsApp user ${from}`,
          externalMessageId,
        })
      }
    }
  }

  return messages
}

export function parseInboundChannelMessage(value: unknown): InboundChannelMessage | undefined {
  if (!value || typeof value !== 'object') return undefined
  const body = value as Record<string, unknown>
  const channel = typeof body.channel === 'string' ? body.channel.trim().slice(0, 40) : ''
  const message = typeof body.message === 'string' ? body.message.trim() : ''
  const customerName = typeof body.customerName === 'string' && body.customerName.trim()
    ? body.customerName.trim().slice(0, 120)
    : 'Channel Customer'
  const requestedLanguage = typeof body.language === 'string' ? body.language.trim().toLowerCase() : 'en'
  const conversationId = Number(body.conversationId)
  const externalMessageId = typeof body.externalMessageId === 'string' && body.externalMessageId.trim()
    ? body.externalMessageId.trim().slice(0, 200)
    : undefined

  if (!channel || !message || message.length > 4000) return undefined
  return {
    channel,
    message,
    conversationId: Number.isInteger(conversationId) && conversationId > 0 ? conversationId : 0,
    language: requestedLanguage === 'hi' || requestedLanguage === 'es' ? requestedLanguage : 'en',
    customerName,
    externalMessageId,
  }
}
