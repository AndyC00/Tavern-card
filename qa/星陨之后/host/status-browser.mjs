// Isolated PNG/DOM regression. The actual native client and its MVU bridge are not driven here.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { mkdir, readFile } from 'node:fs/promises';
import { gameplayRows, withBrowser } from './browser-fixture.mjs';
import { defaultPngPath, readCardPng, resourceScriptId } from '../artifact.mjs';
import { 模拟 } from '../../../src/星陨之后/工具/战斗夹具.mjs';


const card = readCardPng(await readFile(process.argv[2] ?? defaultPngPath)).card.data;
const rule = card.extensions.regex_scripts.find(x => x.scriptName.endsWith('底部状态栏'));
const html = /^```html\r?\n([\s\S]+)\r?\n```\s*$/.exec(rule.replaceString)?.[1];
assert.ok(html, 'Missing packed status HTML');
// Drive the real service once, then render its committed result through the PNG UI.
const combat = 模拟();
combat.末层().人物.同行长名称测试人员 = structuredClone(combat.末层().人物.季伯常);
combat.末层().人物.同行长名称测试人员.能力池.体力 = 3;
await combat.battle.开始战斗(combat.票据(), '自定义', '战报测试敌人');
await combat.battle.执行战斗回合(combat.票据(), '防御');
await combat.battle.执行战斗回合(combat.票据(), '防御');
combat.battle.挂战斗服务();
const team = combat.模拟状态.选自.get('星陨之后_战斗').同伴(combat.末层());
const companionView = JSON.parse(JSON.stringify(combat.battle.查看战斗(combat.末层(), combat.票据().楼层)));
assert.deepEqual(Array.from(team, x => x.名), companionView.队友.map(x => x.人物键));
delete companionView.票据;
const rows = await gameplayRows();
const probe = '晴 <img src=x onerror="window.__unexpected=1">';
rows[2].variables[0].stat_data.世界.天气 = probe;
function installBridge(rows, scripts) {
  window.fixtureRows = rows;
  Object.assign(window, {
    getCurrentMessageId: () => 2,
    getLastMessageId: () => 2,
    getCurrentCharacterId: () => 'isolated-status.png',
    getScriptTrees: options => {
      if (options.type !== 'character') throw Error('Unexpected script scope');
      parent.__resourceReads++;
      return structuredClone(scripts);
    },
    getVariables: ({ type, message_id }) =>
      type === 'message' ? structuredClone(rows.at(message_id ?? -1)?.variables?.[0] ?? {}) : {},
    getChatMessages(id, options = {}) {
      const selected =
        typeof id === 'string' ? rows.slice(0, Number(id.split('-').at(-1)) + 1) : [rows.at(id)].filter(Boolean);
      return selected
        .map((r, i) => ({
          role: r.is_user ? 'user' : 'assistant',
          message: r.mes,
          message_id: typeof id === 'number' ? id : i,
          swipe_id: 0,
          extra: r.extra ?? {},
          is_hidden: false,
          swipes: [r.mes],
        }))
        .filter(r => !options.role || r.role === options.role);
    },
    SillyTavern: { getCurrentChatId: () => 'isolated-status-regression' },
    // Backend services can arrive later; the UI must render before they resolve.
    waitGlobalInitialized: () => new Promise(() => {}),
    eventOn: () => ({ stop() {} }),
    tavern_events: { CHAT_CHANGED: 'chat', MESSAGE_SWIPED: 'swipe' },
  });
}
const lodash = await readFile(createRequire(import.meta.url).resolve('lodash/lodash.js'));
const jquery = await readFile(createRequire(import.meta.url).resolve('jquery'));
const withBridge = (source, mode) =>
  source.replace(
    '<head>',
    `<head><script src="/lodash.js"></script><script src="/jquery.js"></script><script src="/bridge.js?mode=${mode}"></script>`,
  );
// Replay the failing host boundary: escape code for Markdown, restore &amp; in <code>,
// then let the REAL DOM decode textContent before Tavern Helper mounts the iframe.
const messageCode = source =>
  source.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/&amp;/g, '&');
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost'),
    mode = url.searchParams.get('mode');
  const scripts = structuredClone(card.extensions.tavern_helper.scripts);
  const owner = scripts.find(script => script.id === resourceScriptId);
  if (mode === 'broken') {
    // Put the original double-decoded quote failure in the REAL archived script,
    // not in a now-unrelated shell. The shell must install this negative control.
    const bottom = owner.data.starfall_resources.bottom;
    owner.data.starfall_resources.bottom = bottom.replace('<script>', "<script>const invalidQuote = ''';");
    assert.notEqual(owner.data.starfall_resources.bottom, bottom, 'Missing archived entity-escaping negative control');
  }
  if (mode === 'disabled' || mode === 'disabled-folder') owner.enabled = false;
  const trees =
    mode === 'disabled-folder'
      ? [
          ...scripts.filter(script => script !== owner),
          { type: 'folder', id: 'disabled-folder', enabled: false, scripts: [owner] },
        ]
      : scripts;
  const files = {
    '/': [
      'text/html',
      '<script>window.__resourceReads=0;</script>' +
        (mode === 'direct'
          ? '<iframe src="/status?mode=direct"></iframe>'
          : `<pre><code>${messageCode(html)}</code></pre><script src="/mount.js?mode=${mode}"></script>`),
    ],
    '/status': ['text/html', withBridge(html, mode)],
    '/mount.js': [
      'text/javascript',
      `const frame=document.createElement('iframe');frame.srcdoc=(${withBridge.toString()})(document.querySelector('pre code').textContent,${JSON.stringify(mode)});document.body.prepend(frame);document.querySelector('pre').hidden=true;`,
    ],
    '/lodash.js': ['text/javascript', lodash],
    '/jquery.js': ['text/javascript', jquery],
    '/bridge.js': [
      'text/javascript',
      `(${installBridge.toString()})(${JSON.stringify(rows)},${JSON.stringify(trees)});`,
    ],
  };
  const file = files[url.pathname];
  res.writeHead(file ? 200 : 404, { 'Content-Type': (file?.[0] ?? 'text/plain') + '; charset=utf-8' });
  const content = file?.[1] ?? 'Not found';
  res.end(
    url.pathname === '/'
      ? '<style>body{margin:0}iframe{width:100%;height:1200px;border:0;display:block}</style>' + content
      : content,
  );
});
await withBrowser(server, async (browser, origin) => {
  const page = await browser.newPage({ viewport: { width: 900, height: 900 } }),
    errors = [];
  page.on('pageerror', e => errors.push(e.message));
  for (const mode of ['broken', 'direct', 'message', 'disabled', 'disabled-folder']) {
    const before = errors.length;
    await page.goto(`${origin}/?mode=${mode}`);
    const frame = page.frameLocator('iframe');
    if (mode === 'broken') {
      await frame.locator('#head').filter({ hasText: '状态栏启动失败' }).waitFor();
      assert.equal(await frame.locator('#tabs button').count(), 0);
      assert.ok(
        errors.slice(before).some(x => /Invalid or unexpected token/.test(x)),
        'Negative control did not reproduce the parse error',
      );
    } else {
      await frame.locator('#tabs button').first().waitFor();
      assert.equal(await frame.locator('#tabs button').count(), 8);
      assert.match(await frame.locator('#head').textContent(), /第\s*90\s*天/);
      assert.ok((await frame.locator('#head .meta').textContent()).includes(probe), 'HTML in state must remain text');
      assert.equal(await frame.locator('#head img').count(), 0, 'State escaped into HTML');
      if (mode === 'direct') {
        await frame.locator('#bar').evaluate(() => {
          window.补单次数 = 0;
          window.星陨之后_搜刮 = {
            查看: () => ({
              票据: { 楼层: 2, 页: 0, 聊天: window.SillyTavern.getCurrentChatId(), 正文: window.fixtureRows[2].mes }, 负重: { 剩余: 1000 },
              结果: { 提示: ['本轮缺少搜刮清单。'], 补单: {} }, 点: [],
            }),
            补单: () => { window.补单次数++; throw Error('补清单超时，请重试。'); },
          };
        });
        const recover = frame.locator('[data-loot-recover]');
        await recover.waitFor({ timeout: 9000 });
        assert.equal(await recover.evaluate(() => window.补单次数), 0);
        await recover.click();
        assert.match(await frame.locator('#loot').innerText(), /补清单超时/);
        assert.equal(await recover.evaluate(() => window.补单次数), 1);
        assert.ok(await recover.isEnabled());
        assert.ok(await frame.locator('[data-loot-compatible]').isVisible());
        for (const width of [320, 900]) {
          await page.setViewportSize({ width, height: 900 });
          await frame.locator('#bar').evaluate(() => {
            window.分类夹具 = { 次数: 0, 分类中: false, 物品: [
              { 编号: '1', 键: '水', 名称: '水', 分类: '饮水', 分类状态: '已确认', 数量: 1, 已取: 0, 重量: 0.5 },
              { 编号: '2', 键: '刀', 名称: '刀', 分类: '其他', 分类状态: '待选', 数量: 3, 已取: 0, 重量: 0.5 },
            ] };
            window.星陨之后_搜刮 = {
              查看: () => ({
                票据: { 楼层: 2, 页: 0, 聊天: SillyTavern.getCurrentChatId(), 正文: window.fixtureRows[2].mes },
                负重: { 剩余: 1000 }, 点: [{ 编号: '蓝箱', 名称: '蓝箱', 物品: window.分类夹具.物品 }],
                分类中: window.分类夹具.分类中,
              }),
              修改分类: (_票, _指, 选择, 分类) => {
                const 物 = window.分类夹具.物品.find(物 => 物.编号 === 选择.物品);
                物.分类 = 分类; 物.分类状态 = '已确认';
              },
              分类: async () => {
                window.分类夹具.次数++;
                window.分类夹具.分类中 = true;
                await new Promise(resolve => setTimeout(resolve, 200));
                window.分类夹具.分类中 = false;
                throw Error('模型不支持分类函数，请手选或重试。');
              },
            };
          });
          const select = frame.locator('[data-loot-category]');
          await select.waitFor({ timeout: 9000 });
          await select.locator('option[value=""]').waitFor({ state: 'attached', timeout: 9000 });
          assert.equal(await select.locator('option[value="武器"]').count(), 0);
          assert.ok(await frame.locator('[data-loot-item="2"]').isDisabled());
          assert.ok(await frame.locator('[data-loot-item="1"]').isEnabled());
          await frame.locator('[data-loot-classify]').click();
          await frame.getByRole('status').filter({ hasText: '模型不支持分类函数' }).waitFor();
          assert.equal(await select.evaluate(() => window.分类夹具.次数), 1);
          await select.selectOption('其他');
          await frame.locator('[data-loot-classify]').waitFor({ state: 'detached' });
          assert.ok(await frame.locator('[data-loot-item="2"]').isEnabled());
          assert.ok(await frame.locator('[data-loot-all]').isEnabled());
        }
        await frame.locator('#bar').evaluate(() => { delete window.星陨之后_搜刮; });
        const tabs = frame.locator('#tabs button');
        for (const width of [320, 390, 900]) {
          await page.setViewportSize({ width, height: 900 });
          assert.equal(await tabs.evaluateAll(list => new Set(list.map(el => el.offsetTop)).size), width === 900 ? 1 : 2);
          assert.ok(await tabs.evaluateAll(list => list.every(el => el.offsetHeight >= 44)));
        }
        await frame.locator('#display-settings').click();
        await frame.locator('[name=mode]').selectOption('精简');
        await frame.locator('.star-prefs [type=submit]').click();
        for (const module of ['生存', '实力', '五维', '装备']) {
          assert.equal(await frame.locator(`#bar.compact [data-module="${module}"]`).count(), 1);
        }
        assert.equal(await frame.locator('[data-module="衣着"]').count(), 0);
        assert.equal(await frame.locator('[data-module][open]').count(), 0);
        await frame.locator('#display-settings').click();
        await frame.getByRole('button', { name: '恢复默认' }).click();
        await frame.locator('.star-prefs [type=submit]').click();
        for (const module of ['生存', '实力', '五维', '装备']) {
          assert.equal(await frame.locator(`[data-module="${module}"][open]`).count(), 1);
        }
        await frame.locator('#bar').evaluate(() => {
          const s = window.fixtureRows[2].variables[0].stat_data;
          s.人物.同行者 = { 状态: '同行', 生存: { 水分: 8 } };
          window.星陨之后_背包食水 = {
            查看: (state, floor, target = '陆知行') => ({ 目标: target, 人员: ['陆知行', '同行者'], 票据: { floor }, 选项: [] }),
            使用一份: () => { throw Error('Unexpected automatic consumption'); },
          };
        });
        await frame.locator('#service-status div').filter({ hasText: '背包食水' }).getByRole('button').click({ timeout: 9000 });
        await frame.locator('[data-aid="食水"][data-who="同行者"]').click({ timeout: 5000 });
        assert.equal(await frame.locator('[data-xingyun-food-target]').inputValue(), '同行者');
        assert.equal(await frame.locator('#service-status').innerText().then(s => s.includes('背包食水')), false);
        await frame.locator('#bar').evaluate(() => {
          window.food = window.星陨之后_背包食水;
          window.星陨之后_背包食水 = { ...window.food, 查看() { throw Error('fixture read error'); } };
        });
        await frame.locator('[data-k="背包"]').click();
        await frame.locator('#read-error').waitFor({ timeout: 4000 });
        assert.equal(await frame.locator('#panes').evaluate(el => el.inert), true);
        await frame.locator('#bar').evaluate(() => { window.星陨之后_背包食水 = window.food; });
        await frame.locator('#read-error button').click();
        assert.equal(await frame.locator('#panes').evaluate(el => el.inert), false);
        assert.equal(await frame.locator('[data-xingyun-food-target]').inputValue(), '同行者');
        await frame.locator('#bar').evaluate((el, view) => {
          window.星陨之后_战斗 = { 查看: () => view };
          window.fixtureRows[2].variables[0].stat_data.战斗 = view.战斗;
        }, companionView);
        await frame.getByRole('button', { name: '战斗', exact: true }).click();
        await frame.locator('.combat-companions').waitFor({ timeout: 9000 });
        assert.match(await frame.locator('.combat > .combat-log').innerText(), /【队友】季伯常/);
        assert.match(await frame.locator('.combat-history').textContent(), /体力不足/);
        const actors = await frame.locator('.combat > .combat-log li b').allTextContents();
        assert.match(actors[0], /【主角】/);
        assert.match(actors.at(-1), /【对手】/);
        assert.equal(actors.length, 4);
        await frame.locator('.combat-history > summary').click();
        await frame.locator('.combat-history .combat-log summary').click();
        assert.match(await frame.locator('.combat-history').innerText(), /第 1 回合战报/);
        await frame.locator('.combat-history > summary').click();
        await mkdir('qa-local/companion-dom', { recursive: true });
        for (const width of [320, 900]) {
          await page.setViewportSize({ width, height: 900 });
          assert.ok(await frame.locator('.combat').evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'Combat overflow');
          await frame.locator('.combat').screenshot({ path: `qa-local/companion-dom/combat-${width}.png` });
        }
        await frame.locator('[data-k="背包"]').click();
        await frame.locator('#bar').evaluate(() => {
          const 服务 = window.星陨之后_战斗;
          const view = 服务.查看();
          view.票据 = { 楼层: 2, 页: 0, 编号: view.战斗.编号, 回合: view.战斗.回合 };
          const 技能 = { 技能: true, 类型: '攻击', 体力: 4, 灵气: 3, 预览: { 命中修正: 5, 伤害比例: .19 } };
          view.动作 = [
            { ...技能, 系: '火', 名称: '火星引燃', 键: '火招' },
            { ...技能, 系: '水', 名称: '水箭', 键: '水招', 禁用原因: '灵气不足' },
          ];
          服务.行动 = (_, 键) => { window.施放记录 = 键; };
        });
        await frame.locator('[data-k="战斗"]').click();
        assert.equal(await frame.locator('.combat-card').count(), 2);
        await page.setViewportSize({ width: 320, height: 900 });
        await frame.locator('.combat-filters [data-combat-key="水"]').click();
        await frame.locator('.combat-card').click();
        const cast = frame.locator('.combat-preview button');
        assert.ok(await cast.isDisabled());
        assert.match(await cast.innerText(), /灵气不足/);
        await frame.locator('.combat-filters [data-combat-key="火"]').click();
        assert.equal(await cast.count(), 0);
        await frame.locator('.combat-card').click();
        assert.match(await frame.locator('.combat-preview').innerText(), /基础伤害 19%/);
        assert.equal(await frame.locator('#bar').evaluate(() => window.施放记录), undefined);
        assert.ok(await frame.locator('.combat').evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'Skill overflow');
        await cast.click();
        assert.equal(await frame.locator('#bar').evaluate(() => window.施放记录), '火招');
        await page.setViewportSize({ width: 900, height: 900 });
        await frame.locator('[data-k="背包"]').click();
        await frame.locator('#bar').evaluate(() => {
          const 服务 = window.星陨之后_战斗;
          const view = 服务.查看();
          view.战斗.结果 = '胜利';
          view.战斗.遭遇编号 = '敌';
          view.对手 = [];
          服务.发送战果 = (_, 选择) => { window.处置选择 = 选择; };
          服务.生成对手 = () => ({ 新增: [], 复用: [], 失败: [] });
        });
        await frame.locator('[data-k="战斗"]').click();
        const send = frame.locator('[data-combat-action="发送"]');
        assert.ok(await send.isDisabled());
        await frame.locator('[data-combat-field="处置"]').selectOption('击杀');
        await send.click();
        assert.equal(await frame.locator('#bar').evaluate(() => window.处置选择), '击杀');
        await frame.locator('[data-combat-action="生成"]').click();
        await frame.getByText('本条正文未发现可交战目标').waitFor({ timeout: 4000 });
        await frame.locator('[data-combat-action="手动"]').click();
        await frame.locator('[data-encounter-field="名称"]').fill('临时敌人');
        await page.setViewportSize({ width: 320, height: 900 });
        assert.ok(await frame.locator('.combat').evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'Encounter overflow');
        await page.setViewportSize({ width: 900, height: 900 });
      }
      await frame.locator('#bar').evaluate((el, team) => {
        window.星陨之后_战斗 = { 同伴: () => team };
      }, team);
      assert.equal(await frame.locator('#tabs button').nth(4).innerText(), '同伴');
      assert.equal(await frame.locator('#tabs [data-k="基地"]').count(), 0);
      for (const name of ['背包', '同伴', '陆知行']) {
        await frame.getByRole('button', { name, exact: true }).click();
        assert.equal(await frame.getByRole('button', { name, exact: true }).getAttribute('aria-pressed'), 'true');
        assert.ok((await frame.locator('#panes').textContent()).trim());
        if (name === '陆知行') assert.equal(await frame.locator('[data-module="衣着"]').count(), 0, '男性主角没有衣着栏');
        if (name === '同伴') {
          const cards = frame.locator('.party-card');
          assert.equal(await cards.count(), team.length);
          assert.doesNotMatch(await frame.locator('.party-list').innerText(), /远处|倒地者/);
          if (mode === 'direct') {
            const iframe = page.locator('iframe').first();
            await iframe.evaluate(el => el.style.height = '200px');
            const scroll = await frame.locator('html').evaluate(root => {
              const before = root.scrollTop;
              root.scrollTop = 0;
              root.scrollTop = 45;
              const result = [getComputedStyle(root).scrollbarWidth, root.scrollTop, root.clientWidth === innerWidth];
              root.scrollTop = before;
              return result;
            });
            assert.deepEqual(scroll, ['none', 45, true], '正文末尾无滚动条，仍能纵向滚动');
            await iframe.evaluate(el => el.style.removeProperty('height'));
          }
          const first = await cards.first().innerText();
          assert.ok(first.includes('攻击力 ' + team[0].攻击力));
          for (const key of ['生命', '体力', '灵气', '力量', '智力', '体质', '精神', '敏捷']) assert.ok(first.includes(key));
          assert.equal(await cards.locator('[data-xy-stat]').count(), 0);
          if (mode === 'direct') {
            for (const width of [320, 900]) {
              await page.setViewportSize({ width, height: 900 });
              assert.ok(await cards.evaluateAll(nodes => nodes.every(el => el.scrollWidth <= el.clientWidth + 1)));
              await frame.locator('#panes').screenshot({ path: `qa-local/companion-dom/party-${width}.png` });
            }
          }
        }
      }
      assert.equal(await page.evaluate(() => typeof window.__StarfallBasePanorama), 'undefined');
      assert.deepEqual(errors.slice(before), [], 'UI raised an uncaught error');
      assert.equal(
        await page.locator('#星陨手机宿主').count(),
        0,
        'Status must not execute or depend on the phone script',
      );
      assert.equal(
        await page.evaluate(() => window.__resourceReads),
        1,
        'Status must only read the archive once',
      );
    }
    console.log(
      'PASS',
      mode,
      mode === 'broken'
        ? '— reproduced original failure with diagnostics'
        : '— day, tabs, pointer input and HTML escaping',
    );
  }
  await mkdir('qa-local/status-dom', { recursive: true });
  await page.screenshot({ path: 'qa-local/status-dom/fixed.png', fullPage: true });
});
