// Exercise preserved management operations through the shipped React interface.
// Host is a fixture; state transitions use the real game calculators.
import assert from 'node:assert/strict';
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { baseBundle } from '../../../src/星陨之后/工具/打包基地全景.mjs';
import { sourceBundle } from './source-bundle.mjs';
const program = await sourceBundle(['共用/建筑目录.ts', '共用/建筑引擎.ts', '共用/建筑开局.ts', '共用/建筑能力.ts']);
const bundle = process.env.STARFALL_BASE_BUNDLE_FILE
  ? await readFile(process.env.STARFALL_BASE_BUNDLE_FILE, 'utf8')
  : baseBundle();
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--disable-webgl', '--disable-webgl2'],
});
const checks = [],
  errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  await page.setContent('<div id="app"></div>');
  await page.addScriptTag({ content: program });
  await page.addScriptTag({ content: bundle });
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
              职业派工: workers
                ? { [blueprint === 'rain' ? '空闲' : blueprint === 'signal' ? '工匠' : '研究员']: workers }
                : {},
              // "运行" is a settled-day fixture: actual workers must be recorded
              // separately, as in production. Current assignments alone grant no ability.
              实际职业人手: workers
                ? { [blueprint === 'rain' ? '空闲' : blueprint === 'signal' ? '工匠' : '研究员']: workers }
                : {},
              耐久: 100,
              状态: id === 2 ? '损坏' : '完好',
              运行日: 450,
              运行状态: '运行',
            };
          if (mode === 'maid') {
            state.聚落.男性人数 = 20;
            state.聚落.女性人数 = 20;
            state.聚落.分工.女仆 = 1;
          }
          system.序号 = 5;
          system.研究点 = 50;
          system.远端绑定 = ['失联旧站'];
          state.聚落.攻城 = { 下次兽潮日: 451 };
          if (mode === 'project') {
            state = 提交建筑操作(state, { 类型: '建造', 蓝图ID: 'rain', 人数: 3, 职业派工: { 空闲: 3 } }).新状态;
            state.物资.库存.水 = {
              名称: '水',
              资源ID: '水',
              分类: '饮水',
              归属: '聚落',
              位置: '仓库',
              数量: 24,
              单位: '份',
            };
          }
          if (['prerequisite-low', 'prerequisite-project'].includes(mode)) {
            system.实例['建筑-6'] = {
              ID: '建筑-6',
              蓝图ID: 'gather',
              名称: '采集站',
              等级: 1,
              状态: '完好',
              耐久: 100,
              投入人手: 0,
              职业派工: {},
            };
            system.序号 = 6;
            if (mode === 'prerequisite-project') {
              const upgrade = 提交建筑操作(state, { 类型: '升级', 实例ID: '建筑-6', 人数: 0, 职业派工: {} });
              if (!upgrade.成功) throw Error(`prerequisite fixture: ${upgrade.原因}`);
              state = upgrade.新状态;
            }
          }
          if (mode === 'storage-fit') state.物资.库存.材.数量 = 480;
          if (mode === 'demolition') state.物资.库存.材.数量 = 100;
          if (mode === 'storage-risk') state.物资.库存.材.数量 = 490;
          if (mode === 'ledger') {
            state.物资.库存.材.数量 = 500;
            system.待领产出.食物 = { 资源ID: '食物', 名称: '食物', 数量: 12, 单位: '份' };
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
    await page.getByRole('button', { name: /设施运营|浏览建筑图鉴|核对旧据点迁移|选择营地起点/ }).click();
    await page.locator('.base-list').waitFor();
    assert.equal(await page.locator('canvas').count(), 0);
  };
  const facility = async id => {
    await button('切换功能 ▾').click();
    await button('设施').click();
    await page.getByRole('searchbox', { name: '搜索设施或工程' }).fill(`建筑-${id}`);
    await page
      .locator(`.management-row[data-row-id="建筑-${id}"]`)
      .getByRole('button', { name: '详情', exact: true })
      .click();
  };
  const openRainBatch = async (tab, action) => {
    await reset(tab === '工程' ? 'project' : 'normal');
    await button('切换功能 ▾').click();
    await button(tab).click();
    await page.getByText('同型建筑批量管理', { exact: true }).click();
    await page.getByRole('combobox', { name: '批量蓝图类型', exact: true }).selectOption('rain');
    await page
      .getByRole('heading', { name: '雨水收集棚', exact: true })
      .locator('..')
      .getByRole('button', { name: action, exact: true })
      .click();
  };
  const commit = async type => {
    await button(`确认${type}`).click();
    await page.waitForFunction(type => qa.read().actions.some(a => a.类型 === type), type);
    return page.evaluate(() => qa.read());
  };
  const openParentPrerequisite = async mode => {
    await reset(mode);
    await button('切换功能 ▾').click();
    await button('建造').click();
    await page
      .locator('.blueprint-card')
      .filter({ has: page.locator('b', { hasText: /^医材圃$/ }) })
      .click();
    await page.getByRole('spinbutton', { name: '数量', exact: true }).fill('3');
    await page.getByText('建设前置与逐级资料', { exact: true }).click();
    await button('查看 采集站 2 级').click();
  };
  const assertParentRestored = async () => {
    assert.equal(await page.getByRole('spinbutton', { name: '数量', exact: true }).inputValue(), '3');
    assert.equal(await page.getByText('前置子任务 · 原任务仍保留', { exact: true }).count(), 0);
    assert.equal((await page.evaluate(() => qa.read())).actions.length, 0, 'draft navigation must not commit');
  };
  await openParentPrerequisite('prerequisite-low');
  assert.equal(await page.locator('.detail-panel h2').innerText(), '升级 · 采集站');
  assert.equal(await page.locator('.detail-panel .upgrade-comparison img').count(), 2);
  await button('返回原任务').click();
  await button('替换草稿并继续').click();
  await assertParentRestored();
  checks.push(
    'an owned lower-level prerequisite opens an upgrade, not a duplicate new build; parent quantity survives',
  );
  await openParentPrerequisite('prerequisite-project');
  const prerequisiteProjectID = Object.keys((await page.evaluate(() => qa.read())).state.聚落.建筑系统.工程)[0];
  assert.ok((await page.locator('.detail-panel').innerText()).includes(prerequisiteProjectID));
  assert.equal(await page.getByText('前置子任务 · 原任务仍保留', { exact: true }).count(), 1);
  await button('继续刚才的操作').click();
  await assertParentRestored();
  await page.getByText('建设前置与逐级资料', { exact: true }).click();
  await button('查看 采集站 2 级').click();
  await page.locator('.detail-panel').getByRole('button', { name: '调整施工', exact: true }).click();
  assert.equal(await page.locator('.detail-panel h2').innerText(), '替换未提交草稿？');
  await button('替换草稿并继续').click();
  assert.equal(await page.locator('.detail-panel h2').innerText(), '施工派工 · 采集站');
  await page.getByRole('spinbutton', { name: '空闲', exact: true }).fill('2');
  await button('返回原任务').click();
  await button('替换草稿并继续').click();
  await assertParentRestored();
  assert.equal(await page.getByRole('spinbutton', { name: '空闲', exact: true }).inputValue(), '0');
  checks.push(
    'existing prerequisite project uses its real ID; child staffing replacement and parent resume preserve drafts without duplicate parent',
  );
  await reset();
  await facility(1);
  await button('升级').click();
  assert.equal(await page.locator('.upgrade-comparison img').count(), 2);
  assert.match(await page.locator('.detail-panel').innerText(), /向浦江议事会推动建设/);
  let result = await commit('升级');
  assert.equal(Object.values(result.state.聚落.建筑系统.工程)[0].目标等级, 2);
  checks.push('upgrade compares both illustrations and uses actual settlement owner');
  await reset();
  await facility(2);
  await page.locator('.detail-panel').getByRole('button', { name: '修缮', exact: true }).click();
  result = await commit('修缮');
  assert.equal(Object.values(result.state.聚落.建筑系统.工程)[0].类型, '修缮');
  checks.push('damaged facility repair opens a real repair project');
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await reset('demolition');
    await facility(1);
    assert.equal(await button('再建一座').count(), 0);
    await page.locator('.detail-panel').getByRole('button', { name: '拆除', exact: true }).click();
    await button('确认拆除').waitFor();
    await page.getByRole('heading', { name: '拆除影响', exact: true }).waitFor();
    await mkdir(resolve('qa-local/base-panorama'), { recursive: true });
    await page.screenshot({ path: resolve(`qa-local/base-panorama/demolition-${width}.png`) });
    assert.ok((await page.evaluate(() => qa.read())).state.聚落.建筑系统.实例['建筑-1']);
    await button('返回').click();
    assert.equal((await page.evaluate(() => qa.read())).actions.length, 0);
    await facility(1);
    await page.locator('.detail-panel').getByRole('button', { name: '拆除', exact: true }).click();
    result = await commit('拆除');
    assert.equal(result.state.聚落.建筑系统.实例['建筑-1'], undefined);
    assert.equal(Object.keys(result.state.聚落.建筑系统.实例).length, 4);
    assert.equal(result.actions.filter(x => x.类型 === '拆除').length, 1);
    assert.equal(
      Object.values(result.state.物资.库存).reduce((n, x) => n + x.数量, 0),
      112,
    );
    await reset();
    await facility(1);
    await page.locator('.detail-panel').getByRole('button', { name: '拆除', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: '超出' }).waitFor();
    assert.equal(await button('确认拆除').isDisabled(), true);
    assert.ok((await page.evaluate(() => qa.read())).state.聚落.建筑系统.实例['建筑-1']);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  checks.push(
    'desktop and narrow viewport demolition require confirmation, cancellation preserves state, full storage blocks removal',
  );
  for (const [control, action] of [
    ['暂停', '暂停'],
    ['优先级', '调序'],
    ['取消与退款', '取消'],
    ['调整施工', '施工派工'],
  ]) {
    await reset('project');
    await button('切换功能 ▾').click();
    await button('工程').click();
    const projectRow = page.locator('.management-row').first();
    if (action === '施工派工') await projectRow.getByRole('button', { name: control, exact: true }).click();
    else {
      await projectRow.getByRole('button', { name: '详情', exact: true }).click();
      await page.locator('.detail-panel').getByRole('button', { name: control, exact: true }).click();
    }
    if (action === '调序') {
      await page.getByText('高级设置', { exact: true }).click();
      await page.getByRole('spinbutton', { name: '工程优先级' }).fill('4');
    }
    if (action === '施工派工') await page.getByRole('spinbutton', { name: '空闲', exact: true }).fill('2');
    result = await commit(action);
    const projects = Object.values(result.state.聚落.建筑系统.工程);
    if (action === '暂停') {
      assert.equal(projects[0].状态, '暂停');
      await page.locator('.management-row').first().getByRole('button', { name: '详情', exact: true }).click();
      await page.locator('.detail-panel').getByRole('button', { name: '复工', exact: true }).click();
      result = await commit('复工');
      assert.equal(Object.values(result.state.聚落.建筑系统.工程)[0].状态, '施工中');
    }
    if (action === '调序') assert.equal(projects[0].优先级, 4);
    if (action === '取消') {
      assert.equal(projects.length, 0);
      // Stock exceeds the 500-unit base capacity so the entire refund must remain pending.
      const pendingMaterial = Object.values(result.state.聚落.建筑系统.待领产出)
        .filter(x => x.资源ID === '建材')
        .reduce((n, x) => n + x.数量, 0);
      assert.equal(pendingMaterial, 12, 'capacity overflow must retain the full material refund');
      assert.equal(
        result.state.物资.库存.材.数量 + pendingMaterial,
        500,
        'stock plus pending must refund the paid material exactly once',
      );
    }
    if (action === '施工派工') assert.deepEqual(projects[0].职业派工, { 空闲: 2 });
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
  await facility(4);
  await page.locator('.list-row').filter({ hasText: '北站' }).click();
  result = await commit('绑定远端');
  assert.deepEqual(result.state.聚落.建筑系统.远端绑定, ['北站']);
  checks.push('research spends points; lost-contact binding can be removed and a reachable remote site can be bound');
  await reset();
  await facility(5);
  assert.match(await page.locator('.detail-panel').innerText(), /兽潮 · 第 451 天 · 还有 1 天/);
  checks.push('forecast shows the scheduled event as readable player text');
  await reset('maid');
  await page
    .locator('[data-row-id="建筑-3"]')
    .getByRole('button', { name: /^(安排运营|预览运营派工)$/ })
    .click();
  await page.getByRole('spinbutton', { name: '研究员', exact: true }).fill('2');
  await page.getByRole('spinbutton', { name: '女仆（女性限定）', exact: true }).fill('1');
  result = await commit('派工');
  assert.deepEqual(result.state.聚落.建筑系统.实例['建筑-3'].职业派工, { 研究员: 2, 女仆: 1 });
  checks.push('research accepts mixed specialist and maid staffing through the facility list');
  await openRainBatch('设施', '运营派工');
  await page.getByRole('spinbutton', { name: '空闲', exact: true }).fill('1');
  result = await commit('批量派工');
  assert.equal(
    Object.values(result.state.聚落.建筑系统.实例)
      .filter(x => x.蓝图ID === 'rain')
      .reduce((n, x) => n + x.投入人手, 0),
    1,
  );
  checks.push('batch operation staffing forwards the selected blueprint and total workers');
  await openRainBatch('工程', '施工派工');
  await page.getByRole('spinbutton', { name: '空闲', exact: true }).fill('2');
  result = await commit('批量施工派工');
  assert.equal(
    Object.values(result.state.聚落.建筑系统.工程).reduce((n, x) => n + x.投入人数, 0),
    2,
  );
  await openRainBatch('设施', '批量升级');
  result = await commit('批量升级');
  const batchUpgrades = Object.values(result.state.聚落.建筑系统.工程);
  assert.equal(batchUpgrades.length, 1);
  assert.equal(batchUpgrades[0].类型, '升级');
  assert.equal(batchUpgrades[0].目标等级, 2);
  checks.push('batch construction staffing and batch upgrade preserve authoritative state transitions');
  const storage = page.getByLabel('仓容提醒');
  await reset('storage-fit');
  assert.equal(await storage.count(), 0);
  await reset('storage-risk');
  await button('切换功能 ▾').click();
  await button('账目').click();
  assert.match(await storage.innerText(), /预计下次跨日.*水 10 份/);
  assert.doesNotMatch(await storage.innerText(), /已满/);
  await reset('ledger');
  await button('切换功能 ▾').click();
  await button('账目').click();
  assert.match(await storage.innerText(), /已满.*500.*500.*份/);
  assert.match(await storage.innerText(), /当前待领.*食物 12 份/);
  await button('切换功能 ▾').click();
  await button('账目').click();
  assert.match(await page.locator('.ledger').getByLabel('仓容提醒').innerText(), /预计下次跨日.*水 20 份/);
  checks.push('warehouse capacity, pending stock and next-day overflow stay distinct');
  await button('历史账目').click();
  await page.getByText('历史工程与操作回执', { exact: true }).click();
  await button('操作回执下一页').click();
  await button('操作回执下一页').click();
  assert.match(await page.getByRole('region', { name: '操作回执', exact: true }).innerText(), /回执1(?:\s|$)/);
  await page.getByText('已结算账目', { exact: true }).waitFor();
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
