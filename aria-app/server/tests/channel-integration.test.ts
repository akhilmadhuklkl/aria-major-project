import assert from 'node:assert/strict'
import test from 'node:test'
import { isUsableChannelSecret, matchesChannelToken, parseInboundChannelMessage } from '../channel-integration.js'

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
