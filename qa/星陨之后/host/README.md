# 隔离浏览器与 TauriTavern 驱动

在根目录执行 `npm --prefix "qa/星陨之后/host" ci` 安装锁定的 playwright-core。浏览器需单独安装。

## 隔离 Chromium

设置 `CHROME_BIN` 为本机浏览器路径，先运行 `pnpm build:card`。以下命令使用夹具，不连接个人浏览器或 TauriTavern。输出见忽略目录 `qa-local/`。

- `pnpm qa:base` 依次跑 React 列表、Web Worker、管理操作、列表契约、职业编辑和[手机派工](../基地手机体验.md)。覆盖 2,000 座设施与 2,000 项工程、分页筛选、草稿和焦点、重新报价、过期拒绝、单次扣料、只读与清理。兼容文件名 panorama 指列表，禁用 WebGL 也要通过。
- `pnpm qa:base-assets` 检查 25 种蓝图的 91 张插画。素材和生成记录在 `src/星陨之后/界面/基地全景/`，早期四张样图未保存原提示词。

单独运行下表脚本用 `node qa/星陨之后/host/<文件名>`。

| 脚本 | 重点 |
| --- | --- |
| opening-browser.mjs | 正式开场、日期、同行者、聚落、表单错误与提交，分别测桥已就绪及延迟接入 |
| status-browser.mjs | 正文实体解码反例、直接挂载、页签操作、文本转义及手机停用，截图在 `status-dom/` |
| phone-browser.mjs | PNG 手机鼠标与触屏、拖动取消、服务 iframe 替换后重新读取 |
| resource-browser.mjs | 200 个折叠楼层、消息作用域、脚本和目录停用、版本重试及卸载，见[加载性能](../加载性能.md) |
| building-browser.mjs | 旧工程册 375px 布局、键盘输入和批量确认，截图在 `building-dom/` |
| base-art-browser.mjs | 离线 WebP 解码、透明背景、画廊和审阅图 |

## Optional guided opening in TauriTavern

This check drives the **actual TauriTavern WebView** with normal pointer input. It covers one guided branch: switch the opening time, check the early 季伯常 route is disabled, submit the default 陆知行 opening from `灾变前一天`, and see the first reply and working MVU status bar. It is not an uncoached usability result or the full player gate.

### Prepare a disposable profile

1. Use a **dedicated TauriTavern QA profile** without personal chats or live model keys. Build/import the recorded card PNG, allow the card's regexes, enable Tavern Helper and all four card scripts, then open a **new chat** for the exact `星陨之后` character. Leave the default protagonist names, no companions, and the location blank. Do not interact with the client while the driver runs.
2. From the repository root, start a fresh fixture before each run:

   ```sh
   node "qa/星陨之后/model.mjs" --scenario happy --port 8787
   ```

   In the QA client, use the OpenAI-compatible custom base URL `http://127.0.0.1:8787/v1`, model `starfall-qa`, and dummy key `local-qa` if needed. Use the normal narration connection, and disable extra model analysis and automatic continuation for this one-turn scenario. Keep the fixture running.
3. On your supported QA build, expose the native embedded WebView's **browser-level Chromium CDP** on numeric loopback only. Your environment must provide `/json/list` and `/json/version`; a browser WebSocket is required, not a page-only socket. Keep exactly one app page on this dedicated endpoint. Inspect its `/json/list` yourself and copy the exact `id` and `url` for that page; verify that it is the real app, not Chrome running the Tavern web site. Use your build's debugging setup; this driver does not launch a WebView, enable debugging, change the profile, or probe any default endpoint.
4. Save a local configuration outside version control. Match `pngSha256` to the recorded artifact and import that same file. The driver can verify the bytes on disk, but the tester must confirm what was imported.

   ```json
   {
     "dedicatedQaProfile": true,
     "cdpEndpoint": "http://127.0.0.1:9222",
     "targetId": "COPY-THE-EXACT-TARGET-ID",
     "pageUrl": "http://tauri.localhost/",
     "clientVersion": "REPLACE with the tested TauriTavern version and WebView build",
     "pngPath": "/path/to/recorded-card.png",
     "pngSha256": "REPLACE with the recorded PNG's 64-character SHA-256",
     "fixturePort": 8787,
     "input": "mouse",
     "artifactsDir": "/path/to/local-qa-evidence"
   }
   ```

   Paths can be absolute or relative to the config file; omit `artifactsDir` to use the OS temp directory. Set `input` to `touch` only on a live WebView that reports touch capability. Touch uses CDP pointer events after a normal actionability check; there is no device, viewport, or touch emulation. The rest of the flow and assertions are identical.

### Run

```sh
node "qa/星陨之后/host/driver.mjs" --config "/path/to/host.json"
```

- **PASS (0):** one opening user message and one fixture reply (`窗边的灰光落在木桌上。`); the greeting locks with `设定已保存，第一幕已写入。` and no retry button. One reply status bar shows day 0, `陆知行`, and `阴天` on floor 2; tapping/clicking `背包` reveals its load readout. The fixture accounts for exactly one valid opening request.
- **FAIL (1):** a check failed after the intended fresh card/chat was identified and capture started. The driver writes a screenshot, Playwright trace, and JSON result when possible and prints their locations. Unavailable capture is reported, never counted as success.
- **NOT RUN (2):** no config, no safely identifiable supported Tauri CDP target, wrong starting chat, missing dependency, or incomplete preflight. No automatic alternative target or browser fallback is attempted. Run the relevant case manually if native CDP is unavailable. Neither `NOT RUN` nor the local driver unit tests are live evidence.

Use the bundled Playwright CLI locally to view `trace.zip`, for example `npm --prefix "qa/星陨之后/host" exec -- playwright-core show-trace "/path/to/trace.zip"`. Evidence may show everything rendered in the QA client and network details; inspect it before sharing. Shut down the QA fixture and debugging endpoint after testing. The driver disconnects without shutting down TauriTavern.

This does **not** test importing the PNG, native chrome outside the WebView, uncoached discovery, the later 季伯常 route, interruption/retry, save/load, longer gameplay, or visual/touch behavior on other hosts. Record these separately on the real client. For driver configuration/selection unit tests only, run `node --test "qa/星陨之后/host/driver.test.mjs"`.
