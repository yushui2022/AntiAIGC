import { useEffect, useState } from 'react'

import {
  ALIYUN_CODING_PLAN_PRESET_ID,
  ALIYUN_DASHSCOPE_PRESET_ID,
  CUSTOM_REMOTE_PRESET_ID,
  DEFAULT_REMOTE_PRESET_ID,
  getRemotePresetById,
  inferRemotePresetByBaseUrl,
  isPresetModel,
  isAliyunCodingPlanKey,
  REMOTE_PROVIDER_PRESETS,
} from '../lib/providerPresets'
import type { ProviderInput, ProviderMode, ProviderRecord, ProviderTestResult } from '../lib/types'

type RemoteModelMode = 'preset' | 'custom'

const DEFAULT_FORM: ProviderInput = {
  label: '',
  mode: 'local',
  baseUrl: 'http://127.0.0.1:11434/v1',
  modelName: '',
  apiKey: '',
  timeoutSeconds: 30,
  maxOutputTokens: 700,
  temperature: 0.45,
  capabilities: ['chat', 'models'],
  enabled: true,
}

interface ProviderPanelProps {
  open: boolean
  providers: ProviderRecord[]
  selectedProviderId: string
  saving: boolean
  testing: boolean
  onClose: () => void
  onSelect: (providerId: string) => void
  onSave: (payload: ProviderInput) => Promise<void>
  onTest: (payload: ProviderInput) => Promise<ProviderTestResult>
}

function buildRemotePayload(
  form: ProviderInput,
  remotePresetId: string,
  remoteModelMode: RemoteModelMode,
): ProviderInput {
  const preset = getRemotePresetById(remotePresetId)
  const modelName =
    form.modelName.trim() ||
    (remoteModelMode === 'preset' ? preset.models[0]?.value ?? '' : '')

  if (preset.id === CUSTOM_REMOTE_PRESET_ID) {
    return {
      ...form,
      label: form.label.trim() || '自定义兼容接口',
      baseUrl: form.baseUrl.trim(),
      modelName,
      apiKey: form.apiKey?.trim() || undefined,
    }
  }

  return {
    ...form,
    label: preset.label,
    baseUrl: preset.baseUrl,
    modelName,
    apiKey: form.apiKey?.trim() || undefined,
  }
}

function buildLocalPayload(form: ProviderInput): ProviderInput {
  return {
    ...form,
    label: form.label.trim() || `本地模型 / ${form.modelName.trim() || '未命名'}`,
    baseUrl: form.baseUrl.trim(),
    modelName: form.modelName.trim(),
    apiKey: form.apiKey?.trim() || undefined,
  }
}

export function ProviderPanel({
  open,
  providers,
  selectedProviderId,
  saving,
  testing,
  onClose,
  onSelect,
  onSave,
  onTest,
}: ProviderPanelProps) {
  const [form, setForm] = useState<ProviderInput>(DEFAULT_FORM)
  const [remotePresetId, setRemotePresetId] = useState(DEFAULT_REMOTE_PRESET_ID)
  const [remoteModelMode, setRemoteModelMode] = useState<RemoteModelMode>('preset')
  const [testResult, setTestResult] = useState<ProviderTestResult | null>(null)

  const selectedProvider =
    providers.find((provider) => provider.id === selectedProviderId) ?? null
  const selectedRemotePreset = getRemotePresetById(remotePresetId)
  const useCustomRemoteFields = remotePresetId === CUSTOM_REMOTE_PRESET_ID
  const inlineApiKey = form.apiKey?.trim() ?? ''
  const showAliyunCodingPlanHint =
    form.mode === 'remote' &&
    remotePresetId === ALIYUN_DASHSCOPE_PRESET_ID &&
    isAliyunCodingPlanKey(inlineApiKey)
  const showAliyunGenericHint =
    form.mode === 'remote' &&
    remotePresetId === ALIYUN_CODING_PLAN_PRESET_ID &&
    inlineApiKey.length > 0 &&
    !isAliyunCodingPlanKey(inlineApiKey)

  useEffect(() => {
    if (!selectedProvider) {
      setForm(DEFAULT_FORM)
      setRemotePresetId(DEFAULT_REMOTE_PRESET_ID)
      setRemoteModelMode('preset')
      return
    }

    if (selectedProvider.mode === 'remote') {
      const inferredPreset = inferRemotePresetByBaseUrl(selectedProvider.baseUrl)
      setRemotePresetId(inferredPreset.id)
      setRemoteModelMode(
        inferredPreset.id !== CUSTOM_REMOTE_PRESET_ID &&
          !isPresetModel(inferredPreset, selectedProvider.modelName)
          ? 'custom'
          : 'preset',
      )
    } else {
      setRemotePresetId(DEFAULT_REMOTE_PRESET_ID)
      setRemoteModelMode('preset')
    }

    setForm({
      id: selectedProvider.id,
      label: selectedProvider.label,
      mode: selectedProvider.mode,
      baseUrl: selectedProvider.baseUrl,
      modelName: selectedProvider.modelName,
      apiKey: '',
      timeoutSeconds: selectedProvider.timeoutSeconds,
      maxOutputTokens: selectedProvider.maxOutputTokens,
      temperature: selectedProvider.temperature,
      capabilities: selectedProvider.capabilities,
      enabled: selectedProvider.enabled,
    })
  }, [selectedProvider])

  useEffect(() => {
    if (!open) {
      setTestResult(null)
    }
  }, [open])

  function updateField<Key extends keyof ProviderInput>(key: Key, value: ProviderInput[Key]) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  function handleModeChange(nextMode: ProviderMode) {
    setTestResult(null)
    if (nextMode === 'local') {
      setForm((current) => ({
        ...current,
        mode: 'local',
        baseUrl: current.baseUrl || DEFAULT_FORM.baseUrl,
      }))
      return
    }

    const preset = getRemotePresetById(DEFAULT_REMOTE_PRESET_ID)
    setRemotePresetId(preset.id)
    setRemoteModelMode('preset')
    setForm((current) => ({
      ...current,
      mode: 'remote',
      label: preset.label,
      baseUrl: preset.baseUrl,
      modelName: preset.models[0]?.value ?? '',
    }))
  }

  function handleRemotePresetChange(nextPresetId: string) {
    const preset = getRemotePresetById(nextPresetId)
    setTestResult(null)
    setRemotePresetId(nextPresetId)
    setRemoteModelMode('preset')
    setForm((current) => ({
      ...current,
      mode: 'remote',
      label: preset.id === CUSTOM_REMOTE_PRESET_ID ? current.label : preset.label,
      baseUrl: preset.id === CUSTOM_REMOTE_PRESET_ID ? current.baseUrl : preset.baseUrl,
      modelName:
        preset.id === CUSTOM_REMOTE_PRESET_ID ? current.modelName : preset.models[0]?.value ?? '',
    }))
  }

  function handleRemoteModelChoice(nextValue: string) {
    if (nextValue === '__custom__') {
      setRemoteModelMode('custom')
      if (selectedRemotePreset.models[0]?.value === form.modelName) {
        updateField('modelName', '')
      }
      return
    }
    setRemoteModelMode('preset')
    updateField('modelName', nextValue)
  }

  function buildPayload(): ProviderInput {
    return form.mode === 'remote'
      ? buildRemotePayload(form, remotePresetId, remoteModelMode)
      : buildLocalPayload(form)
  }

  async function handleSave() {
    setTestResult(null)
    await onSave(buildPayload())
  }

  async function handleTest() {
    const result = await onTest(buildPayload())
    setTestResult(result)
  }

  function handleCreateNew() {
    onSelect('')
    setForm(DEFAULT_FORM)
    setRemotePresetId(DEFAULT_REMOTE_PRESET_ID)
    setRemoteModelMode('preset')
    setTestResult(null)
  }

  const remoteModelValue =
    remoteModelMode === 'custom'
      ? '__custom__'
      : form.modelName || selectedRemotePreset.models[0]?.value || ''

  return (
    <aside className={`provider-panel ${open ? 'provider-panel--open' : ''}`} aria-hidden={!open}>
      <div className="provider-panel__backdrop" onClick={onClose} aria-hidden="true" />
      <section className="provider-panel__sheet">
        <header className="provider-panel__header">
          <div>
            <p className="eyebrow">模型配置</p>
            <h2>本地与远程 Provider</h2>
          </div>
          <button type="button" className="ghost-button" onClick={onClose}>
            关闭
          </button>
        </header>

        <div className="provider-panel__content">
          <div className="provider-list">
            <div className="provider-list__topline">
              <h3>已保存配置</h3>
              <button type="button" className="secondary-button" onClick={handleCreateNew}>
                新建配置
              </button>
            </div>

            {providers.length === 0 ? (
              <p className="muted">还没有 Provider，先添加一个本地模型或远程接口。</p>
            ) : (
              <ul className="provider-list__items">
                {providers.map((provider) => (
                  <li key={provider.id}>
                    <button
                      type="button"
                      className={`provider-card ${
                        provider.id === selectedProviderId ? 'provider-card--active' : ''
                      }`}
                      onClick={() => onSelect(provider.id)}
                    >
                      <div>
                        <strong>{provider.label}</strong>
                        <p>{provider.mode === 'local' ? '本地 OpenAI 兼容' : '远程厂商预设 / OpenAI 兼容'}</p>
                      </div>
                      <span>{provider.modelName}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="provider-form">
            <div className="provider-form__grid">
              <label>
                <span>运行模式</span>
                <select
                  value={form.mode}
                  onChange={(event) => handleModeChange(event.target.value as ProviderMode)}
                >
                  <option value="local">本地</option>
                  <option value="remote">远程</option>
                </select>
              </label>

              {form.mode === 'local' ? (
                <>
                  <label>
                    <span>显示名称</span>
                    <input
                      value={form.label}
                      onChange={(event) => updateField('label', event.target.value)}
                      placeholder="例如：本地 Ollama"
                    />
                  </label>

                  <label className="provider-form__full">
                    <span>接口地址</span>
                    <input
                      value={form.baseUrl}
                      onChange={(event) => updateField('baseUrl', event.target.value)}
                      placeholder="http://127.0.0.1:11434/v1"
                    />
                  </label>

                  <label>
                    <span>模型名称</span>
                    <input
                      value={form.modelName}
                      onChange={(event) => updateField('modelName', event.target.value)}
                      placeholder="qwen2.5:7b"
                    />
                  </label>

                  <label>
                    <span>API Key</span>
                    <input
                      value={form.apiKey ?? ''}
                      onChange={(event) => updateField('apiKey', event.target.value)}
                      placeholder={selectedProvider?.apiKeyRef ?? '本地模型通常可留空'}
                    />
                  </label>
                </>
              ) : (
                <>
                  <label>
                    <span>服务商</span>
                    <select
                      value={remotePresetId}
                      onChange={(event) => handleRemotePresetChange(event.target.value)}
                    >
                      {REMOTE_PROVIDER_PRESETS.map((preset) => (
                        <option key={preset.id} value={preset.id}>
                          {preset.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  {useCustomRemoteFields ? (
                    <label>
                      <span>配置名称</span>
                      <input
                        value={form.label}
                        onChange={(event) => updateField('label', event.target.value)}
                        placeholder="例如：学校代理接口"
                      />
                    </label>
                  ) : (
                    <label>
                      <span>厂商接口地址</span>
                      <input value={selectedRemotePreset.baseUrl} readOnly />
                    </label>
                  )}

                  {useCustomRemoteFields ? (
                    <label className="provider-form__full">
                      <span>接口地址</span>
                      <input
                        value={form.baseUrl}
                        onChange={(event) => updateField('baseUrl', event.target.value)}
                        placeholder="https://your-compatible-endpoint/v1"
                      />
                    </label>
                  ) : null}

                  <label>
                    <span>模型</span>
                    {useCustomRemoteFields ? (
                      <input
                        value={form.modelName}
                        onChange={(event) => updateField('modelName', event.target.value)}
                        placeholder="输入服务商要求的模型名"
                      />
                    ) : (
                      <select
                        value={remoteModelValue}
                        onChange={(event) => handleRemoteModelChoice(event.target.value)}
                      >
                        {selectedRemotePreset.models.map((model) => (
                          <option key={model.value} value={model.value}>
                            {model.label}
                          </option>
                        ))}
                        {selectedRemotePreset.allowCustomModel ? (
                          <option value="__custom__">手动输入模型名</option>
                        ) : null}
                      </select>
                    )}
                  </label>

                  {!useCustomRemoteFields && remoteModelMode === 'custom' ? (
                    <label>
                      <span>手动模型名</span>
                      <input
                        value={form.modelName}
                        onChange={(event) => updateField('modelName', event.target.value)}
                        placeholder="输入服务商要求的模型名"
                      />
                    </label>
                  ) : null}

                  <label>
                    <span>API Key</span>
                    <input
                      value={form.apiKey ?? ''}
                      onChange={(event) => updateField('apiKey', event.target.value)}
                      placeholder={selectedRemotePreset.apiKeyPlaceholder}
                    />
                  </label>
                </>
              )}

              <label>
                <span>超时（秒）</span>
                <input
                  type="number"
                  min={5}
                  max={180}
                  value={form.timeoutSeconds}
                  onChange={(event) => updateField('timeoutSeconds', Number(event.target.value))}
                />
              </label>

              <label>
                <span>输出上限</span>
                <input
                  type="number"
                  min={128}
                  max={4096}
                  value={form.maxOutputTokens}
                  onChange={(event) => updateField('maxOutputTokens', Number(event.target.value))}
                />
              </label>

              <label>
                <span>温度</span>
                <input
                  type="number"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={form.temperature}
                  onChange={(event) => updateField('temperature', Number(event.target.value))}
                />
              </label>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(event) => updateField('enabled', event.target.checked)}
                />
                <span>启用该 Provider</span>
              </label>
            </div>

            <div className="provider-form__actions">
              <button type="button" className="secondary-button" onClick={handleTest} disabled={testing}>
                {testing ? '正在测试...' : '测试连接'}
              </button>
              <button type="button" className="primary-button" onClick={handleSave} disabled={saving}>
                {saving ? '正在保存...' : '保存配置'}
              </button>
            </div>

            {testResult ? (
              <div className={`test-result ${testResult.success ? 'test-result--success' : 'test-result--error'}`}>
                <p>{testResult.message}</p>
                {testResult.models.length > 0 ? (
                  <p>可用模型：{testResult.models.join('、')}</p>
                ) : (
                  <p>该接口未返回模型列表，但如果测试成功，保存后仍可直接使用当前模型。</p>
                )}
              </div>
            ) : null}

            {selectedProvider?.apiKeyRef ? (
              <p className="muted">已保存 API Key：{selectedProvider.apiKeyRef}，留空则保持不变。</p>
            ) : null}

            {showAliyunCodingPlanHint ? (
              <p className="muted">
                检测到你输入的是 `sk-sp-` 开头的 Coding Plan 专属 API Key。请改选“阿里云百炼
                Coding Plan”预设，再使用 `https://coding.dashscope.aliyuncs.com/v1` 和支持的模型。
              </p>
            ) : null}

            {showAliyunGenericHint ? (
              <p className="muted">
                当前预设需要 `sk-sp-` 开头的 Coding Plan 专属 API Key；如果你使用的是通用百炼 key，请改回“阿里云百炼 /
                通义千问”预设。
              </p>
            ) : null}

            <div className="provider-form__notes">
              {form.mode === 'local' ? (
                <>
                  <p>本地模式常见地址：`http://127.0.0.1:11434/v1`、`http://localhost:1234/v1`。</p>
                  <p>适合 Ollama、LM Studio、vLLM 等本地 OpenAI 兼容服务。</p>
                </>
              ) : (
                <>
                  <p>{selectedRemotePreset.description}</p>
                  <p>{selectedRemotePreset.endpointNote}</p>
                  <p>远程模式首次调用会弹出隐私提醒，避免正文在无感知的情况下发往外部接口。</p>
                </>
              )}
            </div>
          </div>
        </div>
      </section>
    </aside>
  )
}
