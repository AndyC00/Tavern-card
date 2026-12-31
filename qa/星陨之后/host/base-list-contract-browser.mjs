// Minimal list-contract regression against an existing artifact: never rebuilds the bundle.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';

const bundlePath = resolve(process.argv[2] ?? 'qa-local/base-bundle/base.js');
const bundle = await readFile(bundlePath, 'utf8');
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN, headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 375, height: 900 } });
  page.setDefaultTimeout(5000);
  await page.setContent('<div id="app"></div>');
  await page.addScriptTag({ content: bundle });
  await page.evaluate(() => {
    const container = document.querySelector('#app');
    const service = {
      查看: () => ({
        系统: {
          版本: 2,
          实例: Object.fromEntries(
            Array.from({ length: 40 }, (_, i) => {
              const id = i + 1;
              return [
                `建筑-${id}`,
                {
                  ID: `建筑-${id}`,
                  蓝图ID: [2, 4].includes(id) ? 'research' : id === 3 ? 'gather' : 'rain',
                  名称: `默认设施${id}`,
                  等级: 1,
                  状态: id === 2 ? '损坏' : '完好',
                  投入人手: 0,
                  职业派工: {},
                },
              ];
            }),
          ),
          工程: {},
        },
        只读原因: '历史楼层只读',
        收支: {
          可撑天数: 2,
          资源: ['食物', '水'].map(资源ID => ({
            资源ID,
            名称: 资源ID,
            库存: 8,
            入库: 0,
            运行耗材: 0,
            居民消耗: 4,
            净额: -4,
            可撑天数: 2,
          })),
        },
      }),
    };
    const ui = __StarfallBasePanorama.createBridge(
      container,
      () => {
        container.innerHTML = ui.渲染();
      },
      {
        connected: true,
        ready: async () => {},
        getService: () => service,
      },
    );
    ui.读取({ 聚落: { 名称: '列表契约测试' } }, 4);
    container.innerHTML = ui.渲染();
  });
  await page.getByRole('button', { name: /设施运营|浏览建筑图鉴|核对旧据点迁移|选择营地起点/ }).click();
  await page.locator('.base-app').waitFor();
  assert.equal(await page.locator('.base-list').count(), 1, 'default view must be the real facility list (.base-list)');
  assert.equal(
    await page.locator('.management-row[data-row-id="建筑-1"]').count(),
    1,
    'default facility must be directly listed',
  );
  assert.equal(await page.locator('canvas').count(), 0, 'list management must never mount a canvas');
  assert.equal(await page.locator('.minimap, .scene svg').count(), 0, 'list management must not mount a map SVG');
  assert.equal(await page.locator('.management-row').count(), 30);
  await page.getByRole('button', { name: '返回原页面', exact: true }).click();
  await page.locator('.food-forecast summary').click();
  await page.getByRole('button', { name: '查看收支', exact: true }).click();
  await page.getByText('下一次跨日预测', { exact: true }).waitFor();
  await page.getByText('切换功能 ▾').click();
  assert.equal(await page.getByRole('button', { name: '账目', exact: true }).getAttribute('aria-current'), 'page');
  await page.getByRole('button', { name: '关闭功能菜单' }).click();
  await page.getByRole('button', { name: '返回原页面', exact: true }).click();
  await page.locator('[data-base-reason="损坏"]').click();
  await page.getByRole('button', { name: '筛选', exact: true }).click();
  assert.equal(await page.getByLabel('筛选状态').inputValue(), '损坏');
  assert.equal(await page.locator('.management-row').count(), 1);
  assert.equal(await page.locator('.management-row').getAttribute('data-row-id'), '建筑-2');
  await page.getByLabel('筛选状态').selectOption('全部');
  assert.equal(await page.locator('.management-row').count(), 30);
  const jump = page.locator('.book-jump');
  await jump.getByRole('button', { name: '损坏 1', exact: true }).click();
  await page.locator('[data-group="损坏"]').waitFor();
  assert.equal(await page.locator('.management-row').count(), 10);
  await jump.getByRole('button', { name: /^缺员 / }).click();
  await page.locator('.management-row').nth(29).waitFor();
  const listContent = () => page.locator('.base-list .panel-content');
  const scroll = await listContent().evaluate(el => {
    el.scrollTop = 300;
    return el.scrollTop;
  });
  assert.ok(scroll > 0, 'the untouched default facility list must actually scroll');
  await page.waitForTimeout(100);
  await page.getByRole('button', { name: '返回原页面', exact: true }).click();
  await page.getByRole('button', { name: /设施运营|浏览建筑图鉴|核对旧据点迁移|选择营地起点/ }).click();
  await listContent().waitFor();
  await page.waitForTimeout(100);
  assert.equal(
    await listContent().evaluate(el => el.scrollTop),
    scroll,
    'closing and reopening the untouched default list must preserve its scroll position',
  );
  const ids = () => page.locator('.management-row').evaluateAll(rows => rows.map(row => row.dataset.rowId).sort());
  await page.getByRole('combobox', { name: '筛选建筑池', exact: true }).selectOption('特殊');
  assert.deepEqual(await ids(), ['建筑-2', '建筑-4']);
  await page.getByRole('combobox', { name: '筛选蓝图类型', exact: true }).selectOption('research');
  assert.deepEqual(await ids(), ['建筑-2', '建筑-4']);
  await page.getByRole('combobox', { name: '筛选状态', exact: true }).selectOption('损坏');
  assert.deepEqual(await ids(), ['建筑-2']);
  assert.match(await page.locator('.management-row').innerText(), /损坏/);
  await page.getByRole('combobox', { name: '筛选状态', exact: true }).selectOption('全部');
  await page.getByRole('combobox', { name: '筛选建筑池', exact: true }).selectOption('全部');
  await page.getByRole('combobox', { name: '筛选蓝图类型', exact: true }).selectOption('gather');
  assert.deepEqual(await ids(), ['建筑-3']);
  console.log(
    'PASS existing artifact default list / no graphics / default scroll restoration / pool, blueprint and status filters:',
    bundlePath,
  );
} finally {
  await browser.close();
}
