/* eslint-disable import-x/no-nodejs-modules -- Node-only test harness, not browser card code. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const 调度源码 = stripTypeScriptTypes(readFileSync(new URL('../界面/底部状态栏/刷新调度.ts', import.meta.url), 'utf8')).replace(/^export /gm, '');

function 时钟() {
  let 当前 = 0, 序号 = 0;
  const 定时 = new Map();
  return {
    setTimeout(fn, ms) { const id = ++序号; 定时.set(id, { fn, 时间: 当前 + ms }); return id; },
    clearTimeout(id) { 定时.delete(id); },
    get 待执行() { return 定时.size; },
    推进(ms = 0) {
      const 终点 = 当前 + ms;
      for (;;) {
        const 首项 = [...定时].filter(([, 项]) => 项.时间 <= 终点).sort((a, b) => a[1].时间 - b[1].时间 || a[0] - b[0])[0];
        if (!首项) break;
        const [id, 项] = 首项; 定时.delete(id); 当前 = 项.时间; 项.fn();
      }
      当前 = 终点;
    },
  };
}

function 运行(刷新) {
  const 时间 = 时钟(), ctx = { setTimeout: 时间.setTimeout, clearTimeout: 时间.clearTimeout, 刷新 };
  runInNewContext(`${调度源码}\nglobalThis.api = 创建界面刷新调度(刷新);`, ctx);
  return { 时间, api: ctx.api };
}

test('九路服务就绪和同批外部通知只读一次最新状态，不持有旧数据快照', () => {
  const 记录 = []; let 版本 = 1;
  const { 时间, api } = 运行(() => 记录.push(版本));
  for (let i = 0; i < 9; i++) api.请求();
  版本 = 2; api.请求();
  assert.equal(时间.待执行, 1); assert.deepEqual(记录, []);
  时间.推进(); assert.deepEqual(记录, [2]);
  api.请求(); 时间.推进(); assert.deepEqual(记录, [2, 2]);
});

test('用户交互同步 flush 并取消旧批次，后续独立通知仍能刷新', () => {
  const 记录 = []; let 忙碌 = false;
  const { 时间, api } = 运行(() => 记录.push(忙碌));
  api.请求(); 忙碌 = true; api.立即();
  assert.deepEqual(记录, [true]); assert.equal(时间.待执行, 0);
  时间.推进(); assert.deepEqual(记录, [true]);
  忙碌 = false; api.请求(); 时间.推进(); assert.deepEqual(记录, [true, false]);
});

test('MVU 延时保留各次通知的50ms边界，同到期通知合并，销毁移除所有任务', () => {
  let 次数 = 0;
  const { 时间, api } = 运行(() => 次数++);
  api.延后(50); api.延后(50);
  时间.推进(49); assert.equal(次数, 0);
  时间.推进(1); assert.equal(次数, 1);
  api.延后(50); 时间.推进(20); api.延后(50);
  时间.推进(30); assert.equal(次数, 2);
  时间.推进(19); assert.equal(次数, 2);
  时间.推进(1); assert.equal(次数, 3);
  api.延后(50); api.请求(); api.销毁();
  assert.equal(时间.待执行, 0);
  api.请求(); api.立即(); api.延后(50); 时间.推进(100);
  assert.equal(次数, 3); assert.equal(时间.待执行, 0);
});

test('刷新中收到新通知进入下一批；错误不锁死调度器', () => {
  let 次数 = 0;
  const 环 = 运行(() => { 次数++; if (次数 === 1) { api.请求(); throw Error('fixture render failure'); } });
  const api = 环.api; api.请求();
  assert.throws(() => 环.时间.推进(), /fixture render failure/);
  assert.equal(次数, 1); assert.equal(环.时间.待执行, 1);
  环.时间.推进(); assert.equal(次数, 2);
});

const 页面 = ['战斗页.js', '修炼页.js', '装备区.ts', '背包食水.ts', '搜刮面板.ts', '背包交易.ts', '物品操作.ts', '物资转移.ts', '攻城决定.ts'];
const 挂载名 = ['挂战斗页', '挂修炼页', '挂装备区', '挂背包食水', '挂搜刮面板', '挂背包交易', '挂物品操作', '挂物资转移', '挂攻城决定'];
const 页面源码 = 名 => stripTypeScriptTypes(readFileSync(new URL(`../界面/底部状态栏/${名}`, import.meta.url), 'utf8'));
const 清微任务 = async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); };

for (const [i, 名] of 页面.entries()) {
  test(`${名} 的真实服务就绪独立于同步渲染，省略第二参数保持旧调用契约`, async () => {
    for (const 省略 of [false, true]) {
      let 同步 = 0, 就绪 = 0;
      const ctx = { console, 选: () => ({ addEventListener() {} }), waitGlobalInitialized: () => Promise.resolve({}),
        同步: () => 同步++, 就绪: () => 就绪++ };
      runInNewContext(`${页面源码(名)}\n${挂载名[i]}(同步${省略 ? '' : ', 就绪'});`, ctx);
      assert.equal(同步, 0); assert.equal(就绪, 0);
      await 清微任务();
      assert.equal(同步, 省略 ? 1 : 0); assert.equal(就绪, 省略 ? 0 : 1);
    }
  });
}

for (const [名, 函数] of [['战斗页.js', '挂战斗页'], ['修炼页.js', '挂修炼页']]) {
  test(`${名} 的原有连接失败提示也走后台通知，不触发同步交互刷新`, async () => {
    let 同步 = 0, 就绪 = 0, 警告 = 0;
    const ctx = { console: { warn: () => 警告++ }, 选: () => ({ addEventListener() {} }),
      waitGlobalInitialized: () => Promise.reject(Error('fixture connection failure')),
      同步: () => 同步++, 就绪: () => 就绪++ };
    runInNewContext(`${页面源码(名)}\n${函数}(同步, 就绪);`, ctx);
    await 清微任务();
    assert.equal(同步, 0); assert.equal(就绪, 1); assert.equal(警告, 1);
  });
}

// Real entry wiring with a minimal DOM/service protocol, not a real Tavern or browser acceptance.
function 入口环境({ 楼层 = 8, 末层 = 8, 可编辑 = false } = {}) {
  const 时间 = 时钟(), 事件 = new Map(), 挂载 = new Map(), 窗事件 = new Map(), 间隔 = new Map();
  let 次数 = 0, 清理次数 = 0, 间隔号 = 0;
  const 节点 = () => ({ innerHTML: '', hidden: false, textContent: '', addEventListener() {},
    classList: { add() {}, toggle() {} }, setAttribute() {}, querySelectorAll: () => [] });
  const tabs = 节点(), 控件事件 = new Map();
  tabs.addEventListener = (名, fn) => 控件事件.set(名, fn);
  const dom = Object.fromEntries(['#panes', '#bar', '#backpack-notice', '#head', '#read-error', '#survival', '#loot'].map(名 => [名, 节点()])); dom['#tabs'] = tabs;
  const 存档 = { 选项: { message_id: 楼层 }, 状态: { 世界: {}, 全局: {} } };
  const ctx = {
    console, document: { querySelector: 名 => dom[名] }, window: { addEventListener: (名, fn) => 窗事件.set(名, fn) },
    localStorage: { getItem: () => '人物', setItem() {} }, 挂历史界面: fn => fn(),
    setTimeout: 时间.setTimeout, clearTimeout: 时间.clearTimeout,
    setInterval(fn, ms) { const id = ++间隔号; 间隔.set(id, { fn, ms }); return id; }, clearInterval: id => 间隔.delete(id),
    eventOn(名, fn) { const 组 = 事件.get(名) ?? new Set(); 组.add(fn); 事件.set(名, 组); return { stop: () => 组.delete(fn) }; },
    tavern_events: Object.fromEntries(['MESSAGE_SENT', 'MESSAGE_UPDATED', 'MESSAGE_SWIPED', 'GENERATION_STARTED', 'GENERATION_ENDED', 'GENERATION_STOPPED'].map(名 => [名, 名])),
    Mvu: { events: { VARIABLE_UPDATE_ENDED: 'MVU' } }, 数值编辑事件: '数值编辑',
    本楼: () => 楼层, 末楼: () => 末层, 读编辑楼层: () => 可编辑 ? 存档 : null,
    读状态楼层: () => 存档, 读物资状态楼层: () => 存档, getVariables() {},
    渲染本轮参考: () => 次数++, 读物品界面() {}, 物品提示: '', 已确认年龄: () => null, 读装备界面: () => null, 渲染搜刮面板() {}, 当前搜刮: undefined,
    战斗界面提示: '', 战斗提交中: false, 战斗续写中: false, 背包结算提示: () => '',
    读取世界场景: () => ({}), 日期: () => '', 季: () => '', 改名映射: () => ({}), 换名: 文 => 文,
    数值编辑属性: () => '', 更新界面草稿容器() {}, 显名() {}, 挂物资登记表单() {},
    挂衣着编辑: () => () => 清理次数++, 挂数值编辑: () => () => 清理次数++,
    创建服务恢复: () => ({ 销毁() {} }),
    挂预警: () => () => {},
    挂显示偏好: () => ({ 值: { 首屏: '记住上次' }, 销毁() {} }),
    ...Object.fromEntries(挂载名.map(名 => [名, (渲染, 就绪) => 挂载.set(名, { 渲染, 就绪 })])),
  };
  const entry = readFileSync(new URL('../界面/底部状态栏/index.js', import.meta.url), 'utf8')
    .replace(/^import .*$/gm, '').replace(/^\s*\/\/ @include .*$/gm, '');
  runInNewContext(`${调度源码}\n${entry}`, ctx);
  return { 时间, ctx, 挂载, 间隔, 控件事件, get 次数() { return 次数; }, get 清理次数() { return 清理次数; },
    emit(名, ...输入) { [...(事件.get(名) ?? [])].forEach(fn => fn(...输入)); },
    get 活动监听() { return [...事件.values()].reduce((总, 组) => 总 + 组.size, 0); },
    销毁: () => 窗事件.get('pagehide')(), 切末层: 值 => { 末层 = 值; } };
}

test('真实底栏入口将九路ready与六类Tavern事件合批，用户同步渲染与装备回调会flush', () => {
  const 环 = 入口环境(); assert.equal(环.次数, 1); assert.equal(环.挂载.size, 9);
  环.挂载.forEach(页 => 页.就绪());
  Object.values(环.ctx.tavern_events).forEach(名 => 环.emit(名));
  assert.equal(环.次数, 1); assert.equal(环.时间.待执行, 1);
  环.时间.推进(); assert.equal(环.次数, 2);
  环.挂载.get('挂战斗页').就绪(); 环.挂载.get('挂战斗页').渲染();
  assert.equal(环.次数, 3); assert.equal(环.时间.待执行, 0);
  环.挂载.get('挂装备区').就绪(); 环.挂载.get('挂装备区').渲染();
  assert.equal(环.次数, 4); assert.equal(环.时间.待执行, 0);
  环.控件事件.get('click')({ target: { closest: () => ({ dataset: { k: '人物' } }) } });
  assert.equal(环.次数, 5);
});

test('真实入口保留2000ms轮询及历史楼层门，仍刷新可编辑楼和有搜刮票据的楼层', () => {
  for (const [可编辑, 搜刮, 应刷新] of [[false, false, false], [true, false, true], [false, true, true]]) {
    const 环 = 入口环境({ 楼层: 2, 末层: 8, 可编辑 });
    if (搜刮) 环.ctx.当前搜刮 = { 票据: {} };
    assert.equal(环.间隔.size, 1);
    const [{ fn, ms }] = 环.间隔.values(); assert.equal(ms, 2000);
    fn(); 环.emit('MESSAGE_UPDATED'); assert.equal(环.次数, 1);
    环.时间.推进(); assert.equal(环.次数, 应刷新 ? 2 : 1);
  }
});

test('真实入口数值编辑事件保持同步，MVU仍等50ms，pagehide取消所有任务和监听', () => {
  const 环 = 入口环境();
  环.emit('数值编辑', 7); assert.equal(环.次数, 1);
  环.emit('数值编辑', 8); assert.equal(环.次数, 2);
  环.emit('MVU'); 环.emit('MVU');
  环.时间.推进(49); assert.equal(环.次数, 2);
  环.时间.推进(1); assert.equal(环.次数, 3);
  环.emit('MVU'); 环.emit('MESSAGE_UPDATED');
  环.销毁(); assert.equal(环.时间.待执行, 0); assert.equal(环.间隔.size, 0); assert.equal(环.活动监听, 0);
  环.时间.推进(100); 环.挂载.forEach(页 => { 页.就绪(); 页.渲染(); }); 环.挂载.get('挂装备区').渲染();
  assert.equal(环.次数, 3); assert.equal(环.清理次数, 2);
  环.切末层(20); 环.emit('MVU'); assert.equal(环.时间.待执行, 0);
});

test('真实战斗handler在await前同步busy，并在同一栈恢复details；延迟ready不会额外重绘', async () => {
  const 时间 = 时钟(), handlers = new Map(), 记录 = [];
  let resolve, 当前 = [{ className: 'combat-skill-menu', open: true }];
  const 请求 = new Promise(成 => { resolve = 成; });
  const 容器 = { addEventListener: (名, fn) => handlers.set(名, fn),
    querySelectorAll: 选择 => 选择 === 'details[open]' ? 当前.filter(项 => 项.open) : 当前 };
  const 服务 = { 行动: () => 请求 };
  const ctx = { console, setTimeout: 时间.setTimeout, clearTimeout: 时间.clearTimeout,
    选: () => 容器, waitGlobalInitialized: () => Promise.resolve(服务),
    重绘(忙碌) { 记录.push(忙碌); 当前 = [{ className: 'combat-skill-menu', open: false }]; },
    window: { confirm: () => true } };
  runInNewContext(`${调度源码}\n${页面源码('战斗页.js')}
    let 上次 = '';
    const 调度 = 创建界面刷新调度(() => 重绘(战斗提交中));
    挂战斗页(调度.立即, 调度.请求);
    当前战斗界面 = { 票据: { 楼层: 8 } };
    globalThis.api = { 调度, get 忙碌() { return 战斗提交中; } };`, ctx);
  await 清微任务(); assert.equal(时间.待执行, 1); assert.deepEqual(记录, []);
  const 按钮 = { disabled: false, dataset: { combatAction: '行动', combatKey: '攻击' } };
  const 结束 = handlers.get('click')({ target: { closest: () => 按钮 } });
  assert.deepEqual(记录, [true]); assert.equal(ctx.api.忙碌, true); assert.equal(当前[0].open, true);
  assert.equal(时间.待执行, 0); 时间.推进(); assert.deepEqual(记录, [true]);
  resolve(); await 结束;
  assert.deepEqual(记录, [true, false]); assert.equal(当前[0].open, true);
});

test('战斗页技能按来源系分组并保留首次出现顺序', () => {
  const ctx = {};
  runInNewContext(`${页面源码('战斗页.js')}\nglobalThis.分组 = 技能菜单分组;`, ctx);
  const 技能 = [
    { 系: '火', 键: 'fire.ball' }, { 系: '水', 键: 'water.arrow' },
{ 系: '火', 键: 'fire.burst' }, { 系: '传承', 键: 'legacy.breath' }, { 键: '旧数据' },
  ];
  const 分组结果 = JSON.parse(JSON.stringify(ctx.分组(技能).map(({ 系, 技能: 组 }) => [系, 组.map(项 => 项.键)])));
  assert.deepEqual(分组结果, [
['火', ['fire.ball', 'fire.burst']], ['水', ['water.arrow']],
    ['传承', ['legacy.breath']], ['其他', ['旧数据']],
  ]);
  assert.equal(ctx.分组([]).length, 0);
  const 界面 = { 换名: 名 => 名, esc: 值 => 值 == null ? '' : String(值), num: 值 => 值 == null ? '—' : String(值), 条: () => '' };
  runInNewContext(`${页面源码('战斗页.js')}\nglobalThis.渲染 = 战斗页;`, 界面);
  const 主角 = { 名称: '测试', 阶位: 4, 品级: 'C', 能力池: {
    生命: 100, 生命上限: 100, 体力: 80, 体力上限: 100, 灵气值: 60, 灵气上限: 100,
  } };
  const 火招 = { 键: '觉醒技能:fire.ball', 技能: true, 系: '火', 名称: '火星引燃', 类型: '攻击',
    体力: 4, 灵气: 3, 技能经验: 10, 预览: { 命中修正: 5, 正常命中: 18, 命中率: 74, 伤害比例: .19, 防护: 0 }, 禁用原因: '' };
  const 石肤 = { 键: '觉醒技能:earth.skin', 技能: true, 系: '土', 名称: '石肤', 类型: '防御',
    体力: 7, 灵气: 4, 护盾: .12, 预览: { 命中修正: 0, 伤害比例: 0, 防护: .286 }, 禁用原因: '' };
  const 雷场 = { 键: '觉醒技能:thunder.field', 技能: true, 系: '雷', 名称: '雷场', 类型: '防御',
    体力: 10, 灵气: 12, 反伤: .12, 预览: { 命中修正: 0, 伤害比例: 0, 防护: .42 }, 禁用原因: '' };
  const 输入 = { 票据: { 楼层: 1 }, 锁定: false, 动作: [火招, 石肤, 雷场], 主角,
    战斗: { 编号: 'b', 回合: 1, 结果: '交战中', 状态: { 主角: {}, 对手: {}, 护盾: { 主角: 12, 对手: 0 } },
 战报: [{ 行动者: '陆知行', 行动: '石肤', 判定: '成功', 护盾生成: 12, 回溯: 4, 反伤: 3 }] } };
  const 首页 = 界面.渲染(输入);
  assert.match(首页, /火系 · 1/);
  assert.equal(首页.match(/data-combat-action="选技能"/g).length, 3);
  assert.doesNotMatch(首页, /施放 ·/);
  const 页面 = [火招, 石肤, 雷场].map(项 => {
    界面.键 = 项.键;
    runInNewContext('已选技能 = 键', 界面);
    return 界面.渲染(输入);
  }).join('');
  assert.match(页面, /施放 · 火星引燃/);
  assert.match(页面, /招式命中 \+5/);
  assert.match(页面, /正常命中 \+18（74%）/);
  assert.match(页面, /护盾 12% 标准生命/);
  assert.match(页面, /护盾 12\/40/);
assert.match(页面, /护盾 \+12/);
assert.match(页面, /回溯 \+4/);
  assert.match(页面, /反震 12% 实际承伤/);
  assert.match(页面, /反震 3/);
});
