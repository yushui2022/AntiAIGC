# Frontend

React + Vite 前端，负责 4 步工作流：

1. 输入文本
2. 风险检测
3. 确认继续
4. 生成候选稿与导出报告

## 启动

```powershell
npm install
npm run dev -- --host
```

E2E 默认复用系统 Edge。
如果你要换成 Chrome：

```powershell
$env:PW_CHANNEL='chrome'
npm run test:e2e
```
