# Harness 验证

## HARNESS-003 · 2026-12-20 滚动更新与按需查询

- Node v26.13.1、pnpm 12.21.0。基线 `712a206` 的 `pnpm.cmd check` 通过。新增用例在旧校验器上 6 项失败，原 8 项通过。
- `pnpm.cmd check:harness` 通过 14 项，覆盖 60/40 行边界、长中文行、日期与任务失配、重复章节和编号、滚动文件引用以及最新证据。运行 `pnpm.cmd harness:current` 只显示 CARD-STANDARD-START，浏览器和宿主仍为 `NOT_RUN`。
- 用 Node 对照 `git show 712a206:feature_list.json` 和 `git show 712a206:PROGRESS.md`。原 18 项除 14 项的 28 处 record 外字段、结果与顺序均相同。按任务 ID 核对 5 份 QA 文档，保留 26 条分项记录与 11 个完整哈希。早期基线见下文及构件与同步记录。
- `pnpm.cmd check` 通过，含 14 项 Harness、471 项逻辑、正式 PNG、29 项 QA 自检、91/91 张插画和差异检查。定向 ESLint 为 0 错误，9 条既有 Node 内置模块导入警告。未改卡片源码，未执行浏览器、TauriTavern 或签发。

## HARNESS-001 · 2026-12-05 本地基线

- 据 `git show ba2840c:PROGRESS.md`，Windows 冷缓存并发发布触发 rename EPERM。改为串行预打包后，`pnpm.cmd check` 退出 0，Harness 7/7、逻辑 384/384、正式 PNG、QA 自检 27/27、插画 91/91 和差异检查均通过。
- PNG SHA-256 为 `b1a8528d482b795b2de00127c9cb6c4ac10654d99f1b77c3a5cd53ef7656b893`。此记录也是 CARD-BASE-ACCEPTANCE 和 CARD-PLAYER-ACCEPTANCE 的早期本地基线，未签发真实宿主。

## HARNESS-002 · 2026-12-17 精简文档与测试

原始记录见 `git show 8651511:PROGRESS.md`，未签发真实宿主。

- 基线 `9056ff6` 两份交接文件为空。默认 Node 22 缺 `mkdtempDisposableSync`，Node 26 在沙箱中监听回环地址受阻。改用本机 Node v26.13.1、pnpm 12.23.0 和已安装依赖，在允许本地回环的环境中运行 `pnpm check` 通过。
- 清理后 `pnpm check` 通过，含 Harness 8 项、逻辑 462 项、正式 PNG、QA 自检 28 项、插画 91 张及差异检查。5 个改动脚本定向 ESLint 为 0 错误、19 条 Node 内置模块导入警告。
- 本轮 `CHROME_BIN=/usr/bin/google-chrome pnpm qa:base` 清理前后均通过。6 个隔离脚本包括职业 21 项、手机 5 档和只读场景，输出仅耗时不同。正式 PNG SHA-256 均为 `37c7c53d9218cd3167a882b0e4ca01111fed1e70c0c25d1b76c5615da88f1837`。
