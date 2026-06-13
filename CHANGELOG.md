# Changelog

本项目遵循语义化版本。日期格式为 `YYYY-MM-DD`。

## [1.0.0] - 2026-06-13

### Added

- Electron 桌面端架构，包含桌宠、控制面板、随手记窗口和系统托盘。
- Top 3 任务规划、专注计时、元气值、任务完成反馈和每日复盘。
- 灵感、好句子、待办三类随手记，以及本地或 AI 分类处理。
- 长文本粘贴、剪贴板读取、本地文档读取和结构化 Briefing。
- OpenAI-compatible API 配置、连接测试和本地兜底逻辑。
- Windows zip 构建与 GitHub Actions 自动发布配置。

### Changed

- 产品主形态从浏览器单页 MVP 升级为 Windows 桌面应用。
- 文档、版本号和发布流程统一到 Desktop Pet-1.0。
- 桌宠资源统一使用 `desktop-pet/assets/pet/` 下的 ASCII 文件名。

### Removed

- 旧版单文件网页原型及与桌面端重复的第一期文档。
- 依赖缓存、构建缓存和历史 release 目录的上传入口。
