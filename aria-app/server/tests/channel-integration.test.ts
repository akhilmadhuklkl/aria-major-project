import assert from 'node:assert/strict'
import test from 'node:test'
import { createChannelSignature, getChannelAuthenticationMode, isUsableChannelSecret, matchesChannelSignature, matchesChannelToken, parseInboundChannelMessage } from '../channel-integration.js'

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
