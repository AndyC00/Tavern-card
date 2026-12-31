// Actual Worker and production service; host variables are isolated fixtures.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { baseWorkerSource } from '../../../src/星陨之后/工具/打包基地全景.mjs';
import { sourceBundle } from './source-bundle.mjs';

const workerSource = baseWorkerSource();
const program = await sourceBundle(
  ['共用/建筑目录.ts', '共用/建筑引擎.ts', '脚本/结算/建筑服务.ts', '脚本/结算/遗物服务.ts'],
  (source, url) => source.replace(
    "const 建筑预测线程源码 = ''; // @base-worker",
    `const 建筑预测线程源码 = ${JSON.stringify(workerSource)};`,
  ) + (decodeURIComponent(url.pathname).endsWith('/建筑服务.ts') ? '\nexport { 查看建筑, 预览建筑 };' : decodeURIComponent(url.pathname).endsWith('/遗物服务.ts') ? '\nexport { 遗物建筑动作, 遗物建筑选项 };' : ''),
);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
const errors = [],
  checks = [];
try {
  const page = await browser.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.addScriptTag({ content: program });
  await page.evaluate(() => {
    const NativeWorker = Worker;
    globalThis.workerStats = { started: 0, stopped: 0 };
    globalThis.Worker = class extends NativeWorker {
      constructor(url) {
        super(url);
        workerStats.started++;
      }
      terminate() {
        workerStats.stopped++;
        super.terminate();
      }
    };
    globalThis.$ = target => ({ one: (type, callback) => target.addEventListener(type, callback, { once: true }) });
    let state = 初始化建筑系统({
      开局: { 已完成: true },
      全局: { 当前路线: '陆知行' },
      世界: { 天数: 0 },
      聚落: { 名称: '线程测试据点', 总人口: 100, 民心: 70, 分工: {} },
      物资: { 库存: { 材: { 名称: '建材', 数量: 10000, 单位: '份', 归属: '聚落', 位置: '仓库' } } },
    });
    globalThis.校验物资操作档案 = () => ({ s: state });
    globalThis.读物资操作档案 = () => ({ s: state, 票据: { 楼层: 4 } });
    globalThis.读当前消息页 = () => ({ swipe_id: 0 });
    globalThis.SillyTavern = { getCurrentChatId: () => 'worker-qa' };
    globalThis.脚本繁忙原因 = () => '';
    globalThis.公共口粮人数 = () => 0;
    globalThis.通知底栏刷新 = () => {
      globalThis.refreshes = (globalThis.refreshes ?? 0) + 1;
    };
    globalThis.qa = {
      ticket: () => ({ 楼层: 4, 建筑报价版本: 建筑目录版本, 建筑状态签名: JSON.stringify(state) }),
      state: () => state,
      mutate: () => {
        state.聚落.民心--;
      },
      preview: action => 预览建筑(qa.ticket(), action),
      view: () => 查看建筑(state, 4),
    };
  });
  const data = await page.evaluate(async () => {
    const before = JSON.stringify(qa.state());
    const actions = [
      { 类型: '建造', 蓝图ID: 'rain', 人数: 3, 职业派工: { 空闲: 3 } },
      { 类型: '建造', 蓝图ID: 'rain', 数量: 2, 人数: 6, 职业派工: { 空闲: 6 } },
    ];
    const expected = actions.map(action => 预览建筑决策(qa.state(), action, 0));
    const actual = await Promise.all(actions.map(action => qa.preview(action)));
    return { before, after: JSON.stringify(qa.state()), expected, actual, stats: workerStats };
  });
  assert.ok(data.actual.every(result => result.可执行), 'legal idle-profession construction previews must succeed');
  assert.deepEqual(data.actual, data.expected);
  assert.equal(data.before, data.after);
  assert.equal(data.stats.started, 1);
  checks.push('real Worker matches authoritative engine, concurrent requests remain distinct, state unchanged');
  const stale = await page.evaluate(async () => {
    const pending = qa.preview({ 类型: '建造', 蓝图ID: 'rain', 人数: 3, 职业派工: { 空闲: 3 } });
    qa.mutate();
    try {
      await pending;
      return 'unexpected success';
    } catch (error) {
      return error.message;
    }
  });
  assert.match(stale, /状态已变化/);
  checks.push('production service revalidates ticket after async prediction');
  const overview = await page.evaluate(async () => {
    const first = qa.view();
    const initiallyPending = first.预测中;
    for (let i = 0; i < 100 && !globalThis.refreshes; i++) await new Promise(r => setTimeout(r, 20));
    const second = qa.view();
    return {
      initiallyPending,
      done: !second.预测中,
      actual: second.收支,
      expected: 预览建筑收支(qa.state(), 0),
      refreshes,
    };
  });
  assert.equal(overview.initiallyPending, true);
  assert.equal(overview.done, true);
  assert.deepEqual(overview.actual, overview.expected);
  assert.equal(overview.refreshes, 1);
  checks.push('overview is asynchronous and refreshes once with computed balances');
  const stopped = await page.evaluate(async () => {
    const pending = qa.preview({ 类型: '建造', 蓝图ID: 'rain', 人数: 3, 职业派工: { 空闲: 3 } });
    dispatchEvent(new Event('pagehide'));
    try {
      await pending;
      return {};
    } catch (error) {
      return { error: error.message, stats: workerStats };
    }
  });
  assert.match(stopped.error, /预测已中止/);
  assert.equal(stopped.stats.stopped, 1);
  checks.push('unload terminates Worker and rejects outstanding calculations');
  assert.deepEqual(errors, []);
  const out = resolve('qa-local/base-panorama');
  await mkdir(out, { recursive: true });
  await writeFile(
    resolve(out, 'worker-result.json'),
    JSON.stringify({ status: 'PASS', kind: 'Production service and real Worker, isolated host', checks }, null, 2),
  );
  console.log(checks.join('\n'));
} finally {
  await browser.close();
}
