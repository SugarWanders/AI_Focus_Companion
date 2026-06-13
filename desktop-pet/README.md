# AI Focus Companion Desktop Pet-1.0

本目录是 AI Focus Companion 的 Electron 桌面应用源码，版本为 `1.0.0`，展示版本为 `Desktop Pet-1.0`。

## 环境要求

- Windows 10/11（主要目标平台）
- Node.js 18 或更高版本
- npm 9 或更高版本

## 常用命令

```powershell
npm ci
npm run check
npm run dev
npm run pack
npm run dist
```

- `npm run dev`：启动开发环境。
- `npm run check`：检查全部 JavaScript 文件语法。
- `npm run pack`：生成未压缩的 Windows 应用目录。
- `npm run dist`：生成可发布的 Windows zip。

## 功能模块

- 桌宠窗口：透明、无边框、置顶、拖拽、状态气泡和快捷操作。
- 控制面板：今日任务、专注、随手记、长文本摘要、每日复盘和设置。
- Top 3：使用本地规则进行轻量排序，并给出任务建议。
- 专注计时：支持预设和自定义分钟数、暂停、重置与任务完成反馈。
- 随手记：保存灵感、好句子和待办，可用本地规则或 AI 整理。
- Briefing：支持剪贴板、本地文档和手动粘贴，输出摘要、要点、待办、紧急度和下一步。
- AI 设置：支持 OpenAI-compatible API，失败时自动回退本地结果。

## 关键文件

- `src/main.js`：窗口、托盘、IPC、文档读取和 AI 请求。
- `src/preload.js`：渲染进程安全 API。
- `src/store.js`：本地 JSON 状态持久化。
- `src/panel.*`：主控制面板。
- `src/pet.*`：桌宠窗口。
- `src/note.*`：随手记窗口。
- `assets/pet/`：桌宠状态资源。

## 本地数据

状态文件写入 Electron 的 `userData` 目录，文件名为 `desktop-pet-state.json`。重置数据会清除任务、统计、随手记和 AI 配置。API Key 当前以明文形式保存在本机状态文件中，请只使用权限受限的开发密钥。
