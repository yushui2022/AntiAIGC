export type ThresholdProfile = 'balanced' | 'conservative' | 'sensitive'
export type SegmentMode = 'auto' | 'paragraph'
export type ProviderMode = 'local' | 'remote'

export interface DetectionRequest {
  rawText: string
  language: string
  segmentMode: SegmentMode
  thresholdProfile: ThresholdProfile
}

export interface FeatureSummary {
  sentenceLengthVariance: number
  connectorDensity: number
  repetitionDensity: number
  genericPhraseDensity: number
  structureRegularity: number
  sentenceCount: number
  tokenCount: number
}

export interface SegmentResult {
  segmentId: string
  text: string
  riskScore: number
  reasons: string[]
  featureSummary: FeatureSummary
}

export interface DetectorBreakdown {
  statisticalRisk: number
  styleRisk: number
  finalRisk: number
}

export interface DetectionResult {
  overallRisk: number
  segmentResults: SegmentResult[]
  detectorBreakdown: DetectorBreakdown
  warnings: string[]
  threshold: number
  thresholdProfile: ThresholdProfile
}

export interface ProviderInput {
  id?: string
  label: string
  mode: ProviderMode
  baseUrl: string
  modelName: string
  apiKey?: string
  timeoutSeconds: number
  maxOutputTokens: number
  temperature: number
  capabilities: string[]
  enabled: boolean
}

export interface ProviderRecord {
  id: string
  label: string
  mode: ProviderMode
  baseUrl: string
  modelName: string
  apiKeyRef: string | null
  timeoutSeconds: number
  maxOutputTokens: number
  temperature: number
  capabilities: string[]
  enabled: boolean
}

export interface ProviderTestRequest {
  providerId?: string
  label?: string
  mode: ProviderMode
  baseUrl?: string
  modelName?: string
  apiKey?: string
  timeoutSeconds: number
  maxOutputTokens: number
  temperature: number
  capabilities: string[]
  enabled: boolean
}

export interface ProviderTestResult {
  success: boolean
  message: string
  models: string[]
  resolvedBaseUrl: string
}

export interface StrategyRequest {
  segmentId: string
  originalText: string
  riskScore: number
  reasons: string[]
  featureSummary: FeatureSummary
}

export interface RevisionSuggestion {
  strategyId: string
  title: string
  rationale: string
  optionalDraft: string | null
  caveats: string[]
  diffSummary: string[]
}

export interface StrategyResponse {
  segmentId: string
  suggestions: RevisionSuggestion[]
}

export interface RevisionRequest {
  segmentId: string
  originalText: string
  strategyId: string
  providerId: string
  modelName?: string
  userNotes?: string
}

export interface RevisionResult {
  segmentId: string
  strategyId: string
  providerId: string
  modelLabel: string
  originalText: string
  revisedText: string
  diffSummary: string[]
  cautionLabel: string
}

