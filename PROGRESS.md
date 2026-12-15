# 项目当前进度

## 当前状态 / Current State

- Last Updated 2026-12-16（Pacific/Auckland）。
- `CARD-BASE-MOBILE` 手机基地决策与派工体验重构已完成本地实现和隔离浏览器验证，状态为 `awaiting_manual`；等待用户指定专用 TauriTavern 用同一正式 PNG 验收。实现与玩家路径见 `qa/星陨之后/基地手机体验.md`。
- `CARD-UX-NINE` 保持 `awaiting_manual`，既有任务与宿主验收结论不变。
- 本轮基线 `bf0f72a`，前置构建与既有结算回归修复单独提交为 `de0709e`。以下保留前几轮的基线记录。
- 本次列表化实施基线：`89dc5a3`，开始时工作区干净；交付文件为 `src/星陨之后/导出/星陨之后.png`。
- harness 实施前基线：`e5f4d4d`。原开发手册完整迁至 `docs/tavern-development.md`，已与
  `git show e5f4d4d:AGENTS.md` 逐字核对（仅归一化行尾）。
- 卡片沿用独立打包器、PNG 检查与 QA 工具；列表化前已有 418 项逻辑回归，本轮新增展示投影和构建指纹检查。真实扣料/退款/重开保存及完整首次玩家验收尚未签发。

## 已完成 / Done

- 根入口、卡片与 QA 局部约定、源码导航、验证矩阵已建立。
- 任务与门槛证据、单任务约束、决策和交接已落盘；原手册保留完整内容。
- `pnpm check` 主入口、`make check` 别名与 `init.sh` 共用检查链。按用户选择先串行打包，避免冷缓存时并行测试争用输出。
- 历史 harness 建立与重新导出不涉及玩法变更；本轮性能实施改动打包/加载和后台刷新，不改玩法、图片质量或引用语义，没有操作玩家档案。
- 已实现单份静态资源、历史轻入口、外部刷新合并及独立实例的白名单工厂源码去重，详细说明见 `qa/星陨之后/加载性能.md`。

## 验证证据 / Verification Evidence

### 2026-12-16 手机基地决策与派工 CARD-BASE-MOBILE

候选正式 PNG `src/星陨之后/导出/星陨之后.png`，SHA-256 `37c7c53d9218cd3167a882b0e4ca01111fed1e70c0c25d1b76c5615da88f1837`。不跟踪导出物。

| 门槛 | 命令与结果 | 记录 |
| --- | --- | --- |
| local | `node --test src/星陨之后/工具/基地列表.test.mjs`：11/11 PASS；`pnpm check` 见本轮最终检查记录 | `qa/星陨之后/基地手机体验.md` |
| browser | 正式 PNG 的 `base-mobile-browser.mjs` 五档 320/360/375/390/430 与只读 PASS；`pnpm qa:base` 旧基地隔离回归与手机用例均 PASS | `qa/星陨之后/基地手机体验.md` |
| host | 专用 TauriTavern 同一 PNG 的手机入口、派工、回执和保存验收：NOT_RUN；未启动或操作玩家资料 | 用户明确指定专用资料后执行 |

本轮玩家路径与保留边界说明集中在 `qa/星陨之后/基地手机体验.md`；原四页签桌面布局、批量管理、职业配置、旧档迁移与可信服务保持不变，没有新增存档字段或数值规则。

### 2026-12-15 九项游玩体验增强 CARD-UX-NINE

候选文件 `src/星陨之后/导出/星陨之后.png`，15,254,527 字节，SHA-256 `cced896735bd00c471a091308ec85bf270286d5b06cb4e0f8facf7343dde8b34`。不跟踪导出物。

| 项目 | 玩家验证路径与应见结果 | 本地或隔离验证入口 |
| --- | --- | --- |
| 修炼结果一致性 | 在修炼页分别默认和手选突破模式，核对预览、确认按钮和成败记录。旧记录缺少模式时只显示突破 | 修炼.test.mjs、战斗.test.mjs |
| 基地异常精准跳转 | 点击摘要中的损坏、缺员或暂停等计数，检查列表筛选和清除筛选，处理后返回列表 | 基地列表.test.mjs、base-list-contract-browser.mjs、base-panorama-browser.mjs |
| 失散人物线索管理 | 手机家人或通讯录打开失联人物，先看已知线索，主动展开才显示幕后信息。传闻保留来源和可信程度 | phone-browser.mjs |
| 状态栏布局调整 | 320 和 390 像素宽分两行，900 像素宽一行。人物模块可折叠，伤势和异常独立保留 | status-browser.mjs |
| 生存预警 | 低水分同行队友置顶，查看食水后目标应为该队友，未点击使用时数量不变。历史楼和已离队对象不可借此操作 | 游玩体验.test.mjs、status-browser.mjs |
| 生存资源预测 | 展开基地粮水摘要，核对瓶颈、缺口、待领与收支页。预测中、迁移中不显示确定天数 | 游玩体验.test.mjs、base-list-contract-browser.mjs |
| 表单错误定位 | 开局填入重名、非法年龄或冲突信息，检查首错焦点、行内错误、修正清除和无误后正常开局 | opening-browser.mjs、开局流程.test.mjs |
| 服务异常恢复 | 延迟或拒绝初始化后手动重连，读取出错后重新读取。核对草稿、操作目标和零自动重放 | 游玩体验.test.mjs、status-browser.mjs |
| 个性化显示 | 底栏末尾或手机顶部打开显示设置，切换标准与精简、模块、默认页、预警和防剧透。检查保存及恢复默认 | status-browser.mjs、phone-browser.mjs |

- Node v26.13.1 运行 `pnpm.cmd check` 通过，含 harness 7 项、逻辑 460 项、正式 PNG、QA 自检 28 项、基地素材 91 项和差异检查。日志 `qa-local/ux-final-check.log`。
- Chrome 158 隔离验证通过。运行 `pnpm.cmd qa:base` 和 `node qa/星陨之后/host/<名称>-browser.mjs`，名称分别为 opening、status、phone、resource。日志见 `qa-local/ux-base2.log` 和 `qa-local/ux-final-*.log`。开局使用独立临时配置在沙箱外重跑，已验证助手就绪和延迟接入两种场景。
- 过程中修复了底栏重复内联地点模块、修炼按钮和人物页调用兼容问题，以及摘要重绘后焦点落在折叠区的问题。未降低既有测试断言。
- 真实 TauriTavern 为 `NOT_RUN`。表中路径供同一哈希、指定专用环境复核，未写入玩家档案，未签发发布。

### 2026-12-15 Windows 基线和 CARD-BODY-DELTA

从 bf0f72a 干净工作区开始。pnpm.cmd check 首次因虚拟文件名斜杠不符失败，统一路径后 453/456，初始生存无消息时读取聊天 ID、跨日证据全半角不一致。修正无楼层标识和证据/防重的 NFKC 对齐后原检查退出 0（qa-local/ux-baseline.log、ux-pre.log）。原提交已包含增量协议和测试，真实宿主 NOT_RUN。

### 2026-12-11 基地列表化（本地/隔离候选就绪，待真实宿主）

- 基线 `89dc5a3`，工作区干净。默认 Node v22.22.0 的检查失败：`SyntaxError: The requested module 'node:fs' does not provide an export named 'mkdtempDisposableSync'`，未改测试绕过。
- 改用已安装的 Node v26.13.1 后 `pnpm check` PASS，退出码 0，日志 `qa-local/base-list-baseline-node26.log`；首轮失败日志 `qa-local/base-list-baseline-check.log`。
- 用户批准彻底移除伪3D呈现，保留 React、插画、单 Worker 和既有规则/票据/引用语义；不操作玩家资料。真实 TauriTavern NOT_RUN。
- 默认设施/工程独立列表、30条分页、直接工作单、成本/风险前置、有界父子草稿和真实职业编辑已实现；删除Scene/空间布局，生产依赖树不再包含Pixi。原始记录引用及91项插画保留。
- 最终候选 `pnpm check` PASS：harness 7/7、逻辑432/432、正式PNG、QA自检28/28、素材91/91、diff。定向严格TS/ESLint退出0；日志 `qa-local/base-list-check-final.log`、`qa-local/base-list-types-final.log`、`qa-local/base-list-eslint-final.log`。
- `CHROME_BIN=/usr/bin/google-chrome pnpm qa:base` PASS，职业/上下文专项21/21；默认滚动、负数输入、目标删除、行/蓝图焦点及真实连续键盘输入等先有严格红测再修复，未放宽原断言。正式PNG状态栏五模式、手机鼠标/触摸、200历史及版本/停用回归通过；命令与全部红绿证据见 `qa/星陨之后/基地列表化.md`。
- 当前PNG 15,179,063 B，SHA-256 `86c672a5dcf84858e4e2366413061bc6ab16e11f66174082c53de64951be7280`；基地运行库6,928,531 B，SHA-256 `4c741601b6dcbc1c56517decc3e513ef081a050639a661835925222d1285ecbb`。正式入口和资源回归哈希一致，不将旧候选计时当作本版证据。
- 同一4c版本四规模8组及20/200座旧新各100次测量均完成退出0、fixture一致、采样完整。搜索p95约33.5–34ms、空闲绘制归零、绝对heap/PSS/RSS较旧低；430×580滚动区114.875→368px。但部分RSS增长斜率高于旧（20座末25轮+10,326,016 B；200座10→100轮+3,817,472 B），小规模DOM及个别PSS增长量也增加；**不签“所有资源不增”**。方法与原始证据见 `qa/星陨之后/基地列表化.md`。
- 最小增强诊断也已退出0、两Chrome均关闭：闭合UI的DOM/监听器计数在100次各阶段稳定，新RSS末25轮+995,328 B由shared clean增加/private dirty下降组成，未复现原+10MB但根因仍NOT_ATTRIBUTED，不能覆盖旧证据。原4c逐cycle三内存指标600/600新版绝对值低于旧版；有限绝对预算改善不等于所有增长率或永久不增。
- 用户明确选择按整体预算验收（D-008）：本地/隔离候选通过，转awaiting_manual，RSS风险独立保留。提交前同一`pnpm check`复跑PASS、退出0，日志`qa-local/base-list-precommit-check.log`；复核运行库/PNG哈希与全部浏览器及资源实验一致。未操作玩家资料、未签发真实宿主，不能把候选就绪说成整体百倍或任务done。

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

- 本轮：兼容目录 `src/星陨之后/界面/基地全景/` 的React列表/工作单/职业页、共享 `共用/基地列表.ts` 与摘要/桥适配、运行库依赖指纹；删除Scene和空间布局，不重命名兼容入口。
- 对应14项展示/构建逻辑测试、8个隔离浏览器入口、列表化证据与README/源码约定；`package.json` 仅把两个新增浏览器脚本纳入 `qa:base`。完整文件清单以本次提交 diff 为准。
- `feature_list.json`、`DECISIONS.md`、`session-handoff.md`：任务、决策与重启路径。未修改 harness 检查链、依赖锁定、MVU schema 或游戏规则。

## 下一步 / Next steps

优先在用户指定的专用资料上按上表验证 `CARD-UX-NINE`。先核对 PNG 哈希与宿主版本，记录每条路径的实际结果，再依 QA README 处理签发。既有任务继续沿用各自的证据边界。

1. `CARD-BASE-LIST` 按用户确认的D-008整体预算留在awaiting_manual；使用同一PNG，在用户指定专用TauriTavern资料/连接执行列表化矩阵、真实扣料/退款/重开保存及长期资源。未安排前不自动连接、同步或写当前游玩档；不再无界追加隔离诊断。
2. `CARD-LOAD-PERFORMANCE` 等待用户安排专用 TauriTavern 验收：先确认脚本数据导入/再导出和停用读取，再测同一哈希 PNG 的冷暖缓存及首次历史/基地交互。不得自动操作当前游玩档。
3. 用户安排验收时，从 `CARD-BASE-ACCEPTANCE`
   的扣料、退款、重开保存开始，使用可消耗的专用资料与当前同一 PNG，实际记录每一步。
4. 完整首次玩家验收与发布继续按 `CARD-PLAYER-ACCEPTANCE`、QA README 和既有签发门槛执行。
