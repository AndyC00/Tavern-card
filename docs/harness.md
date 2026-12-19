# 验证矩阵与任务记录

会话流程见[根入口](../AGENTS.md)。在根目录使用 Node 26。Node 22 虽能打包，却缺少 QA 自检使用的 `fs.mkdtempDisposableSync`。

## 本地检查

`pnpm check` 依次执行，任一步失败即停止。

1. `pnpm check:harness` 校验任务、路径、滚动记录、决策编号并运行反例测试。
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

## 会话记录

启动时读[进度](../PROGRESS.md)与[最近交接](../session-handoff.md)。运行 `pnpm harness:current` 查看唯一进行项、
依赖、范围、验收条件和每个门槛的最新证据。没有进行项时命令只报告空闲。PowerShell 可用 `pnpm.cmd harness:current`。
历史任务按 ID 查完整任务表。用 `git grep -n "^## " -- DECISIONS.md` 列出决策主题，按需读相关段落。

每次收尾原位替换两份记录。沿用现有二级标题，英文对照可省略。每个必填章节写一次并保留正文。

| 文件 | 硬上限 | 章节与用途 |
| --- | ---: | --- |
| `PROGRESS.md` | 60 行 | 当前状态、阻塞事项、验证证据、下一步。只概括接续工作，历史细节链接到 QA。 |
| `session-handoff.md` | 40 行 | 当前目标、涉及文件、阻塞、下次会话。只交代本轮改动和恢复工作所需信息。 |

- 两份文件各写一行 `更新日期：YYYY-MM-DD` 和一行 `接续任务：任务ID`，日期一致，ID 与进行项一致。无进行项写 `接续任务：无`。
  收尾工作与接续任务不同，写入交接的当前目标。日期只做有效性与一致性检查，项目暂停不会使检查自动失败。
- 无阻塞写“无”。下一步和下次会话各列 1～3 项，用 `1. ` 或 `- ` 开头，每项一行。等待时写清恢复条件。
- 空行计入行数，末尾换行符不另算一行，LF 与 CRLF 等价，不限字节。超限时将历史验证移到相应 QA 文档，保留结果和链接。
- [决策](../DECISIONS.md)按主题使用 `- **D-编号 · 日期** 结论`。新决策使用全局唯一编号，替代旧结论时注明新旧关系。单次授权保留适用范围。
- 只用大写 `PROGRESS.md`。在区分大小写的文件系统上，技能的结构评分器只查小写文件，仓库以 `check:harness` 的大写文件校验为准。

## 任务与证据

[任务表](../feature_list.json)是状态来源。每项保留稳定的 id、name、description、现有路径 scope、依赖 ID、可观察的 acceptance、required_gates 和可执行的 next_step。

- 任务从 `not_started` 开始。依赖全部 `done` 才能进入 `in_progress` 或 `done`。阻塞写 `blocked` 和具体原因，等人工验收写 `awaiting_manual` 和剩余步骤。
- evidence 每条写 gate、command、result 和仓库内 record 路径。按门槛取最后一条，`FAIL` 或 `NOT_RUN` 会使此前的 `PASS` 失效。补齐证据后还要核对版本和验收条件，手动更新状态。
- `local` 记录本地检查，`browser` 记录隔离 Chromium，`host` 记录专用 TauriTavern 实测，`release` 记录签发校验。状态脚本不会执行证据里的命令或核实人工观察。
- 先按任务 ID 和构件把命令、实际观察、失败与缺测写入对应 [QA 文档](../qa/星陨之后/README.md)，再更新 record。
  不得将 record 指向滚动覆盖的进度或交接。移交时保留每项的门槛、历史顺序与结果，换版须重新验证。

## 设计依据

[OpenAI 的 Harness Engineering](https://openai.com/index/harness-engineering/) 提倡从小入口按需读取仓库知识，用自动检查约束文档。
[Anthropic 的长任务实践](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents)强调单项推进、任务表、进度摘要与 Git 历史。
本仓库用滚动快照恢复会话，详细证据按主题保存。行数上限和字段格式是本项目的维护约定。
