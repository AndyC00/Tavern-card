# 隔离浏览器与 TauriTavern 驱动

在根目录执行 `npm --prefix "qa/星陨之后/host" ci` 安装锁定的 playwright-core。浏览器需单独安装。

## 隔离 Chromium

设置 `CHROME_BIN` 为本机浏览器路径，先运行 `pnpm build:card`。以下命令使用夹具，不连接个人浏览器或 TauriTavern。输出见忽略目录 `qa-local/`。

- `pnpm qa:base` 依次跑 React 列表、Web Worker、管理操作、列表契约、职业编辑和[手机派工](../基地手机体验.md)。覆盖 2,000 座设施与 2,000 项工程、分页筛选、草稿和焦点、重新报价、过期拒绝、单次扣料、只读与清理。兼容文件名 panorama 指列表，禁用 WebGL 也要通过。
- `pnpm qa:base-assets` 检查 25 种蓝图的 91 张插画。素材和生成记录在 `src/星陨之后/界面/基地全景/`。

单独运行下表脚本用 `node qa/星陨之后/host/<文件名>`。

| 脚本 | 重点 |
| --- | --- |
| opening-browser.mjs | 正式开场、日期、同行者、聚落、表单错误与提交，分别测桥已就绪及延迟接入 |
| status-browser.mjs | 正文实体解码反例、直接挂载、页签操作、文本转义及手机停用，截图在 `status-dom/` |
| phone-browser.mjs | PNG 手机鼠标与触屏、拖动取消、服务 iframe 替换后重新读取 |
| resource-browser.mjs | 200 个折叠楼层、消息作用域、脚本和目录停用、版本重试及卸载，见[加载性能](../加载性能.md) |
| building-browser.mjs | 旧工程册 375px 布局、键盘输入和批量确认，截图在 `building-dom/` |
| base-art-browser.mjs | 离线 WebP 解码、透明背景、画廊和审阅图 |

## TauriTavern 引导开局（可选）

只覆盖真实 WebView 中陆知行「灾变前一天」开局、早期季线禁用和首幕底栏。首次无提示体验、导入、另一条路线、中断、存档和其他设备仍须按[玩家验收单](../玩家验收.md)实测。

1. 按 [QA 说明](../README.md)在专用资料导入同一 PNG。每次重启 `pnpm qa:model --scenario happy --port 8787`，使用普通叙事连接，关闭额外分析与自动续写。新建「星陨之后」聊天，保留默认姓名、无同行、地点空白。执行期间勿操作客户端。
2. 只使用明确指定、已启用调试的原生 WebView。专用 Chromium CDP 端点须绑定数字回环地址，仅含一个应用页，提供 `/json/list`、`/json/version` 和浏览器级 WebSocket。人工核实真实宿主后从列表复制该页的 `id` 和 `url`。无受支持的连接就手测，不探测默认端口或回退到桌面浏览器。
3. 将配置保存在 `qa-local/host.json`，替换示例值。路径可相对配置文件。手工核对导入版本，驱动只核验磁盘上的文件。仅在真实触摸设备可将 `mouse` 改为 `touch`，不模拟设备或视口。

```json
{
  "dedicatedQaProfile": true,
  "cdpEndpoint": "http://127.0.0.1:9222",
  "targetId": "填入目标 ID",
  "pageUrl": "http://tauri.localhost/",
  "clientVersion": "填入 TauriTavern 和 WebView 版本",
  "pngPath": "../src/星陨之后/导出/星陨之后.png",
  "pngSha256": "填入正式 PNG 的 64 位十六进制 SHA-256",
  "fixturePort": 8787,
  "input": "mouse",
  "artifactsDir": "./evidence"
}
```

运行 `pnpm qa:host --config qa-local/host.json`。退出码如下。

- **0 PASS**。恰好一次有效请求、一条开局消息和一条含「窗边的灰光落在木桌上。」的回复。开局页锁定并显示「设定已保存，第一幕已写入。」，无重试。第 2 楼唯一底栏显示第 0 天、陆知行、阴天，点背包可读负重。
- **1 FAIL**。已开始采集后检查失败。查看控制台列出的截图、Playwright 跟踪与 JSON，缺失采集也不能记为通过。
- **2 NOT RUN**。配置、依赖、目标、聊天或预检未就绪。

省略 `artifactsDir` 时输出到系统临时目录。用 `npm --prefix "qa/星陨之后/host" exec -- playwright-core show-trace "<trace.zip 路径>"` 本地查看，分享前检查页面与网络隐私。驱动断开后保留客户端，测试结束关闭模型和调试端点。
