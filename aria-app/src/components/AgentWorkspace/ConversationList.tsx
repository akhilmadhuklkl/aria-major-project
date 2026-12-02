import { useState } from 'react'
import { Plus, SlidersHorizontal } from 'lucide-react'
import type { Conversation, ConversationListFilters, ConversationQueueCounts } from '../../types'

export interface ConversationListProps {
  selected: Conversation
  conversations: Conversation[]
  onSelect: (conversation: Conversation) => void
  searchQuery: string
  conversationFilters: ConversationListFilters
  onConversationFiltersChange: (changes: Partial<ConversationListFilters>) => void
  onLoadMore: () => Promise<void>
  conversationHasMore: boolean
  conversationLoading: boolean
  queueCounts: ConversationQueueCounts
}

export function ConversationList({ selected, conversations, onSelect, searchQuery, conversationFilters, onConversationFiltersChange, onLoadMore, conversationHasMore, conversationLoading, queueCounts }: ConversationListProps) {
  const [showNewNotice, setShowNewNotice] = useState(false)
  const visibleConversations = conversationFilters.sortBy === 'customer'
    ? [...conversations].sort((first, second) => first.customer.localeCompare(second.customer))
    : conversationFilters.sortBy === 'priority'
      ? [...conversations].sort((first, second) => (first.priority === 'High' ? 0 : 1) - (second.priority === 'High' ? 0 : 1) || first.customer.localeCompare(second.customer))
      : conversations

  return (
    <div className="queue-panel">
      <div className="panel-heading">
        <div><h2>Open conversations</h2><span>{queueCounts.attention} need attention</span></div>
        <button
          className="icon-button"
          aria-label="New conversation"
          title="New conversation"
          onClick={() => setShowNewNotice((current) => !current)}
        >
          <Plus size={18} />
        </button>
      </div>
      {showNewNotice && <div className="queue-notice">New support conversations are created from the Customer Chat workflow.</div>}
      <div className="queue-tabs">
        <button className={conversationFilters.queue === 'mine' ? 'active' : ''} onClick={() => onConversationFiltersChange({ queue: 'mine' })} aria-label="Mine conversations">Mine <b aria-hidden="true">{queueCounts.mine}</b></button>
        <button className={conversationFilters.queue === 'unassigned' ? 'active' : ''} onClick={() => onConversationFiltersChange({ queue: 'unassigned' })} aria-label="Unassigned conversations">Unassigned <b aria-hidden="true">{queueCounts.unassigned}</b></button>
      </div>
      <div className="queue-filters">
        <SlidersHorizontal size={14} />
        <select value={conversationFilters.status} onChange={(event) => onConversationFiltersChange({ status: event.target.value as ConversationListFilters['status'] })} aria-label="Filter by status">
          <option value="all">All statuses</option><option value="open">Open</option><option value="pending">Pending</option><option value="resolved">Resolved</option>
        </select>
        <select value={conversationFilters.priority} onChange={(event) => onConversationFiltersChange({ priority: event.target.value as ConversationListFilters['priority'] })} aria-label="Filter by priority">
          <option value="all">All priorities</option><option value="high">High</option><option value="normal">Normal</option>
        </select>
        <input value={conversationFilters.tag} onChange={(event) => onConversationFiltersChange({ tag: event.target.value })} placeholder="Filter tags" aria-label="Filter conversations by tag" />
        <select value={conversationFilters.sortBy} onChange={(event) => onConversationFiltersChange({ sortBy: event.target.value as ConversationListFilters['sortBy'] })} aria-label="Sort conversations">
          <option value="recent">Recent</option><option value="priority">Priority</option><option value="customer">Customer</option>
        </select>
      </div>
      <div className="conversation-list" aria-busy={conversationLoading}>
        {visibleConversations.map((conversation) => (
          <button
            key={conversation.id}
            className={`conversation-row ${selected.id === conversation.id ? 'selected' : ''}`}
            onClick={() => onSelect(conversation)}
            aria-label={`${conversation.customer}, ${conversation.subject}`}
          >
            <div className={`avatar tone-${conversation.id}`}>{conversation.initials}</div>
            <div className="conversation-copy">
              <div><strong>{conversation.customer}</strong><time>{conversation.time}</time></div>
              <span className="subject-line">{conversation.subject}</span>
              <small>{conversation.preview}</small>
              <div className="conversation-meta"><span>{conversation.status ?? 'Open'}</span>{conversation.escalated && <span className="escalated-tag">Escalated</span>}</div>
            </div>
            {conversation.unread && <i className="unread-dot" />}
          </button>
        ))}
        {visibleConversations.length === 0 && (
          <div className="queue-empty">{searchQuery ? `No conversations match "${searchQuery}".` : 'No conversations match the current filters.'}</div>
        )}
        {conversationHasMore && (
          <button className="queue-load-more" onClick={() => void onLoadMore()} disabled={conversationLoading}>
            {conversationLoading ? 'Loading conversations...' : 'Load more conversations'}
          </button>
        )}
      </div>
    </div>
  )
}

