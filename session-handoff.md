# 会话交接

## Current Objective

2026-12-16（Pacific/Auckland），手机基地决策与派工体验重构 `CARD-BASE-MOBILE` 已接入正式卡，本地和隔离浏览器验证完成，保留 `awaiting_manual`。本轮基线 `aa1a8b4`；提交以 `git log -1` 为准。

## Files

- `src/星陨之后/界面/基地全景/`：新增 `Home.tsx`、`Decision.tsx`、`home.css`、`lists.css`、`mobile.css`，调整 `App.tsx`、`Lists.tsx`、`index.tsx`、`model.ts`；保留 `ProjectDetails.tsx`、`Occupation.tsx` 和桌面四页签。
- `src/星陨之后/共用/基地列表.ts` 与摘要手机入口，`src/星陨之后/脚本/状态栏/人物与基地页.js`：今日要事定位与手机入口，仍只用既有可信服务。
- `src/星陨之后/工具/基地列表.test.mjs`、`qa/星陨之后/host/base-mobile-browser.mjs`、`qa/星陨之后/基地手机体验.md`：逻辑用例、正式 PNG 手机路径和玩家验收记录。
- `package.json` 仅把手机浏览器用例加入 `qa:base`；`PROGRESS.md`、`DECISIONS.md`、`feature_list.json` 和本文件保存本轮证据与交接。

## Verification Evidence

`node --test src/星陨之后/工具/基地列表.test.mjs` 11/11 通过。正式 PNG `src/星陨之后/导出/星陨之后.png` SHA-256 `37c7c53d9218cd3167a882b0e4ca01111fed1e70c0c25d1b76c5615da88f1837`；`CHROME_BIN=/usr/bin/google-chrome node qa/星陨之后/host/base-mobile-browser.mjs` 在 320/360/375/390/430 五档触屏与只读用例通过，`pnpm qa:base` 既有基地套件与新增手机用例通过。最终 `pnpm check` 结果见 `PROGRESS.md` 本轮记录。全部是隔离 Chromium，不是 TauriTavern。

## Blockers

专用 TauriTavern 同一 PNG 的真实入口、派工、回执和关闭重开保存验收为 `NOT_RUN`。未启动同步、未访问或改写玩家当前资料。此前版本的性能数据和真实宿主结论不移作本次证据。

## Next Session / Recommended Next Step

先读 `qa/星陨之后/基地手机体验.md` 并核对 `git status --short`。用户明确指定可消耗的专用 TauriTavern 资料和连接后，核对当前 PNG 哈希，按矩阵验证手机入口、预测中/只读、运营与施工派工、零人建造回执及关闭重开。未获得授权保持等待验收，不操作当前游玩档、不标 `done`。

## 历史交接存档（2026-12-15）

九项体验增强 `CARD-UX-NINE` 已完成本地及隔离验证，保持 `awaiting_manual`；前置修复提交为 `de0709e`。改动涉及共用显示偏好、服务恢复、基地摘要与列表、底部状态栏、手机、开局、基地全景、修炼服务以及线索更新规则；`pnpm check`、`pnpm qa:base` 及 opening、status、phone、resource 隔离浏览器检查通过。真实宿主未执行，玩家资料未访问。玩家路径与证据见 `PROGRESS.md` 的 CARD-UX-NINE 记录。

## 历史交接存档（2026-12-11）

2026-12-11 用户已批准并实施基地列表化方案：彻底移除伪3D地图，保留全部既有动作、React、91项插画、单Worker及可信服务/存档/引用语义。功能、同一构件资源对照及最小诊断完成；用户明确按整体预算验收（D-008），`CARD-BASE-LIST`转`awaiting_manual`。部分RSS增长未归因风险保留，不签永久不增或无泄漏。原加载性能及两项真实验收任务保持 `awaiting_manual`；不自动操作玩家资料。

### Last Updated

2026-12-11（Pacific/Auckland）。本次实施基线 `89dc5a3`，开始时工作区干净；完成提交以 `git log -1` 为准。

### Files

按顺序读 `PROGRESS.md`、`DECISIONS.md`、`feature_list.json`，从根 `AGENTS.md` 获取流程。原开发手册在
`docs/tavern-development.md`，完整验证矩阵在 `docs/harness.md`；改卡或 QA 时分别读目录内入口。

本次涉及兼容目录 `src/星陨之后/界面/基地全景/` 的React列表、详情、连续工作单和职业子页，共享展示投影/摘要/桥适配及递归构建指纹；删除Scene和空间布局。不重命名资源全局与兼容目录，不改引擎、schema或依赖锁。对应14项逻辑测试、8个浏览器入口及说明；`package.json` 仅扩展 `qa:base`。详细证据见 `qa/星陨之后/基地列表化.md`；决策 D-007。交付为忽略产物 `src/星陨之后/导出/星陨之后.png`，不提交 PNG、截图或本机日志。

### Verification Evidence

Node v26.13.1 `pnpm check` PASS：harness 7/7、逻辑432/432、正式PNG、QA自检28/28、素材91/91和diff；定向strict TypeScript/ESLint退出0。`pnpm qa:base` PASS，包括真实Worker、全部保留管理动作、列表契约及职业/上下文21/21。状态栏五模式、手机鼠标/触摸、200历史/停用手机/版本切换均通过。同一构件最终组合job退出0，日志与先红后绿说明见 `qa/星陨之后/基地列表化.md`。全部是本地/隔离宿主，不是TauriTavern。

用户确认D-008后提交前再次`pnpm check`退出0，记录`qa-local/base-list-precommit-check.log`；同一运行库/PNG双哈希未变。最终提交以`git log -1`为准，不把忽略构件/本机证据加入Git。

本版PNG v1.3、15,179,063 B，SHA-256 `86c672a5dcf84858e4e2366413061bc6ab16e11f66174082c53de64951be7280`；基地运行库6,928,531 B，SHA-256 `4c741601b6dcbc1c56517decc3e513ef081a050639a661835925222d1285ecbb`；资源版本 `a6bd72f6d955b0a2230fc0333bcc1ade895619c4a97ae0d90117adfd35e518d8`。旧候选2c979及更早数字只能作对应旧哈希历史，不能代签本版。4c两资源实验退出0、完整率100%、fixtures一致；见 `qa-local/base-list-resource-final-4c741601/observations.md`。搜索p95约34ms、空闲绘制0、工作单主滚动高368px；但RSS增长待归属，不能以较低绝对值覆盖这个疑点。

额外最小增强诊断已完成并收集job `bash-7f70fb312a314b73`，退出0、仅2次Chrome且全部关闭；新证据在`qa-local/base-list-retention-diagnostic-4c741601-smaps20/observations.md`。闭合DOM/监听器各阶段稳定，新增RSS末25轮约0.995MB且private dirty下降/shared clean增加；没有复现原+10MB，不推翻旧数据，根因仍NOT_ATTRIBUTED。原4c逐cycle600/600绝对heap/PSS/RSS低于旧、overshoot0，不代表增长率或永久预算通过。两轮有fixture Chrome/离线VM差异，分类不能回填。

### Blockers

无实现阻塞，整体预算口径由用户确认后browser门PASS；这不消除RSS风险：20座RSS末25轮+10,326,016 B、OLS554,196.5 B/次/R²0.851；200座10→100轮+3,817,472 B、OLS60,284.9/R²0.873，部分窗口高于旧，根因NOT_ATTRIBUTED。真实宿主仍NOT_RUN，不能标done。Node22缺测试API，请使用Node26.13.1。

停用手机时，仅保证最新/近五楼底栏独立；既有历史展开按钮仍依赖手机脚本。合成热版本测试不代表 Native 监听端到端通过。任何已授权监听需重启打包监听、重载同步扩展并核对 revision，不能把新资源混用旧 shell。

### Next Session / Recommended Next Step

1. 核对 `git status --short`，跑 `pnpm.cmd check`（Windows）或 `pnpm check`。
2. 4c两项资源实验及增强诊断均完成、全部job已收集/Chrome关闭。用户已确认D-008整体预算口径，不重复旧实验或无限扩展；若实现尚未提交，先完成最终检查与提交并核对同一哈希。
3. 保持 `CARD-BASE-LIST` 的`awaiting_manual`；专用TauriTavern验收按 `qa/星陨之后/基地列表化.md` 矩阵和QA README进行，不以组件数字宣称整体百倍或无泄漏。
4. 如安排真实验收，询问用户指定可消耗资料与目标连接，沿用加载性能、基地保存与首次玩家签发流程。未获授权不得启动同步或重导卡覆盖进度；新开发目标另行确认。
