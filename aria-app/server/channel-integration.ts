import { timingSafeEqual } from 'node:crypto'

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
