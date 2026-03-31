export interface ProviderModelPreset {
  value: string
  label: string
}

export interface RemoteProviderPreset {
  id: string
  label: string
  baseUrl: string
  models: ProviderModelPreset[]
  apiKeyPlaceholder: string
  description: string
  endpointNote: string
  allowCustomModel?: boolean
}

export const CUSTOM_REMOTE_PRESET_ID = 'custom-compatible'
export const DEFAULT_REMOTE_PRESET_ID = 'zhipu-glm'
export const ALIYUN_DASHSCOPE_PRESET_ID = 'dashscope-qwen'
export const ALIYUN_CODING_PLAN_PRESET_ID = 'dashscope-coding-plan'

export const REMOTE_PROVIDER_PRESETS: RemoteProviderPreset[] = [
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    models: [
      { value: 'gpt-4.1-mini', label: 'gpt-4.1-mini' },
      { value: 'gpt-4.1', label: 'gpt-4.1' },
      { value: 'gpt-4o', label: 'gpt-4o' },
    ],
    apiKeyPlaceholder: '输入 OpenAI API Key',
    description: '官方 OpenAI 接口，适合直接接入 GPT 系列文本模型。',
    endpointNote: '当前使用 OpenAI 基地址：https://api.openai.com/v1',
    allowCustomModel: true,
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    models: [
      { value: 'gemini-2.5-flash', label: 'gemini-2.5-flash' },
      { value: 'gemini-2.5-pro', label: 'gemini-2.5-pro' },
      { value: 'gemini-2.5-flash-lite', label: 'gemini-2.5-flash-lite' },
    ],
    apiKeyPlaceholder: '输入 Gemini API Key',
    description: 'Gemini 提供官方 OpenAI 兼容层，可直接复用当前调用方式。',
    endpointNote: '当前使用 Gemini 兼容基地址：https://generativelanguage.googleapis.com/v1beta/openai',
    allowCustomModel: true,
  },
  {
    id: 'kimi',
    label: 'Kimi / Moonshot',
    baseUrl: 'https://api.moonshot.cn/v1',
    models: [
      { value: 'kimi-latest', label: 'kimi-latest' },
      { value: 'kimi-thinking-preview', label: 'kimi-thinking-preview' },
      { value: 'moonshot-v1-8k', label: 'moonshot-v1-8k' },
    ],
    apiKeyPlaceholder: '输入 Kimi API Key',
    description: 'Kimi 官方 API 兼容 OpenAI SDK，适合直接替换当前远程调用。',
    endpointNote: '当前使用 Kimi 基地址：https://api.moonshot.cn/v1',
    allowCustomModel: true,
  },
  {
    id: 'zhipu-glm',
    label: '智谱 GLM',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    models: [
      { value: 'glm-5', label: 'glm-5' },
      { value: 'glm-4-air', label: 'glm-4-air' },
      { value: 'glm-4-flash', label: 'glm-4-flash' },
    ],
    apiKeyPlaceholder: '输入智谱开放平台 API Key',
    description: '官方 OpenAI 兼容地址会自动填入，无需手动输入接口地址。',
    endpointNote: '当前使用智谱 OpenAI 兼容基地址：https://open.bigmodel.cn/api/paas/v4',
    allowCustomModel: true,
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    models: [
      { value: 'deepseek-chat', label: 'deepseek-chat' },
      { value: 'deepseek-reasoner', label: 'deepseek-reasoner' },
    ],
    apiKeyPlaceholder: '输入 DeepSeek API Key',
    description: 'DeepSeek 官方支持 OpenAI 兼容调用，适合文本与推理场景。',
    endpointNote: '当前使用 DeepSeek 基地址：https://api.deepseek.com/v1',
    allowCustomModel: true,
  },
  {
    id: ALIYUN_DASHSCOPE_PRESET_ID,
    label: '阿里云百炼 / 通义千问',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    models: [
      { value: 'qwen-plus', label: 'qwen-plus' },
      { value: 'qwen-turbo', label: 'qwen-turbo' },
      { value: 'qwen-max', label: 'qwen-max' },
    ],
    apiKeyPlaceholder: '输入百炼通用 API Key（通常为 sk-...）',
    description: '适用于阿里云百炼通用模型调用，不适合 Coding Plan 套餐专属 API Key。',
    endpointNote: '当前使用百炼通用兼容地址：https://dashscope.aliyuncs.com/compatible-mode/v1',
    allowCustomModel: true,
  },
  {
    id: ALIYUN_CODING_PLAN_PRESET_ID,
    label: '阿里云百炼 Coding Plan',
    baseUrl: 'https://coding.dashscope.aliyuncs.com/v1',
    models: [
      { value: 'qwen3.5-plus', label: 'qwen3.5-plus' },
      { value: 'glm-5', label: 'glm-5' },
      { value: 'kimi-k2.5', label: 'kimi-k2.5' },
      { value: 'MiniMax-M2.5', label: 'MiniMax-M2.5' },
    ],
    apiKeyPlaceholder: '输入 Coding Plan 专属 API Key（sk-sp-...）',
    description: '适用于阿里云百炼 Coding Plan 套餐专属接口，需使用 sk-sp- 开头的专属 API Key。',
    endpointNote: '当前使用 Coding Plan 兼容地址：https://coding.dashscope.aliyuncs.com/v1',
    allowCustomModel: true,
  },
  {
    id: 'minimax',
    label: 'MiniMax',
    baseUrl: 'https://api.minimax.io/v1',
    models: [
      { value: 'MiniMax-M2.5', label: 'MiniMax-M2.5' },
      { value: 'MiniMax-Text-01', label: 'MiniMax-Text-01' },
      { value: 'MiniMax-M2', label: 'MiniMax-M2' },
    ],
    apiKeyPlaceholder: '输入 MiniMax API Key',
    description: '选择服务商和模型后，只需填写 API Key 即可保存配置。',
    endpointNote: '当前使用 MiniMax OpenAI 兼容基地址：https://api.minimax.io/v1',
    allowCustomModel: true,
  },
  {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    models: [
      { value: 'openai/gpt-oss-20b', label: 'openai/gpt-oss-20b' },
      { value: 'openai/gpt-oss-120b', label: 'openai/gpt-oss-120b' },
      { value: 'moonshotai/kimi-k2-instruct-0905', label: 'moonshotai/kimi-k2-instruct-0905' },
    ],
    apiKeyPlaceholder: '输入 Groq API Key',
    description: 'Groq 提供官方 OpenAI 兼容接口，适合低延迟推理场景。',
    endpointNote: '当前使用 Groq 兼容基地址：https://api.groq.com/openai/v1',
    allowCustomModel: true,
  },
  {
    id: CUSTOM_REMOTE_PRESET_ID,
    label: '自定义兼容接口',
    baseUrl: '',
    models: [],
    apiKeyPlaceholder: '输入兼容接口要求的 API Key',
    description: '如果你的服务商不在预设列表中，可以切回自定义模式手动填写地址和模型名。',
    endpointNote: '仅当需要接入其他 OpenAI 兼容接口时才使用这一项。',
    allowCustomModel: true,
  },
]

export function getRemotePresetById(presetId: string): RemoteProviderPreset {
  return REMOTE_PROVIDER_PRESETS.find((preset) => preset.id === presetId) ?? REMOTE_PROVIDER_PRESETS[0]
}

export function inferRemotePresetByBaseUrl(baseUrl: string): RemoteProviderPreset {
  const normalizedBaseUrl = baseUrl.trim().replace(/\/+$/, '')
  return (
    REMOTE_PROVIDER_PRESETS.find(
      (preset) =>
        preset.id !== CUSTOM_REMOTE_PRESET_ID &&
        preset.baseUrl.replace(/\/+$/, '') === normalizedBaseUrl,
    ) ?? getRemotePresetById(CUSTOM_REMOTE_PRESET_ID)
  )
}

export function isPresetModel(preset: RemoteProviderPreset, modelName: string): boolean {
  return preset.models.some((model) => model.value === modelName)
}

export function isAliyunCodingPlanKey(apiKey?: string | null): boolean {
  return (apiKey ?? '').trim().startsWith('sk-sp-')
}
