// Real browser against the production Pixi/React bundle and game calculators. Host/MVU are fixtures.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { baseBundle } from '../../../src/星陨之后/工具/打包基地全景.mjs';
import { sourceBundle } from './source-bundle.mjs';

const bundle = baseBundle();
const engine = await sourceBundle(['共用/建筑目录.ts', '共用/建筑引擎.ts']);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
});
const evidence = resolve('qa-local/base-panorama');
await mkdir(evidence, { recursive: true });
const errors = [],
  checks = [],
  requests = [];
try {
  const page = await browser.newPage({ viewport: { width: 375, height: 900 }, hasTouch: true });
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('request', request => {
    if (/^https?:/.test(request.url())) requests.push(request.url());
  });
  await page.setContent('<div id="app"></div>');
  await page.addScriptTag({ content: engine });
  await page.addScriptTag({ content: bundle });
  await page.evaluate(() => {
    let state = 初始化建筑系统({
      全局: { 当前路线: '陆知行' },
      世界: { 天数: 1 },
      聚落: { 名称: '余烬营地', 控制者: '陆知行', 总人口: 20, 民心: 70, 分工: {} },
      物资: {
        库存: {
          建材: { 名称: '建材', 数量: 1000, 单位: '份', 归属: '聚落', 位置: '仓库' },
          水: { 名称: '净水', 数量: 300, 单位: '份', 归属: '聚落', 位置: '仓库' },
          食物: { 名称: '食物', 数量: 300, 单位: '份', 归属: '聚落', 位置: '仓库' },
        },
      },
    });
    state.聚落.建筑系统.实例['建筑-1'] = {
      ID: '建筑-1',
      蓝图ID: 'rain',
      名称: '雨水收集棚',
      等级: 1,
      状态: '完好',
      耐久: 100,
      投入人手: 0,
      职业派工: {},
    };
    state.聚落.建筑系统.序号 = 1;
    let revision = 0,
      commits = 0,
      readonly = false,
      delay = 40;
    const service = {
      查看: () => {
        const 收支 = 预览建筑收支(state, 20);
        return {
          状态: state,
          系统: 读取建筑系统(state),
          票据: readonly ? undefined : { 楼层: 4, 建筑状态签名: String(revision) },
          只读原因: readonly ? '历史楼层只读' : '',
          迁移: { 需要迁移: false },
          收支,
          设施运行预测: 收支.设施运行预测,
          劳动力: 预览建筑操作(state, { 类型: '建造', 蓝图ID: 'rain', 人数: 0 }).劳动力,
          仓储: 收支.仓储,
          工期: 预测建筑工期(state),
          蓝图状态: Object.fromEntries(
            建筑蓝图表.map(x => [x.ID, 预览建筑操作(state, { 类型: '建造', 蓝图ID: x.ID, 人数: 0 })]),
          ),
        };
      },
      预览: async (ticket, action) => {
        if (ticket.建筑状态签名 !== String(revision)) throw Error('状态已变化');
        const snapshot = structuredClone(state);
        await new Promise(r => setTimeout(r, delay));
        return 预览建筑决策(snapshot, action, 20);
      },
      提交: async (ticket, action) => {
        if (ticket.建筑状态签名 !== String(revision)) throw Error('状态已变化');
        const result = 提交建筑操作(state, action);
        if (!result.成功) throw Error(result.原因);
        state = result.新状态;
        revision++;
        commits++;
        return result;
      },
    };
    const container = document.querySelector('#app');
    const refresh = () => {
      ui.读取(state, 4);
      container.innerHTML = ui.渲染();
    };
    const ui = globalThis.__StarfallBasePanorama.createBridge(container, refresh, {
      getService: () => service,
      ready: async () => {},
      context: () => 'qa',
    });
    refresh();
    globalThis.qa = {
      read: () => ({ commits, state }),
      refresh,
      delay: value => {
        delay = value;
      },
      bump: () => {
        revision++;
        state.物资.库存.水.数量++;
        refresh();
      },
      readonly: () => {
        readonly = true;
        revision++;
        refresh();
      },
      large: () => {
        for (let i = 2; i <= 2000; i++)
          state.聚落.建筑系统.实例[`建筑-${i}`] = {
            ID: `建筑-${i}`,
            蓝图ID: 'rain',
            名称: `雨棚${i}`,
            等级: 1,
            状态: '完好',
             投入人手: 0,
             职业派工: {},
          };
        state.聚落.建筑系统.序号 = 2000;
        revision++;
        refresh();
      },
      projects: () => {
        for (let i = 2; i <= 2000; i++)
          state.聚落.建筑系统.工程[`工程-${i}`] = {
            ID: `工程-${i}`,
            实例ID: `建筑-${i + 2000}`,
            蓝图ID: 'rain',
            目标等级: 1,
            类型: '建造',
            状态: '暂停',
             投入人数: 0,
             职业派工: {},
            优先级: 0,
            已完成人日: 0,
            总人日: 6,
          };
        revision++;
        refresh();
      },
      dispose: ui.销毁,
    };
  });
  await page.getByRole('button', { name: '进入聚落全景' }).click();
  await page.locator('canvas').waitFor();
  await page.waitForTimeout(600);
  await page.screenshot({ path: resolve(evidence, '375-overview.png') });
  await page.getByRole('button', { name: '建造', exact: true }).click();
  await page
    .locator('.blueprint-card')
    .filter({ has: page.locator('b', { hasText: /^雨水收集棚$/ }) })
    .click();
  await page.getByRole('button', { name: '确认建造', exact: true }).waitFor();
  await page.waitForFunction(
    () =>
      document.querySelector('dialog').firstElementChild.shadowRoot.querySelector('[data-base-confirm]')?.disabled ===
      false,
  );
  await page.getByRole('button', { name: '确认建造', exact: true }).evaluate(button => {
    button.click();
    button.click();
  });
  await page.waitForFunction(() => qa.read().commits === 1);
  assert.equal((await page.evaluate(() => qa.read())).state.物资.库存.建材.数量, 988);
  checks.push('3-click build and rapid double confirmation deduct exactly once');
  await page.getByRole('button', { name: '设施', exact: true }).click();
  await page.locator('.list-row').filter({ hasText: '建筑-1' }).first().click();
  await page.getByRole('button', { name: '安排人手' }).click();
  await page.getByRole('spinbutton', { name: '空闲', exact: true }).fill('2');
  await page.getByRole('button', { name: '确认派工' }).click();
  await page.waitForFunction(() => qa.read().commits === 2);
  assert.deepEqual((await page.evaluate(() => qa.read())).state.聚落.建筑系统.实例['建筑-1'].职业派工, { 空闲: 2 });
  checks.push('locate instance and staff with live preview');
  await page.getByRole('button', { name: '收起操作面板' }).click();
  const scene = page.locator('.scene'),
    box = await scene.boundingBox();
  await page.mouse.move(box.x + 100, box.y + 140);
  await page.mouse.down();
  await page.mouse.move(box.x + 170, box.y + 180, { steps: 10 });
  await page.mouse.up();
  assert.equal(await page.locator('.panel').count(), 0);
  checks.push('pan does not select a building');
  const cameraRect = () =>
    page
      .locator('.minimap rect')
      .evaluate(element => ['x', 'y', 'width', 'height'].map(key => element.getAttribute(key)));
  const beforeUpdate = await cameraRect();
  await page.evaluate(() => qa.bump());
  assert.deepEqual(await cameraRect(), beforeUpdate);
  checks.push('same-branch state updates retain camera');
  const cdp = await page.context().newCDPSession(page);
  const touches = distance => [
    { x: box.x + 150 - distance / 2, y: box.y + 150, id: 0 },
    { x: box.x + 150 + distance / 2, y: box.y + 150, id: 1 },
  ];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touches(60) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: touches(110) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  assert.equal(await page.locator('.panel').count(), 0);
  assert.ok(Number((await cameraRect())[2]) < Number(beforeUpdate[2]));
  checks.push('real touch pinch zooms without selecting');
  await page.getByRole('button', { name: '建造', exact: true }).click();
  await page
    .locator('.blueprint-card')
    .filter({ has: page.locator('b', { hasText: /^雨水收集棚$/ }) })
    .click();
  await page.evaluate(() => qa.delay(700));
  await page.getByRole('spinbutton', { name: '数量', exact: true }).fill('2');
  await page.waitForTimeout(320);
  await page.evaluate(() => qa.delay(40));
  await page.getByRole('spinbutton', { name: '数量', exact: true }).fill('3');
  await page.waitForTimeout(800);
  assert.match(await page.locator('.quote').innerText(), /建材 36 份/);
  assert.equal((await page.evaluate(() => qa.read())).commits, 2);
  await page.evaluate(() => qa.bump());
  assert.equal(await page.getByRole('button', { name: '确认建造' }).isDisabled(), true);
  checks.push('late preview cannot overwrite latest quantity; changed state invalidates confirm');
  await page.getByRole('button', { name: '收起操作面板' }).click();
  await page.evaluate(() => qa.large());
  await page.getByRole('button', { name: '查看全基地' }).click();
  await page.screenshot({ path: resolve(evidence, '375-city.png') });
  await page.getByRole('button', { name: '设施', exact: true }).click();
  await page.getByRole('searchbox', { name: '搜索设施或工程' }).fill('建筑-1999');
  await page.locator('.list-row').filter({ hasText: '建筑-1999' }).click();
  assert.match(await page.locator('.panel-heading').innerText(), /雨棚1999/);
  checks.push('2,000 individual buildings and exact instance search/locate');
  await page.evaluate(() => qa.projects());
  await page.getByRole('button', { name: '工程', exact: true }).click();
  await page.getByRole('searchbox', { name: '搜索设施或工程' }).fill('工程-1999');
  await page.locator('.list-row').filter({ hasText: '工程-1999' }).click();
  assert.match(await page.locator('.panel-content').innerText(), /0 \/ 6 人日/);
  checks.push('2,000 concurrent projects remain individually searchable');
  await page.setViewportSize({ width: 430, height: 580 });
  await page.waitForTimeout(150);
  const overflow = await page.locator('.base-app').evaluate(el => el.scrollWidth > el.clientWidth);
  assert.equal(overflow, false);
  const canvasSize = await page
    .locator('.scene canvas')
    .evaluate(el => ({
      width: el.width,
      height: el.height,
      css: el.getBoundingClientRect().toJSON(),
      dpr: Math.min(2, devicePixelRatio),
    }));
  assert.ok(Math.abs(canvasSize.width / canvasSize.dpr - canvasSize.css.width) < 2);
  await page.screenshot({ path: resolve(evidence, '430-short.png') });
  checks.push('430px short viewport fits and renderer resizes');
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: resolve(evidence, '1280-inspector.png') });
  await page.evaluate(() => qa.readonly());
  // Read-only context change closes the modal; reopen with the historical snapshot.
  if (!(await page.locator('dialog[open]').count())) await page.getByRole('button', { name: '进入聚落全景' }).click();
  await page.getByRole('button', { name: '建造', exact: true }).click();
  await page
    .locator('.blueprint-card')
    .filter({ has: page.locator('b', { hasText: /^雨水收集棚$/ }) })
    .click();
  assert.equal(await page.getByRole('button', { name: '确认建造' }).isDisabled(), true);
  checks.push('historical snapshot cannot commit');
  await page.getByRole('button', { name: '返回原页面' }).click();
  assert.equal(await page.locator('dialog').count(), 0);
  assert.equal(await page.evaluate(() => document.activeElement?.matches('[data-base-open]')), true);
  await page.getByRole('button', { name: '打开基地缩略图' }).click();
  await page.locator('dialog[open]').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('dialog').count(), 0);
  await page.evaluate(() => qa.dispose());
  checks.push('close and Escape dispose dialog; focus returns to summary');
  assert.deepEqual(requests, []);
  checks.push('art and renderer work without network requests');
  const fallback = await browser.newPage();
  fallback.on('pageerror', error => errors.push(error.message));
  await fallback.setContent('<div id="fallback"></div>');
  await fallback.evaluate(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return String(type).includes('webgl') ? null : getContext.call(this, type, ...args);
    };
  });
  await fallback.addScriptTag({ content: bundle });
  await fallback.evaluate(() => {
    const container = document.querySelector('#fallback');
    const service = {
      查看: () => ({
        // This tests WebGL fallback for a modern, read-only settlement, not old-save
        // migration. An omitted version is correctly treated as v0 by the real UI.
        系统: { 版本: 2, 实例: { '建筑-1': { ID: '建筑-1', 蓝图ID: 'rain', 名称: '雨水收集棚', 等级: 1, 状态: '完好' } } },
        只读原因: '历史楼层只读',
      }),
    };
    const ui = __StarfallBasePanorama.createBridge(
      container,
      () => {
        container.innerHTML = ui.渲染();
      },
      { connected: true, ready: async () => {}, getService: () => service },
    );
    ui.读取({ 聚落: { 名称: '无图形加速测试' } }, 4);
    container.innerHTML = ui.渲染();
  });
  await fallback.getByRole('button', { name: '进入聚落全景' }).click();
  await fallback.getByText('全景暂不可用', { exact: true }).waitFor();
  await fallback.getByRole('button', { name: '设施', exact: true }).click();
  await fallback.locator('.list-row').filter({ hasText: '建筑-1' }).click();
  assert.match(await fallback.locator('.panel-heading').innerText(), /雨水收集棚/);
  await fallback.close();
  checks.push('unsupported WebGL leaves facility inspection available');
  assert.deepEqual(errors, []);
  await writeFile(
    resolve(evidence, 'result.json'),
    JSON.stringify(
      { status: 'PASS', kind: 'Production Pixi/React DOM, simulated host; NOT live Tavern', checks },
      null,
      2,
    ),
  );
  console.log(checks.join('\n'));
} catch (error) {
  console.error('Browser errors:', errors);
  throw error;
} finally {
  await browser.close();
}
