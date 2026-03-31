import { expect, test } from '@playwright/test'

const detectPayload = {
  overallRisk: 0.67,
  segmentResults: [
    {
      segmentId: 'seg-1',
      text: '首先，本文从系统设计展开分析。其次，系统实现进一步说明模块关系。',
      riskScore: 0.69,
      reasons: ['连接词密度偏高，段落过渡方式较为集中。'],
      featureSummary: {
        sentenceLengthVariance: 0.1,
        connectorDensity: 0.42,
        repetitionDensity: 0.12,
        genericPhraseDensity: 0.18,
        structureRegularity: 0.83,
        sentenceCount: 2,
        tokenCount: 48,
      },
    },
  ],
  detectorBreakdown: {
    statisticalRisk: 0.63,
    styleRisk: 0.7,
    finalRisk: 0.67,
  },
  warnings: ['文本较短，风险分更适合当作提示信号，而不是结论。'],
  threshold: 0.58,
  thresholdProfile: 'balanced',
}

const strategiesPayload = {
  segmentId: 'seg-1',
  suggestions: [
    {
      strategyId: 'sentence_rhythm',
      title: '调整句式节奏与连接方式',
      rationale: '减少对统一连接词的依赖。',
      optionalDraft: null,
      caveats: ['逻辑顺序仍需清晰。'],
      diffSummary: ['重新组合长短句。'],
    },
  ],
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/providers', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({
        json: [
          {
            id: 'provider-local',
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
          },
        ],
      })
      return
    }

    await route.fulfill({
      json: {
        id: 'provider-local',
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
      },
    })
  })

  await page.route('**/api/detect', async (route) => {
    const body = route.request().postDataJSON() as { rawText?: string }
    if (!body.rawText) {
      await route.fulfill({ status: 400, json: { detail: '请输入待分析的文本。' } })
      return
    }
    await route.fulfill({ json: detectPayload })
  })

  await page.route('**/api/revision/strategies', async (route) => {
    await route.fulfill({ json: strategiesPayload })
  })

  await page.route('**/api/revision/generate', async (route) => {
    await route.fulfill({
      json: {
        segmentId: 'seg-1',
        strategyId: 'sentence_rhythm',
        providerId: 'provider-local',
        modelLabel: '本地模型',
        originalText: '首先，本文从系统设计展开分析。其次，系统实现进一步说明模块关系。',
        revisedText: '本文围绕系统设计展开说明，并补充了模块之间的约束关系。',
        diffSummary: ['增加了过程信息。'],
        cautionLabel: '需人工核对',
      },
    })
  })
})

test('supports detection, confirmation and candidate generation', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '开始风险检测' }).click()
  await expect(page.getByText('整体风险 67%')).toBeVisible()
  await page.getByRole('button', { name: '继续查看修订建议' }).click()
  await expect(page.getByText('调整句式节奏与连接方式')).toBeVisible()
  await page.getByRole('button', { name: '生成候选稿' }).click()
  await expect(page.getByText('需人工核对', { exact: true })).toBeVisible()
  await expect(page.getByText('本文围绕系统设计展开说明，并补充了模块之间的约束关系。')).toBeVisible()
})

test('shows friendly feedback for empty input', async ({ page }) => {
  await page.goto('/')
  await page.locator('textarea').first().fill('')
  await page.getByRole('button', { name: '开始风险检测' }).click()
  await expect(page.getByText('请输入待分析的文本。')).toBeVisible()
})
