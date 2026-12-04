import { AlertTriangle, Clock3, Gauge, Users } from 'lucide-react'
import type { AgentPerformance as AgentPerformanceRow } from '../../types'

export function AgentPerformance({ rows }: { rows?: AgentPerformanceRow[] }) {
  return (
    <section className="agent-performance" aria-label="Agent performance summary">
      <div className="agent-performance-heading">
        <div>
          <h3>Agent performance</h3>
          <span>Workload, response quality, and escalation signals for assigned conversations.</span>
        </div>
        <strong><Users size={14} /> {rows?.length ?? 0} agents</strong>
      </div>
      {rows?.length ? (
        <div className="agent-performance-table-wrap">
          <table className="agent-performance-table">
            <thead>
              <tr><th>Agent</th><th>Conversations</th><th>Open</th><th>Responses</th><th>Confidence</th><th>Latency</th><th>Escalations</th><th>Acceptance</th></tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.agent}>
                  <th scope="row">{row.agent}</th>
                  <td>{row.conversations}</td>
                  <td>{row.openConversations}</td>
                  <td>{row.assistantResponses}</td>
                  <td><span className="agent-performance-value"><Gauge size={12} /> {Math.round(row.averageConfidence * 100)}%</span></td>
                  <td><span className="agent-performance-value"><Clock3 size={12} /> {row.averageLatencyMs}ms</span></td>
                  <td><span className={row.escalations ? 'agent-performance-warning' : 'agent-performance-value'}><AlertTriangle size={12} /> {row.escalations}</span></td>
                  <td>{row.feedbackRecords ? `${row.acceptanceRate}%` : 'No feedback'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="agent-performance-empty">Assigned conversation performance will appear after agents handle conversations in this range.</p>
      )}
    </section>
  )
}
