# Harness 使用与维护

本 harness 服务于《星陨之后》的源码开发。根 `AGENTS.md` 管会话流程，卡片与 QA 目录各自的 `AGENTS.md`
管局部约定；原根开发手册完整保存在 [tavern-development.md](tavern-development.md)。

## 五个组成部分

| 部分 | 文件                                                       | 维护时机                   |
| ---- | ---------------------------------------------------------- | -------------------------- |
| 指令 | 根与局部 `AGENTS.md`                                       | 工作方式或项目边界改变时   |
| 状态 | `feature_list.json`、`PROGRESS.md`                         | 任务开始、验证后及结束时   |
| 验证 | `pnpm check`、`Makefile`、`init.sh`                        | 检查链或验收要求改变时     |
| 范围 | 每个任务的 scope、dependencies、acceptance、required_gates | 经用户确认任务或范围变化时 |
| 交接 | `DECISIONS.md`、`session-handoff.md`                       | 确认决策、结束或发生阻塞时 |

所有命令从仓库根目录执行。Node 需支持现有打包器的 `node:module.stripTypeScriptTypes`（本轮验证环境为 v24.22.1）；执行
`pnpm install --frozen-lockfile` 后运行 `pnpm check`。Windows PowerShell 可用 `pnpm.cmd` 避开 `.ps1`
执行策略。不要求 Windows 安装 make；已安装 make 的环境可用 `make check`。Bash 可用 `./init.sh`，脚本会切回仓库根目录。

`pnpm check` 顺序执行 harness 校验与反例测试、串行 `pnpm build:card`、原有
`pnpm test`、基地素材检查、`git diff --check`，任一步失败即停止并返回非零。原 `pnpm test`
仍包含逻辑回归、重建正式卡及独立产物校验、QA 工具自检。没有默默增加全仓库 lint、类型检查或真实宿主操作；卡片 PNG 的构建链属于此检查。首次没有缓存时会构建 React/Pixi
bundle。

## 按变更选择补充验证

下表在 `pnpm check` 之外按实际变更执行，不把所有浏览器用例放进每次启动。

| 变更                          | 补充命令 / 人工步骤                                                                                                                                      | 证据边界                                         |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| harness 文档和状态规则        | `pnpm check:harness`；首次与末次完整 `pnpm check`                                                                                                        | 状态一致性和本地回归                             |
| 数值、结算、MVU、索引、世界书 | 相关 `工具/*.test.mjs`；字段联动检查；涉及玩家交互时跟随对应行                                                                                           | 规则测试不证明模型遵守叙事或真实客户端行为       |
| 开局                          | `pnpm build:card` 后 `node qa/星陨之后/host/opening-browser.mjs`                                                                                         | 正式开场的隔离浏览器回归                         |
| 底栏或手机                    | `pnpm build:card` 后 `node qa/星陨之后/host/status-browser.mjs`、`node qa/星陨之后/host/phone-browser.mjs`，按受影响入口选择                             | 宿主桥为夹具                                     |
| 建筑界面或计算器              | `pnpm qa:base`；旧工程册受影响时加 `node qa/星陨之后/host/building-browser.mjs`                                                                          | 正式 React/Pixi、Web Worker 与计算器；宿主为夹具 |
| 基地插画                      | `pnpm qa:base-assets`；`node qa/星陨之后/host/base-art-browser.mjs`                                                                                      | 文件检查及隔离浏览器解码                         |
| 真实宿主交互 / 发版           | [QA README](../qa/星陨之后/README.md)、[玩家验收单](../qa/星陨之后/玩家验收.md)、[建筑验收单](../qa/星陨之后/建筑验收.md)；最终 `pnpm qa:release <报告>` | 同一 PNG、指定真实 TauriTavern、版本和实际观察   |

浏览器脚本依赖独立的 `qa/星陨之后/host/package.json` 中
`playwright-core`：`pnpm --dir qa/星陨之后/host install`，不是每次启动自动安装。按 `host/README.md` 设置已安装浏览器的
`CHROME_BIN`。隔离 Chromium 不需要个人浏览器连接。真实宿主驱动只使用明确指定的专用 QA 档和连接。

`pnpm qa:release <报告>`
只核对记录与当前构件，不替人执行玩家操作。远程 MVU/助手加载、模型表现、手机实机和重开聊天均需按验收单实际观察。未执行记
`NOT RUN`，不能以结构评分或本地测试替代。

## 任务状态与证据

`feature_list.json` 是任务状态的唯一结构化来源；`PROGRESS.md` 解释当前结论和下一步，长历史保留在原 QA 文档中。采用大写
`PROGRESS.md`，不要再建仅大小写不同的第二份文件。

状态为 `not_started`、`in_progress`、`awaiting_manual`、`blocked`、`done`。最多一个 `in_progress`；只有依赖均已 `done`
才能进入进行中或完成。`awaiting_manual` 必须说明剩余验证，`blocked`
必须记录具体阻塞；两者均不代表已完成。初始待验收项来自现有建设进度，不虚构全部功能已完成或新增玩法路线图。

每项任务记录：

- `id`、`name`、`description`：稳定标识与目标。
- `scope`：允许修改的现有源码路径；扩范围先询问用户。
- `dependencies`：现有任务 ID，无自依赖或环。
- `acceptance`：可观察的完成条件，不能仅写“代码已改”。
- `required_gates`：从 `local`、`browser`、`host`、`release` 中选需要的门槛。
- `evidence`：每条带 gate、command、result（`PASS` / `FAIL` /
  `NOT_RUN`）、record（仓库内记录路径）。同一 gate 最后一条为当前结果；失败后不得复用先前 PASS。
- `next_step`：下一条可执行操作；完成项写交接后的动作。

例如，一个界面任务需要 `local`、`browser`、`host`。`pnpm check`
通过只记录 local；隔离 Chromium 记录 browser；只有指定真实客户端的实际观察才记录 host。完成前逐项检查 acceptance 和版本对应关系。证据更新不自动改 status。

`scripts/check-harness.mjs`
校验结构、路径、依赖、单任务约束和每个完成项的门槛记录；反例测试确认坏状态会失败。它不会执行 evidence 中的命令，不会判定报告内容真实，也无法自动证明哈希与人工观察匹配。这些仍由实际验证与审阅负责。

## 会话交接

开始时按根入口读当前进度和决策，不先加载全部角色、世界书或历史日志。只展开当前任务相关源码、类型与测试。遇到新的取舍先询问用户，把答案记录进
`DECISIONS.md` 后再推进依赖动作。

结束时更新状态、证据、下一步和 `session-handoff.md`，跑完整检查并提交本次工作。提交不包括本机
`.pnpm-store/`、`qa-local/`、卡片导出和私人资料。检查失败写准确命令、最后成功阶段和错误；不得移除门槛或伪造 PASS。没有新的已确认目标时，下一会话应询问用户选择，不自动启用新功能或操作玩家存档。

技能的 `validate-harness.mjs`
是五部分的结构审计，不能测量 agent 的实际可靠性。改进效果需要后续会话复核：是否能从状态继续、是否越界、是否正确保留未验收任务。

冷缓存时，多份逻辑测试会请求同一基地 bundle，Windows 曾出现并发 rename EPERM。按用户确认，`pnpm check` 先串行运行
`build:card` 准备缓存，再执行原测试链；原测试和打包器保持不变。源码变更或缓存缺失会重新构建，不以旧产物跳过检查。
