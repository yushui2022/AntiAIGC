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

const REQUEST_TIMEOUT_MS = 120_000

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController()
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

  try {
    const response = await fetch(path, {
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      ...init,
      signal: controller.signal,
    })

    if (!response.ok) {
      let message = `请求失败 (${response.status})`
      const text = await response.text()
      if (text) {
        try {
          const payload = JSON.parse(text) as { detail?: string }
          message = payload.detail || text
        } catch {
          message = text
        }
      }
      throw new Error(message)
    }

    return (await response.json()) as T
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('请求超时，请检查后端服务或模型接口是否仍在响应。')
    }
    if (error instanceof TypeError) {
      throw new Error('无法连接到后端服务，请确认后端已启动。')
    }
    throw error
  } finally {
    window.clearTimeout(timeoutId)
  }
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

