# 本地论文原创性增强与 AIGC 风险提示系统

这是一个本地运行的前后端开源项目，定位为“原创性增强 / 人工修订辅助”。
它不承诺任何商用 AIGC 检测结果，也不使用“过检”“降 AI 率保证”等表述。

## 功能概览

- 输入论文片段，先做本地风险检测与分段分析
- 展示整体风险、分段风险、触发原因和统计特征
- 用户确认后再进入修订环节
- 为高风险片段生成 1 到 3 个修订方向
- 接入本地或远程 OpenAI 兼容模型，生成“需人工核对”的候选稿
- 导出 Markdown / TXT 报告

## 技术栈

- 前端：React + Vite + TypeScript
- 后端：FastAPI + Python 3.11
- 模型接入：OpenAI 兼容接口（Ollama、LM Studio、用户自带 API）

## 目录结构

- `frontend`：界面、交互流程、导出与测试
- `backend`：检测器、Provider 适配层、修订服务与 API
- `scripts/start-dev.ps1`：Windows 一键启动脚本
- `scripts/start-dev.bat`：Windows 批处理入口

## 快速开始

### 方式一：Windows 一键启动

```powershell
.\scripts\start-dev.ps1
```

或双击：

```bat
scripts\start-dev.bat
```

### 方式二：手动启动

后端：

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -e .\backend[dev]
cd backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

前端：

```powershell
cd frontend
npm install
npm run dev -- --host
```

E2E 测试默认复用系统里的 Microsoft Edge，不再强依赖 Playwright 单独下载 Chromium。
如果你想改用 Chrome，可以临时设置：

```powershell
$env:PW_CHANNEL='chrome'
npm run test:e2e
```

默认访问地址：

- 前端：[http://127.0.0.1:5173](http://127.0.0.1:5173)
- 后端：[http://127.0.0.1:8000](http://127.0.0.1:8000)

## API

- `POST /api/detect`
- `GET /api/providers`
- `POST /api/providers`
- `POST /api/providers/test`
- `POST /api/revision/strategies`
- `POST /api/revision/generate`

## Provider 示例

- Ollama：`http://127.0.0.1:11434/v1`
- LM Studio：`http://localhost:1234/v1`

远程 Provider 首次调用前，前端会要求用户确认隐私边界。

## 测试

后端：

```powershell
cd backend
..\.venv\Scripts\python.exe -m pytest
```

前端：

```powershell
cd frontend
npm test
npm run test:e2e
```

## 说明

- 检测结果为风险提示，不等同于任何商用查重或 AIGC 平台
- 候选稿始终需要人工核对，避免引入不实细节或错误引用
- 本项目默认针对中文学术写作做基础调校，英文仅提供基础支持
