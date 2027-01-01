// The real PNG phone and lazy React runtime, with a fixture host and real local calculators.
// Run after build:card. No production build, profile, chat, external connection or client sign-off here.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { chromium } from 'playwright-core';
import { defaultPngPath, readCardPng, resourceScriptId, sha256 } from '../artifact.mjs';
import { sourceBundle } from './source-bundle.mjs';

const png = await readFile(process.argv[2] ?? defaultPngPath);
const scripts = readCardPng(png).card.data.extensions.tavern_helper.scripts;
const phoneScript = scripts.find(script => script.id === resourceScriptId).content;
const engine = await sourceBundle(['共用/建筑目录.ts', '共用/建筑引擎.ts']);
const lodash = createRequire(import.meta.url).resolve('lodash/lodash.js');

function installService(scripts) {
  const readonly = new URLSearchParams(location.search).has('readonly') ? '历史楼层只读' : '';
  const stock = (名称, 数量) => ({ 名称, 数量, 单位: '份', 归属: '聚落', 位置: '仓库' });
  let state = 初始化建筑系统({
    全局: { 当前路线: '陆知行' },
    世界: { 天数: 12, 时间: '06:40' },
    人物: { 陆知行: { 性别: '男' } },
    聚落: {
      名称: '余烬营地',
      类型: '幸存者聚落',
      控制者: '陆知行',
      总人口: 20,
      普通人人数: 20,
      民心: 70,
      分工: { 食物收集: 2, 工匠: 3, 医护: 2 },
    },
    物资: { 库存: { 建材: stock('建材', 86), 水: stock('水', 8), 食物: stock('食物', 152) } },
  });
  const system = state.聚落.建筑系统;
  for (const 蓝图ID of ['rain', 'gather', 'wall', 'warehouse', 'housing']) {
    const ID = `建筑-${++system.序号}`;
    system.实例[ID] = {
      ID,
      蓝图ID,
      名称: 建筑蓝图表.find(x => x.ID === 蓝图ID).名称,
      等级: 1,
      状态: '完好',
      耐久: 100,
      投入人手: 蓝图ID === 'gather' ? 2 : 0,
      职业派工: 蓝图ID === 'gather' ? { 食物收集: 2 } : {},
    };
  }
  const build = { 类型: '建造', 蓝图ID: 'salvage', 数量: 1, 优先级: 0, 人数: 0, 职业派工: {} };
  const project = 提交建筑操作(state, build);
  if (!project.成功) throw Error(project.原因);
  state = project.新状态;
  if (location.search === '?full') state.物资.库存.建材.数量 = 840;

  const commits = [];
  const previews = [];
  const ticket = () => ({ 楼层: 4, 建筑状态签名: String(commits.length + 1) });
  function record(log, received, action) {
    const expected = ticket();
    log.push(structuredClone({ ticket: received, action }));
    if (received.楼层 !== expected.楼层 || received.建筑状态签名 !== expected.建筑状态签名) throw Error('过期票据');
  }
  window.scripts = scripts;
  window.SillyTavern = { getContext: () => ({ getCurrentChatId: () => 'mobile-base-qa' }) };
  window.qa = { state: () => state, commits, previews };
  window.星陨之后_建筑 = {
    查看() {
      const 收支 = 预览建筑收支(state, 20);
      return {
        状态: state,
        系统: 读取建筑系统(state),
        票据: ticket(),
        只读原因: readonly,
        迁移: { 需要迁移: false },
        收支,
        设施运行预测: 收支.设施运行预测,
        仓储: 收支.仓储,
        工期: 预测建筑工期(state),
        劳动力: 预览建筑操作(state, build).劳动力,
        蓝图状态: Object.fromEntries(
          建筑蓝图表.map(x => [x.ID, 预览建筑操作(state, { 类型: '建造', 蓝图ID: x.ID, 人数: 0 })]),
        ),
      };
    },
    async 预览(received, action) {
      record(previews, received, action);
      return 预览建筑决策(state, action, 20);
    },
    async 提交(received, action) {
      record(commits, received, action);
      const result = 提交建筑操作(state, action);
      if (!result.成功) throw Error(result.原因);
      state = result.新状态;
      return result;
    },
  };
}

function installBridge() {
  Object.assign(window, {
    _: parent._,
    SillyTavern: parent.SillyTavern.getContext(),
    星陨之后_建筑: parent.星陨之后_建筑,
    getLastMessageId: () => 4,
    getCurrentCharacterId: () => 'mobile-base-qa.png',
    getScriptTrees: () => structuredClone(parent.scripts),
    getVariables: ({ type }) => (type === 'message' ? { stat_data: structuredClone(parent.qa.state()) } : {}),
    getChatMessages: id => [
      { message_id: id, message: '基地走查', role: 'assistant', swipe_id: 0, is_hidden: false, extra: {} },
    ],
    waitGlobalInitialized: name => (name === '星陨之后_建筑' ? Promise.resolve() : new Promise(() => {})),
    eventOn: () => ({ stop() {} }),
    tavern_events: {},
  });
}

// Check before tap(): Playwright otherwise scrolls the target into view and masks clipped controls.
async function fits(locator, bounds, name) {
  await locator.waitFor();
  const box = await locator.boundingBox();
  const inside =
    box.x >= bounds.x - 1 &&
    box.x + box.width <= bounds.x + bounds.width + 1 &&
    box.y >= bounds.y - 1 &&
    box.y + box.height <= bounds.y + bounds.height + 1;
  assert.ok(inside, `${name}: ${JSON.stringify(box)} outside ${JSON.stringify(bounds)}`);
  return box;
}

async function onScreen(locator, bounds, name) {
  const box = await fits(locator, bounds, name);
  assert.ok(box.width >= 44 && box.height >= 44, `${name}: touch target ${box.width}×${box.height}`);
  assert.ok(
    await locator.evaluate(el => {
      const b = el.getBoundingClientRect();
      return el.contains(el.getRootNode().elementFromPoint(b.left + b.width / 2, b.top + b.height / 2));
    }),
    `${name}: covered`,
  );
  return box;
}

async function openPhone(page, query = '') {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(8000);
  await page.route('**/*', route =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><iframe hidden></iframe>',
    }),
  );
  await page.goto(`http://mobile-base.test/${query}`);
  await page.addScriptTag({ path: lodash });
  await page.addScriptTag({ content: engine });
  await page.evaluate(installService, scripts);
  const frame = page.frames()[1];
  await frame.evaluate(installBridge);
  await frame.addScriptTag({ content: phoneScript });
  const phone = page.locator('#星陨手机宿主 #phone');
  const body = phone.locator('#body');
  await page.locator('#星陨手机宿主 #ball').tap();
  return { phone, body, errors };
}

async function checkMobile(page) {
  const viewport = { x: 0, y: 0, ...page.viewportSize() };
  const { phone, body, errors } = await openPhone(page);
  await body.locator('[data-base-resume]').waitFor();
  await phone.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
  const before = await page.evaluate(() => qa.state());
  const shelf = await fits(body, viewport, '手机内容区');
  if (viewport.width === 320 && viewport.height === 568) assert.ok(shelf.height >= 321);
  for (const id of ['#display-settings', '#close', '.home', '#family-app', '#contacts-app', '#base-app'])
    await onScreen(phone.locator(id), viewport, id);
  const masks = await body.locator('.entries i').evaluateAll(icons =>
    icons.map(icon => getComputedStyle(icon, '::before').maskImage));
  assert.equal(new Set(masks).size, 6);
  assert.ok(masks.every(mask => mask.includes('data:image/svg+xml')));
  const resume = body.locator('[data-base-resume]');
  const suggestion = body.locator('[data-base-suggest="建筑-1"]');
  await onScreen(resume, shelf, '设施运营');
  await onScreen(suggestion, shelf, '雨水收集棚派工建议');
  const dialog = body.locator('[data-starfall-base]');
  const nav = dialog.locator('.base-nav');
  const menu = () => dialog.getByText('切换功能 ▾').tap();
  const back = () => dialog.getByRole('button', { name: '返回原页面' }).tap();
  await resume.tap();
  await dialog.locator('.management-row').first().waitFor();
  assert.equal(await page.locator('dialog[data-starfall-base]').count(), 0);
  await back();
  await suggestion.tap();

  const crew = dialog.locator('.detail-panel .quick-crew');
  const minus = crew.locator('[aria-label="减少运营人数"]');
  const plus = crew.locator('[aria-label="增加运营人数"]');
  const confirm = dialog.locator('.confirmation .primary:enabled');
  const quote = async count => {
    const impact = dialog
      .locator('.detail-panel .quick-impact')
      .filter({ hasText: count === 2 ? /余\s*8\s*份/ : /缺\s*2\s*份/ });
    await impact.waitFor();
    const footer = await onScreen(confirm, viewport, '确认运营派工');
    const room = { ...shelf, height: footer.y - shelf.y };
    await fits(impact, room, '明日供水预测');
    const buttons = [await onScreen(minus, room, '减人'), await onScreen(plus, room, '加人')];
    const preview = await page.evaluate(() => qa.previews.at(-1));
    assert.equal(preview.action.类型, '派工');
    assert.equal(preview.action.实例ID, '建筑-1');
    assert.equal(preview.action.人数, count);
    assert.deepEqual(preview.action.职业派工, { 空闲: count });
    assert.deepEqual(await page.evaluate(() => qa.commits), []);
    assert.deepEqual(await page.evaluate(() => qa.state()), before, '预览不应改变存档');
    return buttons;
  };
  await quote(2);
  await menu();
  const head = await dialog.locator('.book-head').boundingBox();
  const menuBox = await nav.boundingBox();
  assert.ok(Math.abs(menuBox.y - head.y - head.height) < 2, '功能菜单应紧随工作单标题');
  await menu();
  const initial = await quote(2);
  for (const [button, count] of [
    [minus, 1],
    [plus, 2],
  ]) {
    await button.tap();
    const current = await quote(count);
    for (const [i, box] of current.entries()) {
      assert.ok(Math.abs(box.y - initial[i].y) <= 1 && Math.abs(box.x - initial[i].x) <= 1, '报价更新导致人数控件跳动');
    }
  }
  await confirm.tap();
  await dialog.locator('.confirmation').waitFor({ state: 'hidden' });
  const after = await page.evaluate(() => qa.state());
  const commits = await page.evaluate(() => qa.commits);
  assert.equal(commits.length, 1);
  assert.deepEqual(commits[0], await page.evaluate(() => qa.previews.at(-1)));
  assert.deepEqual(after.聚落.建筑系统.实例['建筑-1'].职业派工, { 空闲: 2 });
  assert.equal(after.聚落.建筑系统.实例['建筑-1'].投入人手, 2);
  assert.deepEqual(after.聚落.分工, before.聚落.分工);
  assert.deepEqual(after.物资.库存, before.物资.库存, '派工不应立刻生产或再次扣料');

  const tabs = ['设施', '建造', '工程', '人口', '账目', '专项'];
  const receipt = dialog.locator('.staffing-receipt').filter({ hasText: '运营派工已保存' });
  await receipt.waitFor();
  assert.match(await receipt.innerText(), /原缺\s*12\s*份/);
  assert.match(await receipt.innerText(), /余\s*8\s*份/);
  for (const name of tabs) {
    await menu();
    assert.deepEqual(
      await nav.locator('button').evaluateAll(els => els.map(el => el.getAttribute('aria-label'))),
      tabs,
    );
    const tab = nav.getByRole('button', { name, exact: true });
    await onScreen(tab, shelf, name);
    await tab.tap();
    assert.equal(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth), true);
  }
  await back();
  const project = body.locator('[data-base-project="工程-6"]');
  await onScreen(project, shelf, '下一项施工建议');
  await project.tap();
  await onScreen(confirm, viewport, '确认施工派工');
  const next = await page.evaluate(() => qa.previews.at(-1));
  assert.equal(next.ticket.建筑状态签名, '2');
  assert.equal(next.action.类型, '施工派工');
  assert.equal(next.action.工程ID, '工程-6');
  assert.equal(next.action.人数, 3);
  assert.deepEqual(next.action.职业派工, { 空闲: 3 });
  assert.deepEqual(await page.evaluate(() => qa.commits), commits);
  assert.deepEqual(await page.evaluate(() => qa.state()), after);

  await confirm.tap();
  await dialog.locator('.staffing-receipt').filter({ hasText: '施工派工已保存' }).waitFor();
  assert.equal(await page.evaluate(() => qa.commits.length), commits.length + 1);
  assert.equal((await page.evaluate(() => qa.state())).聚落.建筑系统.工程['工程-6'].投入人数, 3);

  await menu();
  await nav.getByRole('button', { name: '建造', exact: true }).tap();
  const blueprint = dialog.locator('[data-row-id="rain"]');
  await blueprint.scrollIntoViewIfNeeded();
  await onScreen(blueprint, shelf, '选择建造蓝图');
  await blueprint.tap();
  await dialog.locator('.confirmation').filter({ hasText: '登记工程，暂不施工' }).waitFor();
  await dialog.locator('.quick-impact').filter({ hasText: '暂不施工，工程不会推进' }).waitFor();
  const buildPrompt = await page.evaluate(() => qa.previews.at(-1));
  assert.equal(buildPrompt.action.类型, '建造');
  assert.equal(buildPrompt.action.蓝图ID, 'rain');
  assert.equal(buildPrompt.action.人数, 0);
  assert.deepEqual(buildPrompt.action.职业派工, {});
  const beforeBuild = await page.evaluate(() => qa.state());
  const beforeBuildCommits = await page.evaluate(() => qa.commits.length);
  await confirm.tap();
  await dialog.locator('.confirmation').waitFor({ state: 'hidden' });
  assert.equal(await page.evaluate(() => qa.commits.length), beforeBuildCommits + 1);
  const built = await page.evaluate(() => qa.state());
  const oldProjects = new Set(Object.keys(beforeBuild.聚落.建筑系统.工程));
  const added = Object.values(built.聚落.建筑系统.工程).filter(row => !oldProjects.has(row.ID));
  assert.equal(added.length, 1);
  assert.equal(added[0].蓝图ID, 'rain');
  assert.equal(added[0].投入人数, 0);
  assert.deepEqual(added[0].职业派工, {});
  await menu();
  await nav.getByRole('button', { name: '设施', exact: true }).tap();
  const wall = dialog.locator('.management-row[data-row-id="建筑-3"]');
  await wall.getByRole('button', { name: '详情', exact: true }).tap();
  await dialog.getByRole('button', { name: '拆除', exact: true }).tap();
  const demolish = dialog.getByRole('button', { name: '确认拆除', exact: true });
  await demolish.waitFor();
  await dialog.getByRole('heading', { name: '拆除影响', exact: true }).waitFor();
  await onScreen(demolish, viewport, '确认拆除');
  await page.screenshot({ path: `qa-local/base-panorama/demolition-phone-${viewport.width}.png` });
  assert.ok((await page.evaluate(() => qa.state())).聚落.建筑系统.实例['建筑-3']);
  await dialog.getByRole('button', { name: '取消', exact: true }).tap();
  await wall.getByRole('button', { name: '详情', exact: true }).tap();
  await dialog.getByRole('button', { name: '拆除', exact: true }).tap();
  await demolish.tap();
  await page.waitForFunction(() => !qa.state().聚落.建筑系统.实例['建筑-3']);
  assert.equal((await page.evaluate(() => qa.state())).聚落.防御工事, '无');
  assert.deepEqual(errors, []);
}

async function checkReadonly(page) {
  const { body, errors } = await openPhone(page, '?readonly=1');
  const open = body.locator('[data-base-resume]');
  await open.waitFor();
  assert.equal(await body.locator('[data-base-suggest]').count(), 0, '只读手机摘要不应提供派工建议');
  await open.tap();
  const dialog = page.locator('[data-starfall-base]');
  await dialog.locator('.management-row').first().waitFor();
  assert.equal(await dialog.locator('[data-base-suggest]').count(), 0);
  assert.equal(await dialog.locator('.confirmation').count(), 0);
  const staffing = dialog.getByRole('button', { name: /^(预览运营派工|安排运营)$/ }).first();
  await staffing.waitFor();
  assert.equal(await staffing.isDisabled(), true);
  assert.deepEqual(errors, []);
}

console.log('Packed mobile base SHA-256:', sha256(png));
const browser = await chromium.launch(
  process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : { channel: 'chrome' },
);

async function runViewport(width, height, check) {
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
  });
  try {
    await check(page);
  } finally {
    await page.close();
  }
}

try {
  for (const [width, height] of [
    [320, 568],
    [360, 640],
    [375, 812],
    [390, 844],
    [430, 932],
  ]) {
    await runViewport(width, height, checkMobile);
    console.log(
      `PASS ${width}×${height}: phone entry / water previews / fixed controls / single commit / inline menu / construction`,
    );
  }
  await runViewport(320, 568, async page => {
    const { body, errors } = await openPhone(page, '?full');
    const warning = body.locator('[data-warehouse]');
    assert.match(await warning.innerText(), /已满.*1000.*1000.*份/);
    assert.match(await warning.innerText(), /预计下次跨日.*食物 12 份/);
    await warning.tap();
    const dialog = body.locator('[data-starfall-base]');
    assert.match(await dialog.locator('.ledger').getByLabel('仓容提醒').innerText(), /当前待领.*0 份/);
    assert.deepEqual(errors, []);
  });
  console.log('PASS 320×568: warehouse warnings on camp and ledger');
  await runViewport(320, 568, checkReadonly);
  console.log('PASS 320×568: readonly summary / disabled staffing / no confirmation');
} finally {
  await browser.close();
}
