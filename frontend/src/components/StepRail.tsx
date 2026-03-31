const STEPS = [
  { id: 1, title: '输入文本', detail: '粘贴片段并选择检测阈值。' },
  { id: 2, title: '风险检测', detail: '查看整体风险与分段说明。' },
  { id: 3, title: '确认继续', detail: '确认是否进入原创性增强流程。' },
  { id: 4, title: '生成候选稿', detail: '选择策略、模型并导出结果。' },
]

interface StepRailProps {
  currentStep: number
}

export function StepRail({ currentStep }: StepRailProps) {
  return (
    <ol className="step-rail" aria-label="workflow steps">
      {STEPS.map((step) => {
        const state =
          step.id < currentStep ? 'done' : step.id === currentStep ? 'active' : 'upcoming'
        return (
          <li key={step.id} className={`step-rail__item step-rail__item--${state}`}>
            <span className="step-rail__index">{step.id}</span>
            <div>
              <p className="step-rail__title">{step.title}</p>
              <p className="step-rail__detail">{step.detail}</p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

