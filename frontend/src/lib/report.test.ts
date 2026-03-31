import { buildMarkdownReport } from './report'
import type { DetectionResult, ProviderRecord, RevisionResult, RevisionSuggestion, SegmentResult } from './types'

function buildSegment(): SegmentResult {
  return {
    segmentId: 'seg-1',
    text: '首先，本文从系统设计展开分析。',
    riskScore: 0.64,
    reasons: ['连接词密度偏高，段落过渡方式较为集中。'],
    featureSummary: {
      sentenceLengthVariance: 0.1,
      connectorDensity: 0.42,
      repetitionDensity: 0.12,
      genericPhraseDensity: 0.18,
      structureRegularity: 0.82,
      sentenceCount: 2,
      tokenCount: 36,
    },
  }
}

function buildDetection(): DetectionResult {
  return {
    overallRisk: 0.66,
    segmentResults: [buildSegment()],
    detectorBreakdown: {
      statisticalRisk: 0.61,
      styleRisk: 0.69,
      finalRisk: 0.66,
    },
    warnings: ['文本较短，风险分更适合当作提示信号，而不是结论。'],
    threshold: 0.58,
    thresholdProfile: 'balanced',
  }
}

function buildStrategy(): RevisionSuggestion {
  return {
    strategyId: 'sentence_rhythm',
    title: '调整句式节奏与连接方式',
    rationale: '减少对统一连接词的依赖。',
    optionalDraft: null,
    caveats: ['逻辑顺序仍需清晰。'],
    diffSummary: ['重新组合长短句。'],
  }
}

function buildRevision(): RevisionResult {
  return {
    segmentId: 'seg-1',
    strategyId: 'sentence_rhythm',
    providerId: 'provider-1',
    modelLabel: '本地模型',
    originalText: '首先，本文从系统设计展开分析。',
    revisedText: '本文围绕系统设计展开说明，并补充了模块之间的约束关系。',
    diffSummary: ['增加了过程信息。'],
    cautionLabel: '需人工核对',
  }
}

function buildProvider(): ProviderRecord {
  return {
    id: 'provider-1',
    label: '本地模型',
    mode: 'local',
    baseUrl: 'http://127.0.0.1:11434/v1',
    modelName: 'qwen2.5:7b',
    apiKeyRef: null,
    timeoutSeconds: 30,
    maxOutputTokens: 700,
    temperature: 0.45,
    capabilities: ['chat', 'models'],
    enabled: true,
  }
}

describe('buildMarkdownReport', () => {
  it('includes risk, strategy and revision blocks', () => {
    const report = buildMarkdownReport({
      detectionResult: buildDetection(),
      selectedSegment: buildSegment(),
      selectedStrategy: buildStrategy(),
      revisionResult: buildRevision(),
      provider: buildProvider(),
    })

    expect(report).toContain('# 原创性增强报告')
    expect(report).toContain('整体风险分：66%')
    expect(report).toContain('调整句式节奏与连接方式')
    expect(report).toContain('需人工核对')
  })
})
