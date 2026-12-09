// Exercise preserved management operations through the shipped React interface.
// Host is a fixture; state transitions use the real game calculators.
import assert from 'node:assert/strict';
import { writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { baseBundle } from '../../../src/星陨之后/工具/打包基地全景.mjs';
import { sourceBundle } from './source-bundle.mjs';
const program = await sourceBundle(['共用/建筑目录.ts', '共用/建筑引擎.ts', '共用/建筑开局.ts', '共用/建筑能力.ts']);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
});
const checks = [],
  errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  await page.setContent('<div id="app"></div>');
  await page.addScriptTag({ content: program });
  await page.addScriptTag({ content: baseBundle() });
  await page.evaluate(() => {
    let state,
      revision = 0,
      ui,
      actions = [];
    const calculate = action =>
      action.类型 === '初始化'
        ? 确认建筑开局(state, action.方案)
        : action.类型 === '迁移'
          ? 迁移建筑旧档(state)
          : ['研究', '绑定远端', '解绑远端'].includes(action.类型)
            ? 执行建筑能力(state, action, { 在基地: true })
            : 提交建筑操作(state, action);
    const service = {
      查看: () => {
        const 收支 = 读取建筑系统(state) ? 预览建筑收支(state, 0) : undefined;
        const 基础 = 预览建筑开局(state, '基础'),
          空白 = 预览建筑开局(state, '空白');
        return {
          状态: state,
          系统: 读取建筑系统(state),
          票据: { 楼层: 4, revision },
          上下文: { 页: 0 },
          开局: { 可初始化: 基础.可执行 || 空白.可执行 },
          迁移: 基础.可执行 || 空白.可执行 ? { 需要迁移: false } : 预览建筑迁移(state),
          收支,
          设施运行预测: 收支?.设施运行预测,
          仓储: 收支?.仓储,
          工期: 预测建筑工期(state),
          能力: 建筑能力选项(state),
          劳动力: 建筑可用劳动力(state),
          蓝图状态: Object.fromEntries(
            建筑蓝图表.map(b => [b.ID, 预览建筑操作(state, { 类型: '建造', 蓝图ID: b.ID })]),
          ),
        };
      },
      预览: async (ticket, action) =>
        action.类型 === '初始化'
          ? 预览建筑开局(state, action.方案)
          : action.类型 === '迁移'
            ? { 可执行: true, 迁移: 预览建筑迁移(state) }
            : ['研究', '绑定远端', '解绑远端'].includes(action.类型)
              ? (() => {
                  const r = calculate(action);
                  return { 可执行: r.成功, 原因: r.原因, 事实: [r.事实] };
                })()
              : 预览建筑决策(state, action, 0),
      提交: async (ticket, action) => {
        if (ticket.revision !== revision) throw Error('状态已变化');
        const r = calculate(action);
        if (!r.成功) throw Error(r.原因);
        actions.push(action);
        state = r.新状态;
        revision++;
        return r;
      },
    };
    const container = document.querySelector('#app');
    const refresh = () => {
      ui.读取(state, 4);
      container.innerHTML = ui.渲染();
    };
    globalThis.qa = {
      read: () => ({ state, actions }),
      reset: mode => {
        ui?.销毁();
        state = {
          开局: { 已完成: true },
          全局: { 当前路线: '季伯常' },
          世界: { 天数: 450 },
          聚落: { 名称: '青竹据点', 控制者: '浦江议事会', 总人口: 40, 民心: 70, 分工: { 研究员: 5, 工匠: 2 } },
          通讯: { 联系人: { 同伴: { 所在: '北站' } } },
          物资: { 库存: { 材: { 名称: '建材', 归属: '聚落', 位置: '仓库', 数量: 500, 单位: '份' } } },
        };
        if (!['opening', 'migration'].includes(mode)) {
          state = 初始化建筑系统(state);
          const system = state.聚落.建筑系统;
          for (const [id, blueprint, level, workers] of [
            [1, 'rain', 1, 2],
            [2, 'rain', 2, 0],
            [3, 'research', 1, 3],
            [4, 'signal', 1, 2],
            [5, 'forecast', 1, 2],
          ])
            system.实例[`建筑-${id}`] = {
              ID: `建筑-${id}`,
              蓝图ID: blueprint,
              名称: 获取建筑蓝图(blueprint).名称,
              等级: level,
              投入人手: workers,
              职业派工: workers ? { [blueprint === 'rain' ? '空闲' : blueprint === 'signal' ? '工匠' : '研究员']: workers } : {},
              // "运行" is a settled-day fixture: actual workers must be recorded
              // separately, as in production. Current assignments alone grant no ability.
              实际职业人手: workers ? { [blueprint === 'rain' ? '空闲' : blueprint === 'signal' ? '工匠' : '研究员']: workers } : {},
              耐久: 100,
              状态: id === 2 ? '损坏' : '完好',
              运行日: 450,
              运行状态: '运行',
            };
          system.序号 = 5;
          system.研究点 = 50;
          system.远端绑定 = ['失联旧站'];
          state.聚落.攻城 = { 下次兽潮日: 451 };
          if (mode === 'project') state = 提交建筑操作(state, { 类型: '建造', 蓝图ID: 'rain', 人数: 3, 职业派工: { 空闲: 3 } }).新状态;
          if (mode === 'ledger') {
            system.操作记录 = Array.from({ length: 45 }, (_, i) => ({
              天数: i + 1,
              对象: '浦江议事会',
              事实: [`回执${i + 1}`],
            }));
            system.日账 = {
              450: {
                天数: 450,
                资源: {},
                运营: Array.from({ length: 125 }, (_, i) => ({
                  名称: `运营${i + 1}`,
                  人手: 1,
                  状态: '运行',
                  产出: {},
                })),
              },
            };
          }
        } else if (mode === 'migration') state.聚落.设施 = { 雨水收集棚: { 等级: 1, 状态: '完好' } };
        else state.聚落.建筑开局草案 = { 已确认: false };
        revision++;
        actions = [];
        ui = __StarfallBasePanorama.createBridge(container, refresh, {
          connected: true,
          ready: async () => {},
          getService: () => service,
        });
        refresh();
      },
    };
  });
  const button = name => page.getByRole('button', { name, exact: true });
  const reset = async (mode = 'normal') => {
    await page.evaluate(mode => qa.reset(mode), mode);
    await button('进入聚落全景 ↗').click();
  };
  const facility = async id => {
    await button('设施').click();
    await page.getByRole('searchbox', { name: '搜索设施或工程' }).fill(`建筑-${id}`);
    await page
      .locator('.list-row')
      .filter({ hasText: `建筑-${id}` })
      .click();
  };
  const commit = async type => {
    await button(`确认${type}`).click();
    await page.waitForFunction(type => qa.read().actions.some(a => a.类型 === type), type);
    return page.evaluate(() => qa.read());
  };
  await reset();
  await facility(1);
  await button('升级').click();
  assert.equal(await page.locator('.upgrade-comparison img').count(), 2);
  assert.match(await page.locator('.panel').innerText(), /向浦江议事会推动建设/);
  let result = await commit('升级');
  assert.equal(Object.values(result.state.聚落.建筑系统.工程)[0].目标等级, 2);
  checks.push('upgrade compares both illustrations and uses actual settlement owner');
  await reset();
  await facility(2);
  await button('修缮').click();
  result = await commit('修缮');
  assert.equal(Object.values(result.state.聚落.建筑系统.工程)[0].类型, '修缮');
  checks.push('damaged facility repair opens a real repair project');
  for (const [control, action] of [
    ['暂停', '暂停'],
    ['优先级', '调序'],
    ['取消与退款', '取消'],
    ['调整施工', '施工派工'],
  ]) {
    await reset('project');
    await button('工程').click();
    await page.locator('.list-row').first().click();
    await button(control).click();
    if (action === '调序') {
      await page.getByText('高级设置', { exact: true }).click();
      await page.getByRole('spinbutton', { name: '工程优先级' }).fill('4');
    }
    if (action === '施工派工') await page.getByRole('spinbutton', { name: '空闲', exact: true }).fill('2');
    result = await commit(action);
    checks.push(`project action ${action} reaches authoritative commit`);
  }
  await reset();
  await facility(3);
  await page.locator('.list-row').filter({ hasText: '修炼室' }).click();
  result = await commit('研究');
  assert.ok(result.state.聚落.建筑系统.已解锁.includes('修炼室'));
  assert.equal(result.state.聚落.建筑系统.研究点, 30);
  await reset();
  await facility(4);
  await page.locator('.list-row').filter({ hasText: '失联旧站' }).click();
  result = await commit('解绑远端');
  assert.deepEqual(result.state.聚落.建筑系统.远端绑定, []);
  checks.push('research spends points; lost-contact remote binding can still be removed');
  await reset();
  await facility(5);
  assert.match(await page.locator('.panel').innerText(), /兽潮 · 第 451 天 · 还有 1 天/);
  checks.push('forecast shows the scheduled event as readable player text');
  await reset();
  await button('设施').click();
  await page.getByText('同型建筑批量管理', { exact: true }).click();
  await page
    .getByRole('heading', { name: '雨水收集棚', exact: true })
    .locator('..')
    .getByRole('button', { name: '运营派工', exact: true })
    .click();
  await page.getByRole('spinbutton', { name: '空闲', exact: true }).fill('1');
  result = await commit('批量派工');
  assert.equal(
    Object.values(result.state.聚落.建筑系统.实例)
      .filter(x => x.蓝图ID === 'rain')
      .reduce((n, x) => n + x.投入人手, 0),
    1,
  );
  checks.push('batch operation staffing forwards the selected blueprint and total workers');
  await reset('ledger');
  await button('账目').click();
  await page.getByText('历史工程与操作回执', { exact: true }).click();
  await button('操作回执下一页').click();
  await button('操作回执下一页').click();
  assert.match(await page.getByRole('region', { name: '操作回执', exact: true }).innerText(), /回执1(?:\s|$)/);
  await page.getByText('已结算账目', { exact: true }).click();
  await page.getByText('岗位与施工明细', { exact: true }).click();
  for (let i = 0; i < 6; i++) await button('第450天运营下一页').click();
  assert.match(await page.getByRole('region', { name: '第450天运营', exact: true }).innerText(), /运营125/);
  checks.push('all retained receipts and more than 100 daily operations are reachable through pagination');
  await reset('opening');
  await button('基础存量').click();
  result = await commit('初始化');
  assert.ok(Object.keys(result.state.聚落.建筑系统.实例).length > 0);
  checks.push('opening initialization remains available');
  await reset('migration');
  await button('核对旧据点迁移').click();
  result = await commit('迁移');
  assert.ok(Object.values(result.state.聚落.建筑系统.实例).some(item => item.蓝图ID === 'rain'));
  checks.push('legacy settlement migration remains accessible');
  assert.deepEqual(errors, []);
  await mkdir(resolve('qa-local/base-panorama'), { recursive: true });
  await writeFile(
    resolve('qa-local/base-panorama/actions-result.json'),
    JSON.stringify({ status: 'PASS', kind: 'Production UI and calculators; simulated host', checks }, null, 2),
  );
  console.log(checks.join('\n'));
} catch (error) {
  console.error('Browser errors:', errors);
  throw error;
} finally {
  await browser.close();
}
