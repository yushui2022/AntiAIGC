import { useEffect, useState } from 'react'

import './App.css'
import { ProviderPanel } from './components/ProviderPanel'
import { StepRail } from './components/StepRail'
import {
  ALIYUN_CODING_PLAN_PRESET_ID,
  ALIYUN_DASHSCOPE_PRESET_ID,
  inferRemotePresetByBaseUrl,
  isAliyunCodingPlanKey,
} from './lib/providerPresets'
import {
  detectText,
  fetchStrategies,
  generateRevision,
  listProviders,
  saveProvider,
  testProvider,
} from './lib/api'
import { buildMarkdownReport, buildTextReport, downloadTextFile } from './lib/report'
import type {
  DetectionResult,
  ProviderInput,
  ProviderRecord,
  ProviderTestResult,
  RevisionResult,
  RevisionSuggestion,
  SegmentResult,
  ThresholdProfile,
} from './lib/types'

const SAMPLE_TEXT =
  '首先，本文从论文查重系统的整体架构展开分析。其次，系统实现部分进一步说明了文本切分、特征提取与结果展示之间的关系。综上所述，该方案在一定程度上具有实践意义。'

const REMOTE_CONSENT_KEY = 'paper-originality-remote-consent'

function formatPercent(value: number): string {
  return `${Math.round(value * 100)}%`
}

function riskTone(score: number): string {
  if (score >= 0.72) {
    return 'high'
  }
  if (score >= 0.5) {
    return 'medium'
  }
  return 'low'
}

function getAliyunProviderMismatchMessage(payload: Pick<ProviderInput, 'mode' | 'baseUrl' | 'apiKey'>): string | null {
  if (payload.mode !== 'remote') {
    return null
  }

  const apiKey = payload.apiKey?.trim()
  if (!apiKey) {
    return null
  }

  const presetId = inferRemotePresetByBaseUrl(payload.baseUrl).id
  if (presetId === ALIYUN_DASHSCOPE_PRESET_ID && isAliyunCodingPlanKey(apiKey)) {
    return '你当前填写的是阿里云百炼 Coding Plan 专属 API Key（sk-sp-...）。请改选“阿里云百炼 Coding Plan”预设，并使用 https://coding.dashscope.aliyuncs.com/v1。'
  }

  if (presetId === ALIYUN_CODING_PLAN_PRESET_ID && !isAliyunCodingPlanKey(apiKey)) {
    return '当前预设是阿里云百炼 Coding Plan，它需要 sk-sp- 开头的套餐专属 API Key；如果你使用的是通用百炼 key，请改回“阿里云百炼 / 通义千问”预设。'
  }

  return null
}

function App() {
  const [rawText, setRawText] = useState(SAMPLE_TEXT)
  const [thresholdProfile, setThresholdProfile] = useState<ThresholdProfile>('balanced')
  const [language, setLanguage] = useState('zh-CN')
  const [detectionResult, setDetectionResult] = useState<DetectionResult | null>(null)
  const [selectedSegmentId, setSelectedSegmentId] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [strategiesBySegment, setStrategiesBySegment] = useState<Record<string, RevisionSuggestion[]>>({})
  const [selectedStrategyId, setSelectedStrategyId] = useState('')
  const [revisionResult, setRevisionResult] = useState<RevisionResult | null>(null)
  const [userNotes, setUserNotes] = useState('')
  const [providers, setProviders] = useState<ProviderRecord[]>([])
  const [selectedProviderId, setSelectedProviderId] = useState('')
  const [providerPanelOpen, setProviderPanelOpen] = useState(false)
  const [detecting, setDetecting] = useState(false)
  const [strategyLoading, setStrategyLoading] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [providerSaving, setProviderSaving] = useState(false)
  const [providerTesting, setProviderTesting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [statusMessage, setStatusMessage] = useState('文本默认仅在本地处理；调用远程 Provider 前会提示隐私确认。')

  const selectedSegment =
    detectionResult?.segmentResults.find((segment) => segment.segmentId === selectedSegmentId) ??
    detectionResult?.segmentResults[0] ??
    null
  const selectedStrategy =
    (selectedSegment ? (strategiesBySegment[selectedSegment.segmentId] ?? []) : []).find(
      (strategy) => strategy.strategyId === selectedStrategyId,
    ) ?? null
  const selectedProvider =
    providers.find((provider) => provider.id === selectedProviderId) ?? null
  const needsConfirmation =
    detectionResult !== null &&
    (detectionResult.overallRisk >= detectionResult.threshold ||
      detectionResult.segmentResults.some((segment) => segment.riskScore >= detectionResult.threshold))
  const currentStep = revisionResult ? 4 : confirmed ? 3 : detectionResult ? 2 : 1

  useEffect(() => {
    void (async () => {
      try {
        const response = await listProviders()
        setProviders(response)
        if (response.length > 0) {
          setSelectedProviderId(response[0].id)
        }
      } catch (error) {
        setErrorMessage((error as Error).message)
      }
    })()
  }, [])

  useEffect(() => {
    if (!confirmed || !selectedSegment) {
      return
    }
    if (strategiesBySegment[selectedSegment.segmentId]) {
      if (!selectedStrategyId) {
        setSelectedStrategyId(strategiesBySegment[selectedSegment.segmentId][0]?.strategyId ?? '')
      }
      return
    }
    void ensureStrategies(selectedSegment)
  }, [confirmed, selectedSegment, selectedStrategyId, strategiesBySegment])

  async function loadProviders() {
    try {
      const response = await listProviders()
      setProviders(response)
      if (!selectedProviderId && response.length > 0) {
        setSelectedProviderId(response[0].id)
      }
    } catch (error) {
      setErrorMessage((error as Error).message)
    }
  }

  function getConsentMap(): Record<string, true> {
    const raw = window.localStorage.getItem(REMOTE_CONSENT_KEY)
    if (!raw) {
      return {}
    }
    try {
      return JSON.parse(raw) as Record<string, true>
    } catch {
      return {}
    }
  }

  function ensureRemoteConsent(providerKey: string, providerLabel: string): boolean {
    const consentMap = getConsentMap()
    if (consentMap[providerKey]) {
      return true
    }
    const approved = window.confirm(
      `你即将调用远程 Provider「${providerLabel}」。相关片段或测试请求将发送到外部接口，请确认隐私边界后继续。`,
    )
    if (!approved) {
      return false
    }
    window.localStorage.setItem(
      REMOTE_CONSENT_KEY,
      JSON.stringify({ ...consentMap, [providerKey]: true }),
    )
    return true
  }

  function pickFocusSegment(result: DetectionResult): string {
    return [...result.segmentResults].sort((left, right) => right.riskScore - left.riskScore)[0]?.segmentId ?? ''
  }

  async function handleDetect() {
    setDetecting(true)
    setErrorMessage(null)
    setStatusMessage('正在分析片段风险与分段特征...')
    setConfirmed(false)
    setStrategiesBySegment({})
    setSelectedStrategyId('')
    setRevisionResult(null)
    try {
      const result = await detectText({
        rawText,
        language,
        segmentMode: 'auto',
        thresholdProfile,
      })
      setDetectionResult(result)
      setSelectedSegmentId(pickFocusSegment(result))
      setStatusMessage('风险检测完成，可以查看原因说明并决定是否继续。')
    } catch (error) {
      setErrorMessage((error as Error).message)
    } finally {
      setDetecting(false)
    }
  }

  async function ensureStrategies(segment: SegmentResult) {
    setStrategyLoading(true)
    setErrorMessage(null)
    try {
      const response = await fetchStrategies({
        segmentId: segment.segmentId,
        originalText: segment.text,
        riskScore: segment.riskScore,
        reasons: segment.reasons,
        featureSummary: segment.featureSummary,
      })
      setStrategiesBySegment((current) => ({
        ...current,
        [segment.segmentId]: response.suggestions,
      }))
      setSelectedStrategyId((current) => current || response.suggestions[0]?.strategyId || '')
      setStatusMessage('已生成可选修订方向，请选择策略和模型。')
    } catch (error) {
      setErrorMessage((error as Error).message)
    } finally {
      setStrategyLoading(false)
    }
  }

  async function handleContinue() {
    if (!selectedSegment) {
      return
    }
    setConfirmed(true)
    await ensureStrategies(selectedSegment)
  }

  async function handleProviderSave(payload: ProviderInput) {
    setProviderSaving(true)
    setErrorMessage(null)
    try {
      const mismatchMessage = getAliyunProviderMismatchMessage(payload)
      if (mismatchMessage) {
        setProviderPanelOpen(true)
        setErrorMessage(mismatchMessage)
        throw new Error(mismatchMessage)
      }

      const response = await saveProvider(payload)
      await loadProviders()
      setSelectedProviderId(response.id)
      setStatusMessage(`Provider「${response.label}」已保存。`)
    } catch (error) {
      setErrorMessage((error as Error).message)
      throw error
    } finally {
      setProviderSaving(false)
    }
  }

  async function handleProviderTest(payload: ProviderInput): Promise<ProviderTestResult> {
    setProviderTesting(true)
    setErrorMessage(null)
    try {
      const mismatchMessage = getAliyunProviderMismatchMessage(payload)
      if (mismatchMessage) {
        setProviderPanelOpen(true)
        setErrorMessage(mismatchMessage)
        return {
          success: false,
          message: mismatchMessage,
          models: [],
          resolvedBaseUrl: payload.baseUrl,
        }
      }

      if (payload.mode === 'remote') {
        const inlineApiKey = payload.apiKey?.trim()
        const savedProvider = payload.id
          ? providers.find((provider) => provider.id === payload.id) ?? null
          : null

        if (!inlineApiKey && !savedProvider?.apiKeyRef) {
          const message = '当前远程 Provider 还没有保存 API Key，请先填写并保存配置。'
          setProviderPanelOpen(true)
          setErrorMessage(message)
          return {
            success: false,
            message,
            models: [],
            resolvedBaseUrl: payload.baseUrl,
          }
        }

        const consentKey = payload.id ?? payload.baseUrl
        if (!ensureRemoteConsent(consentKey, payload.label || '远程 Provider')) {
          return {
            success: false,
            message: '已取消远程调用。',
            models: [],
            resolvedBaseUrl: payload.baseUrl,
          }
        }
      }

      const inlineApiKey = payload.apiKey?.trim()
      const result = await testProvider({
        providerId: inlineApiKey ? undefined : payload.id,
        label: payload.label,
        mode: payload.mode,
        baseUrl: payload.baseUrl,
        modelName: payload.modelName,
        apiKey: inlineApiKey || undefined,
        timeoutSeconds: payload.timeoutSeconds,
        maxOutputTokens: payload.maxOutputTokens,
        temperature: payload.temperature,
        capabilities: payload.capabilities,
        enabled: payload.enabled,
      })
      setStatusMessage(result.message)
      return result
    } catch (error) {
      setErrorMessage((error as Error).message)
      throw error
    } finally {
      setProviderTesting(false)
    }
  }

  async function handleGenerate() {
    if (!selectedSegment || !selectedStrategy) {
      setErrorMessage('请先选择片段和修订方向。')
      return
    }
    if (!selectedProvider) {
      setProviderPanelOpen(true)
      setErrorMessage('请先配置并选择一个 Provider。')
      return
    }
    if (selectedProvider.mode === 'remote') {
      if (!selectedProvider.apiKeyRef) {
        setProviderPanelOpen(true)
        setErrorMessage('当前远程 Provider 还没有保存 API Key，请先在配置面板中填写并保存。')
        return
      }
      if (!ensureRemoteConsent(selectedProvider.id, selectedProvider.label)) {
        setStatusMessage('远程调用已取消。')
        return
      }
    }

    setGenerating(true)
    setErrorMessage(null)
    setStatusMessage('正在生成候选稿，请稍候...')
    try {
      const result = await generateRevision({
        segmentId: selectedSegment.segmentId,
        originalText: selectedSegment.text,
        strategyId: selectedStrategy.strategyId,
        providerId: selectedProvider.id,
        modelName: selectedProvider.modelName,
        userNotes,
      })
      setRevisionResult(result)
      setStatusMessage(`候选稿已生成，请结合原文进行人工核对。`)
    } catch (error) {
      setErrorMessage((error as Error).message)
    } finally {
      setGenerating(false)
    }
  }

  function exportReport(format: 'md' | 'txt') {
    if (!detectionResult) {
      return
    }
    const builder = format === 'md' ? buildMarkdownReport : buildTextReport
    const content = builder({
      detectionResult,
      selectedSegment,
      selectedStrategy,
      revisionResult,
      provider: selectedProvider,
    })
    downloadTextFile(
      content,
      `originality-report.${format}`,
      format === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8',
    )
  }

  return (
    <div className="app-shell">
      <ProviderPanel
        open={providerPanelOpen}
        providers={providers}
        selectedProviderId={selectedProviderId}
        saving={providerSaving}
        testing={providerTesting}
        onClose={() => setProviderPanelOpen(false)}
        onSelect={setSelectedProviderId}
        onSave={handleProviderSave}
        onTest={handleProviderTest}
      />

      <header className="hero-shell">
        <div className="hero-shell__copy">
          <p className="eyebrow">Local-first Academic Workflow</p>
          <h1>论文原创性增强与 AIGC 风险提示</h1>
          <p className="hero-shell__lead">
            先检测，再确认，再给出修订方向与候选稿。整个产品保持“人工修订辅助”定位，不承诺任何商用检测结果。
          </p>
        </div>
        <div className="hero-shell__actions">
          <button type="button" className="secondary-button" onClick={() => setProviderPanelOpen(true)}>
            配置模型接口
          </button>
          <button type="button" className="ghost-button" onClick={() => setRawText(SAMPLE_TEXT)}>
            填入示例片段
          </button>
        </div>
      </header>

      <StepRail currentStep={currentStep} />

      <section className="workspace-grid">
        <article className="panel panel--input">
          <div className="panel__heading">
            <div>
              <p className="eyebrow">Step 1</p>
              <h2>输入待分析文本</h2>
            </div>
            <span className="status-pill">{statusMessage}</span>
          </div>

          <div className="controls-row">
            <label>
              <span>语言</span>
              <select value={language} onChange={(event) => setLanguage(event.target.value)}>
                <option value="zh-CN">中文学术写作</option>
                <option value="en-US">英文（基础支持）</option>
              </select>
            </label>
            <label>
              <span>阈值档位</span>
              <select
                value={thresholdProfile}
                onChange={(event) => setThresholdProfile(event.target.value as ThresholdProfile)}
              >
                <option value="balanced">balanced</option>
                <option value="conservative">conservative</option>
                <option value="sensitive">sensitive</option>
              </select>
            </label>
            <label>
              <span>当前 Provider</span>
              <select
                value={selectedProviderId}
                onChange={(event) => setSelectedProviderId(event.target.value)}
              >
                <option value="">尚未选择</option>
                {providers.map((provider) => (
                  <option key={provider.id} value={provider.id}>
                    {provider.label} / {provider.modelName}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <textarea
            className="editor"
            value={rawText}
            onChange={(event) => setRawText(event.target.value)}
            placeholder="粘贴一段论文正文，系统会按段或按句自动切分。"
          />

          <div className="panel__footer">
            <div className="helper-copy">
              <p>检测仅做风险提示，不会直接判断“通过 / 不通过”。</p>
              <p>远程 Provider 首次调用前会要求确认隐私边界。</p>
            </div>
            <button type="button" className="primary-button" onClick={handleDetect} disabled={detecting}>
              {detecting ? '正在检测...' : '开始风险检测'}
            </button>
          </div>
        </article>

        <article className="panel panel--summary">
          <div className="panel__heading">
            <div>
              <p className="eyebrow">Step 2</p>
              <h2>风险总览</h2>
            </div>
            {detectionResult ? (
              <span className={`risk-badge risk-badge--${riskTone(detectionResult.overallRisk)}`}>
                整体风险 {formatPercent(detectionResult.overallRisk)}
              </span>
            ) : null}
          </div>

          {detectionResult ? (
            <>
              <div className="metric-grid">
                <div className="metric-card">
                  <span>统计特征</span>
                  <strong>{formatPercent(detectionResult.detectorBreakdown.statisticalRisk)}</strong>
                </div>
                <div className="metric-card">
                  <span>风格分类</span>
                  <strong>{formatPercent(detectionResult.detectorBreakdown.styleRisk)}</strong>
                </div>
                <div className="metric-card">
                  <span>当前阈值</span>
                  <strong>{formatPercent(detectionResult.threshold)}</strong>
                </div>
              </div>

              {detectionResult.warnings.length > 0 ? (
                <div className="warning-box">
                  {detectionResult.warnings.map((warning) => (
                    <p key={warning}>{warning}</p>
                  ))}
                </div>
              ) : null}

              <div className="segment-list">
                {detectionResult.segmentResults.map((segment) => (
                  <button
                    key={segment.segmentId}
                    type="button"
                    className={`segment-card ${
                      selectedSegment?.segmentId === segment.segmentId ? 'segment-card--active' : ''
                    }`}
                    onClick={() => {
                      setSelectedSegmentId(segment.segmentId)
                      setSelectedStrategyId(
                        strategiesBySegment[segment.segmentId]?.[0]?.strategyId ?? '',
                      )
                      setRevisionResult(null)
                    }}
                  >
                    <div className="segment-card__topline">
                      <strong>{segment.segmentId}</strong>
                      <span className={`risk-badge risk-badge--${riskTone(segment.riskScore)}`}>
                        {formatPercent(segment.riskScore)}
                      </span>
                    </div>
                    <p>{segment.text}</p>
                    <ul className="plain-list">
                      {segment.reasons.slice(0, 2).map((reason) => (
                        <li key={reason}>{reason}</li>
                      ))}
                    </ul>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="empty-state">
              <p>完成一次检测后，这里会展示整体风险、分段结果和触发原因。</p>
            </div>
          )}
        </article>
      </section>

      <section className="workspace-grid workspace-grid--secondary">
        <article className="panel">
          <div className="panel__heading">
            <div>
              <p className="eyebrow">Step 3</p>
              <h2>确认是否继续</h2>
            </div>
          </div>

          {selectedSegment ? (
            <div className="confirm-box">
              <p>
                {needsConfirmation
                  ? '当前文本存在较高原创性风险提示。继续后，系统会先给出修订方向，再由你决定是否生成候选稿。'
                  : '当前风险未明显超过阈值。如果你仍想增强原创性表达，也可以继续查看修订方向。'}
              </p>
              <div className="confirm-box__actions">
                <button type="button" className="secondary-button" onClick={() => setConfirmed(false)}>
                  稍后再说
                </button>
                <button
                  type="button"
                  className="primary-button"
                  onClick={handleContinue}
                  disabled={strategyLoading}
                >
                  {strategyLoading ? '正在生成方向...' : '继续查看修订建议'}
                </button>
              </div>
            </div>
          ) : (
            <div className="empty-state">
              <p>先完成检测并选择一个片段，这里才会显示继续步骤。</p>
            </div>
          )}
        </article>

        <article className="panel">
          <div className="panel__heading">
            <div>
              <p className="eyebrow">Step 4</p>
              <h2>修订方向与候选稿</h2>
            </div>
            {selectedProvider ? (
              <span className="status-pill">
                {selectedProvider.label} / {selectedProvider.modelName}
              </span>
            ) : null}
          </div>

          {confirmed && selectedSegment ? (
            <>
              <div className="strategy-grid">
                {(strategiesBySegment[selectedSegment.segmentId] ?? []).map((strategy) => (
                  <button
                    key={strategy.strategyId}
                    type="button"
                    className={`strategy-card ${
                      selectedStrategyId === strategy.strategyId ? 'strategy-card--active' : ''
                    }`}
                    onClick={() => {
                      setSelectedStrategyId(strategy.strategyId)
                      setRevisionResult(null)
                    }}
                  >
                    <h3>{strategy.title}</h3>
                    <p>{strategy.rationale}</p>
                    <ul className="plain-list plain-list--compact">
                      {strategy.diffSummary.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </button>
                ))}
              </div>

              <label className="notes-field">
                <span>补充要求（可选）</span>
                <textarea
                  value={userNotes}
                  onChange={(event) => setUserNotes(event.target.value)}
                  placeholder="例如：保持“系统设计”这一表述，不要添加新数据。"
                />
              </label>

              <div className="panel__footer">
                <div className="helper-copy">
                  <p>候选稿会明确标记“需人工核对”。</p>
                  <p>如果选择远程 Provider，正文会发往该接口处理。</p>
                </div>
                <div className="button-cluster">
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setProviderPanelOpen(true)}
                  >
                    管理 Provider
                  </button>
                  <button type="button" className="primary-button" onClick={handleGenerate} disabled={generating}>
                    {generating ? '正在生成...' : '生成候选稿'}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="empty-state">
              <p>确认继续后，这里会根据风险原因生成 1 到 3 个修订方向。</p>
            </div>
          )}
        </article>
      </section>

      <section className="panel panel--comparison">
        <div className="panel__heading">
          <div>
            <p className="eyebrow">对比查看</p>
            <h2>原文与候选稿</h2>
          </div>
          <div className="button-cluster">
            <button
              type="button"
              className="secondary-button"
              onClick={() => exportReport('md')}
              disabled={!detectionResult}
            >
              导出 Markdown
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() => exportReport('txt')}
              disabled={!detectionResult}
            >
              导出 TXT
            </button>
          </div>
        </div>

        {revisionResult && selectedSegment ? (
          <div className="comparison-grid">
            <div className="comparison-card">
              <p className="comparison-card__label">原文片段</p>
              <p>{selectedSegment.text}</p>
            </div>
            <div className="comparison-card comparison-card--accent">
              <p className="comparison-card__label">{revisionResult.cautionLabel}</p>
              <p>{revisionResult.revisedText}</p>
              <ul className="plain-list">
                {revisionResult.diffSummary.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <div className="empty-state">
            <p>生成候选稿后，这里会展示并排对比与变化摘要。</p>
          </div>
        )}
      </section>

      {errorMessage ? <div className="toast toast--error">{errorMessage}</div> : null}
    </div>
  )
}

export default App
