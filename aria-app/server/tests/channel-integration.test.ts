import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createChannelSignature,
  createSlackSignature,
  createWhatsAppSignature,
  getChannelAuthenticationMode,
  isUsableChannelSecret,
  matchesChannelSignature,
  matchesChannelToken,
  matchesSlackSignature,
  matchesWhatsAppSignature,
  parseInboundChannelMessage,
  parseSlackEvent,
  parseWhatsAppMessages,
} from '../channel-integration.js'

test('inbound channel payloads normalize safe defaults', () => {
  assert.deepEqual(parseInboundChannelMessage({ channel: 'slack', message: 'Where is my refund?', language: 'de' }), {
    channel: 'slack',
    message: 'Where is my refund?',
    conversationId: 0,
    language: 'en',
    customerName: 'Channel Customer',
    externalMessageId: undefined,
  })
})

test('inbound channel payloads reject empty or oversized messages', () => {
  assert.equal(parseInboundChannelMessage({ channel: 'slack', message: '' }), undefined)
  assert.equal(parseInboundChannelMessage({ channel: 'slack', message: 'x'.repeat(4001) }), undefined)
})

test('channel tokens require a strong configured secret and match safely', () => {
  const secret = 'channel-secret-1234'
  assert.equal(isUsableChannelSecret(secret), true)
  assert.equal(matchesChannelToken(secret, secret), true)
  assert.equal(matchesChannelToken(secret, 'wrong-channel-secret'), false)
  assert.equal(matchesChannelToken('short', 'short'), false)
})

test('channel signatures bind the exact body and reject stale deliveries', () => {
  const secret = 'channel-secret-1234'
  const timestamp = 1_700_000_000
  const body = '{"channel":"slack","message":"Where is my refund?"}'
  const signature = createChannelSignature(secret, timestamp, body)

  assert.equal(matchesChannelSignature(secret, String(timestamp), body, signature, timestamp * 1000), true)
  assert.equal(matchesChannelSignature(secret, String(timestamp), `${body} `, signature, timestamp * 1000), false)
  assert.equal(matchesChannelSignature(secret, String(timestamp), body, signature, timestamp * 1000 + 301_000), false)
  assert.equal(matchesChannelSignature('wrong-channel-secret', String(timestamp), body, signature, timestamp * 1000), false)
})

test('channel authentication mode defaults safely and rejects unknown values', () => {
  assert.equal(getChannelAuthenticationMode(undefined), 'either')
  assert.equal(getChannelAuthenticationMode('SIGNATURE'), 'signature')
  assert.equal(getChannelAuthenticationMode('token'), 'token')
  assert.equal(getChannelAuthenticationMode('unknown'), undefined)
})

test('Slack events normalize messages and reject bot messages', () => {
  assert.deepEqual(parseSlackEvent({
    type: 'event_callback',
    event_id: 'Ev123',
    event: {
      type: 'message',
      channel: 'C123',
      user: 'U123',
      text: 'Where is my order?',
      ts: '1700000000.000100',
      user_profile: { display_name: 'Akhil' },
    },
  }), {
    type: 'message',
    channelId: 'C123',
    message: 'Where is my order?',
    customerName: 'Akhil',
    externalMessageId: 'Ev123',
  })
  assert.deepEqual(parseSlackEvent({ type: 'url_verification', challenge: 'challenge-value' }), { type: 'challenge', challenge: 'challenge-value' })
  assert.equal(parseSlackEvent({ type: 'event_callback', event: { type: 'message', channel: 'C123', bot_id: 'B123', text: 'ignore', ts: '1' } }), undefined)
})

test('Slack signatures protect the exact raw event body', () => {
  const secret = 'slack-signing-secret-1234'
  const timestamp = 1_700_000_000
  const body = '{"type":"event_callback"}'
  const signature = createSlackSignature(secret, timestamp, body)
  assert.equal(matchesSlackSignature(secret, String(timestamp), body, signature, timestamp * 1000), true)
  assert.equal(matchesSlackSignature(secret, String(timestamp), `${body} `, signature, timestamp * 1000), false)
  assert.equal(matchesSlackSignature(secret, String(timestamp), body, signature, timestamp * 1000 + 301_000), false)
})

test('WhatsApp messages normalize text payloads and protect signatures', () => {
  const payload = {
    entry: [{
      changes: [{
        value: {
          metadata: { phone_number_id: '12345' },
          contacts: [{ profile: { name: 'Maya' } }],
          messages: [{ id: 'wamid.1', from: '919999999999', type: 'text', text: { body: 'How long is delivery?' } }],
        },
      }],
    }],
  }
  assert.deepEqual(parseWhatsAppMessages(payload), [{
    phoneNumberId: '12345',
    from: '919999999999',
    message: 'How long is delivery?',
    customerName: 'Maya',
    externalMessageId: 'wamid.1',
  }])
  const secret = 'whatsapp-app-secret-1234'
  const body = JSON.stringify(payload)
  const signature = createWhatsAppSignature(secret, body)
  assert.equal(matchesWhatsAppSignature(secret, body, signature), true)
  assert.equal(matchesWhatsAppSignature(secret, `${body} `, signature), false)
})
