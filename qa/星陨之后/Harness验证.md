# Harness 验证

下列记录只覆盖本地检查和注明的隔离浏览器。真实玩家验收未签发。

| 任务 | 验证结果 | 历史详情 |
| --- | --- | --- |
| HARNESS-001 · 12-05 | 修复 Windows 冷缓存并发写入后 `pnpm.cmd check` 通过。也是 CARD-BASE-ACCEPTANCE、CARD-PLAYER-ACCEPTANCE 的本地基线 | `git show ba2840c:PROGRESS.md` |
| HARNESS-002 · 12-17 | 恢复空交接，`pnpm check` 和 `CHROME_BIN=/usr/bin/google-chrome pnpm qa:base` 清理前后均通过，PNG 相同 | `git show 8651511:PROGRESS.md` |
| HARNESS-003 · 12-20 | 新增 6 项先失败，修复后 `pnpm.cmd check` 通过，Harness 14/14。原 18 项仅迁移 28 处 record，`pnpm.cmd harness:current` 仅显示标准开局 | `git show 2a1bb0b:qa/星陨之后/Harness验证.md` |
| HARNESS-004 · 12-20 | `pnpm.cmd check` 通过，QA 自检 29/29。用 Node 对照 `report.mjs` 和旧提交，21 项签发用例、7 项 FIX、9 项体验、23 个历史哈希均保留，本地链接有效 | 精简前见 `2a1bb0b` |

HARNESS-001 的 PNG SHA-256 为 `b1a8528d482b795b2de00127c9cb6c4ac10654d99f1b77c3a5cd53ef7656b893`。HARNESS-002 与[手机派工](基地手机体验.md)同版，SHA-256 为 `37c7c53d9218cd3167a882b0e4ca01111fed1e70c0c25d1b76c5615da88f1837`。
