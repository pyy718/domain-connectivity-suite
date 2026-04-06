# Domain Connectivity Suite

一个可复用的域名连通检测组件集合，包含检测工具本体、OpenClaw skills、调度脚本和打包产物。

## Included

- `tool/`
  - 本地检测工具
  - `url_connectivity_from_txt.js`
  - `运行_域名连通检测.command`
- `skills/daily-connectivity-workflow/`
  - 日常域名检测 workflow skill
- `skills/connectivity/`
  - 兼容旧调用方式的 connectivity skill
- `scripts/`
  - 定时调度脚本
  - 0% 自动复测脚本
- `packages/daily-connectivity-workflow.skill`
  - 可直接分发的 skill 包
- `connectivity-plugin-bundle/`
  - 插件打包辅助内容

## What It Does

- 读取 `url.txt` 批量检测域名或 URL 连通率
- 默认并发 3，阈值 85
- 对 0% 结果自动复测一次
- 输出完整结果 txt
- 支持将可发送附件转存到 OpenClaw `exports` 目录
- 适合 Telegram / OpenClaw 定时巡检场景

## Runtime Requirements

- Node.js
- macOS
- Chrome
- playwright-core
- OpenClaw

## Main Paths

- Tool entry: `tool/运行_域名连通检测.command`
- Main runner: `scripts/run_domain_connectivity_with_retest.sh`
- Skill package: `packages/daily-connectivity-workflow.skill`

## Notes

- 这个仓库按当前本地可运行版本整理。
- 检测工具和 workflow 都保留了现有结构，优先保证复用和落地，不做额外重构。
