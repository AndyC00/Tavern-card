# Optional guided opening check in TauriTavern

This check drives the **actual TauriTavern WebView** with normal pointer input. It covers one guided branch: switch the opening time, check the early 季伯常 route is disabled, submit the default 陆知行 opening from `灾变前一天`, and see the first reply and working MVU status bar. It is not an uncoached usability result or the full player gate.

## 基地列表管理回归

`pnpm.cmd qa:base` 依次运行列表交互、真实 Web Worker、全部管理操作、最小列表契约与受控职业编辑检查，使用正式 React 列表运行时和建筑计算器，宿主为隔离夹具。覆盖 375px、430px 矮屏及桌面布局，2,000 座独立设施和 2,000 项工程、30行分页、搜索筛选、草稿及滚动恢复、重新报价、过期拒绝、单次扣料、只读与关闭清理，以及升级、修缮、工程调整、研究、通信、预警、账目、开局和迁移。断言无 canvas/地图、禁用 WebGL 时功能相同。`base-panorama-browser.mjs` 等文件名保留为兼容入口，不再测试相机。输出位于 `qa-local/base-panorama/` 等各脚本声明目录。

`pnpm.cmd qa:base-assets` 检查 25 种蓝图的全部 91 张等级插画、独立路径、独立文件内容及文件完整性；`node qa/星陨之后/host/base-art-browser.mjs` 解码全部离线 WebP、检查透明背景并生成 `gallery.html` 和审阅图。列表、详情及升级对比仍保留原插画。素材与实际保存的提示词在 `src/星陨之后/界面/基地全景/`；早期四张样张的原始提示词未保存，清单对此有明确标注。

手机与正文入口另外运行 `phone-browser.mjs` 和 `status-browser.mjs`，检查正式打包内容及热更新。以上独立 Chromium 检查均不自动签发真实 TauriTavern 验收。

`CHROME_BIN=/path/to/chrome node qa/星陨之后/host/resource-browser.mjs [正式PNG路径]` 使用真实消息 iframe 验证 200 个关闭历史楼层不读取大模板，展开/近楼层只读一次卡内资源，原消息编号/执行域保持，手机与所属文件夹停用时近楼层仍能使用底栏，以及版本失败重试、按点击加载管理列表、`pagehide` 取消等待和合成 v1→v2 隔离。它不执行停用手机的代码；历史事件由夹具派发，未新增停用时的玩家展开按钮；脚本树/状态接口是夹具，不证明真实助手会保留导入数据或返回停用项。完整本地结果与人工剩余项见 [加载性能记录](../加载性能.md)。

## Local packed-greeting regression (not a client sign-off)

From the repository root, `pnpm build:card` then `node "qa/星陨之后/host/opening-browser.mjs"` tests the PNG greeting in a fresh isolated Chromium iframe, first with a ready test bridge and again with a missing then late-arriving bridge. Set `CHROME_BIN` if your Chromium executable is not `google-chrome`. It covers the real dossier, date buttons, settlement dropdown (change to 庇护所 and back), adding a companion, visible feedback when the host is missing, and one launch from the default dossier. It never attaches to personal browser sessions. The chat/MVU bridge and first reply are fixtures, so this does **not** establish that TauriTavern can import the PNG or generate a model reply. Use the native check below for that host, or the player checklist.

## Prepare a disposable profile

`node qa/星陨之后/host/status-browser.mjs` 检查正式PNG中的完整底部状态栏：用真实DOM回放代码块实体解码，先重现旧版 `&#39;` 造成的语法错误，再验证修复版的日期、八个页签、实际鼠标切页及状态文字的HTML转义。使用独立临时Chromium，`CHROME_BIN` 指定本机浏览器；MVU桥为夹具，服务保持未就绪以检查UI不会等待后台才能启动。截图写入 `qa-local/status-dom/`。此检查不连接TauriTavern，不能代替真实客户端验收。

建筑界面另有 `node qa/星陨之后/host/building-browser.mjs`：用独立临时 Chromium 检查375px布局、真实键盘输入、批量报价及确认。纯计算器来自源码，宿主桥为夹具，结果和截图写入忽略目录 `qa-local/building-dom`；此检查不连接个人浏览器，也不作为 TauriTavern 或 PNG 导入通过记录。Windows 可先设置 `CHROME_BIN` 为已安装的 Chrome/Edge 路径。

`node qa/星陨之后/host/phone-browser.mjs [正式PNG路径]` 从正式 PNG 读取完整手机脚本及其单份静态资源，在独立 Chromium 中检查桌面鼠标与375px触屏的点击定位、手动拖动、取消手势，以及后台服务 iframe 被卸载并替换后的基地内容。宿主桥和建筑服务为夹具；旧 iframe 会真实销毁，以复现失效服务的 `getContext` 报错，不作为 TauriTavern 验收记录。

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

## Run

From the repository root, install the pinned driver dependency separately; this does not install or launch a test browser:

```sh
npm --prefix "qa/星陨之后/host" ci
node "qa/星陨之后/host/driver.mjs" --config "/path/to/host.json"
```

- **PASS (0):** one opening user message and one fixture reply (`窗边的灰光落在木桌上。`); the greeting locks with `设定已保存，第一幕已写入。` and no retry button. One reply status bar shows day 0, `陆知行`, and `阴天` on floor 2; tapping/clicking `背包` reveals its load readout. The fixture accounts for exactly one valid opening request.
- **FAIL (1):** a check failed after the intended fresh card/chat was identified and capture started. The driver writes a screenshot, Playwright trace, and JSON result when possible and prints their locations. Unavailable capture is reported, never counted as success.
- **NOT RUN (2):** no config, no safely identifiable supported Tauri CDP target, wrong starting chat, missing dependency, or incomplete preflight. No automatic alternative target or browser fallback is attempted. Run the relevant case manually if native CDP is unavailable. Neither `NOT RUN` nor the local driver unit tests are live evidence.

Use the bundled Playwright CLI locally to view `trace.zip`, for example `npm --prefix "qa/星陨之后/host" exec -- playwright-core show-trace "/path/to/trace.zip"`. Evidence may show everything rendered in the QA client and network details; inspect it before sharing. Shut down the QA fixture and debugging endpoint after testing. The driver disconnects without shutting down TauriTavern.

This does **not** test importing the PNG, native chrome outside the WebView, uncoached discovery, the later 季伯常 route, interruption/retry, save/load, longer gameplay, or visual/touch behavior on other hosts. Record these separately on the real client. For driver configuration/selection unit tests only, run `node --test "qa/星陨之后/host/driver.test.mjs"`.
