export type ConversationStatus = 'open' | 'pending' | 'resolved'
export type ConversationPriority = 'low' | 'normal' | 'high'

export type ConversationRecord = {
  id: number
  customerName: string
  subject: string
  status: ConversationStatus
  priority: ConversationPriority
  topic: string
  assignedTo?: string | null
  tags: string[]
  escalated: boolean
  createdAt: string
  updatedAt: string
}

export type ConversationPageFilters = {
  assignment?: 'assigned' | 'unassigned'
  assignedTo?: string | null
  status?: ConversationStatus
  priority?: ConversationPriority
  tag?: string
  sortBy?: 'recent' | 'priority' | 'customer'
}

export type MessageRecord = {
  id: string
  conversationId: number
  role: string
  content: string
  confidence?: number | null
  sources?: string[] | null
  sourceScores?: Record<string, unknown>[] | null
  retrievalMethod?: string | null
  generationProvider?: string | null
  latencyMs?: number | null
  shouldEscalate: boolean
  createdAt: string
  channel?: string | null
  externalMessageId?: string | null
}

export interface ConversationRepository {
  listConversations(): ConversationRecord[]
  listConversationPage(limit: number, offset: number, search: string, filters?: ConversationPageFilters): {
    items: ConversationRecord[]; total: number
    queueCounts: { mine: number; unassigned: number; attention: number }
  }
  createConversation(input: Omit<ConversationRecord, 'id'>): ConversationRecord
  getConversation(id: number): ConversationRecord | undefined
  updateConversation(id: number, changes: Partial<Pick<ConversationRecord, 'status' | 'priority' | 'assignedTo' | 'tags' | 'escalated' | 'topic'>>): ConversationRecord | undefined
  appendMessage(message: MessageRecord): MessageRecord
  findMessageByExternalId(channel: string, externalMessageId: string): MessageRecord | undefined
  getLatestAssistantMessageId(conversationId: number): string | undefined
  listMessages(conversationId: number): MessageRecord[]
  getCustomerContext(conversationId: number): { customer: string; totalConversations: number; openConversations: number; topics: Array<{ topic: string; count: number }>; history: Array<ConversationRecord & { lastMessage?: string | null }> } | undefined
}

export type AsyncConversationRepository = {
  [Method in keyof ConversationRepository]: (...args: Parameters<ConversationRepository[Method]>) => Promise<ReturnType<ConversationRepository[Method]>>
}
