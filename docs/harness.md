# 验证矩阵与任务记录

会话流程见[根入口](../AGENTS.md)。在根目录使用 Node 26。Node 22 虽能打包，却缺少 QA 自检使用的 `fs.mkdtempDisposableSync`。

## 本地检查

`pnpm check` 依次执行，任一步失败即停止。

1. `pnpm check:harness` 校验任务、路径、QA 文档链接、滚动记录、决策编号并运行反例测试。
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
| 用药、分解、空间装备、鉴定与铸造 | `items-browser.mjs`，联动检查见[物品系统](../qa/星陨之后/物品系统.md) |
| 开局 | `opening-browser.mjs` |
| 底栏、手机、静态资源 | 按影响选 `status-browser.mjs`、`phone-browser.mjs`、`resource-browser.mjs` |
| 基地列表、手机派工、计算器 | `pnpm qa:base`，涉及旧工程册加 `building-browser.mjs` |
| 基地插画 | `pnpm qa:base-assets` 和 `base-art-browser.mjs` |
| 真实交互 | 按 [QA 说明](../qa/星陨之后/README.md)选择受影响领域，在专用 TauriTavern 记录同版 PNG 的操作与实际观察 |

## 会话记录

用 `pnpm harness:current`（PowerShell 用 `pnpm.cmd harness:current`）查当前任务及各门槛的最新证据。
历史任务按 ID 查任务表，决策用 `git grep -n "^## " -- DECISIONS.md` 按主题定位。

收尾时覆盖两份文件。保留以下二级标题及正文，英文对照可省略。

| 文件 | 硬上限 | 章节与用途 |
| --- | ---: | --- |
| `PROGRESS.md` | 60 行 | 当前状态、阻塞事项、验证证据、下一步。只概括接续工作，历史细节链接到 QA。 |
| `session-handoff.md` | 40 行 | 当前目标、涉及文件、阻塞、下次会话。只交代本轮改动和恢复工作所需信息。 |

- 各写一次 `更新日期：YYYY-MM-DD` 和 `接续任务：任务ID`。两份日期一致，ID 对应进行项，无进行项写“无”。不同的收尾任务写入交接的当前目标。
- 无阻塞写“无”。下一步和下次会话各列 1～3 项，用 `1. ` 或 `- ` 开头，每项一行。等待时写清恢复条件。
- 空行计入行数，末尾换行符不另算一行，LF 与 CRLF 等价，不限字节。超限时将历史验证移到相应 QA 文档，保留结果和链接。
- [决策](../DECISIONS.md)按主题使用 `- **D-编号 · 日期** 结论`。新决策使用全局唯一编号，替代旧结论时注明新旧关系。单次授权保留适用范围。
- 文件名固定为大写 `PROGRESS.md`。大小写敏感系统上的技能评分器可能漏报，以仓库校验为准。

## 任务与证据

[任务表](../feature_list.json)是状态来源。每项保留稳定的 id、name、description、现有路径 scope、依赖 ID、可观察的 acceptance、required_gates 和可执行的 next_step。

- 任务从 `not_started` 开始。依赖全部 `done` 才能进入 `in_progress` 或 `done`。阻塞写 `blocked` 和具体原因，等人工验收写 `awaiting_manual` 和剩余步骤。
- evidence 每条写 gate、command、result 和仓库内 record 路径。按门槛取最后一条，`FAIL` 或 `NOT_RUN` 会使此前的 `PASS` 失效。补齐证据后还要核对版本和验收条件，手动更新状态。
- `local` 记录本地检查，`browser` 记录隔离 Chromium，`host` 记录专用 TauriTavern 实测。状态脚本不会执行证据里的命令或核实人工观察。
- 按任务 ID 和构件在 [QA 文档](../qa/星陨之后/README.md)保留命令、观察、失败和缺测。record 不能指向进度或交接，换版须重新验证。
- 领域文档原位更新当前行为、复现方法、未测项和风险；历史流水用 Git 查询，生成参数与日志只进 `qa-local/`。任务 evidence 每个门槛保留最近一条，清理历史不改变状态或把旧 PASS 当作新构件证明。

## 设计依据

[OpenAI 的 Harness Engineering](https://openai.com/index/harness-engineering/) 提倡从小入口按需读取仓库知识，用自动检查约束文档。
[Anthropic 的长任务实践](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents)强调单项推进、任务表、进度摘要与 Git 历史。
本仓库用滚动快照恢复会话，详细证据按主题保存。行数上限和字段格式是本项目的维护约定。
