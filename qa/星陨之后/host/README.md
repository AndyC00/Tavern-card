# 隔离浏览器回归

本目录保留真实界面在 Chromium 中的回归，宿主与 MVU 由夹具提供。脚本不连接现有浏览器或 TauriTavern。真实宿主按[开发验证](../README.md#真实宿主检查与记录)手测。

根目录执行 `npm --prefix "qa/星陨之后/host" ci` 安装锁定的 playwright-core。另需本机 Chrome/Chromium，设置 `CHROME_BIN`；PowerShell 示例：

```powershell
$env:CHROME_BIN = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
pnpm.cmd build:card
node qa/星陨之后/host/opening-browser.mjs
```

脚本从根目录执行，输出在忽略的 `qa-local/`。浏览器或依赖缺失时记 `NOT_RUN`，不可复用旧结果。不要并行重建同一打包缓存。

| 命令或脚本 | 独有覆盖 |
| --- | --- |
| `pnpm qa:base` | 六个基地脚本串行运行：列表与 2,000 设施/2,000 工程、真实 Worker、管理动作、最小桥契约、职业编辑、手机派工 |
| `opening-browser.mjs` | 正式 PNG 表单、日期、同行者、AI 基地描述、错误焦点与提交，桥已就绪及延迟接入 |
| `status-browser.mjs` | 实体解码反例、五种挂载/停用模式、页签与转义、搜刮分类和手补晶核、真实服务生成的同行战报与窄屏 |
| `items-browser.mjs` | 正式 PNG 的物品界面及实际结算服务，900px/375px下分解、空间装备、多选入队顺序、取消、盲铸及用药消息 |
| `phone-browser.mjs` | PNG 手机鼠标/触屏、拖动取消、服务 iframe 替换；图片、身体同步、NPC 删除、女性外貌七栏与编辑用例分别在 `phone-*-cases.mjs` |
| `resource-browser.mjs` | 200 折叠楼层零读取、消息作用域、停用脚本/目录、资源版本重试与卸载 |
| `building-browser.mjs` | 仍保留的旧工程册 375px 布局、键盘输入和批量确认 |
| `base-art-browser.mjs` | 离线 WebP 解码、透明背景、画廊和审阅图 |

单独执行使用 `node qa/星陨之后/host/<脚本名>`。`qa:base` 中 panorama 是兼容文件名，当前测试 React 列表并禁用 WebGL，不代表旧地图仍在运行。

`source-bundle.mjs` 让夹具读取正式 TS 模块并保留依赖作用域与别名；其自检归入 `pnpm qa:selftest`。PNG 界面测试前须重建正式卡；源码模块夹具通过不等于已验证当前导出字节。
