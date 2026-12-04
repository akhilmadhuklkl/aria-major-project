import type { DatabaseSync } from 'node:sqlite'
import type { AgentPerformanceRow, AnalyticsRepository } from './analytics-repository.js'

export function createSqliteAnalyticsRepository(db: DatabaseSync): AnalyticsRepository {
  return {
    getAnalyticsMetrics(since, confidenceThreshold) {
      const dateClause = since ? ' WHERE created_at >= ?' : ''
      const dateArgs = since ? [since] : []
      const conversationCount = db.prepare(`SELECT COUNT(*) AS count FROM conversations${dateClause}`).get(...dateArgs) as { count: number }
      const feedbackStats = db.prepare(`
        SELECT COUNT(*) AS count, COALESCE(AVG(rating), 0) AS averageRating, COALESCE(AVG(quality_score), 0) AS averageQuality
        FROM feedback${dateClause}
      `).get(...dateArgs) as { count: number; averageRating: number; averageQuality: number }
      const accepted = db.prepare(`SELECT COUNT(*) AS count FROM feedback WHERE feedback_type = 'accepted'${since ? ' AND created_at >= ?' : ''}`).get(...dateArgs) as { count: number }
      const corrected = db.prepare(`SELECT COUNT(*) AS count FROM feedback WHERE feedback_type = 'edited'${since ? ' AND created_at >= ?' : ''}`).get(...dateArgs) as { count: number }
      const topicRows = db.prepare(`
        SELECT topic, COUNT(*) AS conversations FROM conversations${dateClause} GROUP BY topic ORDER BY conversations DESC
      `).all(...dateArgs) as Array<{ topic: string; conversations: number }>

      const rejected = db.prepare(`SELECT COUNT(*) AS count FROM feedback WHERE feedback_type = 'rejected'${since ? ' AND created_at >= ?' : ''}`).get(...dateArgs) as { count: number }
      const retrievalRows = db.prepare(`
        SELECT COALESCE(retrieval_method, 'none') AS method, COUNT(*) AS count
         FROM messages${dateClause} GROUP BY COALESCE(retrieval_method, 'none') ORDER BY count DESC
      `).all(...dateArgs) as Array<{ method: string; count: number }>
      const providerRows = db.prepare(`
        SELECT COALESCE(generation_provider, 'unknown') AS provider, COUNT(*) AS count
        FROM messages WHERE role = 'assistant'${since ? ' AND created_at >= ?' : ''}
        GROUP BY generation_provider ORDER BY count DESC
      `).all(...dateArgs) as Array<{ provider: string; count: number }>
      const escalationCount = db.prepare(`SELECT COUNT(*) AS count FROM messages WHERE should_escalate = 1${since ? ' AND created_at >= ?' : ''}`).get(...dateArgs) as { count: number }
      const responseMessageCount = db.prepare(`SELECT COUNT(*) AS count FROM messages WHERE role = 'assistant'${since ? ' AND created_at >= ?' : ''}`).get(...dateArgs) as { count: number }
      const latencyStats = db.prepare(`SELECT COALESCE(AVG(latency_ms), 0) AS averageLatencyMs FROM messages WHERE role = 'assistant'${since ? ' AND created_at >= ?' : ''}`).get(...dateArgs) as { averageLatencyMs: number }
      const confidenceStats = db.prepare(`SELECT COALESCE(AVG(confidence), 0) AS averageConfidence FROM messages WHERE role = 'assistant' AND confidence IS NOT NULL${since ? ' AND created_at >= ?' : ''}`).get(...dateArgs) as { averageConfidence: number }
      const groundedResponseCount = db.prepare(`SELECT COUNT(*) AS count FROM messages WHERE role = 'assistant' AND sources IS NOT NULL AND sources != '[]'${since ? ' AND created_at >= ?' : ''}`).get(...dateArgs) as { count: number }
      const highConfidenceCount = db.prepare(`SELECT COUNT(*) AS count FROM messages WHERE role = 'assistant' AND confidence >= ?${since ? ' AND created_at >= ?' : ''}`).get(confidenceThreshold, ...dateArgs) as { count: number }
      const lowConfidenceCount = db.prepare(`SELECT COUNT(*) AS count FROM messages WHERE role = 'assistant' AND confidence IS NOT NULL AND confidence < ?${since ? ' AND created_at >= ?' : ''}`).get(confidenceThreshold, ...dateArgs) as { count: number }

      const qualityTrend = db.prepare(`
        SELECT substr(created_at, 1, 10) AS day,
          COALESCE(AVG(quality_score), 0) AS quality,
          COALESCE(AVG(rating), 0) AS rating
        FROM feedback
        WHERE quality_score IS NOT NULL${since ? ' AND created_at >= ?' : ''}
        GROUP BY substr(created_at, 1, 10)
        ORDER BY day ASC
      `).all(...dateArgs) as Array<{ day: string; quality: number; rating: number }>
      return { conversationCount, feedbackStats, accepted, corrected, topicRows, rejected, retrievalRows, providerRows, escalationCount, responseMessageCount, latencyStats, confidenceStats, groundedResponseCount, highConfidenceCount, lowConfidenceCount, qualityTrend }
    },

    getAgentPerformance(since) {
      const dateClause = since ? ' AND created_at >= ?' : ''
      const rows = db.prepare(`
        WITH response_stats AS (
          SELECT c.assigned_to AS agent,
            COUNT(*) AS assistantResponses,
            COALESCE(SUM(CASE WHEN m.latency_ms IS NOT NULL THEN m.latency_ms ELSE 0 END), 0) AS latencyTotal,
            SUM(CASE WHEN m.latency_ms IS NOT NULL THEN 1 ELSE 0 END) AS latencyCount,
            COALESCE(SUM(CASE WHEN m.confidence IS NOT NULL THEN m.confidence ELSE 0 END), 0) AS confidenceTotal,
            SUM(CASE WHEN m.confidence IS NOT NULL THEN 1 ELSE 0 END) AS confidenceCount
          FROM messages AS m
          JOIN conversations AS c ON c.id = m.conversation_id
          WHERE m.role = 'assistant' AND c.assigned_to IS NOT NULL AND c.assigned_to != ''${dateClause.replace('created_at', 'm.created_at')}
          GROUP BY c.assigned_to
        ), feedback_stats AS (
          SELECT c.assigned_to AS agent,
            COUNT(*) AS feedbackRecords,
            SUM(CASE WHEN f.feedback_type = 'accepted' THEN 1 ELSE 0 END) AS acceptedCount
          FROM feedback AS f
          JOIN conversations AS c ON c.id = f.conversation_id
          WHERE c.assigned_to IS NOT NULL AND c.assigned_to != ''${dateClause.replace('created_at', 'f.created_at')}
          GROUP BY c.assigned_to
        )
        SELECT c.assigned_to AS agent,
          COUNT(*) AS conversations,
          SUM(CASE WHEN c.status IN ('open', 'pending') THEN 1 ELSE 0 END) AS openConversations,
          SUM(CASE WHEN c.escalated = 1 THEN 1 ELSE 0 END) AS escalations,
          COALESCE(r.assistantResponses, 0) AS assistantResponses,
          COALESCE(r.latencyTotal, 0) AS latencyTotal,
          COALESCE(r.latencyCount, 0) AS latencyCount,
          COALESCE(r.confidenceTotal, 0) AS confidenceTotal,
          COALESCE(r.confidenceCount, 0) AS confidenceCount,
          COALESCE(f.feedbackRecords, 0) AS feedbackRecords,
          COALESCE(f.acceptedCount, 0) AS acceptedCount
        FROM conversations AS c
        LEFT JOIN response_stats AS r ON r.agent = c.assigned_to
        LEFT JOIN feedback_stats AS f ON f.agent = c.assigned_to
        WHERE c.assigned_to IS NOT NULL AND c.assigned_to != ''${dateClause.replace('created_at', 'c.created_at')}
        GROUP BY c.assigned_to, r.assistantResponses, r.latencyTotal, r.latencyCount,
          r.confidenceTotal, r.confidenceCount, f.feedbackRecords, f.acceptedCount
        ORDER BY conversations DESC, agent ASC
      `).all(...(since ? [since, since, since] : [])) as Array<Record<string, unknown>>

      return rows.map((row) => mapAgentPerformance(row))
    },
  }
}

function mapAgentPerformance(row: Record<string, unknown>): AgentPerformanceRow {
  const latencyCount = Number(row.latencyCount ?? 0)
  const confidenceCount = Number(row.confidenceCount ?? 0)
  const feedbackRecords = Number(row.feedbackRecords ?? 0)
  return {
    agent: String(row.agent),
    conversations: Number(row.conversations ?? 0),
    openConversations: Number(row.openConversations ?? 0),
    assistantResponses: Number(row.assistantResponses ?? 0),
    escalations: Number(row.escalations ?? 0),
    averageLatencyMs: latencyCount ? Math.round(Number(row.latencyTotal ?? 0) / latencyCount) : 0,
    averageConfidence: confidenceCount ? Number((Number(row.confidenceTotal ?? 0) / confidenceCount).toFixed(3)) : 0,
    feedbackRecords,
    acceptanceRate: feedbackRecords ? Math.round((Number(row.acceptedCount ?? 0) / feedbackRecords) * 100) : 0,
  }
}
