# 《星陨之后》QA 约定

遵守根目录 `AGENTS.md`。先读本目录 `README.md`；用例与签发逻辑以现有验收单和 `report.mjs` 为准。

- `pnpm test:logic` 是规则和模拟事件回归；`pnpm qa:artifact` 核对重新打包的正式 PNG；`pnpm qa:selftest`
  校验 QA 工具自身。这三者都不能证明真实客户端按钮可用。
- `host/*-browser.mjs` 使用独立 Chromium 和夹具。`pnpm qa:base` 的真实 React/Pixi 与 Web
  Worker 回归仍属于隔离浏览器验证，不冒充 TauriTavern。
- `host/driver.mjs` 只按 `host/README.md` 使用已明确指定的专用 TauriTavern
  QA 连接，不探测私人资料、不自动启用调试或改用付费模型。
- 交互问题保留玩家入口可复现的失败用例，先失败再验证修复。不得删断言、改预期或降级宿主来绕过失败。
- 发版使用同一 PNG，记录 SHA-256、宿主/助手/MVU 版本及每项实际观察；沿用 `pnpm qa:release <报告>`。缺测或构件更换继续记
  `NOT RUN`。
- 本地配置、录像、截图、故障卡与签发报告置于忽略的
  `qa-local/`；共享进度只提交脱敏结论与证据位置。不要提交私人聊天、API 密钥、导出故障卡。
- `建设进度.md` 是先前实施和验收历史。`PROGRESS.md` 记录当前会话，`feature_list.json`
  跟踪剩余工作；不得以新 harness 覆盖历史未签发结论。
