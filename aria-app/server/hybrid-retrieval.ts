import type { KnowledgeDocument } from './repositories/knowledge-repository.js'
import type { KnowledgeRetriever, KnowledgeSnippet } from './agent-service.js'
import { SemanticKnowledgeRetriever, type SemanticKnowledgeMatch } from './semantic-retrieval.js'
import { FeedbackAdaptationRanker } from './feedback-adaptation.js'
import type { KeywordKnowledgeMatch } from './keyword-retrieval.js'

type KeywordRetriever = (query: string, limit?: number) => KeywordKnowledgeMatch[] | Promise<KeywordKnowledgeMatch[]>
type GraphRetriever = (query: string) => string[] | Promise<string[]>
type SemanticRetriever = {
  search(query: string, options?: { limit?: number; threshold?: number }): Promise<SemanticKnowledgeMatch[]>
  dispose(): Promise<void>
}

export type RetrievalConfig = {
  candidateLimit: number
  resultLimit: number
  semanticThreshold: number
  hybridThreshold: number
  semanticWeight: number
  keywordWeight: number
  graphBoost: number
  minimumKeywordCoverage: number
}

export function getRetrievalConfig(source: Record<string, string | undefined> = process.env): RetrievalConfig {
  const semanticWeight = readBoundedNumber(source.RETRIEVAL_SEMANTIC_WEIGHT, 0.7, 0, 1)
  const keywordWeight = readBoundedNumber(source.RETRIEVAL_KEYWORD_WEIGHT, 0.3, 0, 1)
  const weightTotal = semanticWeight + keywordWeight || 1

  return {
    candidateLimit: readInteger(source.RETRIEVAL_CANDIDATE_LIMIT, 8, 1, 50),
    resultLimit: readInteger(source.RETRIEVAL_RESULT_LIMIT, 3, 1, 10),
    semanticThreshold: readBoundedNumber(source.RETRIEVAL_SEMANTIC_THRESHOLD, 0.2, 0, 1),
    hybridThreshold: readBoundedNumber(source.RETRIEVAL_HYBRID_THRESHOLD, 0.28, 0, 1),
    semanticWeight: semanticWeight / weightTotal,
    keywordWeight: keywordWeight / weightTotal,
    graphBoost: readBoundedNumber(source.RETRIEVAL_GRAPH_BOOST, 0.08, 0, 0.25),
    minimumKeywordCoverage: readBoundedNumber(source.RETRIEVAL_MIN_KEYWORD_COVERAGE, 0.25, 0, 1),
  }
}

export class HybridKnowledgeRetriever {
  private readonly semanticRetriever: SemanticRetriever
  private readonly feedbackRanker: FeedbackAdaptationRanker
  private readonly keywordRetriever: KeywordRetriever
  private readonly graphRetriever: GraphRetriever
  private readonly configuredRetrieval?: RetrievalConfig

  constructor(
    keywordRetriever: KeywordRetriever,
    semanticRetriever: SemanticRetriever = new SemanticKnowledgeRetriever(),
    feedbackRanker: FeedbackAdaptationRanker = new FeedbackAdaptationRanker(),
    graphRetriever: GraphRetriever = async () => [],
    configuredRetrieval?: RetrievalConfig,
  ) {
    this.keywordRetriever = keywordRetriever
    this.semanticRetriever = semanticRetriever
    this.feedbackRanker = feedbackRanker
    this.graphRetriever = graphRetriever
    this.configuredRetrieval = configuredRetrieval
  }

  retrieve: KnowledgeRetriever = async (query) => {
    try {
      const config = this.configuredRetrieval ?? getRetrievalConfig()
      const [semanticMatches, keywordMatches, graphTitles] = await Promise.all([
        this.semanticRetriever.search(query, {
          limit: config.candidateLimit,
          threshold: config.semanticThreshold,
        }),
        this.keywordRetriever(query, config.candidateLimit),
        this.graphRetriever(query),
      ])
      const hybridMatches = mergeCandidates(semanticMatches, keywordMatches, graphTitles, config)
        .filter((item) => item.hybridScore >= config.hybridThreshold)
        .filter((item) => (
          item.semanticSimilarity > 0
          || item.keywordCoverage >= config.minimumKeywordCoverage
        ))
        .sort((first, second) => second.hybridScore - first.hybridScore)
        .slice(0, config.resultLimit)
        .map((item) => ({
          ...item,
          similarity: item.hybridScore,
        }))
      const adaptedMatches = await this.feedbackRanker.rank(hybridMatches) as Array<SemanticKnowledgeMatch & {
        semanticSimilarity: number
        feedbackAdjustment: number
        adjustedScore: number
        feedbackCount: number
        averageQuality: number
        graphEvidence?: string[]
      }>

      return adaptedMatches.map((item) => ({
        title: item.title,
        category: item.category,
        content: item.content,
        score: item.adjustedScore,
        semanticScore: item.semanticSimilarity,
        feedbackAdjustment: item.feedbackAdjustment,
        feedbackCount: item.feedbackCount,
        averageQuality: item.averageQuality,
        graphEvidence: item.graphEvidence,
        retrievalMethod: 'hybrid' as const,
      }))
    } catch (error) {
      console.warn('Semantic retrieval unavailable; using keyword fallback.', getErrorMessage(error))
      return (await this.keywordRetriever(query)).map(toKeywordSnippet)
    }
  }

  async dispose() {
    await this.semanticRetriever.dispose()
  }
}

type HybridCandidate = SemanticKnowledgeMatch & {
  semanticSimilarity: number
  keywordSimilarity: number
  keywordCoverage: number
  hybridScore: number
  graphEvidence?: string[]
}

function mergeCandidates(
  semanticMatches: SemanticKnowledgeMatch[],
  keywordMatches: KeywordKnowledgeMatch[],
  graphTitles: string[],
  config: RetrievalConfig,
): HybridCandidate[] {
  const semanticByTitle = new Map(semanticMatches.map((item) => [item.title, item]))
  const keywordMaximum = Math.max(...keywordMatches.map((item) => item.score ?? 0), 0)
  const titles = new Set([...semanticMatches.map((item) => item.title), ...keywordMatches.map((item) => item.title)])
  const graphTitleSet = new Set(graphTitles.map(normalizeTitle))

  return [...titles].map((title) => {
    const semantic = semanticByTitle.get(title)
    const keyword = keywordMatches.find((item) => item.title === title)
    const semanticSimilarity = semantic?.similarity ?? 0
    const keywordSimilarity = keywordMaximum > 0 ? (keyword?.score ?? 0) / keywordMaximum : 0
    const keywordCoverage = keyword?.keywordCoverage ?? 0
    const coverageAdjustedKeywordSimilarity = keywordSimilarity * (0.5 + (keywordCoverage * 0.5))
    const graphBoost = graphTitleSet.has(normalizeTitle(title)) ? config.graphBoost : 0
    const hybridScore = Math.min(1, (
      semanticSimilarity * config.semanticWeight
      + coverageAdjustedKeywordSimilarity * config.keywordWeight
      + graphBoost
    ))

    return {
      ...(semantic ?? keyword) as SemanticKnowledgeMatch,
      semanticSimilarity,
      keywordSimilarity,
      keywordCoverage,
      hybridScore,
      graphEvidence: graphTitleSet.has(normalizeTitle(title))
        ? ['Linked through the verified ontology graph']
        : undefined,
      similarity: hybridScore,
    }
  })
}

function toKeywordSnippet(item: KnowledgeDocument & { score?: number }): KnowledgeSnippet {
  return {
    title: item.title,
    category: item.category,
    content: item.content,
    score: item.score,
    retrievalMethod: 'keyword',
  }
}

function normalizeTitle(title: string) {
  return title.trim().toLowerCase()
}

function readInteger(value: string | undefined, fallback: number, minimum: number, maximum: number) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.min(maximum, Math.max(minimum, Math.floor(parsed))) : fallback
}

function readBoundedNumber(value: string | undefined, fallback: number, minimum: number, maximum: number) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.min(maximum, Math.max(minimum, parsed)) : fallback
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Unknown semantic retrieval error'
}
