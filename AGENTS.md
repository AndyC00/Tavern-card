# Tavern-card 会话入口

本仓库是酒馆角色卡、前端和脚本的开发环境。当前核心为 `src/星陨之后/`；该卡使用自己的打包器。

## 用户约定

- 未经允许禁止自行增加 null check，禁止改变 reference assignment（引用赋值语义）。
- 修改代码后运行对应测试；失败时定位并修复，直到通过；不得修改测试来绕过失败。
- 有不确定或需要取舍的决策时询问用户，记录已确认结论；等待期间只推进不依赖该结论的工作。
- 不覆盖用户未提交改动；会话结束提交本次已完成的工作，不混入他人改动。

## 会话开始 / Startup Workflow

1. 读 [PROGRESS.md](PROGRESS.md) 的当前状态和“下一步”，再读 [DECISIONS.md](DECISIONS.md)。
2. 读 [feature_list.json](feature_list.json) 与 [session-handoff.md](session-handoff.md)，核对工作区
   `git status --short`。
3. 跑 `pnpm check` 确认一致状态。Windows PowerShell 如阻止 `pnpm.ps1`，使用 `pnpm.cmd check`。装有 make 时 `make check`
   等价。
4. 按下一步继续一个已有任务；需要选择新目标或改变玩法、范围、架构时先询问用户。基线失败先记录并定位，不把失败说成通过。

## 范围 / Scope

- One feature at a time：`feature_list.json` 最多一个
  `in_progress`；选定任务前检查 dependencies，完成以 acceptance 和 required_gates 为准。
- `src/星陨之后/AGENTS.md` 提供卡片源码、打包与变更联动规则；改该卡前先读。
- `qa/星陨之后/AGENTS.md` 提供验收边界；改 QA 或准备验收前先读。
- 其他项目的酒馆开发约定见
  [docs/tavern-development.md](docs/tavern-development.md)，按需读；示例与初始模板不自动套用到核心卡。
- 不因本地通过改写真实宿主验收结论。`awaiting_manual` 表示已有实现等待指定验收，不自动授权新功能或玩家存档写入。

## 验证入口 / Verification

- 首次安装：`pnpm install --frozen-lockfile`；Node 须提供现有打包链所用的
  `node:module.stripTypeScriptTypes`（本轮环境为 v24.22.1）。依赖不就绪时停止检查并说明原因，不跳过失败步骤。
- `pnpm check`：harness 状态校验及反例测试 → 串行 `pnpm build:card` → `pnpm test`（规则、正式 PNG、QA 自检）→
  `pnpm qa:base-assets` → `git diff --check`。失败立即返回非零。
- `./init.sh` 是相同检查的 Bash 入口；它不自动安装、启动宿主、发布或改写验收结果。
- 变更对应的浏览器与宿主验证见 [docs/harness.md](docs/harness.md)。`pnpm check`
  不执行真实客户端验收，也不代表整个仓库 lint/typecheck 全绿。

## 完成标准 / Definition of Done

- 变更满足当前任务 acceptance；相关测试和 `pnpm check` 均通过，失败自行定位修复，不降低断言。
- 每个 required_gates 均有本次版本的证据：命令、结果、记录位置；未执行写 `NOT_RUN`，不得用 mock 或历史结果签发当前版本。
- 交互改动补充玩家入口、操作、可见结果；发版沿用 `qa/星陨之后/README.md` 的同一 PNG 哈希及真实 TauriTavern 签发流程。
- 需要人工或宿主验证且尚未完成时，状态保持 `awaiting_manual`，列明剩余步骤；不可标 `done`。

## 会话结束 / End of Session

1. 更新 `feature_list.json` 的 status 和 evidence；`PROGRESS.md` 写当前状态、验证证据（Verification
   Evidence）与下一步（Next steps）。
2. 已确认的重要取舍追加到 `DECISIONS.md`，`session-handoff.md`
   写涉及文件、阻塞和可执行的下一步。事实集中记录，长历史链接到原文件。
3. 跑 `pnpm check`（或 `make check`）；检查最终 diff，提交本次已完成工作。检查或提交受环境阻止时如实交接，不声称完成。
4. 提交前检查暂存文件，提交后确认工作区状态；不要把忽略的导出、私人档案、密钥或本地验收录像加入仓库。
