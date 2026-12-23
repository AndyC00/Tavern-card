# 会话交接

更新日期：2026-12-24

接续任务：CARD-SKILL-PREDEF-A

## 当前目标 / Current Objective

按批准方案完成 A 批，用户明确不做 B。A 仍 `in_progress`，下一轮继续补齐，不把本轮增量当完整交付。本轮将火系八阶“燎原天火”迁为 `3850+70×(阶-8)` 显式伤害基点，命中+6（成长+1）、自损4%标准生命、附加2层灼烧，体力/灵气为标准体力6%、标准灵气25%向上取整；八阶伤害84、自损9、耗14体27灵，十阶伤害基点3990、耗16体33灵。保留高费高伤和持续灼烧的终结定位，NPC在目标带灼烧时仍选择就绪爆炎。火球和爆炎为此前已迁的批准整数样例；其余逐招整数基点与稳定 ID、全效果、其余天赋、全路径投影及真人验收仍缺。

## 涉及文件 / Files

- 本轮涉及 `共用/觉醒技能.ts` 的燎原显式整数定义与统一报价，`工具/觉醒技能表.test.mjs`、`工具/战斗.test.mjs` 及重导出的 `qa/星陨之后/觉醒技能参数表.json/.md`；NPC仍经 `战斗判定.ts` 的共同报价与评分选招。记录见 `qa/星陨之后/觉醒技能.md`、`PROGRESS.md`。
- 已落地能力：门禁/新开局独立键、固定目录/熟练/训练/传承、阶位资源、来源分账与白名单连携；证据在[觉醒技能](qa/星陨之后/觉醒技能.md)。

## 阻塞 / Blockers

没有可消耗的专用 TauriTavern 资料，真机入口、改版后原生时序与跨日持久化为 `NOT_RUN`。旧局只做停写，不迁移/清档；夹具在内存升级结构2，不代表玩家旧档能迁移。批准全文可读副本位于被忽略的 `qa-local/approved-skill-plan.md`、`qa-local/approved-plan-readable.md`。

## 本轮验证 / Verification

`pnpm.cmd check` 全部通过，日志 `qa-local/skill-wildfire-check.log`：Harness 14/14，逻辑 660/660，QA 自检 30/30，基地素材 91/91，差异卫生通过，正式 PNG SHA-256 `eeb63bfdcaa5673c20fd77e5b3934de2f6359d1d00e1ffd729ed2cb9cf29d013`。定向 `qa-local/skill-wildfire-target.log` 覆盖八/十阶成长、费用、实际灼烧与自损；`qa-local/skill-wildfire-npc.log` 覆盖十阶NPC无灼烧选燎原、有灼烧选爆炎。

## 下次会话 / Next Session

1. 先读本文件、`PROGRESS.md`、`qa/星陨之后/觉醒技能.md`“未完成与验收边界”及 `git status`，保持单任务 `CARD-SKILL-PREDEF-A`。
2. 继续完整 A 批缺口，优先推进其余逐招整数基点、稳定 ID 与全套效果对接、其余可执行天赋、换系升降阶全路径投影边界；火球、爆炎、燎原已迁，但不代表其余目录或真人验收完成。不做 B 批或写入玩家进度。
