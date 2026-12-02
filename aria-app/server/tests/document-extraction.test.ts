import assert from 'node:assert/strict'
import test from 'node:test'
import { extractDocumentText, getDocumentType, MAX_DOCUMENT_UPLOAD_BYTES } from '../document-extraction.js'

test('document type detection supports managed upload formats', () => {
  assert.equal(getDocumentType('policy.pdf'), 'pdf')
  assert.equal(getDocumentType('manual.docx'), 'docx')
  assert.equal(getDocumentType('notes.txt'), 'txt')
  assert.equal(getDocumentType('records.csv'), 'csv')
})

test('document type detection rejects unsupported files', () => {
  assert.equal(getDocumentType('image.png', 'image/png'), null)
})

test('plain text and CSV extraction removes a BOM and normalizes line endings', async () => {
  const text = await extractDocumentText(Buffer.from('\uFEFFfirst line\r\nsecond line\rthird line'), 'txt')
  const csv = await extractDocumentText(Buffer.from('\uFEFFquestion,answer\r\nrefund,5 business days'), 'csv')

  assert.equal(text, 'first line\nsecond line\nthird line')
  assert.equal(csv, 'question,answer\nrefund,5 business days')
  assert.equal(MAX_DOCUMENT_UPLOAD_BYTES, 10 * 1024 * 1024)
})
