/* eslint-disable import-x/no-nodejs-modules -- Node-only regression tests. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const source = stripTypeScriptTypes(readFileSync(new URL('../界面/底部状态栏/物资转移.ts', import.meta.url), 'utf8'));
function environment(direction, reason = '') {
  let click, calls = 0, renders = 0;
  const ticket = { 聊天: 'qa', 楼层: 2, 页: 0, 正文: '在松林。' };
  const service = { 查看: () => ({ 票据: ticket, 地点: '松林', 禁用: '', 项目: {
    饼干: { 方向: direction, 禁用: reason, 签名: { 属性: { 单位: '份' } } },
  } }), 转移一份: (actual, key, action) => {
    assert.equal(actual, ticket); assert.equal(key, '饼干'); assert.equal(action, direction);
    calls++; return { 名称: '饼干', 单位: '份' };
  } };
  const container = { addEventListener: (_, fn) => { click = fn; }, querySelectorAll: () => [] };
  let focused = '';
  const status = { focus: () => { focused = 'status'; } };
  const ctx = { console, document: { activeElement: null }, 选: selector => selector === '.item-transfer-status' ? status : container,
    星陨之后_物资转移: service, esc: value => String(value).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])) };
  const api = runInNewContext(source + '\n({读物资转移,物资转移按钮,物资转移状态,挂物资转移});', ctx);
  api.读物资转移({}, 2); api.挂物资转移(() => { renders++; });
  return { api, click: (disabled, keyboardFocus = false) => {
    const button = { disabled, dataset: { itemKey: '饼干', xingyunTransfer: direction } };
    ctx.document.activeElement = keyboardFocus ? button : null;
    click({ target: { closest: () => button } });
  }, focused: () => focused, calls: () => calls, renders: () => renders };
}

test('物资按钮可见文案明确方向与单件数量；一次点击一次操作', () => {
  for (const direction of ['入库', '取出', '放下']) {
    const env = environment(direction);
    const html = env.api.物资转移按钮('饼干', '饼干', direction === '取出' ? '取出' : '入库');
    assert.ok(html.includes(`>${direction} 1份</button>`));
    assert.doesNotMatch(html, />＋</);
    assert.match(html, /aria-label="[^"]*饼干[^"]*"/);
    env.click(false);
    assert.equal(env.calls(), 1); assert.equal(env.renders(), 1);
    assert.match(env.api.物资转移状态(), /饼干 ×1份/);
  }
});

test('最后一件转移后按钮消失，键盘焦点退到可读回执而非页面顶端', () => {
  const env = environment('放下');
  env.click(false, true);
  assert.equal(env.calls(), 1);
  assert.equal(env.focused(), 'status');
  assert.match(env.api.物资转移状态(), /role="status" tabindex="-1"/);
});

test('禁用原因对触屏可见，禁用按钮不能执行转移', () => {
  const env = environment('取出', '回到基地后可操作仓库。');
  const html = env.api.物资转移按钮('饼干', '饼干', '取出');
  assert.match(html, /disabled aria-disabled="true"/);
  assert.match(html, /<span class="item-transfer-reason">回到基地后可操作仓库。<\/span>/);
  env.click(true); assert.equal(env.calls(), 0);
});
