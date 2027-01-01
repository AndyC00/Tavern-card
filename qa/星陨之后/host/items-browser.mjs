// Production PNG UI and settlement services in isolated Chromium; Tavern messaging is a fixture.
import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { chromium } from 'playwright-core';
import { readCardPng, defaultPngPath } from '../artifact.mjs';
import { readPackedBottom } from '../../../src/星陨之后/工具/读取打包界面.mjs';
import { Schema } from '../../../src/星陨之后/schema.ts';

const require = createRequire(import.meta.url);
const card = readCardPng(await readFile(defaultPngPath)).card.data;
const scripts = card.extensions.tavern_helper.scripts;
const settlement = scripts.find(script => script.name.endsWith('_结算')).content;
const bottom = readPackedBottom(card);
const uiCode = /<script>([\s\S]*?)<\/script>/.exec(bottom)[1];
const html = bottom.replace(/<script>[\s\S]*?<\/script>/, '');
const evidence = 'qa-local/items-browser';
await mkdir(evidence, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const errors = [], checks = [];
let activePage;
const state = Schema.parse({
  全局: { 当前路线: '陆知行', 结构版本: 2 }, 开局: { 已完成: true }, 世界: { 天数: 2, 时间: '12:00', 当前地点: '青竹' },
  人物: { 陆知行: { 状态: '同行', 位置: '青竹', 实力: { 阶位: 2, 主异能: { 系别ID: 'fire', 品级: 'A' } }, 生存: { 理智: 30 } } },
  聚落: { 名称: '青竹', 总人口: 40, 分工: { 研究员: 4, 工匠: 4 }, 建筑系统: { 版本: 2, 最后结算日: 2, 已解锁: [], 实例: {
    identify: { ID: 'identify', 蓝图ID: 'identify', 名称: '遗物鉴定所', 等级: 1, 状态: '完好', 职业派工: { 研究员: 2 }, 实际职业人手: { 研究员: 2 }, 实际人手: 2, 运行日: 2, 运行状态: '运行' },
    workshop: { ID: 'workshop', 蓝图ID: 'workshop', 名称: '工匠坊', 等级: 1, 状态: '完好', 职业派工: { 工匠: 3 }, 实际职业人手: { 工匠: 3 }, 实际人手: 3, 运行日: 2, 运行状态: '运行' },
  } } },
  物资: { 库存: {
    工具: { 名称: '打火机', 分类: '工具', 数量: 3, 重量: 0.1, 归属: '陆知行', 位置: '随身' },
    丹: { 名称: '凝神丹', 分类: '丹药', 数量: 2, 阶位: 1, 重量: 0.1, 归属: '陆知行', 位置: '随身' },
    空间: { 名称: '空间戒指', 分类: '空间物品', 数量: 1, 品质: '蓝', 重量: 0.1, 归属: '陆知行', 位置: '随身' },
    A: { 名称: '赤色残片', 分类: '遗物', 数量: 1, 阶位: 4, 品质: '紫', 特性: '秘密火焰', 重量: 1, 归属: '陆知行', 位置: '随身' },
    B: { 名称: '青铜残片', 分类: '遗物', 数量: 1, 阶位: 3, 品质: '蓝', 特性: '秘密寒冰', 重量: 1, 归属: '陆知行', 位置: '随身' },
  } },
});
function install({ state, scripts }) {
  const rows = [{ role: 'assistant', message: '物品界面验收', message_id: 0, swipe_id: 0, data: { stat_data: state }, extra: {} }];
  const listeners = new Map();
  let sequence = 0;
  Object.defineProperty(window.crypto, 'randomUUID', { value: () => 'item-browser-' + (++sequence) });
  const on = (name, fn) => { const set = listeners.get(name) || new Set(); set.add(fn); listeners.set(name, set); return { stop: () => set.delete(fn) }; };
  const emit = async (name, ...args) => { for (const fn of listeners.get(name) || []) await fn(...args); };
  Object.assign(window, {
    getCurrentCharacterId: () => 'items-browser-fixture', getScriptTrees: () => structuredClone(scripts),
    getCurrentMessageId: () => rows.length - 1, getLastMessageId: () => rows.length - 1,
    getVariables: ({ type, message_id } = {}) => type === 'message' ? structuredClone(rows.at(message_id ?? -1)?.data || {}) : {},
    replaceVariables: (data, { message_id }) => { rows.at(message_id).data = structuredClone(data); },
    getChatMessages: (id, options = {}) => (typeof id === 'string' ? rows.slice(0, Number(id.split('-').at(-1)) + 1) : [rows.at(id)].filter(Boolean))
      .filter(row => !options.role || row.role === options.role).map(row => ({ ...row, swipes: [row.message] })),
    createChatMessages: async list => { for (const row of list) rows.push({ ...structuredClone(row), message_id: rows.length, swipe_id: 0, extra: row.extra || {} }); },
    setChatMessages: async list => list.forEach(({ message_id, ...row }) => Object.assign(rows.at(message_id), structuredClone(row))),
    eventOn: on, eventMakeFirst: on, eventMakeLast: on, eventEmit: emit,
    tavern_events: Object.fromEntries(['CHAT_CHANGED', 'MESSAGE_RECEIVED', 'MESSAGE_SENT', 'MESSAGE_UPDATED', 'MESSAGE_SWIPED', 'GENERATION_AFTER_COMMANDS', 'CHAT_COMPLETION_PROMPT_READY', 'GENERATION_STARTED', 'GENERATION_ENDED', 'GENERATION_STOPPED', 'GENERATE_AFTER_COMBINE_PROMPTS', 'WORLDINFO_ENTRIES_LOADED'].map(name => [name, name])),
    initializeGlobal: (name, value) => { window[name] = value; },
    waitGlobalInitialized: async name => { while (!(name in window)) await new Promise(resolve => setTimeout(resolve, 10)); return window[name]; },
    SillyTavern: { getCurrentChatId: () => 'items-browser-fixture' }, stopGenerationById() {},
    triggerSlash: async () => {
      rows.push({ role: 'assistant', message: '承接既定用药效果。', message_id: rows.length, swipe_id: 0, data: structuredClone(rows.at(-1).data), extra: {} });
      await emit('MESSAGE_RECEIVED');
    },
    generateRaw: async options => ({ tool_calls: [{ function: { name: options.tool_choice.function.name,
      arguments: JSON.stringify({ name: '赤烬长刀', tier: 3, quality: '蓝', weight: 2.8, description: '残片铸成的长刀。' }) } }] }),
  });
  window.Mvu = { events: { VARIABLE_UPDATE_STARTED: '开始', COMMAND_PARSED: '补丁', VARIABLE_UPDATE_ENDED: '结束' }, isDuringExtraAnalysis: () => false,
    getMvuData: window.getVariables, replaceMvuData: window.replaceVariables };
  window.qa = { rows, state: () => rows.at(-1).data.stat_data, emit };
  localStorage.setItem('星陨之后·底栏页签', '背包');
}
try {
  for (const width of [900, 375, 320]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 } });
    activePage = page; page.setDefaultTimeout(10000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('dialog', dialog => dialog.accept());
    await page.setContent(html);
    await page.addScriptTag({ path: require.resolve('lodash/lodash.js') });
    await page.addScriptTag({ path: require.resolve('jquery') });
    // setContent uses an opaque origin, so provide device preference storage without touching user storage.
    await page.evaluate(() => {
      const storage = new Map(); Object.defineProperty(window, 'localStorage', { value: { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) } });
    });
    await page.evaluate(install, { state, scripts });
    await page.addScriptTag({ content: '(() => {\n' + settlement + '\n})();' });
    await page.waitForFunction(() => !!window.星陨之后_物品);
    await page.addScriptTag({ content: uiCode });
    const tab = name => page.locator(`#tabs [data-k="${name}"]`);
    await tab('背包').click();
    await page.locator('[data-item-action="分解"]').waitFor();
    await page.locator('[data-item-action="分解"]').click();
    assert.equal(await page.evaluate(() => qa.state().物资.资源汇总.建材), 0.1);
    await tab('库存').click(); assert.match(await page.locator('#panes').innerText(), /0\.1/);
    await page.evaluate(() => Object.assign(qa.state().物资.库存, {
      修复料: { 名称: '建材', 分类: '材料', 数量: 3, 位置: '仓库', 归属: '聚落', 单位: '份' },
      修复甲: { 名称: '破旧板甲', 分类: '防具', 数量: 1, 位置: '仓库', 归属: '聚落', 品质: '蓝', 耐久: 35 },
      修复刀: { 名称: '磨损短刀', 分类: '武器', 数量: 1, 位置: '随身', 归属: '陆知行', 品质: '绿', 耐久: 79 },
    }));
    await tab('人物').click();
    await page.locator('[data-equipment-field="槽位"][data-slot="饰品1"]').selectOption('空间');
    await page.waitForFunction(() => qa.state().人物.陆知行.装备.饰品1 === '空间');
    await tab('背包').click();
    assert.doesNotMatch(await page.locator('#panes').innerText(), /秘密火焰|秘密寒冰|4阶|3阶/);
    assert.equal(await tab('基地').count(), 0);
    await page.addScriptTag({ content: '(() => {\n' + scripts.at(-1).content + '\n})();' });
    await page.locator('#星陨手机宿主 #ball').click();
    await page.locator('#星陨手机宿主 #base-app').click();
    await page.locator('[data-base-resume]').click();

    await page.locator('[data-row-id="identify"]').getByRole('button', { name: '详情', exact: true }).click();
    const relicSection = page.getByRole('region', { name: '遗物鉴定' });
    // section has an accessible label, and is rendered by the production React component.
    await relicSection.getByRole('checkbox').nth(1).check();
    await relicSection.getByRole('checkbox').nth(0).check();
    await relicSection.getByRole('button', { name: /加入鉴定队列/ }).click();
    await relicSection.getByRole('button',{name:'确认鉴定入队'}).click();
    await page.waitForFunction(() => qa.state().聚落.建筑系统.实例.identify.鉴定队列?.length === 2);
    assert.deepEqual(await page.evaluate(() => qa.state().聚落.建筑系统.实例.identify.鉴定队列.map(item => item.物品)), ['B', 'A']);
    await relicSection.getByRole('button', { name: '取消', exact: true }).first().click();
    await relicSection.getByRole('button',{name:'确认取消鉴定'}).click();
    await page.waitForFunction(() => qa.state().聚落.建筑系统.实例.identify.鉴定队列.length === 1);
    await page.screenshot({ path: `${evidence}/queue-${width}.png`, fullPage: true });
    await page.getByRole('button', { name: '返回列表', exact: true }).click();
    await page.locator('[data-row-id="workshop"]').getByRole('button', { name: '详情', exact: true }).click();
    const forgeSection = page.getByRole('region', { name: '遗物铸造' });
    await forgeSection.locator('select').first().selectOption('B');
    await forgeSection.getByRole('button', {name:'预览铸造'}).click();
    await forgeSection.getByRole('button', {name:'确认遗物铸造'}).click();
    await page.waitForFunction(() => Object.values(qa.state().物资.库存).some(item => item.名称 === '赤烬长刀'));
    assert.equal(await page.evaluate(() => qa.state().物资.库存.B), undefined);
    await page.screenshot({ path: `${evidence}/forge-${width}.png`, fullPage: true });
    await page.getByRole('button', { name: '返回列表', exact: true }).click();
    await page.getByText('切换功能 ▾').click();
    await page.getByRole('button', { name: '专项', exact: true }).click();
    await page.getByRole('button', { name: /耐久修复/ }).click();
    const repair = page.getByRole('region', { name: '工匠坊耐久修复' });
    await repair.waitFor();
    assert.match(await repair.innerText(), /磨损短刀/);
    await repair.getByRole('button', { name: '防具', exact: true }).click();
    assert.doesNotMatch(await repair.innerText(), /磨损短刀/);
    await repair.getByRole('button', { name: /破旧板甲/ }).click();
    await repair.getByText('预览修复').click();
    await repair.getByText(/35 → 83/).waitFor();
    await repair.getByRole('combobox').selectOption('1');
    assert.equal(await repair.getByText('确认修复').count(), 0);
    await repair.getByText('预览修复').click();
    await repair.getByText(/35 → 51/).waitFor();
    assert.equal(await page.evaluate(() => qa.state().物资.库存.修复甲.耐久), 35);
    assert.equal(await repair.evaluate(el => el.scrollWidth <= el.clientWidth), true);
    await page.locator('#星陨手机宿主 #phone').screenshot({ path: `${evidence}/repair-${width}.png` });
    await repair.getByText('确认修复').click();
    await page.waitForFunction(() => qa.state().物资.库存.修复甲.耐久 === 51);
    assert.equal(await page.evaluate(() => qa.state().物资.资源汇总.建材), 2.1);
    await page.getByRole('button', { name: '返回列表', exact: true }).click();
    await page.getByRole('button', { name: '返回原页面', exact: true }).click();
    await page.locator('#星陨手机宿主 #close').click();
    await tab('背包').click();
    await page.locator('[data-item-action="使用"][data-item-key="丹"]').click();
    await page.locator('[data-medicine-confirm]').click();
    await page.waitForFunction(() => qa.rows.length === 3);
    assert.equal(await page.evaluate(() => qa.state().人物.陆知行.生存.理智), 50);
    assert.match(await page.evaluate(() => qa.rows[1].message), /凝神丹/);
    checks.push({ width, decomposition: true, spaceEquipment: true, queueOrder: ['B', 'A'], cancel: true, forge: true, repair: true, medicineMessage: true });
    await page.close();
  }
  assert.deepEqual(errors, []);
  await writeFile(`${evidence}/result.json`, JSON.stringify({ checks, errors, host: 'NOT_RUN' }, null, 2));
  console.log('物品正式PNG与结算服务浏览器验收通过', JSON.stringify(checks));
} catch(error) { console.log('UI errors', JSON.stringify(errors)); if (activePage && !activePage.isClosed()) { await activePage.screenshot({ path: `${evidence}/failure.png`, fullPage: true }); console.log((await activePage.locator('body').innerText()).slice(-4500)); console.log('fixture state', JSON.stringify(await activePage.evaluate(() => qa.state().物资.库存))); console.log('fixture rows', await activePage.evaluate(() => qa.rows.map(row => row.message)));  } throw error; } finally { await browser.close(); }
