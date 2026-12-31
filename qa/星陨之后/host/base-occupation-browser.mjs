// Production React bundle and real manual-edit / building modules in an isolated Chromium iframe.
// Host/MVU APIs and unrelated backpack hooks are fixtures; this is NOT TauriTavern acceptance.
// Read an existing parent-built artifact only: this regression never builds or installs anything.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { sourceBundle } from './source-bundle.mjs';

const bundleFile = resolve(process.env.STARFALL_BASE_BUNDLE_FILE || 'qa-local/base-bundle/base.js');
const bundle = await readFile(bundleFile, 'utf8');
const bundleSha256 = createHash('sha256').update(bundle).digest('hex');
const modules = await sourceBundle(
  [
    '共用/建筑目录.ts',
    '共用/建筑引擎.ts',
    '共用/聚落条目.ts',
    '共用/聚落人数.ts',
    '共用/建筑界面.ts',
    '脚本/结算/手动编辑.ts',
  ],
  (source, url) =>
    decodeURIComponent(url.pathname).endsWith('/手动编辑.ts')
      ? `${source.replace(/^(?:import type|declare) .*;.*$/gm, '')}\nexport { 手动编辑服务 };`
      : source,
);
const evidence = resolve(process.env.STARFALL_OCCUPATION_EVIDENCE || 'qa-local/base-occupation');
await mkdir(evidence, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--disable-webgl', '--disable-webgl2'],
});
const checks = [],
  errors = [];
let page;
try {
  page = await browser.newPage({ viewport: { width: 430, height: 800 } });
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  // A base entry lives in its message iframe, while the modal mounts in the parent document.
  // Neither document loads a phone editor or any parent-realm service implementation.
  await page.setContent(
    '<main><h1>Isolated host fixture, not a phone</h1><iframe style="width:96%;height:700px" title="base fixture"></iframe></main>',
  );
  const iframe = page.frames()[1];
  await iframe.setContent('<div id="app"></div>');
  await iframe.addScriptTag({ content: modules });
  await iframe.addScriptTag({ content: bundle });
  await iframe.evaluate(() => {
    let variables,
      floor = 4,
      revision = 0,
      swipe = 0,
      context = 'occupation-fixture',
      message = '当前状态楼',
      readonly = '',
      ui,
      service,
      occupationService,
      adapter = 'injected',
      readyRequests = [],
      loaderRequests = [],
      writes = [],
      opens = [],
      openedTickets = [],
      saves = [],
      previews = [];
    const productionRuntime = __StarfallBasePanorama;
    const state = () => variables.stat_data;
    // The real manual-edit module calls these normal host APIs. Each read is detached, as
    // with Tavern Helper; successful writes must go through replaceVariables, never a UI mutation.
    Object.assign(globalThis, {
      plain: value => Boolean(value) && typeof value === 'object' && !Array.isArray(value),
      getLastMessageId: () => floor,
      getChatMessages: id => [
        {
          message_id: id,
          role: 'assistant',
          is_hidden: false,
          swipe_id: swipe,
          message: id === floor ? message : '较早楼层',
          extra: {},
        },
      ],
      getVariables: options =>
        options.type === 'message' && options.message_id === floor
          ? structuredClone(variables)
          : options.type === 'message' && options.message_id === 0
            ? { stat_data: { 开局: { 已完成: true }, 全局: { 结构版本: 2 } } }
            : {},
      replaceVariables: (value, options) => {
        if (options.type !== 'message' || options.message_id !== floor)
          throw Error('Fixture write targeted the wrong realm/floor');
        variables = structuredClone(value);
        revision++;
        writes.push({ floor: options.message_id, state: structuredClone(state()), realm: window.frameElement?.title });
      },
      SillyTavern: { getCurrentChatId: () => context },
      Mvu: { isDuringExtraAnalysis: () => false },
      eventEmit: () => Promise.resolve(),
      waitGlobalInitialized: name => {
        readyRequests.push({ name, realm: window.frameElement?.title });
        return Promise.resolve();
      },
      // These hooks are unrelated to occupation editing. The actual occupation validators,
      // edit fingerprints, message tickets and save implementation are not replaced.
      背包负重: () => 0,
      维护离队超重警告: () => {},
    });
    const createOccupationService = () => ({
      打开: (target, targetFloor) => {
        opens.push({ target: structuredClone(target), floor: targetFloor, realm: window.frameElement?.title });
        const form = 手动编辑服务.打开(target, targetFloor);
        openedTickets.push(structuredClone(form.会话));
        return form;
      },
      保存: (ticket, input) => {
        saves.push({
          ticket: structuredClone(ticket),
          input: structuredClone(input),
          realm: window.frameElement?.title,
        });
        return 手动编辑服务.保存(ticket, input);
      },
      调设施人手: 手动编辑服务.调设施人手,
    });
    const createBaseService = () => ({
      查看: () => {
        const current = state(),
          income = 预览建筑收支(current, current.聚落.总人口);
        return {
          状态: current,
          系统: 读取建筑系统(current),
          票据: readonly ? undefined : { 楼层: floor, 页: swipe, revision },
          上下文: { 页: swipe },
          只读原因: readonly,
          迁移: { 需要迁移: false },
          收支: income,
          设施运行预测: income.设施运行预测,
          仓储: income.仓储,
          工期: 预测建筑工期(current),
          劳动力: 建筑可用劳动力(current),
          蓝图状态: Object.fromEntries(
            建筑蓝图表.map(item => [item.ID, 预览建筑操作(current, { 类型: '建造', 蓝图ID: item.ID, 人数: 0 })]),
          ),
        };
      },
      预览: async (ticket, action) => {
        if (ticket.revision !== revision) throw Error('Fixture base ticket is stale');
        const current = structuredClone(state());
        previews.push({ revision, action: structuredClone(action), occupations: current.聚落.分工 });
        return 预览建筑决策(current, action, current.聚落.总人口);
      },
      提交: () => {
        throw Error('Occupation QA must not commit a building action');
      },
    });
    const container = document.querySelector('#app');
    const refresh = () => {
      ui.读取(state(), floor);
      container.innerHTML = ui.渲染();
    };
    globalThis.qa = {
      reset: (options = {}) => {
        ui?.销毁();
        floor = 4;
        revision = 0;
        swipe = 0;
        context = 'occupation-fixture';
        message = '当前状态楼';
        readonly = options.readonly || '';
        let initial = 初始化建筑系统({
          开局: { 已完成: false },
          全局: { 当前路线: '陆知行' },
          世界: { 天数: 1 },
          人物: {},
          聚落: {
            名称: '分工回归基地',
            控制者: '陆知行',
            总人口: 40,
            男性人数: 20,
            女性人数: 20,
            民心: 70,
            分工: { 女仆: 2, 妓女: 1, 陪酒女: 1, 战斗人员: 4, 食物收集: 2, 工匠: 8, 研究员: 3, 医护: 1, 空闲: 18 },
          },
          物资: {
            库存: {
              建材: { 名称: '建材', 数量: 1000, 单位: '份', 归属: '聚落', 位置: '仓库' },
              水: { 名称: '水', 数量: 1000, 单位: '份', 归属: '聚落', 位置: '仓库' },
              食物: { 名称: '食物', 数量: 1000, 单位: '份', 归属: '聚落', 位置: '仓库' },
            },
          },
        });
        initial.聚落.建筑系统.实例 = {
          '建筑-1': {
            ID: '建筑-1',
            蓝图ID: 'workshop',
            名称: '工匠坊',
            等级: 1,
            状态: '暂停',
            耐久: 100,
            投入人手: 3,
            职业派工: { 工匠: 3 },
          },
          '建筑-2': {
            ID: '建筑-2',
            蓝图ID: 'rain',
            名称: '雨水收集棚',
            等级: 1,
            状态: '完好',
            耐久: 100,
            投入人手: 2,
            职业派工: { 空闲: 2 },
          },
        };
        initial.聚落.建筑系统.序号 = 2;
        const project = 提交建筑操作(initial, { 类型: '建造', 蓝图ID: 'rain', 人数: 2, 职业派工: { 工匠: 2 } });
        if (!project.成功) throw Error(`Invalid occupation fixture: ${project.原因}`);
        initial = project.新状态;
        Object.values(initial.聚落.建筑系统.工程)[0].状态 = '暂停';
        if (options.unknownSex) {
          delete initial.聚落.男性人数;
          delete initial.聚落.女性人数;
          Object.assign(initial.聚落.分工, { 女仆: 0, 妓女: 0, 陪酒女: 0, 空闲: 22 });
        }
        variables = { stat_data: initial };
        writes = [];
        opens = [];
        openedTickets = [];
        saves = [];
        previews = [];
        adapter = options.adapter || 'injected';
        readyRequests = [];
        loaderRequests = [];
        service = createBaseService();
        occupationService = createOccupationService();
        globalThis.星陨之后_建筑 = service;
        globalThis.星陨数值编辑 = occupationService;
        delete globalThis.加载基地全景运行时;
        if (adapter === 'lazy') {
          // Exercise the original summary/adapter source chain. Only its transport loader
          // is a fixture: it returns the real bundle already loaded in this iframe.
          // This does not claim to test the formal PNG's runtime-loader integration.
          globalThis.加载基地全景运行时 = target => {
            loaderRequests.push({ parent: target === window.parent, realm: window.frameElement?.title });
            return productionRuntime;
          };
        }
        ui =
          adapter === 'injected'
            ? productionRuntime.createBridge(container, refresh, {
                connected: true,
                ready: async () => {},
                getService: () => service,
                context: () => context,
                occupationReady: async () => {},
                getOccupationService: () => occupationService,
              })
            : 创建建筑界面(container, refresh);
        refresh();
      },
      read: () =>
        structuredClone({
          state: state(),
          floor,
          revision,
          swipe,
          adapter,
          readyRequests,
          loaderRequests,
          writes,
          opens,
          openedTickets,
          saves,
          previews,
        }),
      readonly: reason => {
        readonly = reason;
        revision++;
        refresh();
      },
      revision: () => {
        revision++;
        refresh();
      },
      identity: () => {
        context += '-changed';
        revision++;
        refresh();
      },
      floor: () => {
        floor++;
        revision++;
        refresh();
      },
      route: () => {
        state().全局.当前路线 = '季伯常';
        revision++;
        refresh();
      },
      swipe: () => {
        swipe++;
        message = '切换后的回复分支';
        revision++;
        refresh();
      },
      deleteTarget: () => {
        delete state().聚落.建筑系统.实例['建筑-2'];
        revision++;
        refresh();
      },
      reloadOccupation: () => {
        occupationService = createOccupationService();
        globalThis.星陨数值编辑 = occupationService;
      },
      reloadBase: () => {
        service = createBaseService();
        globalThis.星陨之后_建筑 = service;
      },
      branchWithoutRefresh: () => {
        swipe++;
        message = '切换后的回复分支';
      },
      fingerprintWithoutRefresh: () => {
        state().聚落.女性人数--;
        state().聚落.男性人数++;
      },
      dispose: () => ui.销毁(),
    };
  });

  const button = name => iframe.getByRole('button', { name, exact: true });
  const editor = () => iframe.locator('.occupation-editor');
  const field = name => editor().getByRole('textbox', { name, exact: true });
  const save = () => button('保存分工并返回');
  const read = () => iframe.evaluate(() => qa.read());
  const reset = async (options = {}) => {
    await iframe.evaluate(options => qa.reset(options), options);
    await iframe.getByRole('button', { name: /设施运营|浏览建筑图鉴|核对旧据点迁移|选择营地起点/ }).click();
    await iframe.locator('.base-list').waitFor();
    await button('切换功能 ▾').click();
    await button('建造').click();
    await iframe
      .locator('.blueprint-card')
      .filter({ has: iframe.locator('b', { hasText: /^雨水收集棚$/ }) })
      .click();
    await iframe.getByRole('spinbutton', { name: '数量', exact: true }).waitFor();
  };
  const open = async () => {
    await button('配置职业人口').click();
    await editor().waitFor();
  };
  const awaitQuote = async () => {
    await iframe.locator('.quote').waitFor();
    await iframe.waitForFunction(
      () =>
        !document
          .querySelector('[data-starfall-base]')
          .firstElementChild.shadowRoot.querySelector('[aria-busy="true"]'),
    );
  };
  const assignments = state => ({
    facilities: Object.fromEntries(Object.entries(state.聚落.建筑系统.实例).map(([id, item]) => [id, item.职业派工])),
    projects: Object.fromEntries(Object.entries(state.聚落.建筑系统.工程).map(([id, item]) => [id, item.职业派工])),
  });
  const test = async (name, run) => {
    try {
      await run();
      checks.push({ name, result: 'PASS' });
      console.log(`PASS ${name}`);
    } catch (error) {
      const index = checks.length + 1;
      checks.push({ name, result: 'FAIL', error: error.stack || String(error) });
      await page.screenshot({ path: resolve(evidence, `failure-${index}.png`) });
      await writeFile(
        resolve(evidence, `failure-${index}.txt`),
        `${error.stack || error}\n\n${await iframe.locator('body').innerText()}\n\n${JSON.stringify(await read(), null, 2)}`,
      );
      console.error(`FAIL ${name}: ${error.message}`);
    }
  };

  await test('same-realm real service opens eight string fields in the original frame without phone DOM', async () => {
    await reset();
    await open();
    assert.deepEqual(
      await editor()
        .getByRole('textbox')
        .evaluateAll(inputs => inputs.map(input => input.getAttribute('aria-label'))),
      ['女仆', '妓女', '陪酒女', '战斗人员', '食物收集', '工匠', '研究员', '医护'],
    );
    assert.equal(await editor().getByRole('textbox', { name: '空闲', exact: true }).count(), 0);
    assert.match(await editor().locator('output').innerText(), /已分配 22 人 · 空闲 18 人（自动）/);
    assert.match(await editor().innerText(), /不增加人口.*不会自动转派或清除/);
    assert.equal(await iframe.locator('.phone-editor, #sf-phone, [data-phone]').count(), 0);
    assert.equal(await iframe.locator('.occupation-editor').count(), 1, 'editor stays inside the source iframe');
    const result = await read();
    assert.deepEqual(result.opens, [{ target: { 组: '分工', 键: [] }, floor: 4, realm: 'base fixture' }]);
    assert.equal(result.writes.length, 0);
  });

  for (const adapter of ['lazy', 'direct']) {
    await test(`real ${adapter} adapter source discovers same-iframe services, awaits their original names, and saves`, async () => {
      await reset({ adapter });
      await iframe.getByRole('spinbutton', { name: '数量', exact: true }).fill('2');
      await iframe.getByRole('spinbutton', { name: '工匠', exact: true }).fill('2');
      const before = await read();
      await open();
      assert.equal(await editor().getByRole('textbox').count(), 8);
      await field('工匠').fill('10');
      await save().click();
      await editor().waitFor({ state: 'detached' });
      await awaitQuote();
      const result = await read();
      assert.equal(result.adapter, adapter);
      assert.deepEqual([...new Set(result.readyRequests.map(request => request.name))].sort(), [
        '星陨之后_建筑',
        '星陨数值编辑',
      ]);
      assert.equal(
        result.readyRequests.every(request => request.realm === 'base fixture'),
        true,
      );
      assert.deepEqual(result.loaderRequests, adapter === 'lazy' ? [{ parent: true, realm: 'base fixture' }] : []);
      assert.deepEqual(result.opens, [{ target: { 组: '分工', 键: [] }, floor: 4, realm: 'base fixture' }]);
      assert.equal(result.saves.length, 1);
      assert.equal(result.saves[0].realm, 'base fixture');
      assert.equal(result.writes.length, 1);
      assert.equal(result.writes[0].floor, 4);
      assert.equal(result.writes[0].realm, 'base fixture');
      assert.equal(result.state.聚落.总人口, 40);
      assert.equal(result.state.聚落.分工.工匠, 10);
      assert.equal(result.state.聚落.分工.空闲, 16);
      assert.deepEqual(assignments(result.state), assignments(before.state));
      assert.equal(await iframe.getByRole('spinbutton', { name: '数量', exact: true }).inputValue(), '2');
      assert.equal(await iframe.getByRole('spinbutton', { name: '工匠', exact: true }).inputValue(), '2');
      assert.equal(result.previews.at(-1).revision, result.revision);
      assert.equal(result.previews.at(-1).occupations.工匠, 10);
      assert.deepEqual(
        await page.evaluate(() => ({ building: '星陨之后_建筑' in globalThis, numeric: '星陨数值编辑' in globalThis })),
        { building: false, numeric: false },
      );
      assert.equal(await iframe.locator('.phone-editor, #sf-phone, [data-phone]').count(), 0);
      assert.equal(await iframe.locator('.phone-editor, #sf-phone, [data-phone], .occupation-editor').count(), 0);
    });
  }

  await test('every occupation rejects invalid integers; population and combined female caps block saving', async () => {
    await reset();
    await open();
    for (const input of await editor().getByRole('textbox').all()) {
      const original = await input.inputValue();
      for (const invalid of ['', '-1', '1.5', '1e2', '1000000000']) {
        await input.fill(invalid);
        assert.equal(await save().isDisabled(), true, `${await input.getAttribute('aria-label')}: ${invalid}`);
      }
      await input.fill(original);
    }
    await field('工匠').fill('40');
    assert.equal(await save().isDisabled(), true);
    assert.match(await editor().getByRole('alert').innerText(), /超过总人口 40/);
    await field('工匠').fill('8');
    await field('女仆').fill('19');
    assert.equal(await save().isDisabled(), true);
    assert.match(await editor().getByRole('alert').innerText(), /超过已确认女性 20/);
    assert.equal((await read()).saves.length, 0);
    await reset({ unknownSex: true });
    await open();
    await field('女仆').fill('1');
    assert.equal(await save().isDisabled(), true);
    assert.match(await editor().getByRole('alert').innerText(), /先确认男女人数/);
    assert.equal((await read()).writes.length, 0);
  });

  await test('save updates actual message variables, returns to unchanged quantity/staffing, and requotes', async () => {
    await reset();
    await iframe.getByRole('spinbutton', { name: '数量', exact: true }).fill('3');
    await iframe.getByRole('spinbutton', { name: '工匠', exact: true }).fill('2');
    await iframe.getByRole('spinbutton', { name: '空闲', exact: true }).fill('4');
    await awaitQuote();
    const before = await read();
    await open();
    await field('工匠').fill('10');
    await save().click();
    await editor().waitFor({ state: 'detached' });
    await awaitQuote();
    const result = await read();
    assert.equal(result.writes.length, 1);
    assert.equal(result.writes[0].floor, 4);
    assert.equal(result.writes[0].realm, 'base fixture');
    assert.equal(result.state.聚落.总人口, 40);
    assert.equal(result.state.聚落.分工.工匠, 10);
    assert.equal(result.state.聚落.分工.空闲, 16);
    assert.deepEqual(
      assignments(result.state),
      assignments(before.state),
      'saving must never transfer or clear facility/project assignments',
    );
    assert.equal(result.state.物资.库存.建材.数量, before.state.物资.库存.建材.数量);
    assert.equal(await iframe.getByRole('spinbutton', { name: '数量', exact: true }).inputValue(), '3');
    assert.equal(await iframe.getByRole('spinbutton', { name: '工匠', exact: true }).inputValue(), '2');
    assert.equal(await iframe.getByRole('spinbutton', { name: '空闲', exact: true }).inputValue(), '4');
    assert.equal(
      Object.values(result.saves[0].input).every(value => typeof value === 'string'),
      true,
    );
    assert.equal(Object.hasOwn(result.saves[0].input, '空闲'), false);
    assert.ok(result.previews.length > before.previews.length, 'saving must request a fresh parent work-order quote');
    const preview = result.previews.at(-1);
    assert.equal(preview.revision, result.revision);
    assert.equal(preview.occupations.工匠, 10);
    assert.equal(preview.action.数量, 3);
    assert.deepEqual(preview.action.职业派工, { 工匠: 2, 空闲: 4 });
    assert.match(await iframe.locator('.quote').innerText(), /建材 36\.0 份/);
    await page.screenshot({ path: resolve(evidence, 'saved-parent-work-order.png') });
  });

  await test('real service occupancy rejection retains input and assignments, then allows correction', async () => {
    await reset();
    const before = await read();
    await open();
    await field('工匠').fill('4');
    assert.equal(await save().isEnabled(), true, 'valid totals must reach the authoritative occupancy validator');
    await save().click();
    await editor().getByRole('alert').filter({ hasText: '工匠已有建筑/工程派工 5 人' }).waitFor();
    assert.equal(await field('工匠').inputValue(), '4');
    assert.equal(await save().isEnabled(), true);
    let result = await read();
    assert.equal(result.writes.length, 0);
    assert.equal(result.saves.length, 1);
    assert.deepEqual(result.state, before.state);
    await field('工匠').fill('25');
    await save().click();
    await editor().getByRole('alert').filter({ hasText: '空闲已有建筑/工程派工 2 人' }).waitFor();
    assert.equal(await field('工匠').inputValue(), '25');
    assert.equal((await read()).writes.length, 0);
    await field('工匠').fill('10');
    await save().click();
    await editor().waitFor({ state: 'detached' });
    result = await read();
    assert.equal(result.writes.length, 1);
    assert.deepEqual(assignments(result.state), assignments(before.state));
  });

  await test('cancel returns to the exact work-order draft without saving', async () => {
    await reset();
    await iframe.getByRole('spinbutton', { name: '数量', exact: true }).fill('2');
    await iframe.getByRole('spinbutton', { name: '空闲', exact: true }).fill('3');
    await open();
    await field('工匠').fill('10');
    await button('返回工作单').click();
    assert.equal(await iframe.getByRole('spinbutton', { name: '数量', exact: true }).inputValue(), '2');
    assert.equal(await iframe.getByRole('spinbutton', { name: '空闲', exact: true }).inputValue(), '3');
    assert.equal((await read()).writes.length, 0);
    await open();
    assert.equal(await field('工匠').inputValue(), '8', 'a discarded occupation draft must not be remembered globally');
  });

  await test('readonly entry and readonly transition preserve their reason and forbid saving', async () => {
    await reset({ readonly: '历史楼层只读：请从最新状态楼操作。' });
    assert.equal(await button('配置职业人口').isDisabled(), true);
    assert.match(
      await iframe.getByRole('status').filter({ hasText: '历史楼层只读' }).innerText(),
      /历史楼层只读：请从最新状态楼操作。/,
    );
    assert.equal((await read()).opens.length, 0);
    await reset();
    await open();
    await field('工匠').fill('9');
    await iframe.evaluate(() => qa.readonly('当前回复正在更新，暂不可保存。'));
    assert.equal(await save().isDisabled(), true);
    assert.equal(await field('工匠').isDisabled(), true);
    assert.equal(await field('工匠').inputValue(), '9');
    assert.match(
      await editor()
        .getByRole('alert')
        .allTextContents()
        .then(values => values.join('\n')),
      /当前回复正在更新，暂不可保存/,
    );
    assert.equal((await read()).saves.length, 0);
  });

  await test('revision invalidation rejects an already-open occupation ticket without losing the draft', async () => {
    await reset();
    await open();
    await field('工匠').fill('9');
    await iframe.evaluate(() => qa.revision());
    assert.equal(await save().isDisabled(), true);
    assert.match(await editor().getByRole('alert').innerText(), /状态已变化/);
    assert.equal(await field('工匠').inputValue(), '9');
    assert.equal((await read()).saves.length, 0);
    assert.equal((await read()).writes.length, 0);
  });

  for (const method of ['reloadOccupation', 'reloadBase']) {
    await test(`${method} invalidates the bridge session before calling even the real save service`, async () => {
      await reset();
      await open();
      await field('工匠').fill('9');
      await iframe.evaluate(method => qa[method](), method);
      await save().click();
      await editor().getByRole('alert').filter({ hasText: '职业编辑状态已变化' }).waitFor();
      assert.equal(await field('工匠').inputValue(), '9');
      assert.equal((await read()).saves.length, 0);
      assert.equal((await read()).writes.length, 0);
    });
  }

  for (const [method, reason] of [
    ['branchWithoutRefresh', /聊天、楼层或回复分支已变化/],
    ['fingerprintWithoutRefresh', /字段已变化/],
  ]) {
    await test(`${method} is rejected by the real numeric service and leaves player input intact`, async () => {
      await reset();
      await open();
      await field('工匠').fill('9');
      await iframe.evaluate(method => qa[method](), method);
      await save().click();
      await editor().getByRole('alert').filter({ hasText: reason }).waitFor();
      assert.equal(await field('工匠').inputValue(), '9');
      assert.equal((await read()).saves.length, 1);
      assert.equal((await read()).writes.length, 0);
    });
  }

  for (const method of ['identity', 'floor', 'route', 'swipe']) {
    await test(`${method} switch closes the stale editor and cannot restore its ticket or work-order draft`, async () => {
      await reset();
      await iframe.getByRole('spinbutton', { name: '数量', exact: true }).fill('3');
      await iframe.getByRole('spinbutton', { name: '工匠', exact: true }).fill('2');
      await open();
      await field('工匠').fill('9');
      await iframe.evaluate(method => qa[method](), method);
      assert.equal(await iframe.locator('[data-starfall-base]').count(), 0);
      assert.equal((await read()).writes.length, 0);
      await iframe.getByRole('button', { name: /设施运营|浏览建筑图鉴|核对旧据点迁移|选择营地起点/ }).click();
      await iframe.locator('.base-list').waitFor();
      assert.equal(await editor().count(), 0);
      assert.equal(await iframe.getByRole('spinbutton', { name: '数量', exact: true }).count(), 0);
      assert.equal(
        (await read()).opens.length,
        1,
        'reopening must not automatically reuse/open an old numeric service session',
      );
      await button('切换功能 ▾').click();
      await button('建造').click();
      await iframe
        .locator('.blueprint-card')
        .filter({ has: iframe.locator('b', { hasText: /^雨水收集棚$/ }) })
        .click();
      assert.equal(await iframe.getByRole('spinbutton', { name: '数量', exact: true }).inputValue(), '1');
      assert.equal(await iframe.getByRole('spinbutton', { name: '工匠', exact: true }).inputValue(), '0');
      await open();
      assert.equal(await field('工匠').inputValue(), '8');
      const result = await read();
      assert.equal(result.opens.length, 2);
      assert.equal(result.openedTickets.at(-1).楼层, result.floor);
      assert.equal(result.openedTickets.at(-1).页, result.swipe);
      assert.equal(result.writes.length, 0);
      assert.equal(result.saves.length, 0);
      if (method === 'route') assert.equal(result.state.全局.当前路线, '季伯常');
      if (method === 'swipe') {
        assert.equal(result.openedTickets[0].页, 0);
        assert.equal(result.openedTickets.at(-1).页, 1);
        assert.equal(result.openedTickets.at(-1).消息, '切换后的回复分支');
      }
    });
  }

  async function prepareZeroAvailability() {
    await reset();
    await open();
    // Use the player's real save path to prepare two unassigned zero-availability careers.
    // Keeping research at zero leaves a real advanced field to close after medic moves out.
    await field('医护').fill('0');
    await field('研究员').fill('0');
    await save().click();
    await editor().waitFor({ state: 'detached' });
    await awaitQuote();
    const setup = await read();
    assert.equal(setup.writes.length, 1);
    assert.equal(setup.state.聚落.分工.医护, 0);
    assert.equal(setup.state.聚落.分工.研究员, 0);
    const workers = iframe.getByRole('region', { name: '施工职业来源', exact: true });
    const advanced = workers.locator('details');
    const medical = workers.getByRole('spinbutton', { name: '医护', exact: true });
    return { workers, advanced, medical };
  }

  await test('invalid staffing remains visible above closed zero-availability professions and cannot confirm', async () => {
    const { workers, advanced, medical } = await prepareZeroAvailability();
    // Keep the total nonnegative so the real validator reaches the specific medic error.
    await iframe.getByRole('spinbutton', { name: '工匠', exact: true }).fill('1');
    const primaryMedical = workers
      .locator(':scope > .worker-row')
      .getByRole('spinbutton', { name: '医护', exact: true });
    await advanced.locator('summary').click();
    await medical.fill('1');
    assert.equal(await primaryMedical.isVisible(), true, 'a nonzero staffing draft must move into the primary fields');
    await advanced.locator('summary').click();
    assert.equal(await advanced.getAttribute('open'), null);
    assert.equal(await advanced.locator('input[aria-label="研究员"]').isVisible(), false);
    await medical.fill('-1');
    await iframe.getByRole('alert').filter({ hasText: '医护派工须为非负整数，不能留空。' }).waitFor();
    assert.equal(await iframe.locator('[data-base-confirm]').isDisabled(), true);
    assert.equal(await advanced.getAttribute('open'), null);
    assert.equal(
      (await read()).writes.length,
      1,
      'invalid work-order input must not add writes after the real setup save',
    );
    assert.equal((await read()).saves.length, 1);
    assert.equal(
      await primaryMedical.isVisible(),
      true,
      'invalid staffing must stay visible, not move into closed advanced fields',
    );
    assert.equal(await medical.inputValue(), '-1');
  });

  await test('deleted work-order target preserves explicit staffing input, explains the missing target, and cannot commit', async () => {
    await iframe.evaluate(() => qa.reset());
    await iframe.getByRole('button', { name: /设施运营|浏览建筑图鉴|核对旧据点迁移|选择营地起点/ }).click();
    await button('切换功能 ▾').click();
    await button('设施').click();
    await iframe
      .locator('[data-row-id="建筑-2"]')
      .getByRole('button', { name: /^(安排运营|预览运营派工)$/ })
      .click();
    await iframe.getByRole('spinbutton', { name: '工匠', exact: true }).fill('1');
    await iframe.getByRole('spinbutton', { name: '空闲', exact: true }).fill('1');
    await awaitQuote();
    assert.equal(
      await iframe.locator('[data-base-confirm]').isEnabled(),
      true,
      'the explicit staffing draft must be valid before deletion',
    );
    await iframe.evaluate(() => qa.deleteTarget());
    await iframe
      .getByRole('alert')
      .filter({ hasText: '目标已不存在；输入保留供核对，但不能提交。可返回列表另选目标。' })
      .waitFor();
    assert.equal(await iframe.getByRole('spinbutton', { name: '工匠', exact: true }).inputValue(), '1');
    assert.equal(await iframe.getByRole('spinbutton', { name: '空闲', exact: true }).inputValue(), '1');
    assert.equal(await iframe.locator('[data-base-confirm]').isDisabled(), true);
    await iframe.locator('[data-base-confirm]').evaluate(button => button.click());
    const result = await read();
    assert.equal(Object.hasOwn(result.state.聚落.建筑系统.实例, '建筑-2'), false);
    assert.equal(result.writes.length, 0);
    assert.equal(result.saves.length, 0);
    assert.equal(await iframe.locator('.quote').count(), 0, 'the deleted target cannot retain a usable quote');
  });

  await test('returning from direct row and catalog work orders restores native list focus without writes', async () => {
    await iframe.evaluate(() => qa.reset());
    await iframe.getByRole('button', { name: /设施运营|浏览建筑图鉴|核对旧据点迁移|选择营地起点/ }).click();
    await button('切换功能 ▾').click();
    await button('设施').click();
    const row = iframe.locator('[data-row-id="建筑-2"]');
    await row.getByRole('button', { name: /^(安排运营|预览运营派工)$/ }).click();
    await iframe.getByRole('spinbutton', { name: '空闲', exact: true }).waitFor();
    await button('返回列表').click();
    await iframe.locator('.detail-panel').waitFor({ state: 'detached' });
    // The real modal uses a ShadowRoot, whose native activeElement identifies the
    // actual focused control; document.activeElement would only identify its host.
    const directRowFocused = await row.evaluate(row => row.contains(row.getRootNode().activeElement));
    assert.equal((await read()).writes.length, 0);

    await iframe.evaluate(() => qa.reset());
    await iframe.getByRole('button', { name: /设施运营|浏览建筑图鉴|核对旧据点迁移|选择营地起点/ }).click();
    await button('切换功能 ▾').click();
    await button('建造').click();
    const card = iframe.locator('.blueprint-card').filter({ has: iframe.locator('b', { hasText: /^雨水收集棚$/ }) });
    const originalCard = await card.elementHandle();
    let catalogCardFocused;
    try {
      await card.click();
      await iframe.getByRole('spinbutton', { name: '数量', exact: true }).waitFor();
      await button('返回列表').click();
      await iframe.locator('.detail-panel').waitFor({ state: 'detached' });
      catalogCardFocused = await originalCard.evaluate(card => card.getRootNode().activeElement === card);
    } finally {
      await originalCard.dispose();
    }
    assert.equal((await read()).writes.length, 0);
    assert.deepEqual({ directRowFocused, catalogCardFocused }, { directRowFocused: true, catalogCardFocused: true });
  });

  await test('continuous keyboard staffing input retains focus and the full invalid value when leaving advanced fields', async () => {
    const { workers, advanced, medical } = await prepareZeroAvailability();
    await advanced.locator('summary').click();
    await medical.click();
    await page.keyboard.press('ControlOrMeta+A');
    // Separate native key sequences let React commit after each character. Do not
    // fill or refocus between them: a remounted input must not hide lost typing.
    await page.keyboard.type('1');
    const afterFirstCharacter = await medical.evaluate(input => ({
      value: input.value,
      focused: input.getRootNode().activeElement === input,
    }));
    await page.keyboard.type('0');
    const afterCompleteValue = await medical.evaluate(input => ({
      value: input.value,
      focused: input.getRootNode().activeElement === input,
    }));
    await advanced.locator('summary').click();
    assert.equal(await advanced.getAttribute('open'), null);
    assert.equal(await advanced.locator('input[aria-label="研究员"]').isVisible(), false);
    assert.equal(
      await workers.locator(':scope > .worker-row').getByRole('spinbutton', { name: '医护', exact: true }).isVisible(),
      true,
    );
    assert.equal(await iframe.locator('[data-base-confirm]').isDisabled(), true);
    assert.equal((await read()).writes.length, 1);
    assert.equal((await read()).saves.length, 1);
    assert.deepEqual(
      { afterFirstCharacter, afterCompleteValue },
      { afterFirstCharacter: { value: '1', focused: true }, afterCompleteValue: { value: '10', focused: true } },
      'continuous typing must retain native focus and every character when a zero-availability draft becomes nonzero',
    );
    assert.equal(await medical.inputValue(), '10');
    await workers
      .getByRole('alert')
      .filter({ hasText: '医护不足 10 人：已被其他运营或施工占用，或职业人口不足。请调整职业来源。' })
      .waitFor();
  });

  await iframe.evaluate(() => qa.dispose());
  assert.equal(await iframe.locator('[data-starfall-base]').count(), 0);
  assert.deepEqual(errors, [], 'production UI must not emit uncaught browser errors');
} finally {
  await writeFile(
    resolve(evidence, 'result.json'),
    JSON.stringify(
      {
        kind: 'isolated Chromium fixture, NOT TauriTavern acceptance',
        productionBundle: { path: bundleFile, sha256: bundleSha256, bytes: Buffer.byteLength(bundle) },
        realModules: [
          '手动编辑服务 (打开/保存/消息票据/原值指纹)',
          '职业/人口校验',
          '建筑引擎/职业派工账',
          '创建建筑界面/创建基地摘要 (lazy/direct adapter source)',
        ],
        fixtureBoundaries: [
          'Tavern Helper/MVU APIs',
          'base-service transport facade',
          'unrelated backpack side-effect hooks',
          'lazy-runtime loader returns the already-loaded production bundle; NOT formal PNG loader integration',
        ],
        checks,
        errors,
      },
      null,
      2,
    ),
  );
  await browser.close();
}
assert.equal(
  checks.filter(check => check.result === 'FAIL').length,
  0,
  'occupation browser regression failed; see qa-local/base-occupation/result.json',
);
console.log(`Occupation browser: ${checks.length} checks passed; bundle ${bundleSha256}; ${evidence}`);
