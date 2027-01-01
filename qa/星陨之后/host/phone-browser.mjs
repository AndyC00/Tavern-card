// Packed phone script in real Chromium frames. The host/service bridge is simulated;
// this checks detached-frame services and pointer behavior, not native Tauri acceptance.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { gameplayRows, withBrowser } from './browser-fixture.mjs';
import { defaultPngPath, readCardPng } from '../artifact.mjs';
import { 建筑蓝图表 } from '../../../src/星陨之后/共用/建筑目录.ts';
import { 安装图片夹具, 验证人物图片 } from './phone-images-cases.mjs';
import { 验证身体计数同步 } from './phone-state-cases.mjs';
import { 验证NPC删除 } from './phone-npc-cases.mjs';
import { 验证女性外貌 } from './phone-appearance-cases.mjs';

const card = readCardPng(await readFile(process.argv[2] ?? defaultPngPath)).card.data;
const scripts = card.extensions.tavern_helper.scripts;
const script = scripts.find(x => x.name.endsWith('状态栏')).content;
const rows = await gameplayRows();
// 本套验证可写新版手机。旧版停写由 resource-browser 的独立场景覆盖。
for (const row of rows) if (row.variables?.[0]?.stat_data) row.variables[0].stat_data.全局.结构版本 = 2;
// The fixture contains only the player, so the phone opens directly on the base page.
const lodash = await readFile(createRequire(import.meta.url).resolve('lodash/lodash.js'));
function installBridge() {
  window._ = parent._;
  Object.defineProperty(window, 'SillyTavern', { get: () => parent.SillyTavern.getContext() });
  Object.defineProperty(window, '星陨之后_建筑', { get: () => parent.星陨之后_建筑 });
  Object.defineProperty(window, '星陨数值编辑', { get: () => parent.星陨数值编辑 });
  Object.assign(window, {
    getLastMessageId: () => parent.rows.length - 1,
    getCurrentCharacterId: () => 'isolated-phone.png',
    getScriptTrees: options => {
      if (options.type !== 'character') throw Error('Unexpected script scope');
      parent.__resourceReads++;
      return structuredClone(parent.scripts);
    },
    getVariables: ({ type, message_id }) => {
      parent.__phoneReads++;
      return type === 'message' ? structuredClone(parent.rows.at(message_id)?.variables?.[0] ?? {}) : structuredClone(parent.__chatVariables ?? {});
    },
    replaceVariables: (数据, { type, message_id }) => {
      if (parent.__rejectNPCWrite) throw Error('fixture write rejected');
      if (type === 'message' && parent.__rejectNPCMessageWrite) throw Error('fixture message write rejected');
      if (type === 'message') parent.rows.at(message_id).variables[0] = structuredClone(数据);
      else parent.__chatVariables = structuredClone(数据);
    },
    eventEmit: async (event, ...args) => { for (const f of parent.__phoneEvents[event] ?? []) await f(...args); },
    getChatMessages: id => {
      const r = parent.rows.at(id);
      return r
        ? [
            {
              message_id: id,
              message: r.mes,
              role: r.is_user ? 'user' : 'assistant',
              swipe_id: 0,
              is_hidden: false,
              extra: r.extra ?? {},
            },
          ]
        : [];
    },
    waitGlobalInitialized: name => (['星陨之后_建筑', 'Mvu', '星陨数值编辑'].includes(name) ? Promise.resolve() : new Promise(() => {})),
    eventOn: (event, callback) => {
      const callbacks = parent.__phoneEvents[event] ??= new Set();
      callbacks.add(callback);
      return { stop: () => callbacks.delete(callback) };
    },
    Mvu: { events: { VARIABLE_UPDATE_ENDED: 'mvu-ended' } },
    tavern_events: { MESSAGE_UPDATED: 'message-updated', CHARACTER_MESSAGE_RENDERED: 'message-rendered', CHAT_CHANGED: 'chat-changed' },
  });
}
function installService() {
  // Same lazy parent access as Tavern Helper's SillyTavern iframe bridge.
  Object.defineProperty(window, 'SillyTavern', {
    get: () => {
      const host = parent?.SillyTavern;
      const getContext = () => host.getContext();
      return { ...getContext(), getContext };
    },
  });
  const generation = new URL(location.href).searchParams.get('generation');
  parent.星陨之后_建筑 = {
    查看: () => ({
      票据: { 聊天: SillyTavern.getCurrentChatId(), generation },
      只读原因: `服务代数 ${generation}`,
      迁移: { 需要迁移: false },
    }),
    预览: () => ({ 可执行: true }),
    提交: () => '已保存',
  };
}
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const files = {
    '/': [
      'text/html',
      '<!doctype html><meta charset="utf-8"><style>iframe{display:none}</style><script src="/lodash.js"></script><script src="/host.js"></script><iframe id="service" src="/service?generation=1"></iframe>',
    ],
    '/host.js': [
      'text/javascript',
      `window.rows=${JSON.stringify(rows)}; window.scripts=${JSON.stringify(scripts)}; window.__resourceReads=0; window.__phoneReads=0; window.__phoneEvents={}; window.SillyTavern={getContext:()=>({getCurrentChatId:()=>'phone-regression'})};`,
    ],
    '/service': ['text/html', '<!doctype html><body><script src="/service.js"></script>'],
    '/service.js': ['text/javascript', `(${installService.toString()})();`],
    '/phone': ['text/html', '<!doctype html><body><script src="/bridge.js"></script><script src="/phone.js"></script>'],
    '/bridge.js': ['text/javascript', `(${installBridge.toString()})();`],
    '/phone.js': ['text/javascript', script],
    '/lodash.js': ['text/javascript', lodash],
  };
  const file = files[url.pathname];
  res.writeHead(file ? 200 : 404, {
    'Content-Type': `${file?.[0] ?? 'text/plain'}; charset=utf-8`,
    'Cache-Control': 'no-store',
  });
  res.end(file?.[1] ?? 'Not found');
});
await withBrowser(server, async (browser, origin) => {
  for (const [width, input] of [
    [1280, 'mouse'],
    [375, 'touch'],
  ]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: input === 'touch' });
    const 图片夹具 = await 安装图片夹具(context);
    const page = await context.newPage(),
      errors = [];
    page.setDefaultTimeout(8000);
    page.on('pageerror', e => {
      errors.push(e.message);
      console.error('Page error:', e.message);
    });
    page.on('console', message => {
      if (message.type() === 'error') console.error('Console:', message.text());
    });
    await page.goto(`${origin}/`);
    await page.waitForFunction(() => Boolean(window.星陨之后_建筑));
    await page.evaluate(() => {
      const frame = document.createElement('iframe');
      frame.src = '/phone';
      document.body.append(frame);
    });
    const ball = page.locator('#星陨手机宿主 #ball'),
      phone = page.locator('#星陨手机宿主 #phone');
    const body = page.locator('#星陨手机宿主 #body');
    await ball.waitFor({ state: 'visible' });
    const position = () => ball.evaluate(el => ({ left: el.style.left, top: el.style.top }));
    const activate = locator => (input === 'touch' ? locator.tap() : locator.click());
    const close = () => activate(page.locator('#星陨手机宿主 #close'));
    const before = await position();
    await activate(ball);
    await body.getByText('服务代数 1', { exact: false }).waitFor();
    assert.equal(图片夹具.目录次数, 0, '基地页面不读取人物图片目录');
    const bar = phone.locator('.home');
    const night = await phone.locator('.screen').evaluate(async el => {
      const src = getComputedStyle(el).backgroundImage.slice(5, -2);
      const image = new Image();
      image.src = src;
      await image.decode();
      return [src.startsWith('data:image/webp;base64,'), image.naturalWidth, image.naturalHeight];
    });
    assert.deepEqual(night, [true, 720, 1440]);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await activate(bar);
    await phone.waitFor({ state: 'hidden' });
    await activate(ball);
    await phone.waitFor({ state: 'visible' });
    assert.equal(await phone.evaluate(el => el.getAnimations().length), 0);
    assert.equal(await phone.locator('#base-app').getAttribute('aria-current'), 'page');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    assert.match(await body.innerText(), /青竹/);
    await page.evaluate(() => {
      window.__StarfallBasePanorama = {
        createBridge() {
          throw Error('stale cached renderer');
        },
      };
      window.__StarfallBasePanoramaVersion = 'outdated';
    });
    await activate(body.getByRole('button', { name: /设施运营|浏览建筑图鉴|核对旧据点迁移|选择营地起点/ }));
    try {
      await page.locator('[data-starfall-base] .base-list').waitFor();
    } catch (error) {
      console.error(
        await page.evaluate(() => ({
          dialogs: [...document.querySelectorAll('dialog')].map(x => ({
            html: x.innerHTML.slice(0, 150),
            rect: x.getBoundingClientRect().toJSON(),
          })),
          summary: document.getElementById('星陨手机宿主')?.shadowRoot?.querySelector('#body')?.innerText,
        })),
      );
      throw error;
    }
    await page.getByText('切换功能 ▾').click(); await page.getByRole('button', { name: '建造', exact: true }).click();
    assert.equal(
      await page.locator('[data-starfall-base] .base-list').count(),
      1,
      'exactly one management list in the host realm',
    );
    assert.equal(
      await page.locator('[data-starfall-base] canvas').count(),
      0,
      'base management must not mount a canvas',
    );
    assert.equal(
      await page.locator('[data-starfall-base] .minimap, [data-starfall-base] .scene svg').count(),
      0,
    );
    assert.equal(await page.locator('.blueprint-card').count(), 建筑蓝图表.length);
    await page.getByRole('button', { name: '返回原页面' }).click();
    assert.equal(await page.locator('[data-starfall-base]').count(), 0);
    await close();
    await page.mouse.move(20, 20);
    assert.deepEqual(await position(), before, 'click/open/close/hover must not move the ball');

    // Keep the phone alive while replacing the service's actual iframe.
    await page.evaluate(() => {
      window.oldService = window.星陨之后_建筑;
      document.getElementById('service').remove();
      const frame = document.createElement('iframe');
      frame.id = 'service';
      frame.src = '/service?generation=2';
      document.body.append(frame);
    });
    await page.waitForFunction(() => window.星陨之后_建筑 !== window.oldService);
    const oldError = await page.evaluate(() => {
      try {
        window.oldService.查看();
      } catch (e) {
        return e.message;
      }
    });
    assert.match(oldError, /getContext/, 'removed service must reproduce the actual Tauri log error');
    await activate(ball);
    await body.getByText('服务代数 2', { exact: false }).waitFor();
    await page.evaluate(() => {
      const s = window.rows.at(-1).variables[0].stat_data;
      s.人物.访客 = { 状态: '失踪', 性别: '男', 身份: '访客', 位置: '秘密地点', 内心话: '秘密想法',
        暗线: { 近况: '秘密近况' }, 已知线索: '商队传闻 · 未证实' };
      window.__星陨手机__.渲染();
    });
    await activate(phone.locator('#contacts-app'));
    assert.doesNotMatch(await body.innerText(), /秘密/);
    await activate(body.locator('[data-n="访客"]'));
    assert.match(await body.innerText(), /商队传闻/);
    assert.doesNotMatch(await body.innerText(), /秘密/);
    await activate(body.locator('.spoilers summary'));
    assert.match(await body.innerText(), /秘密近况/);
    await activate(phone.locator('#display-settings'));
    await phone.locator('[name=safe]').uncheck();
    await activate(phone.locator('.star-prefs [type=submit]'));
    assert.match(await body.innerText(), /秘密地点/);
    await activate(phone.locator('#base-app'));
    assert.match(await body.innerText(), /青竹/);
    await 验证人物图片(page, 图片夹具);
    await close();

    const rect = await ball.boundingBox(),
      x = rect.x + rect.width / 2,
      y = rect.y + rect.height / 2;
    if (input === 'mouse') {
      await page.mouse.move(x, y);
      await page.mouse.down();
      // An interrupted gesture used to leave a stale drag attached to later moves.
      await ball.dispatchEvent('pointercancel', { pointerId: 1, isPrimary: true });
      await page.mouse.move(x - 40, y + 20);
      await page.mouse.up();
      assert.deepEqual(await position(), before, 'cancelled gesture must not move the ball');
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x - 80, y + 20, { steps: 5 });
      await page.mouse.up();
    } else {
      const cdp = await context.newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
      assert.deepEqual(await position(), before, 'cancelled touch must not move the ball');
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - 80, y: y + 20 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    assert.notDeepEqual(await position(), before, 'manual dragging must remain available');
    assert.equal(await phone.isVisible(), false, 'ending a drag must not open the phone');
    const dragged = await position();
    await activate(ball);
    await body.getByText('服务代数 2', { exact: false }).waitFor();
    await close();
    assert.deepEqual(await position(), dragged, 'clicking a dragged ball must keep its position');
    assert.equal(
      await page.evaluate(() => window.__resourceReads),
      1,
      'Phone base management reuses the single persisted resource read',
    );
    await 验证NPC删除(page, activate, close, ball);
    await 验证女性外貌(page, activate, close, ball);
    await page.evaluate(() => {
      const s = window.rows.at(-1).variables[0].stat_data;
      s.开局.同行 = [...(s.开局.同行 || []), '林悦'];
      s.人物.林悦 = { 性别: '女', 状态: '同行', 情感: { 心爱之人: '陈默', 爱意: 15,
        心上人: { 陈默: { 爱意: 72, 历史最高: 80, 关系: '恋人', 公开: false }, 周宁: { 爱意: 18 } } } };
    });
    await activate(ball);
    await activate(phone.locator('#family-app'));
    const 林 = phone.locator('#contact-strip [data-n="林悦"]');
    await activate(林);
    const 栏 = phone.locator('[data-phone-action="affection"]');
    const 检查 = async (名, 分, 组, 其他) => {
      await 栏.locator('b').filter({ hasText: '对' + 名 + '的爱意' }).waitFor();
      assert.equal(await 栏.locator('em').textContent(), 分);
      assert.deepEqual(JSON.parse(decodeURIComponent(await 栏.getAttribute('data-xy-stat'))),
        { 组, 键: 组 === '心上人' ? ['林悦', 名] : ['林悦'] });
      assert.deepEqual(await phone.locator('.other em').allTextContents(), 其他);
    };
    await 检查('陈默', '72', '心上人', ['18', '15']);
    assert.match(await 栏.textContent(), /曾到 80/);
    const 切换 = async 名 => {
      await page.evaluate(名 => { window.rows.at(-1).variables[0].stat_data.人物.林悦.情感.心爱之人 = 名; }, 名);
      await activate(林);
    };
    await 切换('周宁');
    await 检查('周宁', '18', '心上人', ['72', '15']);
    await 切换('陆知行');
    await 检查('陆知行', '15', '情感', ['72', '18']);
    for (const 名 of ['新人', '无']) {
      await 切换(名);
      await 栏.locator('em').waitFor({ state: 'detached' });
      assert.equal(await 栏.getAttribute('data-xy-stat'), null);
    }
    await close();
    await 验证身体计数同步(page, activate, close, ball);
    assert.deepEqual(errors, []);
    console.log(
      `PASS ${width}px ${input}: click stays put, manual drag, cancel, detached service hot reload, readable base`,
    );
    await context.close();
  }
});
