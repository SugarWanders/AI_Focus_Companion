# AI Focus Companion Desktop Pet-1.0 发布与后续计划

> 当前版本：1.0.0（Desktop Pet-1.0）

> 更新日期：2026-06-13

## 1. Desktop Pet-1.0 发布状态

- [x] Electron 桌宠、控制面板和托盘基础架构。
- [x] Top 3、专注计时、任务完成和元气值闭环。
- [x] 随手记窗口、分类保存和整理入口。
- [x] 长文本 Briefing、本地文档读取和剪贴板读取。
- [x] OpenAI-compatible API 与本地兜底。
- [x] 本地状态持久化、每日重置和健康提醒。
- [x] npm 版本统一为 `1.0.0`。
- [x] Git 忽略规则和 GitHub Actions 发布配置。
- [ ] Windows 实机完整回归测试。
- [ ] GitHub Actions 首次构建和 Release 验证。

## 2. 发布前检查

1. 运行 `npm ci`，确认锁文件可复现安装。
2. 运行 `npm run check`，确认全部 JavaScript 语法通过。
3. 运行 `npm run dist`，确认 `release/` 中生成 `Desktop Pet-1.0-win.zip`。
4. 手动验证桌宠透明、置顶、拖拽、托盘和面板开关。
5. 验证 Top 3、计时、任务完成、随手记、Briefing 和复盘。
6. 确认 API Key、状态文件、缓存和构建产物未被 Git 跟踪。
7. 推送 `main` 后确认 Actions 构建成功。
8. 创建并推送 `v1.0.0` 标签，确认 Release 和 zip 附件存在。

## 3. V2.1 候选项

- 使用系统安全存储替代 API Key 明文 JSON。
- 增加自动更新与应用内版本检查。
- 增加任务和随手记搜索、导出与备份。
- 改进文档解析错误提示和大文件限制。
- 增加单元测试与关键 IPC 集成测试。
- 增加代码签名和安装包目标。

## 4. 已知风险

- 未签名 Windows 应用可能触发 SmartScreen 提示。
- 第三方兼容 API 的端点、模型和响应格式可能不同。
- 当前本地状态为单文件 JSON，异常退出时仍需关注写入完整性。
- 桌宠窗口表现需在不同 DPI、缩放比例和多显示器环境下继续验证。
