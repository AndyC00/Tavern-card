/* eslint-disable import-x/no-nodejs-modules -- Node-only test harness, not browser card code. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const 源码 = 路径 => stripTypeScriptTypes(readFileSync(new URL(路径, import.meta.url), 'utf8')).replace(/^export /gm, '');
const helper = 源码('../共用/界面草稿.ts');
const helperNames = [...helper.matchAll(/^function (\S+)\(/gm)].map(项 => 项[1]);
const 票 = (改 = {}) => ({ 聊天: '甲聊天', 楼层: 8, 页: 0, 正文: '原始正文\n', 版本: 1, ...改 });
const 平 = 值 => JSON.parse(JSON.stringify(值));

function 宿主() {
  let 聊天 = '甲聊天';
  const 监听 = [], parent = {};
  const SillyTavern = { getCurrentChatId: () => 聊天, eventSource: { on: (事件, 回调) => 监听.push(回调) } };
  return { parent, SillyTavern, 监听, 切聊天(值) { 聊天 = 值; 监听.forEach(fn => fn()); } };
}

function 运行(宿 = 宿主(), 附加 = '', 环境 = {}) {
  const ctx = { window: { parent: 宿.parent }, SillyTavern: 宿.SillyTavern, tavern_events: { CHAT_CHANGED: 'chat' }, console, ...环境 };
  runInNewContext(`${helper}\n${附加}\nglobalThis.api = { ${helperNames.join(',')} };`, ctx);
  return { ...ctx.api, ctx, 宿 };
}

test('会话内 raw 多行、稳定顺序、展开状态跨 iframe 重建，不因版本变化丢失', () => {
  const 宿 = 宿主(), 甲 = 运行(宿), 草 = 甲.取界面草稿(票(), '交易报价');
  草.原值.字段 = { 来源: '  商人  ', 变化: '-', 账户: '官方' }; 草.原值.展开 = true;
  const 一 = 甲.新界面草稿行(草, '获得'), 二 = 甲.新界面草稿行(草, '获得');
  一.字段 = { 数量: '1e', 重量: '0.', 阶位: '-', 名称: '  水  ' };
  二.字段 = { 数量: '', 名称: '药' };
  const 乙 = 运行(宿), 同 = 乙.取界面草稿(票({ 版本: 99 }), '交易报价');
  assert.equal(同, 草); assert.equal(宿.监听.length, 1);
  assert.deepEqual(平(同.原值), { 字段: { 来源: '  商人  ', 变化: '-', 账户: '官方' }, 清单: { 获得: [平(一), 平(二)] }, 展开: true });
  assert.notEqual(一.编号, 二.编号);
});

test('聊天/楼层/swipe/精确正文/表单种类/地点记录各自隔离；还原精确正文恢复', () => {
  const api = 运行(), 原 = api.取界面草稿(票(), '地点确认', '来源甲');
  原.原值.字段.地点 = '甲地';
  for (const [票据, 类型, 记录] of [
    [票({ 楼层: 9 }), '地点确认', '来源甲'], [票({ 页: 1 }), '地点确认', '来源甲'],
    [票({ 正文: '原始正文' }), '地点确认', '来源甲'], [票(), '交易报价', '来源甲'], [票(), '地点确认', '来源乙'],
  ]) assert.notEqual(api.取界面草稿(票据, 类型, 记录), 原);
  assert.equal(api.取界面草稿(票(), '地点确认', '来源甲'), 原);
  assert.equal(api.取界面草稿(票({ 聊天: '乙聊天' }), '地点确认', '来源甲'), undefined);
});

test('正文改变只显示旧稿入口；显式复制 raw、不带票据/请求/反馈，非空目标必须确认', () => {
  const api = 运行(), 原 = api.取界面草稿(票(), '交易报价'), 新 = api.取界面草稿(票({ 正文: '新正文' }), '交易报价');
  原.原值.字段.变化 = '1e'; 原.原值.展开 = true; api.新界面草稿行(原, '获得').字段.数量 = '-';
  原.提示 = '不应复制的结果'; api.开始界面草稿请求(原, 'busy');
  assert.equal(api.旧正文草稿(新)[0], 原); assert.deepEqual(平(新.原值.字段), {});
  assert.equal(api.复制界面草稿(原, 新, () => assert.fail('空目标不应要求确认')), true);
  assert.equal(新.原值.字段.变化, '1e'); assert.equal(新.忙碌, ''); assert.equal(新.请求, 0);
  assert.equal(新.票据.正文, '新正文'); assert.notEqual(新.提示, 原.提示);
  新.原值.字段.变化 = '0';
  let 确认次数 = 0;
  assert.equal(api.复制界面草稿(原, 新, () => { 确认次数++; return false; }), false);
  assert.equal(新.原值.字段.变化, '0'); assert.equal(确认次数, 1);
  assert.equal(api.复制界面草稿(原, 新, () => true), true);
  新.原值.清单.获得[0].字段.数量 = '9'; assert.equal(原.原值.清单.获得[0].字段.数量, '-');
});

test('跨 swipe 仅显式复制 raw，原备选精确恢复；拒绝跨楼层/聊天/地点记录', () => {
  const api = 运行(), 原 = api.取界面草稿(票(), '地点确认', '地点甲');
  原.原值.字段.地点 = '  旧备选原值  '; 原.提示 = '旧反馈'; 原.请求 = 23;
  const 新 = api.取界面草稿(票({ 页: 1, 正文: '另一备选正文' }), '地点确认', '地点甲');
  assert.equal(api.旧正文草稿(新)[0], 原); assert.deepEqual(平(新.原值.字段), {});
  assert.equal(api.复制界面草稿(原, 新, () => true), true);
  assert.equal(新.原值.字段.地点, '  旧备选原值  '); assert.equal(新.票据.页, 1); assert.equal(新.请求, 0);
  新.原值.字段.地点 = '改过的新备选';
  assert.equal(api.取界面草稿(票(), '地点确认', '地点甲'), 原); assert.equal(原.原值.字段.地点, '  旧备选原值  ');
  for (const [票据, 记录] of [[票({ 楼层: 9, 页: 1 }), '地点甲'], [票({ 页: 1 }), '另一地点记录']]) {
    const 别 = api.取界面草稿(票据, '地点确认', 记录);
    assert.equal(api.旧正文草稿(别).includes(原), false);
    assert.equal(api.复制界面草稿(原, 别, () => true), false);
  }
  api.宿.切聊天('乙聊天');
  const 乙 = api.取界面草稿(票({ 聊天: '乙聊天', 页: 1 }), '地点确认', '地点甲');
  assert.equal(api.复制界面草稿(原, 乙, () => true), false); assert.equal(api.旧正文草稿(乙).length, 0);
});

test('忙碌立即锁定、防重入；失败保留、成功只清提交草稿，过期 token 不覆盖新请求', () => {
  const api = 运行(), 甲 = api.取界面草稿(票(), '地点确认', '甲'), 乙 = api.取界面草稿(票(), '地点确认', '乙');
  甲.原值.字段.地点 = '  甲地  '; 乙.原值.字段.地点 = '乙地';
  const 请求 = api.开始界面草稿请求(甲, '保存中');
  assert.equal(甲.忙碌, '保存中'); assert.equal(api.开始界面草稿请求(甲, '重复'), undefined);
  assert.equal(api.完成界面草稿请求(甲, 请求, '失败'), true);
  assert.equal(甲.提示, '失败'); assert.equal(甲.原值.字段.地点, '  甲地  ');
  const 重试 = api.开始界面草稿请求(甲, '保存中');
  assert.equal(api.完成界面草稿请求(甲, 请求, '旧响应', true), false);
  assert.equal(api.完成界面草稿请求(甲, 重试, '成功', true), true);
  assert.deepEqual(平(甲.原值), { 字段: {}, 清单: {}, 展开: false }); assert.equal(乙.原值.字段.地点, '乙地');
});

test('离开聊天清理宿主草稿，旧请求不能复活；返回同名聊天和宿主完整重载均为空', () => {
  const 宿 = 宿主(), api = 运行(宿), 草 = api.取界面草稿(票(), '交易报价');
  草.原值.字段.来源 = '商人'; const 请求 = api.开始界面草稿请求(草, '保存');
  宿.切聊天('乙聊天');
  assert.equal(宿.parent.__xingyunUiDrafts.草稿.size, 0);
  assert.equal(api.完成界面草稿请求(草, 请求, '迟到成功', true), false);
  const 乙 = api.取界面草稿(票({ 聊天: '乙聊天' }), '交易报价');
  assert.deepEqual(平(乙.原值.字段), {}); assert.equal(api.复制界面草稿(草, 乙, () => true), false);
  宿.切聊天('甲聊天'); assert.notEqual(api.取界面草稿(票(), '交易报价'), 草);
  const 新宿 = 运行(); assert.deepEqual(平(新宿.取界面草稿(票(), '交易报价').原值.字段), {});
});

function 界面环境() {
  const 宿 = 宿主(), 事件 = { panes: {}, bar: {}, loot: {} };
  const 节点 = 名 => ({ innerHTML: '', hidden: false, addEventListener(类型, fn) { (事件[名][类型] ??= []).push(fn); } });
  const panes = 节点('panes'), bar = 节点('bar'), loot = 节点('loot');
  let 票据 = 票(), 交易调用 = 0, 地点调用 = 0, 交易请求, 地点请求;
  const 交易 = { 票据, 对象: ['商人'], 物品: [{ 键: '水', 名称: '水', 数量: 3 }], 忙碌: false };
  const 搜刮 = { 票据, 禁用: '', 点: [], 待确认: ['甲', '乙'].map(编号 => ({ 编号, 名称: 编号, 原文: 编号, 候选: ['候选地'] })), 地点指纹: 'fingerprint', 负重: { 剩余: 10 } };
  const 交易服务 = { 查看: () => ({ ...交易, 票据 }), 登记报价: (...输入) => { 交易调用++; return 交易请求(...输入); } };
  const 搜刮服务 = { 查看: () => ({ ...搜刮, 票据 }), 确认地点: (...输入) => { 地点调用++; return 地点请求(...输入); } };
  const 文本 = ['物资登记表单.ts', '背包交易.ts', '搜刮面板.ts'].map(名 => 源码(`../界面/底部状态栏/${名}`)).join('\n');
  const ctx = { window: { parent: 宿.parent, confirm: () => true }, SillyTavern: 宿.SillyTavern,
    tavern_events: { CHAT_CHANGED: 'chat' }, console, 库存分类: ['其他', '饮水'], 库存品质: ['普通'],
    千克文本: String, 物品重量克: Number, FormData: class { constructor(表) { this.表 = 表; } get(名) { return this.表.querySelector(`[name="${名}"]`)?.value; } },
    选: 名 => ({ '#panes': panes, '#bar': bar, '#loot': loot })[名], esc: 值 => String(值 ?? '').replace(/[&<>"]/g, 字 => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[字])),
  };
  // A shared VM keeps the real handlers and their lexical state together.
  const 完整 = { ...ctx, 服务甲: 交易服务, 服务乙: 搜刮服务 };
  runInNewContext(`${helper}\n${文本}\n交易服务=服务甲; 搜刮服务=服务乙;
    function 刷新() { 读背包交易({}, 8); 渲染搜刮面板({}, 8); 选('#panes').innerHTML=背包报价登记区(); }
    挂物资登记表单(); 挂背包交易(刷新); 挂搜刮面板(刷新); 刷新();
    globalThis.api={${helperNames.join(',')},刷新,当前报价草稿,地点确认草稿,物资登记行};`, 完整);
  const api = 完整.api;
  const 表 = 草 => ({ dataset: { uiDraft: 草.编号, locationConfirm: 草.记录 }, 字段: {}, 行: [],
    querySelector(选择) { const 名 = 选择.match(/name="([^"]+)"/)?.[1]; return { value: this.字段[名] ?? 草.原值.字段[名] ?? '' }; },
    querySelectorAll(选择) { const 种类 = 选择.match(/data-local-item-list="([^"]+)"/)?.[1];
      return (草.原值.清单[种类] ?? []).map(行 => ({ querySelector: 选择 => ({ value: 行.字段[选择.match(/name="([^"]+)"/)?.[1]] ?? '' }) })); },
  });
  const 输入 = (草, 名, 值, 行) => {
    const 表单 = 表(草), 行节点 = 行 && { dataset: { localItem: 行.编号 }, querySelector: () => null };
    const 字段 = { name: 名, value: 值, closest: 选择 => 选择 === '[data-ui-draft]' ? 表单 : 行节点, setAttribute() {} };
    事件[草.类型 === '地点确认' ? 'loot' : 'bar'].input.forEach(fn => fn({ target: 字段 }));
  };
  const 点击报价 = () => {
    const 表单 = 表(api.当前报价草稿());
    const 按钮 = { dataset: {}, matches: () => false, closest: () => 表单 };
    return 事件.panes.click.at(-1)({ target: { closest: () => 按钮 } });
  };
  const 提交地点 = (编号, 候选) => {
    const 表单 = 表(api.地点确认草稿(编号));
    return 事件.loot.submit[0]({ target: { closest: () => 表单 }, preventDefault() {}, submitter: 候选 ? { dataset: { locationOption: 候选 } } : null });
  };
  return { api, 宿, 事件, panes, loot, 交易, 搜刮, 输入, 表, 点击报价, 提交地点,
    get 交易调用() { return 交易调用; }, get 地点调用() { return 地点调用; },
    set 交易请求(fn) { 交易请求 = fn; }, set 地点请求(fn) { 地点请求 = fn; }, set 确认(fn) { ctx.window.confirm = fn; },
    切正文(正文) { 票据 = 票({ 正文 }); api.刷新(); }, 切票(改) { 票据 = 票(改); api.刷新(); } };
}

const 延迟 = () => { let resolve, reject; const promise = new Promise((成, 败) => { resolve = 成; reject = 败; }); return { promise, resolve, reject }; };

test('真实物资 handlers 即时保存 raw 字段/添加移除行；刷新输出多行与部分数字', () => {
  const 环 = 界面环境(), 草 = 环.api.当前报价草稿();
  const 添加 = 种类 => {
    const 清单 = { dataset: { localItemList: 种类 }, querySelector: () => ({ insertAdjacentHTML() {} }) }, 表 = 环.表(草);
    const 按钮 = { dataset: {}, matches: () => false, hasAttribute: () => false, closest: 选择 => 选择 === '[data-ui-draft]' ? 表 : 清单 };
    环.事件.bar.click[0]({ target: { closest: () => 按钮 } });
  };
  添加('获得'); 添加('获得'); 添加('给出');
  const [一, 二] = 草.原值.清单.获得;
  环.输入(草, '来源', '商人'); 环.输入(草, '变化', '-');
  环.输入(草, '数量', '1e', 一); 环.输入(草, '重量', '0.', 一); 环.输入(草, '名称', '  水  ', 一);
  环.输入(草, '数量', '', 二); 草.原值.展开 = true;
  环.api.刷新();
  assert.match(环.panes.innerHTML, /value="1e"/); assert.match(环.panes.innerHTML, /value="0\."/);
  assert.match(环.panes.innerHTML, /value=" {2}水 {2}"/); assert.match(环.panes.innerHTML, /data-ui-shape="[^]*? open>/);
  const 行 = { dataset: { localItem: 一.编号 }, remove() {} }, 清单 = { dataset: { localItemList: '获得' } }, 表 = 环.表(草);
  const 按钮 = { dataset: {}, matches: () => false, hasAttribute: () => true,
    closest: 选择 => 选择 === '[data-ui-draft]' ? 表 : 选择 === '[data-local-item-list]' ? 清单 : 行 };
  环.事件.bar.click[0]({ target: { closest: () => 按钮 } });
  assert.deepEqual(平(草.原值.清单.获得.map(项 => 项.编号)), [二.编号]);
});

test('真实报价延迟/重复/失败重绘保留草稿；成功只清提交上下文，缺失对象库存不改选', async () => {
  const 环 = 界面环境(), 草 = 环.api.当前报价草稿(), 等 = 延迟();
  环.输入(草, '来源', '商人'); 环.输入(草, '变化', '-');
  const 行 = 环.api.新界面草稿行(草, '给出'); 行.字段.键 = '水'; 行.字段.数量 = '1e';
  环.交易请求 = () => 等.promise;
  const 请求 = 环.点击报价();
  assert.equal(环.交易调用, 1); assert.match(环.panes.innerHTML, /fieldset disabled/); assert.match(环.panes.innerHTML, /正在保存报价/);
  await 环.点击报价(); assert.equal(环.交易调用, 1);
  等.reject(Error('请核对数量')); await 请求; 环.api.刷新();
  assert.equal(草.忙碌, ''); assert.match(环.panes.innerHTML, /请核对数量/); assert.equal(行.字段.数量, '1e');
  环.交易.对象 = []; 环.交易.物品 = []; 环.api.刷新();
  assert.match(环.panes.innerHTML, /商人（当前不可用）/); assert.match(环.panes.innerHTML, /此库存键当前不可用/);
  assert.equal(草.原值.字段.来源, '商人'); assert.equal(行.字段.键, '水');
  const 成 = 延迟(); 环.交易请求 = () => 成.promise;
  const 重试 = 环.点击报价(); 环.切正文('新正文');
  const 新 = 环.api.当前报价草稿(); 环.输入(新, '来源', '新商人');
  成.resolve('报价已登记'); await 重试;
  assert.equal(新.原值.字段.来源, '新商人'); assert.equal(新.提示, '');
  assert.deepEqual(平(草.原值.清单), {});
  环.切正文('原始正文\n'); assert.equal(环.api.当前报价草稿(), 草);
});

test('对象可用状态改变更新 shape，选择恢复可用对象即时隐藏旧警告且不改选值', () => {
  const 环 = 界面环境(), 草 = 环.api.当前报价草稿();
  环.输入(草, '来源', '离场商人'); 环.api.刷新();
  const 旧形状 = 环.panes.innerHTML.match(/data-ui-shape="([^"]*)"/)[1];
  assert.match(环.panes.innerHTML, /离场商人（当前不可用）/);
  const 警告 = { hidden: false }, 属性 = {}, 表 = 环.表(草);
  表.querySelector = () => 警告;
  const 字段 = { name: '来源', value: '商人', setAttribute: (名, 值) => 属性[名] = 值,
    closest: 选择 => 选择 === '[data-ui-draft]' ? 表 : null };
  环.事件.bar.input.forEach(fn => fn({ target: 字段 }));
  assert.equal(警告.hidden, true); assert.equal(属性['aria-invalid'], 'false');
  环.api.刷新();
  const 新形状 = 环.panes.innerHTML.match(/data-ui-shape="([^"]*)"/)[1];
  assert.notEqual(新形状, 旧形状); assert.equal(草.原值.字段.来源, '商人');
  assert.match(环.panes.innerHTML, /data-counterparty-unavailable hidden/);
  环.交易.对象 = []; 环.api.刷新();
  assert.match(环.panes.innerHTML, /商人（当前不可用）/); assert.equal(草.原值.字段.来源, '商人');
});

test('真实地点 handlers 每记录独立，候选/手输失败与忙碌保存，成功仅清该记录', async () => {
  const 环 = 界面环境(), 甲 = 环.api.地点确认草稿('甲'), 乙 = 环.api.地点确认草稿('乙');
  环.输入(甲, '地点', '  手输甲地  '); 环.输入(乙, '地点', '乙地'); 环.api.刷新();
  const 等 = 延迟(); 环.地点请求 = () => 等.promise;
  const 请求 = 环.提交地点('甲');
  assert.match(环.loot.innerHTML, /value=" {2}手输甲地 {2}" disabled/); await 环.提交地点('甲'); assert.equal(环.地点调用, 1);
  等.reject(Error('地点已变化')); await 请求; 环.api.刷新();
  assert.match(环.loot.innerHTML, /地点已变化/); assert.equal(乙.原值.字段.地点, '乙地');
  const 候选请求 = 延迟(); 环.地点请求 = () => 候选请求.promise;
  const 尝试 = 环.提交地点('甲', '候选地');
  assert.equal(甲.原值.字段.地点, '候选地'); assert.match(环.loot.innerHTML, /value="候选地" disabled/);
  候选请求.reject(Error('候选确认失败')); await 尝试;
  assert.equal(甲.原值.字段.地点, '候选地');
  环.地点请求 = async () => {}; await 环.提交地点('甲');
  assert.deepEqual(平(甲.原值.字段), {}); assert.equal(乙.原值.字段.地点, '乙地');
});

test('真实地点旧请求失败不能污染新正文/备选/聊天，恢复原文仍有其失败草稿', async () => {
  const 环 = 界面环境(), 原 = 环.api.地点确认草稿('甲'), 等 = 延迟();
  环.输入(原, '地点', '甲地'); 环.地点请求 = () => 等.promise;
  const 请求 = 环.提交地点('甲'); 环.切票({ 页: 1, 正文: '另一个备选' });
  const 新 = 环.api.地点确认草稿('甲'); 环.输入(新, '地点', '备选地');
  等.reject(Error('原请求失败')); await 请求;
  assert.equal(新.提示, ''); assert.equal(新.忙碌, ''); assert.doesNotMatch(环.loot.innerHTML, /原请求失败/);
  环.切正文('原始正文\n'); assert.equal(环.api.地点确认草稿('甲'), 原); assert.equal(原.提示, '原请求失败');
  const 再等 = 延迟(); 环.地点请求 = () => 再等.promise; const 旧请求 = 环.提交地点('甲');
  环.宿.切聊天('乙聊天'); 环.切票({ 聊天: '乙聊天' });
  const 乙 = 环.api.地点确认草稿('甲'); 环.输入(乙, '地点', '乙聊天地');
  再等.resolve(); await 旧请求;
  assert.equal(乙.原值.字段.地点, '乙聊天地'); assert.equal(乙.提示, '');
});

test('真实跨 swipe 复制按钮必须确认替换非空目标，仅复制当前记录 raw，原备选仍可精确恢复', () => {
  const 环 = 界面环境(), 旧 = 环.api.地点确认草稿('甲');
  环.输入(旧, '地点', '  旧地  '); 旧.提示 = '旧响应'; 旧.请求 = 77;
  环.切票({ 页: 1, 正文: '修改过的正文' });
  assert.match(环.loot.innerHTML, /同楼层其他正文\/备选/); assert.match(环.loot.innerHTML, /data-draft-copy/);
  const 新 = 环.api.地点确认草稿('甲'); 环.输入(新, '地点', '新地');
  const 表 = 环.表(新), 按钮 = { dataset: { draftCopy: 旧.编号 }, matches: () => false, closest: () => 表 };
  const 点击 = () => 环.事件.loot.click[0]({ target: { closest: () => 按钮 } });
  let 确认次数 = 0;
  环.确认 = () => { 确认次数++; return false; }; 点击();
  assert.equal(确认次数, 1); assert.equal(新.原值.字段.地点, '新地');
  环.确认 = () => { 确认次数++; return true; }; 点击();
  assert.equal(新.原值.字段.地点, '  旧地  '); assert.match(环.loot.innerHTML, /value=" {2}旧地 {2}"/);
  assert.equal(新.请求, 0); assert.equal(新.票据.正文, '修改过的正文'); assert.notEqual(新.提示, '旧响应');
  环.输入(旧, '地点', '另一旧值'); 点击();
  assert.equal(新.原值.字段.地点, '另一旧值'); assert.match(环.loot.innerHTML, /value="另一旧值"/);
  assert.deepEqual(平(环.api.地点确认草稿('乙').原值.字段), {});
  新.原值.字段.地点 = '新备选独立修改'; 环.切票({ 页: 0, 正文: '原始正文\n' });
  assert.equal(环.api.地点确认草稿('甲'), 旧); assert.equal(旧.原值.字段.地点, '另一旧值');
});
