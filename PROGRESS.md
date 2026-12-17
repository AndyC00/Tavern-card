# 项目进度

## 当前状态 / Current State

- `ART-BASE-ICON-STUDY` 已完成。用户选定 [I 版透明底写实图标](docs/建筑图标选稿/I.png)，保留现代老街建筑和末世后的手工改建痕迹（D-013、D-014）。角色卡的 25 类建筑、91 张正式插画未变。
- 更新日期 / Last Updated 2026-12-17。女仆可为新增的 14 类开放建筑补位，酒馆和妓院保留原专属职业（D-012）。`CARD-MAID-STAFFING` 与此前 7 项卡片任务均为 `awaiting_manual`。

## 验证证据 / Verification Evidence

- 图标选稿使用 Node v26.13.1，`pnpm check` 通过。隔离 Chromium 打开选稿页，6 张旧图及 9 张样稿均解码，九个原图链接可用。320、390、1320 像素视口切换三档尺寸，无横向溢出。I 版六格的透明像素比例约 25% 至 59%。结果见本地 `qa-local/starfall-modern-54.png` 等尺寸对照。真机宿主为 `NOT_RUN`。
- 当前候选 `src/星陨之后/导出/星陨之后.png` SHA-256 为 `7e3f3453be1f5fd98ec27e8a02ad5bb77d0418e62dd5d210826884e22ebbf6f5`。目录报价版本 4，存档格式未变。
- Node v26.13.1 下 `pnpm check` 通过。目录、派工和两套界面定向回归从 7 项失败到 54/54 通过。`node --test qa/星陨之后/fixture.test.mjs` 5/5 通过，含旧报价拒绝与模拟重开后混派保存。
- `CHROME_BIN=/usr/bin/google-chrome pnpm qa:base` 通过，含研究院 2 名研究员与 1 名女仆共同运营、五档手机与只读。`node qa/星陨之后/host/building-browser.mjs` 旧工程册通过。隔离 Chromium 结果不签发宿主。

### 历史基线

- HARNESS-002 的 `pnpm check` 和 `pnpm qa:base` 均通过。原始命令、构件和环境见 `git show 8651511:PROGRESS.md`。
- 历史证据来自 `git show ba2840c:PROGRESS.md`。12-05 的 `pnpm.cmd check` 通过（HARNESS-001 和两项验收的本地基线）。12-15 修复 Windows 路径和结算回归后同命令通过（CARD-BODY-DELTA，`de0709e`）。两次均未签发真实宿主。

## 下一步 / Next steps

选稿已结束。后续制作分级插画时以 [I 版和取材说明](docs/建筑图标选稿/README.md)为准。

待用户指定专用资料，按[建筑验收 BLD-04](qa/星陨之后/建筑验收.md)核对女仆补位。其他任务沿用各自证据，换版重新取证。
