# 项目进度

## 当前状态 / Current State

- 2026-12-20 `CARD-STANDARD-START` 进行中。标准开局计算与四档日结测试已完成，待接入玩家入口。

- 2026-12-20 `OPS-TAURI-LIVE` 已接入正在运行的 TauriTavern，后台监听首次发布 `2550bb42`，客户端已应用。未改卡片源码。

- 2026-12-20 `CARD-REMOVE-RESIDENTS` 已移除聚落固定居民名单，重新打包并通过本地和浏览器检查。真实宿主待验，状态为 `awaiting_manual`。

- 2026-12-20 `CARD-STORAGE-WARNING` 已打包，状态为 `awaiting_manual`。管理基地的桌面设施首页、手机营地和两端账目显示仓容提醒。未改库存、日结、存档或领取逻辑。

- 2026-12-20 基地日账排查。模拟跨日可复现采集站有产出而食物净额为零，未发现产量漏记。按用户要求保留显示和公式。真实存档原因待确认。

- 2026-12-18 按用户要求从最新源码重新导出 `src/星陨之后/导出/星陨之后.png`（v1.3，16,853,763 字节）。本轮仅导出和记录本地验证，人工验收状态仍为 `awaiting_manual`。
- `ART-CAFE-TAVERN-WELCOME` 完成。女仆咖啡厅和酒馆各三级共六张图标已替换。迎客人物随升级从一人增加到三人，保留原店面和各级扩建特征。未改派工、交互或存档。
- `ART-BROTHEL-WELCOME` 完成。妓院三张图标已替换，保留门前挑帘、逐级增加阳台招手与侧门持扇迎客。未改派工、交互或存档。
- `ART-BASE-ICONS` 已按 [I 版](docs/建筑图标选稿/I.png) 原位替换全部 25 类、91 张分级图标（D-013 至 D-015）。保留现代老街建筑和手工改建痕迹。仅更新美术和素材说明。
- 更新日期 / Last Updated 2026-12-17。女仆可为新增的 14 类开放建筑补位，酒馆和妓院保留原专属职业（D-012）。`CARD-MAID-STAFFING` 与此前 7 项卡片任务均为 `awaiting_manual`。

## 验证证据 / Verification Evidence

### 2026-12-20 标准聚落开局

- 核心计算阶段 `pnpm.cmd check` 通过，471 项逻辑、8 项 Harness、29 项 QA 自检和 91 张插画通过。建筑开局测试四档先失败，接入计算后均在第六天缺粮、第八天缺水。第三天补岗开工、第五天派工后模拟至第十四天无短缺或待领。开局浏览器与真实宿主为 `NOT_RUN`。

### 2026-12-20 TauriTavern 实时同步

- `pnpm.cmd check` 通过。单跑 `node --test src/星陨之后/工具/TauriTavern监听.test.mjs` 8/8 通过，含新增文件触发重新发布。
- 原位更新本地同步扩展，重载客户端后运行 `node src/星陨之后/工具/TauriTavern/监听.mjs`。构建与发布的 revision 均为 `2550bb42795535c78fb77c8379cd116e237cd46705cbb2122d813100a3f7a4fa`。回读客户端角色 PNG 的 chara、ccv3 两份数据，开场白、4 个脚本正文、6 条正则替换文本及静态资源与源码一致。绑定世界书 110/110 条正文按 ID 匹配。
- 临时空文件创建和移除时后台进程均有活动，输出不变时未重复发布。日志和进程号见本机 `src/星陨之后/导出/tauritavern-watch.*`。玩家交互验收为 `NOT_RUN`。

### 2026-12-20 移除聚落固定居民名单

- Node v26.13.1 下 `pnpm.cmd check` 通过，含 8 项 Harness、466 项逻辑、29 项 QA 自检、正式 PNG 检查和 91/91 张插画。原有自填同名人物及关系测试通过。PNG SHA-256 为 `89ba3b6046f94e25ae7dab5410009b8344ea93bf694c467457377bfa14408e00`。
- 用临时 Node 脚本调用 `readCardPng`，相对公共仓提醒版移除 ID 58 后剩 110 个唯一 ID。新卡不含九名预设居民姓名、二仓或配角池引用。比对整卡 JSON，复算日程变动引起的脚本资源版本号，除该版本号、删除项和确认的文案外数据一致。
- 指定 Chrome 159 运行 `node qa/星陨之后/host/opening-browser.mjs`。沙箱内创建浏览器上下文超时，改用沙箱外隔离配置后两种接入时序均通过。打开开局页，切换日期、添加同行者、查看档案并提交，表单显示一名同行者，提交后出现一条用户消息。TauriTavern 为 `NOT_RUN`，未操作玩家档。

### 2026-12-20 公共仓提醒

- `pnpm.cmd check` 通过，8 项 Harness、466 项逻辑、29 项 QA 自检、正式 PNG 和 91/91 素材通过。PNG SHA-256 为 `13f25b817265c62f27facc3750d4ce4b9a738a09e81af447994f7d2b713d5974`。
- 旧版 `base-actions-browser.mjs` 新用例找不到仓容提醒。修改后 `pnpm.cmd qa:base` 通过。桌面开管理基地检查用量 180/200 份时产水 20 无警告，190/200 时预计 10 份水无法入库，200/200 时区分待领食物 12 份与预计溢出水 20 份。正式 PNG 手机夹具 320×568 在营地和账目核对满仓 400/400 份、当前待领 0 份及预计食物 12 份无法入库。真实宿主为 `NOT_RUN`。

### 2026-12-20 建筑产耗与采集站日账

- Node 26 下执行 `pnpm.cmd check` 通过。另用临时 Node 脚本逐级调用建筑预览和日结。25 类共 91 级中，85 个开放等级在民心 60、满员、足料时运行，产出与目录相符，入库加待领等于实产。逐级暂停、适用时缺员或断供，均未产出或扣料。另 6 个锁定等级未运行。
- 复用 `结算流程.test.mjs` 的打包脚本环境，迁移一级采集站，派两名食物收集人员，推进 1440 分钟。空仓时产出 12 份，12 人消耗后净额 0，6 人消耗后净额和库存均为 6。建材占满 200 份仓容时，12 份转待领，入库与净额均为 0，12 人缺粮 12 份。
- 浏览器与真实宿主为 `NOT_RUN`。本轮未写玩家档，未改代码。

### 2026-12-18 最新源码导出

- Node v26.13.1 下执行 `pnpm.cmd check` 通过，包含专用 `build:card`、8 项 Harness 测试、466 项逻辑测试、正式 PNG 检查、29 项 QA 自检与 91/91 素材检查。
- 正式 PNG SHA-256：`cbaf0786ba998017eb9f58741b753f68abd8cbb1e7702d5f5bef22a16ab1187e`；尺寸 1024×1536，卡片版本 v1.3，内含 4 个脚本与 6 条正则。
- 本次未执行浏览器、真实 TauriTavern 或签发验收，均为 `NOT_RUN`。历史验收记录不签发本次构件。

### 女仆咖啡厅与酒馆迎客版本

- 女仆咖啡厅与酒馆迎客版 `src/星陨之后/导出/星陨之后.png` SHA-256 为 `ee3400fb041ee1d8179ae2d4d02663331f407d9ab236ef75a4e5889f5cfaa36b`。Node v26.13.1 下 `pnpm check` 通过。`readCardPng` 核对 91/91 张 WebP 已内嵌，相对 `1dcbec1` 仅这两家店的六张图标有变化。
- D-017 两组均首轮成功，重试 0 次。核对 [生成记录](src/星陨之后/界面/基地全景/illustration-prompts.json) 与生成前固定的提示词、参考图、生成原图和分级图集哈希一致。咖啡厅提示词 SHA-256 为 `b1fb8945608b25a7eec80f724dbd6122a62b9fbbc5c8f05d6a67bd8e16764ad0`，酒馆为 `b4f02fac2c11be663f8988a608ee3717b702072e99b0e5e5a990a074d1ae75dd`。
- `CHROME_BIN=/usr/bin/google-chrome node qa/星陨之后/host/base-art-browser.mjs` 91/91 通过。审阅画廊首屏及本地 `qa-local/welcome-maid-cafe/preview.png`、`qa-local/welcome-tavern/preview.png` 四档尺寸，54 像素下楼上人物手势较小。真实宿主 `NOT_RUN`。

### 妓院迎客版本

- 迎客版本 `src/星陨之后/导出/星陨之后.png` SHA-256 为 `c70be1956c2eb46ae4779ccb668d2ca2b7020490b584325809aaf707e05d1828`。Node v26.13.1 执行 `pnpm check` 通过。`readCardPng` 核对内嵌 91/91，相对 `08bebe3` 只改动三张妓院 WebP。D-016 固定提示词首轮成功，重试 0 次，生成记录中提示词 SHA-256 为 `9de37c0796ae4c89db7d30776e8c25989eb6b6a7a4f7d838b9443d2ee81e0713`。
- `CHROME_BIN=/usr/bin/google-chrome node qa/星陨之后/host/base-art-browser.mjs` 91/91 通过。本地 `qa-local/entrance/preview.png` 对照 344、120、74、54 像素，最小尺寸下阳台人物手势较小。真实宿主 `NOT_RUN`。

### 全套插画版本

- `08bebe3` 导出 PNG SHA-256 为 `ee8dd3913d7c3848f742c7cea5b7b2afabc93180eb0fe9891c5b8abf3e1162a4`。Node v26.13.1 执行 `pnpm check` 通过。用 `readCardPng` 解出卡片，逐项确认 91 份 WebP 的完整 Base64 均已内嵌，生成记录和裁切范围齐全。
- `CHROME_BIN=/usr/bin/google-chrome node qa/星陨之后/host/base-art-browser.mjs` 通过，91 张均可解码、384px 方形且含透明像素。审阅 `qa-local/icon-production/page0.png` 至 `page4.png` 五页全等级图，核对原建筑和扩建特征。可重新生成 `qa-local/base-panorama/gallery.html`。无交互改动，真实宿主 `NOT_RUN`。

### 选稿与派工版本

- 图标选稿使用 Node v26.13.1，`pnpm check` 通过。隔离 Chromium 打开选稿页，6 张旧图及 9 张样稿均解码，九个原图链接可用。320、390、1320 像素视口切换三档尺寸，无横向溢出。I 版六格的透明像素比例约 25% 至 59%。结果见本地 `qa-local/starfall-modern-54.png` 等尺寸对照。真机宿主为 `NOT_RUN`。
- 替换前派工版本 SHA-256 为 `7e3f3453be1f5fd98ec27e8a02ad5bb77d0418e62dd5d210826884e22ebbf6f5`。目录报价版本 4，存档格式未变。
- Node v26.13.1 下 `pnpm check` 通过。目录、派工和两套界面定向回归从 7 项失败到 54/54 通过。`node --test qa/星陨之后/fixture.test.mjs` 5/5 通过，含旧报价拒绝与模拟重开后混派保存。
- `CHROME_BIN=/usr/bin/google-chrome pnpm qa:base` 通过，含研究院 2 名研究员与 1 名女仆共同运营、五档手机与只读。`node qa/星陨之后/host/building-browser.mjs` 旧工程册通过。隔离 Chromium 结果不签发宿主。

### 历史基线

- HARNESS-002 的 `pnpm check` 和 `pnpm qa:base` 均通过。原始命令、构件和环境见 `git show 8651511:PROGRESS.md`。
- 历史证据来自 `git show ba2840c:PROGRESS.md`。12-05 的 `pnpm.cmd check` 通过（HARNESS-001 和两项验收的本地基线）。12-15 修复 Windows 路径和结算回归后同命令通过（CARD-BODY-DELTA，`de0709e`）。两次均未签发真实宿主。

## 下一步 / Next steps

确认标准开局的玩家入口、自填人口规则，接入并验证正式 PNG。

监听停止或电脑重启后，按[实时开发说明](src/星陨之后/README.md#在-tauritavern-中实时开发)重新启动单个监听进程。

在指定的 TauriTavern 专用资料导入本版 PNG，确认世界书无 ID 58，开局心上人提示显示甲、乙，自填同名同行者与关系后保存并重开核对。

在指定的 TauriTavern 专用资料用同一 PNG 验证[建筑验收 BLD-08](qa/星陨之后/建筑验收.md)。

若继续追踪原例，核对同一天的岗位与施工明细、口粮人数、公共仓和待领产出，区分历史日账和次日预测。

待用户指定专用资料，按[建筑验收 BLD-04](qa/星陨之后/建筑验收.md)核对女仆补位。其他任务沿用各自证据，换版重新取证。
