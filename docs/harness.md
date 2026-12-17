# 验证矩阵与任务记录

会话流程见[根入口](../AGENTS.md)。在根目录使用 Node 26。Node 22 虽能打包，却缺少 QA 自检使用的 `fs.mkdtempDisposableSync`。

## 本地检查

`pnpm check` 依次执行，任一步失败即停止。

1. `pnpm check:harness` 验证任务、路径、非空交接及反例。
2. `pnpm build:card` 串行准备基地缓存，避免 Windows 冷缓存并发写入失败（D-005）。
3. `pnpm test` 跑逻辑回归、重新打包并独立检查正式 PNG、QA 自检。
4. `pnpm qa:base-assets` 检查插画，再执行 `git diff --check`。

这条链不跑全仓 lint、类型检查、浏览器或真实宿主。首次和最终检查都要执行，修改 Harness 时可先单跑第一步。

## 按改动补测

浏览器用例先运行 `pnpm build:card`。独立依赖、`CHROME_BIN` 和脚本覆盖范围见[浏览器与宿主说明](../qa/星陨之后/host/README.md)。
下表的脚本均从根目录用 `node qa/星陨之后/host/<文件名>` 运行。

| 改动 | 补测 |
| --- | --- |
| 规则、结算、MVU、世界书 | `node --test src/星陨之后/工具/<名称>.test.mjs`，按[源码表](../src/星陨之后/AGENTS.md)检查字段和索引 |
| 开局 | `opening-browser.mjs` |
| 底栏、手机、静态资源 | 按影响选 `status-browser.mjs`、`phone-browser.mjs`、`resource-browser.mjs` |
| 基地列表、手机派工、计算器 | `pnpm qa:base`，涉及旧工程册加 `building-browser.mjs` |
| 基地插画 | `pnpm qa:base-assets` 和 `base-art-browser.mjs` |
| 真实交互与签发 | 按 [QA 说明](../qa/星陨之后/README.md)记录同一 PNG 的实际观察，最后跑 `pnpm qa:release <报告>` |

## 任务与证据

[任务表](../feature_list.json)是状态来源。每项保留稳定的 id、name、description、现有路径 scope、依赖 ID、可观察的 acceptance、required_gates 和可执行的 next_step。

- 任务从 `not_started` 开始。依赖全部 `done` 才能进入 `in_progress` 或 `done`。阻塞写 `blocked` 和具体原因，等人工验收写 `awaiting_manual` 和剩余步骤。
- evidence 每条写 gate、command、result 和仓库内 record 路径。按门槛取最后一条，`FAIL` 或 `NOT_RUN` 会使此前的 `PASS` 失效。补齐证据后还要核对版本和验收条件，手动更新状态。
- `local` 记录本地检查，`browser` 记录隔离 Chromium，`host` 记录专用 TauriTavern 实测，`release` 记录签发校验。状态脚本不会执行证据里的命令或核实人工观察。
- 只用大写 `PROGRESS.md`。在区分大小写的文件系统上，技能的结构评分器只查小写文件，会漏报进度。仓库的 `check:harness` 直接验证大写文件。若任务仍引用其中的历史证据，轮换进度前先把证据移到相应 QA 文件并更新 record。
