import assert from 'node:assert/strict'
import test from 'node:test'
import { getRetrievalConfig, HybridKnowledgeRetriever } from '../hybrid-retrieval.js'
import { searchKnowledge } from '../keyword-retrieval.js'
import { cosineSimilarity } from '../semantic-retrieval.js'

test('cosine similarity returns one for identical normalized vectors', () => {
  assert.equal(cosineSimilarity([1, 0, 0], [1, 0, 0]), 1)
})

test('cosine similarity returns zero for orthogonal vectors', () => {
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0)
})

test('cosine similarity rejects incompatible vectors', () => {
  assert.equal(cosineSimilarity([1, 0], [1]), 0)
  assert.equal(cosineSimilarity([], []), 0)
})

test('retrieval configuration clamps unsafe values and normalizes weights', () => {
  const config = getRetrievalConfig({
    RETRIEVAL_CANDIDATE_LIMIT: '-2',
    RETRIEVAL_RESULT_LIMIT: '99',
    RETRIEVAL_SEMANTIC_THRESHOLD: 'not-a-number',
    RETRIEVAL_HYBRID_THRESHOLD: '2',
    RETRIEVAL_SEMANTIC_WEIGHT: '2',
    RETRIEVAL_KEYWORD_WEIGHT: '1',
    RETRIEVAL_GRAPH_BOOST: '-1',
    RETRIEVAL_MIN_KEYWORD_COVERAGE: '0.4',
  })

  assert.equal(config.candidateLimit, 1)
  assert.equal(config.resultLimit, 10)
  assert.equal(config.semanticThreshold, 0.2)
  assert.equal(config.hybridThreshold, 1)
  assert.equal(config.semanticWeight + config.keywordWeight, 1)
  assert.equal(config.graphBoost, 0)
  assert.equal(config.minimumKeywordCoverage, 0.4)
})

test('keyword retrieval reports meaningful query coverage', async () => {
  const [match] = await searchKnowledge({
    listKnowledge: () => [{
      id: 1,
      title: 'Refund and return policy',
      category: 'Policy',
      content: 'Approved refunds are normally posted within 5-7 business days.',
      status: 'indexed',
      uses: 10,
      updatedAt: new Date().toISOString(),
    }],
  }, 'Can you tell me about the refund policy?')

  assert.equal(match.title, 'Refund and return policy')
  assert.equal(match.keywordCoverage, 1)
  assert.equal(match.matchedTerms, 2)
})

test('hybrid retrieval rejects weak keyword-only candidates', async () => {
  const semanticRetriever = {
    async search() { return [] },
    async dispose() {},
  }
  const retriever = new HybridKnowledgeRetriever(
    () => [{
      id: 1,
      title: 'Refund policy',
      category: 'Policy',
      content: 'Approved refunds are normally posted within 5-7 business days.',
      status: 'indexed',
      uses: 10,
      updatedAt: new Date().toISOString(),
      score: 4,
      keywordCoverage: 0.2,
    }],
    semanticRetriever,
    undefined,
    undefined,
    {
      candidateLimit: 8,
      resultLimit: 3,
      semanticThreshold: 0.2,
      hybridThreshold: 0.1,
      semanticWeight: 0,
      keywordWeight: 1,
      graphBoost: 0,
      minimumKeywordCoverage: 0.25,
    },
  )

  assert.deepEqual(await retriever.retrieve('refund status approval date'), [])
  await retriever.dispose()
})

test('hybrid retrieval adds verified graph evidence and boost to matching knowledge', async () => {
  const semanticRetriever = {
    async search() {
      return [{
        id: 1,
        title: 'Refund and return policy',
        category: 'Policy',
        content: 'Approved refunds are normally posted within 5-7 business days.',
        status: 'indexed',
        uses: 10,
        updatedAt: new Date().toISOString(),
        similarity: 0.5,
      }]
    },
    async dispose() {},
  }
  const retriever = new HybridKnowledgeRetriever(
    () => [{
      id: 1,
      title: 'Refund and return policy',
      category: 'Policy',
      content: 'Approved refunds are normally posted within 5-7 business days.',
      status: 'indexed',
      uses: 10,
      updatedAt: new Date().toISOString(),
      score: 1,
    }],
    semanticRetriever,
    undefined,
    async () => ['Refund and return policy'],
  )

  const [match] = await retriever.retrieve('When will my refund arrive?')
  assert.equal(match.title, 'Refund and return policy')
  assert.equal(match.retrievalMethod, 'hybrid')
  assert.deepEqual(match.graphEvidence, ['Linked through the verified ontology graph'])
  assert.ok((match.score ?? 0) > 0.5)
  await retriever.dispose()
})
