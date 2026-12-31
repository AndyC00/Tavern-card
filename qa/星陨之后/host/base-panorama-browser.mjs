// Real browser against the production React list and game calculators. Host/MVU are fixtures.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { baseBundle } from '../../../src/星陨之后/工具/打包基地全景.mjs';
import { sourceBundle } from './source-bundle.mjs';

// Pin a parent-built artifact while independent product edits continue; never rewrite it.
const bundle = process.env.STARFALL_BASE_BUNDLE_FILE
  ? await readFile(process.env.STARFALL_BASE_BUNDLE_FILE, 'utf8')
  : baseBundle();
const engine = await sourceBundle(['共用/建筑目录.ts', '共用/建筑引擎.ts']);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--disable-webgl', '--disable-webgl2'],
});
const evidence = resolve('qa-local/base-panorama');
await mkdir(evidence, { recursive: true });
const errors = [],
  checks = [],
  requests = [];
let page;
try {
  page = await browser.newPage({ viewport: { width: 375, height: 900 }, hasTouch: true });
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
      previews = 0,
      readonly = false,
      context = 'qa',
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
        previews++;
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
      context: () => context,
    });
    refresh();
    globalThis.qa = {
      read: () => ({ commits, previews, state }),
      refresh,
      delay: value => {
        delay = value;
      },
      bump: () => {
        revision++;
        state.物资.库存.水.数量++;
        refresh();
      },
      context: () => {
        context += '-changed';
        revision++;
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
        const template = structuredClone(Object.values(state.聚落.建筑系统.工程)[0]);
        // The first real build is 工程-2, so overwrite a complete 1..2000 range rather than assuming 工程-1 exists.
        for (let i = 1; i <= 2000; i++)
          state.聚落.建筑系统.工程[`工程-${i}`] = {
            ...template,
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
  const button = name => page.getByRole('button', { name, exact: true });
  const confirm = () => page.locator('[data-base-confirm]');
  const row = id => page.locator(`.management-row[data-row-id="${id}"]`);
  const build = async () => {
    await button('切换功能 ▾').click();
    await button('建造').click();
    await page
      .locator('.blueprint-card')
      .filter({ has: page.locator('b', { hasText: /^雨水收集棚$/ }) })
      .click();
    await confirm().waitFor();
  };
  const noMap = async target => {
    assert.equal(await target.locator('canvas').count(), 0, 'base management must not mount a canvas');
    assert.equal(
      await target.locator('.minimap, .scene svg, .base-mini svg').count(),
      0,
      'base management must not mount a map SVG',
    );
  };
  const workHeight = async (width, height) => {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    assert.equal(await page.locator('.base-app').evaluate(el => el.scrollWidth > el.clientWidth), false);
    assert.equal(await page.locator('.base-list').isVisible(), false, 'narrow work orders must replace the main list');
    const rect = await page.locator('.detail-panel .panel-content').boundingBox();
    assert.ok(rect.height >= 300, `${width}x${height} work order height ${rect.height} must be >= 300`);
  };
  await page.getByRole('button', { name: /设施运营|浏览建筑图鉴|核对旧据点迁移|选择营地起点/ }).click();
  await page.locator('.base-list').waitFor();
  assert.equal(await row('建筑-1').count(), 1, 'facilities must be the default list, without another tab click');
  await noMap(page);
  checks.push('default view directly lists facilities without canvas, map SVG or WebGL');
  await page.screenshot({ path: resolve(evidence, '375-overview.png') });
  await build();
  assert.match(await confirm().innerText(), /登记工程.*暂不施工/);
  assert.equal(await page.getByRole('spinbutton', { name: '空闲', exact: true }).inputValue(), '0');
  await page.waitForFunction(
    () =>
      document.querySelector('[data-starfall-base]').firstElementChild.shadowRoot.querySelector('[data-base-confirm]')
        ?.disabled === false,
  );
  await confirm().evaluate(button => {
    button.click();
    button.click();
  });
  await page.waitForFunction(() => qa.read().commits === 1);
  const built = await page.evaluate(() => qa.read());
  assert.equal(built.state.物资.库存.建材.数量, 988);
  assert.equal(Object.values(built.state.聚落.建筑系统.工程)[0].投入人数, 0);
  checks.push('zero-worker registration is explicit; rapid double confirmation deducts exactly once');
  await button('切换功能 ▾').click();
  await button('设施').click();
  await row('建筑-1').getByRole('button', { name: '详情', exact: true }).click();
  assert.match(await page.locator('.detail-panel .panel-heading').innerText(), /雨水收集棚/);
  await button('返回列表').click();
  await row('建筑-1')
    .getByRole('button', { name: /^(安排运营|预览运营派工)$/ })
    .click();
  await page.getByRole('spinbutton', { name: '空闲', exact: true }).fill('2');
  await button('确认派工').click();
  await page.waitForFunction(() => qa.read().commits === 2);
  assert.deepEqual((await page.evaluate(() => qa.read())).state.聚落.建筑系统.实例['建筑-1'].职业派工, { 空闲: 2 });
  checks.push('facility details and inline operation staffing reach the authoritative service');
  await build();
  assert.equal(await page.getByRole('spinbutton', { name: '空闲', exact: true }).inputValue(), '0');
  await button('使用建议派工').click();
  assert.ok(
    Number(await page.getByRole('spinbutton', { name: '空闲', exact: true }).inputValue()) > 0,
    'suggested staffing must require an explicit click',
  );
  await page.getByRole('spinbutton', { name: '数量', exact: true }).fill('2');
  await page.getByRole('spinbutton', { name: '空闲', exact: true }).fill('3');
  await workHeight(375, 900);
  await workHeight(430, 580);
  await button('切换功能 ▾').click();
  await button('账目').click();
  await button('继续刚才的操作').click();
  assert.equal(await page.getByRole('spinbutton', { name: '数量', exact: true }).inputValue(), '2');
  assert.equal(await page.getByRole('spinbutton', { name: '空闲', exact: true }).inputValue(), '3');
  await page.waitForFunction(
    () =>
      !document.querySelector('[data-starfall-base]').firstElementChild.shadowRoot.querySelector('[data-base-confirm]')
        .disabled,
  );
  const previewsBeforeReopen = (await page.evaluate(() => qa.read())).previews;
  await page.evaluate(() => qa.delay(700));
  await page.keyboard.press('Escape');
  await page.locator('[data-continue-draft]').click();
  assert.equal(await page.getByRole('spinbutton', { name: '数量', exact: true }).inputValue(), '2');
  assert.equal(await page.getByRole('spinbutton', { name: '空闲', exact: true }).inputValue(), '3');
  assert.equal(await confirm().isDisabled(), true, 'restored drafts must wait for a fresh quote');
  await page.waitForFunction(previous => qa.read().previews > previous, previewsBeforeReopen);
  assert.equal(await confirm().isDisabled(), true, 'a pending reopened preview must not reuse its old quote');
  await page.waitForFunction(
    () =>
      !document.querySelector('[data-starfall-base]').firstElementChild.shadowRoot.querySelector('[data-base-confirm]')
        .disabled,
  );
  await page.evaluate(() => qa.delay(40));
  checks.push(
    '375x900 and 430x580 work orders have >=300px height; ledger return and close/reopen restore quantity and profession drafts',
  );
  await page.evaluate(() => qa.context());
  assert.equal(await page.locator('[data-starfall-base]').count(), 0, 'context change must close the old dialog');
  await page.getByRole('button', { name: /设施运营|浏览建筑图鉴|核对旧据点迁移|选择营地起点/ }).click();
  assert.equal(
    await page.getByRole('spinbutton', { name: '数量', exact: true }).count(),
    0,
    'context change clears the previous work order',
  );
  await build();
  assert.equal(await page.getByRole('spinbutton', { name: '数量', exact: true }).inputValue(), '1');
  assert.equal(await page.getByRole('spinbutton', { name: '空闲', exact: true }).inputValue(), '0');
  checks.push('context change clears work-order and profession drafts');
  await page.evaluate(() => qa.delay(700));
  await page.getByRole('spinbutton', { name: '数量', exact: true }).fill('2');
  await page.waitForTimeout(320);
  await page.evaluate(() => qa.delay(40));
  await page.getByRole('spinbutton', { name: '数量', exact: true }).fill('3');
  await page.waitForTimeout(800);
  assert.match(await page.locator('.quote').innerText(), /建材 36\.0 份/);
  assert.equal((await page.evaluate(() => qa.read())).commits, 2);
  await page.evaluate(() => qa.bump());
  assert.equal(await confirm().isDisabled(), true);
  checks.push('late preview cannot overwrite latest quantity; changed state invalidates confirm');
  await button('返回列表').click();
  await page.evaluate(() => qa.large());
  await button('切换功能 ▾').click();
  await button('设施').click();
  assert.equal(await page.locator('.management-row').count(), 30, 'facility list renders exactly one 30-row page');
  const firstPageIds = await page.locator('.management-row').evaluateAll(rows => rows.map(row => row.dataset.rowId));
  await page.locator('.base-list').getByRole('button', { name: '下一页', exact: true }).click();
  assert.equal(await page.locator('.management-row').count(), 30);
  const secondPageIds = await page.locator('.management-row').evaluateAll(rows => rows.map(row => row.dataset.rowId));
  assert.equal(
    secondPageIds.some(id => firstPageIds.includes(id)),
    false,
  );
  await page.screenshot({ path: resolve(evidence, '375-city.png') });
  await page.getByRole('searchbox', { name: '搜索设施或工程' }).fill('建筑-1999');
  await row('建筑-1999').getByRole('button', { name: '详情', exact: true }).click();
  assert.match(await page.locator('.detail-panel .panel-heading').innerText(), /雨棚1999/);
  checks.push('2,000 individual buildings and exact instance search/locate');
  await page.evaluate(() => qa.projects());
  const largeState = (await page.evaluate(() => qa.read())).state.聚落.建筑系统;
  assert.equal(Object.keys(largeState.实例).length, 2000, 'large fixture must contain exactly 2000 real facilities');
  assert.equal(Object.keys(largeState.工程).length, 2000, 'large fixture must contain exactly 2000 distinct projects');
  for (const project of Object.values(largeState.工程)) {
    assert.equal(project.开工日, 1, 'large projects must retain the real construction start day');
    assert.ok(Number.isSafeInteger(project.最大施工人数) && project.最大施工人数 >= 2);
    assert.deepEqual(project.已付材料, [{ 资源ID: '建材', 名称: '建材', 单位: '份', 数量: 12 }]);
  }
  await button('返回列表').click();
  await button('切换功能 ▾').click();
  await button('设施').click();
  await page.getByRole('searchbox', { name: '搜索设施或工程' }).fill('');
  assert.match(await page.locator('.base-list').innerText(), /2000 座设施 · 2000 项工程 · 匹配 2000 项/);
  assert.equal(
    await page.locator('.management-row').count(),
    30,
    'project placeholders must not double-count as facilities',
  );
  await button('切换功能 ▾').click();
  await button('工程').click();
  assert.match(await page.locator('.base-list').innerText(), /2000 座设施 · 2000 项工程 · 匹配 2000 项/);
  assert.equal(await page.locator('.management-row').count(), 30);
  await page.getByRole('searchbox', { name: '搜索设施或工程' }).fill('工程-1999');
  await row('工程-1999').getByRole('button', { name: '详情', exact: true }).click();
  assert.match(await page.locator('.detail-panel .panel-content').innerText(), /0 \/ 6 人日/);
  checks.push('30-row pagination, separate 2,000-facility/2,000-project counts, and exact project-ID direct details');
  await button('返回列表').click();
  await row('工程-1999')
    .getByRole('button', { name: /调整施工|预览施工派工/ })
    .click();
  await button('替换草稿并继续').click();
  await page.getByRole('spinbutton', { name: '空闲', exact: true }).fill('2');
  const quoteStartedAt = Date.now();
  await page.waitForFunction(
    () =>
      !document.querySelector('[data-starfall-base]').firstElementChild.shadowRoot.querySelector('[data-base-confirm]')
        .disabled,
  );
  const quoteWaitMs = Date.now() - quoteStartedAt;
  const clickStartedAt = Date.now();
  await button('确认施工派工').click();
  const clickMs = Date.now() - clickStartedAt;
  await page.waitForFunction(() => qa.read().commits === 3);
  console.log(JSON.stringify({ targetedProject: '工程-1999', quoteWaitMs, clickMs }));
  const targetedState = (await page.evaluate(() => qa.read())).state.聚落.建筑系统;
  assert.equal(targetedState.工程['工程-1999'].投入人数, 2);
  assert.deepEqual(targetedState.工程['工程-1999'].职业派工, { 空闲: 2 });
  assert.deepEqual(
    targetedState.工程['工程-1'],
    largeState.工程['工程-1'],
    'targeted staffing must not mutate the first project',
  );
  assert.equal(Object.keys(targetedState.实例).length, 2000);
  assert.equal(Object.keys(targetedState.工程).length, 2000);
  checks.push(
    'inline staffing updates project-1999 exactly while leaving the first project and independent counts unchanged',
  );
  await build();
  await button('返回列表').click();
  await button('切换功能 ▾').click();
  await button('工程').click();
  await row('工程-1999').getByRole('button', { name: '详情', exact: true }).click();
  await workHeight(430, 580);
  await page.screenshot({ path: resolve(evidence, '430-short.png') });
  checks.push('430px short viewport fits and keeps an independent full-height detail work order');
  await page.setViewportSize({ width: 1280, height: 800 });
  assert.equal(await page.locator('.base-list').isVisible(), false);
  assert.equal(await page.locator('.detail-panel').isVisible(), true);
  await noMap(page);
  await page.screenshot({ path: resolve(evidence, '1280-inspector.png') });
  await page.evaluate(() => qa.readonly());
  // The same context retains its draft when it becomes read-only, but can never submit it.
  if (!(await page.locator('[data-starfall-base]').count()))
    await page.getByRole('button', { name: /设施运营|浏览建筑图鉴|核对旧据点迁移|选择营地起点/ }).click();
  await button('继续刚才的操作').click();
  assert.equal(await confirm().isDisabled(), true);
  assert.equal((await page.evaluate(() => qa.read())).commits, 3);
  checks.push('historical snapshot cannot commit');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('[data-starfall-base]').count(), 0);
  assert.equal(await page.evaluate(() => document.activeElement?.matches('[data-base-open]')), true);
  await page.getByRole('button', { name: /设施运营|浏览建筑图鉴|核对旧据点迁移|选择营地起点/ }).click();
  await page.locator('[data-starfall-base]').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('[data-starfall-base]').count(), 0);
  await page.evaluate(() => qa.dispose());
  checks.push('close and Escape dispose inline panel; focus returns to summary');
  assert.deepEqual(requests, []);
  checks.push('art and list management work without network requests');
  const fallback = await browser.newPage();
  fallback.on('pageerror', error => errors.push(error.message));
  await fallback.setContent('<div id="fallback"></div>');
  await fallback.evaluate(() => {
    globalThis.webglCalls = 0;
    HTMLCanvasElement.prototype.getContext = function () {
      globalThis.webglCalls++;
      throw Error('Graphics contexts are unavailable');
    };
  });
  await fallback.addScriptTag({ content: bundle });
  await fallback.evaluate(() => {
    const container = document.querySelector('#fallback');
    const service = {
      查看: () => ({
        // This tests graphics-independent inspection for a modern, read-only settlement, not old-save
        // migration. An omitted version is correctly treated as v0 by the real UI.
        系统: {
          版本: 2,
          实例: { '建筑-1': { ID: '建筑-1', 蓝图ID: 'rain', 名称: '雨水收集棚', 等级: 1, 状态: '完好' } },
        },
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
  await fallback.getByRole('button', { name: /设施运营|浏览建筑图鉴|核对旧据点迁移|选择营地起点/ }).click();
  await fallback.locator('.base-list').waitFor();
  await fallback
    .locator('.management-row[data-row-id="建筑-1"]')
    .getByRole('button', { name: '详情', exact: true })
    .click();
  assert.match(await fallback.locator('.detail-panel .panel-heading').innerText(), /雨水收集棚/);
  await noMap(fallback);
  assert.equal(
    await fallback.evaluate(() => globalThis.webglCalls),
    0,
    'list management must never request a graphics context',
  );
  await fallback.close();
  checks.push('facility inspection works with every canvas graphics context disabled and zero context requests');
  assert.deepEqual(errors, []);
  await writeFile(
    resolve(evidence, 'result.json'),
    JSON.stringify(
      { status: 'PASS', kind: 'Production React list DOM, simulated host; NOT live Tavern', checks },
      null,
      2,
    ),
  );
  console.log(checks.join('\n'));
} catch (error) {
  await page.screenshot({ path: resolve(evidence, 'failure.png') });
  await writeFile(
    resolve(evidence, 'result.json'),
    JSON.stringify({ status: 'FAIL', checks, error: error.stack, errors }, null, 2),
  );
  console.error('Browser errors:', errors);
  throw error;
} finally {
  await browser.close();
}
