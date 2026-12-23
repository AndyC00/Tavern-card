import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import _ from 'lodash';
import { z } from 'zod';
import { buildCard } from './打包.mjs';

const scripts = buildCard().data.extensions.tavern_helper.scripts;
let Schema;
runInNewContext(scripts.find(s => s.name.endsWith('_变量结构')).content.replace(/^import .*\r?\n/m, '').replace(/^export /gm, ''), {
  z, $: fn => fn(), registerMvuSchema: schema => { Schema = schema; },
});

async function 模拟更新() {
  const 监听 = new Map();
  const eventOn = (事件, 回调) => { 监听.set(事件, 回调); return { stop() {} }; };
  const events = { VARIABLE_UPDATE_STARTED: '开始', COMMAND_PARSED: '命令', VARIABLE_UPDATE_ENDED: '结束' };
  const ctx = {
    _, window: {}, $: fn => typeof fn === 'function' ? fn() : { one() {} },
    console: { info() {}, warn() {}, error: (...args) => { throw Error(String(args)); } },
    tavern_events: {}, eventOn, eventMakeFirst: eventOn, eventMakeLast: eventOn, Mvu: { events },
    waitGlobalInitialized: async () => {}, initializeGlobal() {},
    SillyTavern: { getCurrentChatId: () => '测试聊天' },
    getVariables: () => ({ stat_data: { 全局: { 结构版本: 2 }, 开局: { 已完成: true } } }),
    getLastMessageId: () => 0, getChatMessages: () => [],
  };
  runInNewContext(scripts.find(s => s.name.endsWith('_结算')).content, ctx);
  await new Promise(resolve => setImmediate(resolve));

  return (上轮, 变更) => {
    const 前 = { stat_data: { 全局: { 结构版本: 2 }, 开局: { 已完成: true }, ...上轮 } }, 当前 = structuredClone(前);
    const 命令 = Object.entries(变更).map(([路径, 值]) => ({ type: 'set', args: [路径, JSON.stringify(值)] }));
    监听.get('开始')(当前);
    监听.get('命令')(当前, 命令);
    for (const { args: [路径, 值] } of 命令) _.set(当前.stat_data, ctx.__星陨结算__.拆路径(路径), JSON.parse(值));
    当前.stat_data = Schema.parse(当前.stat_data);
    监听.get('结束')(当前, 前);
    return 当前.stat_data;
  };
}

test('人物缺字段时填入生存默认值，能力池读取对应上限', () => {
  const { 人物 } = Schema.parse({ 人物: { 陆知行: {}, 沈峥: { 能力池: { 生命: 0, 生命上限: 200, 灵气上限: 45 } } } });
  assert.deepEqual({ ...人物.陆知行.生存 }, { 饱食度: 100, 水分: 100, 感染度: 0, 理智: 100 });
  assert.equal(人物.陆知行.派生.感染抗性, 40);
  assert.equal(人物.沈峥.能力池.灵气值, 45);
  assert.equal(人物.沈峥.能力池.生命, 0);
});

test('开局补全按新上限填满省略项，保留 AI 明确写入的初值与 0', async () => {
  const 更新 = await 模拟更新();
  const 开局 = Schema.parse({ 开局: { 已完成: true, 待补全: ['陆知行：能力池'] }, 人物: { 陆知行: {}, 沈峥: {} } });
  开局.人物.沈峥.派生.感染抗性 = 0; // 也覆盖补丁与上轮相同的情况。
  const 首轮 = 更新(开局, {
    '/人物/陆知行/能力池/生命上限': 180,
    '/人物/陆知行/能力池/体力上限': 160,
    '/人物/陆知行/能力池/体力': 100,
    '/人物/陆知行/能力池/灵气上限': 60,
    '/人物/陆知行/能力池/灵气值': 0,
    '/人物/陆知行/生存/水分': 0,
    '/人物/沈峥/派生/感染抗性': 0,
  });
  const 主角 = 首轮.人物.陆知行;
  assert.equal(主角.能力池.生命, 180);
  assert.equal(主角.能力池.体力, 100);
  assert.equal(主角.能力池.灵气值, 0);
  assert.equal(主角.生存.水分, 100);
  assert.equal(主角.派生.感染抗性, 40);
  assert.equal(首轮.人物.沈峥.派生.感染抗性, 0);
  const 后续 = 更新(首轮, { '/人物/陆知行/生命': 20, '/人物/沈峥/派生/感染抗性': 70 });
  assert.equal(后续.人物.陆知行.能力池.生命, 20);
  assert.equal(后续.人物.陆知行.派生.感染抗性, 40);
  assert.equal(后续.人物.沈峥.派生.感染抗性, 0);
});

test('新 NPC 建档保留能力池整组内的指定值，已有存档继续按旧公式结算', async () => {
  const 更新 = await 模拟更新();
  const 前 = Schema.parse({ 开局: { 已完成: true }, 人物: { 陆知行: { 能力池: { 生命: 12 }, 派生: { 感染抗性: 0 } } } });
  const 后 = 更新(前, {
    '/人物/新盟友': { 能力池: { 生命: 100, 生命上限: 200, 体力上限: 170 }, 派生: { 感染抗性: 55 } },
    '/人物/路人': { 能力池: { 精神力上限: 130 } },
  });
  assert.equal(后.人物.新盟友.能力池.生命, 100);
  assert.equal(后.人物.新盟友.能力池.体力, 170);
  assert.equal(后.人物.新盟友.派生.感染抗性, 55);
  assert.equal(后.人物.路人.能力池.精神力, 130);
  assert.equal(后.人物.路人.派生.感染抗性, 40);
  assert.equal(后.人物.陆知行.能力池.生命, 12);
  assert.equal(后.人物.陆知行.派生.感染抗性, 0);
  const 提升 = 更新(后, { '/人物/新盟友/实力/阶位': 1 });
  assert.equal(提升.人物.新盟友.派生.感染抗性, 60);
});
