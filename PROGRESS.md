# 项目当前进度

## 当前状态 / Current State

- Last Updated：2026-12-07（Pacific/Auckland）。
- Current Objective：按用户要求重新导出《星陨之后》角色卡 PNG，当前源码构件已生成并通过本地检查。
- Active Feature：无。`HARNESS-001` 已完成；两项既有真实验收保持 `awaiting_manual`。
- 本次导出基线：`251ad22`，开始时工作区干净；交付文件为 `src/星陨之后/导出/星陨之后.png`。
- harness 实施前基线：`e5f4d4d`。原开发手册完整迁至 `docs/tavern-development.md`，已与
  `git show e5f4d4d:AGENTS.md` 逐字核对（仅归一化行尾）。
- 卡片已有独立打包器、384 项逻辑测试、PNG 检查与 QA 工具。建设实现和历史只读检查已有记录；真实扣料/退款/重开保存及完整首次玩家验收尚未签发。

## 已完成 / Done

- 根入口、卡片与 QA 局部约定、源码导航、验证矩阵已建立。
- 任务与门槛证据、单任务约束、决策和交接已落盘；原手册保留完整内容。
- `pnpm check` 主入口、`make check` 别名与 `init.sh` 共用检查链。按用户选择先串行打包，避免冷缓存时并行测试争用输出。
- 本次没有改动角色卡玩法、运行时源码、测试断言或打包器，没有操作玩家档案。

## 验证证据 / Verification Evidence

### 2026-12-07 角色卡重新导出

- 环境：Windows PowerShell，Node v26.13.1，pnpm 12.21.0。
- `pnpm.cmd check`：PASS，退出码 0。包含 harness 7/7、串行打包、逻辑 384/384、正式 PNG 校验、QA 自检
  27/27、基地素材 91/91（缺失/错误均 0）及 `git diff --check`。
- 交付 PNG：v1.3，27,802,191 字节，SHA-256
  `417e670678de6f310434ac34db8cc398e4073180c1449a69b788e09a7dba46aa`。当前打包器在检查时也重建数据库模板；本次交付为角色卡 PNG。
- 真实 TauriTavern 验收：NOT_RUN；既有待验收项继续保持 `awaiting_manual`。

### 2026-12-05 harness 验证历史

- 环境：Windows PowerShell，Node v24.22.1，pnpm 11.7.0。`pnpm.ps1` 受执行策略限制，使用
  `pnpm.cmd`；当前无 make，按用户选择不要求另装。
- `pnpm.cmd install --frozen-lockfile --ignore-scripts`：PASS，安装锁定依赖，未改依赖或 lockfile。
- 初始 `pnpm.cmd test`：沙箱内 383/384 逻辑项通过，缓存 rename
  EPERM；沙箱外重现同一并发发布问题。单独打包后原逻辑 384/384、QA 自检 27/27 全部通过。处理决策见 D-005。
- 移除 `qa-local/base-bundle/key` 后执行最终检查链 `pnpm.cmd check`：PASS，退出码 0。包含 harness
  7/7、串行正式打包、逻辑 384/384、正式 PNG 校验、QA 自检 27/27、基地插画 91/91（缺失/错误均 0）及 `git diff --check`。
- 冷缓存检查日志：本机忽略文件 `qa-local-cold-check.log`。本次 PNG：27,802,191 字节，SHA-256
  `b1a8528d482b795b2de00127c9cb6c4ac10654d99f1b77c3a5cd53ef7656b893`。此哈希只标识本次本地构件，不代表玩家签发。
- `pnpm.cmd exec eslint scripts/check-harness.mjs scripts/check-harness.test.mjs`：退出码 0，0 错误、9 条现有浏览器规则对 Node 工具导入的警告；未改 lint 规则。
- Git Bash `bash -n init.sh`：PASS。`make check` 因本机没有 make 未执行；其 recipe 仅委托 `pnpm check`。
- 技能结构审计：28/100 → 100/100，五部分均 5/5。该分数只代表结构，不代表 agent 的实际可靠性或真实宿主通过。
- 真实 TauriTavern、首次玩家及剩余存档操作：NOT RUN，保留原未签发结论。

## 阻塞与范围 / Blockers

- harness 无未解决阻塞；提交前按根约定复跑同一检查链。
- 待验收项见 `feature_list.json` 与 `qa/星陨之后/建设进度.md`。用户此前选择留待手动验收，不能自动在当前游玩档操作。
- `pnpm check`
  通过不等于全仓库 lint/typecheck、浏览器或真实客户端验收通过。证据校验器检查声明的一致性，不会替人执行报告中的命令。

## 涉及文件 / Files

- `AGENTS.md`、`src/星陨之后/AGENTS.md`、`qa/星陨之后/AGENTS.md`：会话与局部路由。
- `README.md`、`docs/tavern-development.md`、`docs/harness.md`：入口、完整原手册与维护规则。
- `scripts/check-harness*.mjs`、`package.json`、`Makefile`、`init.sh`、`.gitignore`：验证与缓存忽略。
- `feature_list.json`、`DECISIONS.md`、`session-handoff.md`：任务、决策与重启路径。

## 下一步 / Next steps

1. 本次角色卡导出已完成。下一会话先读本文件与 `DECISIONS.md`，执行 `pnpm check`，按用户下一项具体目标继续。
2. 用户安排验收时，从 `CARD-BASE-ACCEPTANCE`
   的扣料、退款、重开保存开始，使用可消耗的专用资料与当前同一 PNG，实际记录每一步。
3. 完整首次玩家验收与发布继续按 `CARD-PLAYER-ACCEPTANCE`、QA README 和既有签发门槛执行。
