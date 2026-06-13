# AI Focus Companion Desktop Pet-1.0

AI Focus Companion 是一款 Windows 优先的 Electron 桌面专注助手。它通过常驻桌宠、Top 3 任务、专注计时、随手记、长文本 Briefing 和每日复盘，帮助用户降低启动阻力并保持工作节奏。

当前版本：`1.0.0`（展示版本：`Desktop Pet-1.0`）

## 核心能力

- 透明、无边框、可拖拽、可置顶的桌面宠物窗口。
- Top 3 任务排序、任务切换与完成激励。
- 预设或自定义时长的专注计时器。
- 灵感、好句子、待办三类随手记与分类整理。
- 支持粘贴、剪贴板和本地文档导入的长文本 Briefing。
- 可选 OpenAI-compatible API，并在未配置或调用失败时自动使用本地规则。
- 本地 JSON 持久化、每日复盘、健康提醒和系统托盘操作。

## 本地运行

需要 Node.js 18 或更高版本。

```powershell
cd desktop-pet
npm ci
npm run check
npm run dev
```

## Windows 打包

```powershell
cd desktop-pet
npm ci
npm run dist
```

构建产物输出到 `desktop-pet/release/`。该目录、依赖目录和本机缓存均已加入 `.gitignore`，不会上传到仓库。

## GitHub 发布

`.github/workflows/release.yml` 会在推送到 `python`、手动触发或推送 `v*` 标签时构建 Windows zip。标签构建会同时创建 GitHub Release，并使用 `RELEASE_NOTES.md` 作为发布说明。`python` 是本项目的发布分支名，当前应用本身使用 Electron/JavaScript 实现。

建议发布标签：

```powershell
git tag -a v1.0.0 -m "AI Focus Companion Desktop Pet-1.0"
git push origin python
git push origin v1.0.0
```

## 项目结构

- `desktop-pet/src/`：Electron 主进程、预加载脚本与界面逻辑。
- `desktop-pet/assets/pet/`：运行时使用的桌宠状态图片。
- `desktop-pet/PRD.md`：Desktop Pet-1.0 产品范围和验收标准。
- `desktop-pet/PLAN.md`：Desktop Pet-1.0 发布状态与后续计划。
- `CHANGELOG.md`：版本变更记录。
- `RELEASE_NOTES.md`：GitHub Release 发布说明。

## 数据与隐私

应用数据保存在本机 Electron 用户数据目录。API Key 仅存储在本机 JSON 文件中，不会由项目主动同步；共享电脑上不建议保存长期有效的生产密钥。
