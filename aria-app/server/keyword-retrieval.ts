import type { KnowledgeDocument } from './repositories/knowledge-repository.js'

type KnowledgeListRepository = {
  listKnowledge(): KnowledgeDocument[] | Promise<KnowledgeDocument[]>
}

const ignoredTerms = new Set([
  'a', 'about', 'after', 'an', 'and', 'are', 'as', 'at', 'be', 'before', 'by', 'can', 'could',
  'did', 'do', 'does', 'for', 'from', 'have', 'has', 'how', 'i', 'in', 'is', 'it', 'long', 'me',
  'my', 'not', 'of', 'on', 'or', 'please', 'should', 'take', 'tell', 'that', 'the', 'this',
  'to', 'we', 'what', 'when', 'where', 'why', 'will', 'with', 'would', 'you', 'your',
])

export type KeywordKnowledgeMatch = KnowledgeDocument & {
  score?: number
  keywordCoverage?: number
  matchedTerms?: number
  queryTerms?: number
}

export function tokenizeKnowledgeQuery(message: string) {
  return [...new Set(message
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((term) => term.length > 2 && !ignoredTerms.has(term)))]
}

export async function searchKnowledge(
  repository: KnowledgeListRepository,
  message: string,
  limit = 3,
) {
  const terms = tokenizeKnowledgeQuery(message)
  if (terms.length === 0) return []

  const rows = await repository.listKnowledge()

  const scoredRows = rows
    .map((row) => {
      const title = row.title.toLowerCase()
      const category = row.category.toLowerCase()
      const content = row.content.toLowerCase()
      let matchedTerms = 0
      const score = terms.reduce((total, term) => {
        if (title.includes(term)) {
          matchedTerms += 1
          return total + 4
        }
        if (category.includes(term)) {
          matchedTerms += 1
          return total + 2
        }
        if (content.includes(term)) {
          matchedTerms += 1
          return total + 1
        }
        return total
      }, 0)
      return {
        ...row,
        score,
        keywordCoverage: matchedTerms / terms.length,
        matchedTerms,
        queryTerms: terms.length,
      }
    })
    .filter((row) => row.score > 0)
    .sort((first, second) => (
      second.score - first.score
      || second.keywordCoverage - first.keywordCoverage
      || second.uses - first.uses
    ))

  const strongestScore = scoredRows[0]?.score ?? 0
  const strongMatchThreshold = Math.max(2, Math.ceil(strongestScore * 0.5))
  const strongMatches = scoredRows.filter((row) => row.score >= strongMatchThreshold)
  return (strongMatches.length > 0 ? strongMatches : scoredRows).slice(0, limit) as KeywordKnowledgeMatch[]
}
