# 项目当前进度

## 当前状态 / Current State

- Last Updated：2026-12-10（Pacific/Auckland）。
- Current Objective：实施用户批准的加载性能方案，保持功能、引用隔离和真实验收边界。
- Active Feature：`CARD-LOAD-PERFORMANCE` 实现及本地回归完成，`awaiting_manual`；两项既有真实验收状态不变。
- 本次实施基线：`4e4306d`，开始时工作区干净；交付文件为 `src/星陨之后/导出/星陨之后.png`。
- harness 实施前基线：`e5f4d4d`。原开发手册完整迁至 `docs/tavern-development.md`，已与
  `git show e5f4d4d:AGENTS.md` 逐字核对（仅归一化行尾）。
- 卡片沿用独立打包器、PNG 检查与 QA 工具；逻辑回归本轮由 384 项增加至 418 项。真实扣料/退款/重开保存及完整首次玩家验收尚未签发。

## 已完成 / Done

- 根入口、卡片与 QA 局部约定、源码导航、验证矩阵已建立。
- 任务与门槛证据、单任务约束、决策和交接已落盘；原手册保留完整内容。
- `pnpm check` 主入口、`make check` 别名与 `init.sh` 共用检查链。按用户选择先串行打包，避免冷缓存时并行测试争用输出。
- 历史 harness 建立与重新导出不涉及玩法变更；本轮性能实施改动打包/加载和后台刷新，不改玩法、图片质量或引用语义，没有操作玩家档案。
- 已实现单份静态资源、历史轻入口、外部刷新合并及独立实例的白名单工厂源码去重，详细说明见 `qa/星陨之后/加载性能.md`。

## 验证证据 / Verification Evidence

### 2026-12-10 加载性能优化（代码就绪，待真实宿主）

- 变更前工作区干净，基线 `4e4306d`；Node v26.13.1，`pnpm check` PASS，退出码 0，日志 `qa-local/loading-baseline-check.log`。
- 用户已批准探索报告中的 P1–P3 实施；仅修改仓库源码和本地忽略产物，不启动资料同步、不操作玩家存档。
- 单份资源保存在既有脚本的可导出 `data.starfall_resources`，不要求该脚本运行；消息通过历史门后才在原 iframe 安装原模板。禁用手机的独立保证针对最新/近五楼，既有历史按钮仍由手机脚本提供。
- 优化后与提交前 `pnpm check` 均 PASS，退出码 0：harness 7/7、逻辑 418/418、正式 PNG、QA 自检 28/28、素材 91/91、diff 检查。日志 `qa-local/loading-candidate-check-3.log`、`qa-local/loading-final-check.log`；最终重新导出哈希与浏览器快照一致。
- 同一 PNG：16,161,595 B，SHA-256 `6a39627f6e4706a8953b5f7fe4f427c8b189d41045782d50eec6e4ad80894ee4`；基线 27,802,187 B，减少 41.9%。每楼正则入口 8,300,128 → 4,824 B；结算脚本 1,612,919 → 833,904 B。全景库和素材原字节不变。
- 正式 PNG 的状态栏五模式、手机桌面/触摸、200 历史 iframe 门控与原执行域回归 PASS；版本错误重试、卸载取消及合成 v1→v2 惰性运行库切换/旧楼版本拒绝通过。日志 `qa-local/loading-resource-browser-2.log`；手机/状态栏原日志与同哈希快照见 `qa/星陨之后/加载性能.md`。
- 补充开局两种桥模式 PASS（`qa-local/loading-opening-browser.log`）；`CHROME_BIN=/usr/bin/google-chrome pnpm qa:base` 完整组合 PASS，退出码 0（`qa-local/loading-base-browser-final.log`）。两处既有夹具失败先记录，再仅补现代版本字段及已运营实际职业人手修复，保留原点击/结果断言；生产全景/计算器未改，不外推为未覆盖的职业迁移草稿验证。
- 新 TS 运行时及相关工具定向 lint 退出 0，0 错误；Node 工具导入有 8 条既有浏览器规则警告，未改规则，不代表全仓库 lint/typecheck 全绿。
- 30 样本组件计时及全部命令/边界见 `qa/星陨之后/加载性能.md`；这些不是宿主端到端计时，不宣称百倍。真实 TauriTavern 的资源往返、加载 p50/p95、扣料/退款与重开存档均 NOT_RUN，保持 `awaiting_manual`。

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

- 本轮：`src/星陨之后/工具/打包.mjs`、`工具/内联模块.mjs`、`共用/卡内资源.ts`、`共用/历史界面.ts`、底部状态栏轻入口/刷新调度及八个 ready 回调、本地同步静态资源覆盖规则。
- 对应逻辑/资源/调度/去重测试、正式 PNG 校验、`qa/星陨之后/host/*-browser.mjs`、加载性能证据和卡片/host README；完整文件清单以本次提交 diff 为准。
- `feature_list.json`、`DECISIONS.md`、`session-handoff.md`：任务、决策与重启路径。未修改 harness 检查链、依赖锁定、MVU schema 或游戏规则。

## 下一步 / Next steps

1. `CARD-LOAD-PERFORMANCE` 等待用户安排专用 TauriTavern 验收：先确认脚本数据导入/再导出和停用读取，再测同一哈希 PNG 的冷暖缓存及首次历史/全景交互。不得自动操作当前游玩档。
2. 用户安排验收时，从 `CARD-BASE-ACCEPTANCE`
   的扣料、退款、重开保存开始，使用可消耗的专用资料与当前同一 PNG，实际记录每一步。
3. 完整首次玩家验收与发布继续按 `CARD-PLAYER-ACCEPTANCE`、QA README 和既有签发门槛执行。
