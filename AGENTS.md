# Tavern-card 会话入口

核心卡为 `src/星陨之后/`，使用独立打包器。通用模板仅按需查[酒馆手册](docs/tavern-development.md)。

## 用户约定

- 保持代码简洁。未经允许不加 null check，不改变 reference assignment（引用赋值语义）。
- 遇到歧义、取舍、新目标或玩法、范围、架构变化，先用问题卡询问用户。等待时只推进不依赖答复的工作。
- 不覆盖用户未提交改动。修改后运行对应测试，失败先定位修复，不改测试绕过失败。

## 会话开始 / Startup Workflow

1. 读 [PROGRESS.md](PROGRESS.md) 和[最近交接](session-handoff.md)，核对 `git status --short`。
2. 运行 `pnpm harness:current` 查看 [feature_list.json](feature_list.json) 的进行项。按主题查[决策](DECISIONS.md)和该任务的证据。
   无进行项时按用户指定的目标查任务表，不自动开启新任务。
3. 从仓库根目录跑 `pnpm check`（Bash 可用 `./init.sh`）。基线失败先记录和定位，依赖未就绪时停止检查并说明原因。
4. One feature at a time。按下一步继续已有任务。检查 scope 和 dependencies，最多一个 `in_progress`。
   改卡前读[源码约定](src/星陨之后/AGENTS.md)，改 QA 或准备验收前读[验收约定](qa/星陨之后/AGENTS.md)。

## 验证与完成 / Definition of Done

- 使用 Node 26 和 pnpm，首次运行 `pnpm install --frozen-lockfile`。PowerShell 可用 `pnpm.cmd check`。
  `make check` 等价。检查含串行 `build:card`、`pnpm test`，完整顺序和补测见[验证矩阵](docs/harness.md)。
- 满足 acceptance，相关测试与 `pnpm check` 通过，required_gates 中每项都有本版命令、结果和记录位置才标 `done`。
- 交互改动记录玩家入口、操作和可见结果。按 [QA 流程](qa/星陨之后/README.md)用同一 PNG 在真实 TauriTavern 验收。
  本地、夹具及历史结果不能代签。缺人工验收保持 `awaiting_manual`，不自动授权新开发或玩家存档写入。

## 会话结束 / End of Session

1. 长期证据先写对应 QA 文档，再更新任务 status 和 evidence，未执行记 `NOT_RUN`。已确认决策按主题追加，编号唯一。
2. 每轮覆盖进度（最多 60 行）与交接（最多 40 行），同步更新日期和接续任务。进度只写当前状态、阻塞、验证摘要和下一步（Next steps）。
   交接只写本轮目标、文件、阻塞与接续动作。具体格式见[会话记录](docs/harness.md#会话记录)。
3. 重跑 `pnpm check`，审查差异和暂存文件，只提交本次已完成工作。排除忽略产物、私人资料、密钥和录像。
   提交后核对工作区。检查或提交受阻时如实交接。
