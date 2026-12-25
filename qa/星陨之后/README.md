# 《星陨之后》玩家 QA

**签发目标为 TauriTavern。** 首次玩家只看[玩家验收单](玩家验收.md)中 OPEN-01 的引语。观察员先记录独立尝试，再做引导复测。

## 准备环境

1. 根目录执行 `pnpm check`，记录正式 PNG 的 SHA-256、构建提交和版本。按[验证矩阵](../../docs/harness.md)补测。逻辑、PNG 静态检查、QA 自检和隔离 Chromium 的结果分开记录，均不能代签。
2. 只在独立的 TauriTavern 测试资料中导入该版 `src/星陨之后/导出/星陨之后.png`。启用酒馆助手、卡内正则和四个脚本。记录客户端、助手及 MVU 版本，确认远程依赖可用。禁用额外剧情插件，不使用私人聊天、真实密钥或付费回退。
3. 运行 `pnpm qa:model`。客户端使用 OpenAI 兼容自定义接口 `http://127.0.0.1:8787/v1`，模型 `starfall-qa`，需要密钥时填 `local-qa`。只绑定回环，跨机用专用隧道。每次独立故障测试前重启对应模式，结束按 Ctrl+C。首次请求延迟用 `--scenario pause-first`，首轮报错用 `--scenario fail-first`。
4. 建立本地忽略目录 `qa-local/`，生成报告和故障卡。两个命令都要求新路径。故障卡仅供隔离测试，禁止分发或覆盖正式卡。

```sh
pnpm qa:report qa-local/验收记录.md
pnpm qa:variants src/星陨之后/导出/星陨之后.png qa-local/故障卡
```

## 验收与签发

- 按[玩家验收单](玩家验收.md)和[建筑验收单](建筑验收.md)实测。正向 7 项和 BLD-01 至 BLD-12 均须 `PASS`。两项 NEG 先测正常卡再测故障卡，只有看到指定故障才填 `DETECTED`。缺测、依赖未就绪或更换构件时不得签发。
- 逐项写实际所见，失败附最后成功步骤和脱敏截图或录像。运行 `pnpm qa:release qa-local/验收记录.md` 复查本地测试、三份构件指纹和报告。可选的[宿主驱动](host/README.md)只测一次引导开局。
- 进阶用例用[青竹合成聊天](fixtures/advanced-gameplay.jsonl)。初始状态在助手当前备选的 `variables[swipe_id].stat_data`。结构与结算可用 `node --test qa/星陨之后/fixture.test.mjs` 单测。

## 按任务查验

按[任务表](../../feature_list.json)的 `evidence.record` 和任务 ID 查版本记录。历史结果仅适用于该版。

- [开局](开局验证.md)、[建设与仓储](建设进度.md)、[建筑插画](建筑插画验证.md)、[构件与同步](构件与同步.md)、[Harness](Harness验证.md)。
- [材料抵建材](材料抵建材.md)记录分类材料不限名称/单位抵建材的口径与复现验证；[仓储基础周转量](仓储基础周转量.md)记录基础仓容调整。
- [GitHub 人物图片](GitHub人物图片.md)记录动态目录、头像、本地相册兼容及失败降级。
- [列表与工作单](基地列表化.md)、[手机派工](基地手机体验.md)、[加载性能](加载性能.md)、[七项定向修复](定向修复验收.md)、[九项体验](九项体验.md)保留专项复测路径。
- `pnpm qa:economy` 对照四种人口规模的 14 日经济。模型越权夹具用 `--scenario building-attack`，发送 `星陨QA建筑攻击01` 至 `13`，分别核对合法天气和非法写入。
