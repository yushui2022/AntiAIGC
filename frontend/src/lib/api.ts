import type {
  DetectionRequest,
  DetectionResult,
  ProviderInput,
  ProviderRecord,
  ProviderTestRequest,
  ProviderTestResult,
  RevisionRequest,
  RevisionResult,
  StrategyRequest,
  StrategyResponse,
} from './types'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  })

  if (!response.ok) {
    let message = `请求失败 (${response.status})`
    try {
      const payload = (await response.json()) as { detail?: string }
      if (payload.detail) {
        message = payload.detail
      }
    } catch {
      const text = await response.text()
      if (text) {
        message = text
      }
    }
    throw new Error(message)
  }

  return (await response.json()) as T
}

export function detectText(payload: DetectionRequest): Promise<DetectionResult> {
  return request<DetectionResult>('/api/detect', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function listProviders(): Promise<ProviderRecord[]> {
  return request<ProviderRecord[]>('/api/providers')
}

export function saveProvider(payload: ProviderInput): Promise<ProviderRecord> {
  return request<ProviderRecord>('/api/providers', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function testProvider(payload: ProviderTestRequest): Promise<ProviderTestResult> {
  return request<ProviderTestResult>('/api/providers/test', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function fetchStrategies(payload: StrategyRequest): Promise<StrategyResponse> {
  return request<StrategyResponse>('/api/revision/strategies', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function generateRevision(payload: RevisionRequest): Promise<RevisionResult> {
  return request<RevisionResult>('/api/revision/generate', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

