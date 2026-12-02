import { PDFParse } from 'pdf-parse'
import mammoth from 'mammoth'

export type SupportedDocumentType = 'pdf' | 'docx' | 'txt' | 'csv'
export const MAX_DOCUMENT_UPLOAD_BYTES = 10 * 1024 * 1024

export function getDocumentType(filename: string, mimeType = ''): SupportedDocumentType | null {
  const extension = filename.toLowerCase().split('.').pop()
  const normalizedMimeType = mimeType.toLowerCase()
  if (extension === 'pdf' || normalizedMimeType === 'application/pdf') return 'pdf'
  if (extension === 'docx' || normalizedMimeType.includes('wordprocessingml.document')) return 'docx'
  if (extension === 'txt' || normalizedMimeType.startsWith('text/plain')) return 'txt'
  if (extension === 'csv' || normalizedMimeType.includes('csv')) return 'csv'
  return null
}

export async function extractDocumentText(buffer: Buffer, type: SupportedDocumentType) {
  if (type === 'txt' || type === 'csv') return buffer.toString('utf8').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim()
  if (type === 'docx') {
    const result = await mammoth.extractRawText({ buffer })
    return result.value.trim()
  }

  const parser = new PDFParse({ data: buffer })
  try {
    const result = await parser.getText()
    return result.text.trim()
  } finally {
    await parser.destroy()
  }
}

