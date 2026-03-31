import type { DetectionResult, ProviderRecord, RevisionResult, RevisionSuggestion, SegmentResult } from './types'

function formatPercent(value: number): string {
  return `${Math.round(value * 100)}%`
}

export function buildMarkdownReport(options: {
  detectionResult: DetectionResult
  selectedSegment: SegmentResult | null
  selectedStrategy: RevisionSuggestion | null
  revisionResult: RevisionResult | null
  provider: ProviderRecord | null
}): string {
  const { detectionResult, selectedSegment, selectedStrategy, revisionResult, provider } = options
  const warnings = detectionResult.warnings.length
    ? detectionResult.warnings.map((warning) => `- ${warning}`).join('\n')
    : '- 无额外提示'
  const reasons = selectedSegment
    ? selectedSegment.reasons.map((reason) => `- ${reason}`).join('\n')
    : '- 尚未选择片段'
  const diffSummary = revisionResult
    ? revisionResult.diffSummary.map((item) => `- ${item}`).join('\n')
    : '- 尚未生成候选稿'

  return [
    '# 原创性增强报告',
    '',
    `- 生成时间：${new Date().toLocaleString()}`,
    `- 整体风险分：${formatPercent(detectionResult.overallRisk)}`,
    `- 阈值档位：${detectionResult.thresholdProfile}`,
    `- 修订模型：${provider ? `${provider.label} / ${provider.modelName}` : '未选择'}`,
    '',
    '## 风险提示',
    warnings,
    '',
    '## 当前片段',
    selectedSegment ? selectedSegment.text : '未选择片段',
    '',
    '## 风险原因',
    reasons,
    '',
    '## 修订方向',
    selectedStrategy ? `- ${selectedStrategy.title}\n- ${selectedStrategy.rationale}` : '- 尚未选择策略',
    '',
    '## 候选稿',
    revisionResult ? `${revisionResult.cautionLabel}\n\n${revisionResult.revisedText}` : '尚未生成候选稿',
    '',
    '## 变化摘要',
    diffSummary,
    '',
  ].join('\n')
}

export function buildTextReport(options: {
  detectionResult: DetectionResult
  selectedSegment: SegmentResult | null
  selectedStrategy: RevisionSuggestion | null
  revisionResult: RevisionResult | null
  provider: ProviderRecord | null
}): string {
  return buildMarkdownReport(options).replace(/^# /gm, '').replace(/^## /gm, '')
}

export function downloadTextFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

