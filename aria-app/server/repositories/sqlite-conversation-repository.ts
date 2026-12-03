import { db } from '../database.js'
import type { ConversationPageFilters, ConversationRecord, ConversationRepository, MessageRecord } from './conversation-repository.js'

function mapConversation(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    customerName: String(row.customerName ?? row.customer_name),
    subject: String(row.subject),
    status: String(row.status) as ConversationRecord['status'],
    priority: String(row.priority) as ConversationRecord['priority'],
    topic: String(row.topic),
    assignedTo: row.assignedTo === undefined ? (row.assigned_to as string | null | undefined) : row.assignedTo as string | null,
    tags: typeof row.tags === 'string' ? JSON.parse(row.tags) as string[] : (row.tags as string[] ?? []),
    escalated: Boolean(row.escalated),
    createdAt: String(row.createdAt ?? row.created_at),
    updatedAt: String(row.updatedAt ?? row.updated_at),
  }
}

function mapMessage(row: Record<string, unknown>) {
  const message: MessageRecord = {
    id: String(row.id),
    conversationId: Number(row.conversationId ?? row.conversation_id),
    role: String(row.role),
    content: String(row.content),
    confidence: row.confidence === null || row.confidence === undefined ? null : Number(row.confidence),
    sources: typeof row.sources === 'string' ? JSON.parse(row.sources) as string[] : (row.sources as string[] | null | undefined),
    sourceScores: typeof row.sourceScores === 'string' ? JSON.parse(row.sourceScores) as Record<string, unknown>[] : (row.sourceScores as Record<string, unknown>[] | null | undefined),
    retrievalMethod: row.retrievalMethod === undefined ? row.retrieval_method as string | null : row.retrievalMethod as string | null,
    generationProvider: row.generationProvider === undefined ? row.generation_provider as string | null : row.generationProvider as string | null,
    latencyMs: row.latencyMs === undefined ? row.latency_ms as number | null : row.latencyMs as number | null,
    shouldEscalate: Boolean(row.shouldEscalate ?? row.should_escalate),
    createdAt: String(row.createdAt ?? row.created_at),
  }
  if ('channel' in row) message.channel = row.channel as string | null
  if ('externalMessageId' in row) message.externalMessageId = row.externalMessageId as string | null
  return message
}

export const sqliteConversationRepository: ConversationRepository = {
  listConversations() {
    return db.prepare('SELECT * FROM conversations ORDER BY updated_at DESC').all()
      .map((row) => mapConversation(row as Record<string, unknown>))
  },

  listConversationPage(limit, offset, search, filters = {}) {
    const { clause, args } = buildConversationFilter(filters, search)
    const total = (db.prepare(`SELECT COUNT(*) AS count FROM conversations${clause}`).get(...args) as { count: number }).count
    const queueCounts = db.prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN assigned_to IS NOT NULL AND assigned_to != '' THEN 1 ELSE 0 END), 0) AS mine,
        COALESCE(SUM(CASE WHEN assigned_to IS NULL OR assigned_to = '' THEN 1 ELSE 0 END), 0) AS unassigned,
        COALESCE(SUM(CASE WHEN status IN ('open', 'pending') OR escalated = 1 THEN 1 ELSE 0 END), 0) AS attention
      FROM conversations
    `).get() as { mine: number; unassigned: number; attention: number }
    const items = db.prepare(`SELECT * FROM conversations${clause} ORDER BY ${conversationOrderBy(filters.sortBy)} LIMIT ? OFFSET ?`)
      .all(...args, limit, offset).map((row) => mapConversation(row as Record<string, unknown>))
    return { items, total, queueCounts }
  },

  createConversation(input) {
    const result = db.prepare(`
      INSERT INTO conversations (customer_name, subject, status, priority, topic, assigned_to, tags, escalated, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(input.customerName, input.subject, input.status, input.priority, input.topic, input.assignedTo ?? null, JSON.stringify(input.tags), input.escalated ? 1 : 0, input.createdAt, input.updatedAt)
    return this.getConversation(Number(result.lastInsertRowid)) as ConversationRecord
  },

  getConversation(id) {
    const row = db.prepare('SELECT id, customer_name AS customerName, subject, status, priority, topic, assigned_to AS assignedTo, tags, escalated, created_at AS createdAt, updated_at AS updatedAt FROM conversations WHERE id = ?').get(id) as Record<string, unknown> | undefined
    return row ? mapConversation(row) : undefined
  },

  updateConversation(id, changes) {
    const current = this.getConversation(id)
    if (!current) return undefined
    const next = {
      ...current,
      status: changes.status ?? current.status,
      priority: changes.priority ?? current.priority,
      topic: changes.topic ?? current.topic,
      assignedTo: changes.assignedTo === undefined ? current.assignedTo : changes.assignedTo,
      tags: changes.tags ?? current.tags,
      escalated: changes.escalated ?? current.escalated,
      updatedAt: new Date().toISOString(),
    }
    db.prepare('UPDATE conversations SET status = ?, priority = ?, topic = ?, assigned_to = ?, tags = ?, escalated = ?, updated_at = ? WHERE id = ?')
      .run(next.status, next.priority, next.topic, next.assignedTo ?? null, JSON.stringify(next.tags), next.escalated ? 1 : 0, next.updatedAt, id)
    return this.getConversation(id)
  },

  appendMessage(message) {
    const values = [message.id, message.conversationId, message.role, message.content, message.confidence ?? null, message.sources ? JSON.stringify(message.sources) : null, message.sourceScores ? JSON.stringify(message.sourceScores) : null, message.retrievalMethod ?? null, message.generationProvider ?? null, message.latencyMs ?? null, message.shouldEscalate ? 1 : 0, message.createdAt]
    if (message.channel && message.externalMessageId) {
      db.prepare(`
        INSERT INTO messages (id, conversation_id, role, content, confidence, sources, source_scores, retrieval_method, generation_provider, latency_ms, should_escalate, created_at, channel, external_message_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(...values, message.channel, message.externalMessageId)
    } else {
      db.prepare(`
        INSERT INTO messages (id, conversation_id, role, content, confidence, sources, source_scores, retrieval_method, generation_provider, latency_ms, should_escalate, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(...values)
    }
    return message
  },

  findMessageByExternalId(channel, externalMessageId) {
    const row = db.prepare(`
      SELECT id, conversation_id AS conversationId, role, content, confidence, sources,
        source_scores AS sourceScores, retrieval_method AS retrievalMethod,
        generation_provider AS generationProvider, latency_ms AS latencyMs,
        should_escalate AS shouldEscalate, created_at AS createdAt,
        channel, external_message_id AS externalMessageId
      FROM messages WHERE channel = ? AND external_message_id = ? LIMIT 1
    `).get(channel, externalMessageId) as Record<string, unknown> | undefined
    return row ? mapMessage(row) : undefined
  },

  listMessages(conversationId) {
    return db.prepare('SELECT id, conversation_id AS conversationId, role, content, confidence, sources, source_scores AS sourceScores, retrieval_method AS retrievalMethod, generation_provider AS generationProvider, latency_ms AS latencyMs, should_escalate AS shouldEscalate, created_at AS createdAt FROM messages WHERE conversation_id = ? ORDER BY created_at ASC').all(conversationId).map((row) => mapMessage(row as Record<string, unknown>))
  },

  getLatestAssistantMessageId(conversationId) {
    const row = db.prepare("SELECT id FROM messages WHERE conversation_id = ? AND role = 'assistant' ORDER BY created_at DESC LIMIT 1")
      .get(conversationId) as { id: string } | undefined
    return row?.id
  },

  getCustomerContext(conversationId) {
    const conversation = this.getConversation(conversationId)
    if (!conversation) return undefined
    const counts = db.prepare("SELECT COUNT(*) AS totalConversations, COALESCE(SUM(CASE WHEN status IN ('open', 'pending') THEN 1 ELSE 0 END), 0) AS openConversations FROM conversations WHERE customer_name = ?").get(conversation.customerName) as { totalConversations: number; openConversations: number }
    const topics = db.prepare('SELECT topic, COUNT(*) AS count FROM conversations WHERE customer_name = ? GROUP BY topic ORDER BY count DESC, topic ASC LIMIT 5').all(conversation.customerName) as Array<{ topic: string; count: number }>
    const history = db.prepare('SELECT id, customer_name AS customerName, subject, status, priority, topic, assigned_to AS assignedTo, tags, escalated, created_at AS createdAt, updated_at AS updatedAt, (SELECT content FROM messages WHERE conversation_id = conversations.id ORDER BY created_at DESC LIMIT 1) AS lastMessage FROM conversations WHERE customer_name = ? AND id != ? ORDER BY updated_at DESC LIMIT 5').all(conversation.customerName, conversationId).map((row) => ({ ...mapConversation(row as Record<string, unknown>), lastMessage: (row as Record<string, unknown>).lastMessage as string | null }))
    return { customer: conversation.customerName, ...counts, topics, history }
  },
}

function buildConversationFilter(filters: ConversationPageFilters, search: string) {
  const conditions: string[] = []
  const args: string[] = []
  if (search) {
    conditions.push('(customer_name LIKE ? OR subject LIKE ? OR tags LIKE ?)')
    args.push(`%${search}%`, `%${search}%`, `%${JSON.stringify(search).slice(1, -1)}%`)
  }
  if (filters.assignment === 'assigned') conditions.push("(assigned_to IS NOT NULL AND assigned_to != '')")
  else if (filters.assignment === 'unassigned' || filters.assignedTo === null) conditions.push("(assigned_to IS NULL OR assigned_to = '')")
  else if (filters.assignedTo) {
    conditions.push('assigned_to = ?')
    args.push(filters.assignedTo)
  }
  if (filters.status) {
    conditions.push('status = ?')
    args.push(filters.status)
  }
  if (filters.priority) {
    conditions.push('priority = ?')
    args.push(filters.priority)
  }
  if (filters.tag) {
    conditions.push('tags LIKE ?')
    args.push(`%${JSON.stringify(filters.tag).slice(1, -1)}%`)
  }
  return { clause: conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '', args }
}

function conversationOrderBy(sortBy: ConversationPageFilters['sortBy']) {
  if (sortBy === 'priority') return "CASE priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END, updated_at DESC"
  if (sortBy === 'customer') return 'customer_name COLLATE NOCASE ASC, updated_at DESC'
  return 'updated_at DESC'
}
