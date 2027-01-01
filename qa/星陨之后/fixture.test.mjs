import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import _ from 'lodash';
import { z } from 'zod';
import { buildCard } from '../../src/星陨之后/工具/打包.mjs';
import { 职业名称列表 } from '../../src/星陨之后/共用/职业.ts';

const source = readFileSync(new URL('./fixtures/advanced-gameplay.jsonl', import.meta.url), 'utf8');
const jsonl = records => records.map(record => JSON.stringify(record)).join('\n') + '\n';
const parseChat = text => text.trimEnd().split('\n').map(line => JSON.parse(line));
const { data: card } = buildCard();
const scripts = card.extensions.tavern_helper.scripts;
const script = suffix => scripts.find(({ name }) => name.endsWith(suffix)).content;
let Schema;
runInNewContext(script('_变量结构').replace(/^import .*\r?\n/m, '').replace(/^export /gm, ''), {
  z, $: callback => callback(), registerMvuSchema: schema => { Schema = schema; },
});
const plain = value => JSON.parse(JSON.stringify(value));
const location = '青竹';
const opponent = '青竹试炼傀儡';
const skill = '流焰护体';
const food = '饼干';
const base = '农场';
const lead = state => state.人物.陆知行;

// Offline validation only: adapt stored JSONL to Tavern Helper's floor API and run the packed settlement code.
// The fixture itself, not mocks, supplies the starting state. Host import and clicking are manual checks.
async function boot(text = source) {
  const [header, ...rows] = parseChat(text);
  for (const row of rows) for (const variables of row.variables ?? []) {
    const state = variables.stat_data;
    if (!state?.全局) continue;
    state.全局.结构版本 = 2;
    state.人物.陆知行.实力.主异能 = { 系别ID: 'fire', 名称: '火', 系别: '元素系', 小系: '火系', 品级: 'D', 品级进度: 0 };
    delete state.人物.陆知行.实力.技能;
  }
  const services = new Map();
  const id = 'QA advanced gameplay';
  const isChat = option => option.type === 'chat';
  function getVariables(option) {
    const row = rows.at(option.message_id ?? -1);
    return structuredClone(isChat(option) ? header.chat_metadata.variables : (row?.variables?.[row.swipe_id ?? 0] ?? {}));
  }
  function replaceVariables(data, option) {
    if (isChat(option)) header.chat_metadata.variables = plain(data);
    else {
      const row = rows.at(option.message_id ?? -1);
      (row.variables ??= [])[row.swipe_id ?? 0] = plain(data);
    }
  }
  function getChatMessages(index, { role } = {}) {
    const indexes = typeof index === 'string' ? rows.map((_, i) => i).slice(0, Number(index.split('-').at(-1)) + 1)
      : [index < 0 ? rows.length + index : index];
    return indexes.flatMap(message_id => {
      const row = rows[message_id];
      if (!row) return [];
      const currentRole = row.is_user ? 'user' : 'assistant';
      if (role && currentRole !== role) return [];
      return [{ role: currentRole, message: row.mes, message_id, is_hidden: row.is_system, swipe_id: row.swipe_id ?? 0,
        swipes: row.swipes ?? [row.mes], extra: structuredClone(row.extra), data: getVariables({ type: 'message', message_id }) }];
    });
  }
  const noOpListener = () => ({ stop() {} });
  const context = {
    _, z, Math: Object.assign(Object.create(Math), { random: () => assert.fail('this round should not roll') }),
    crypto: { randomUUID }, setTimeout, clearTimeout, performance,
    $: callback => typeof callback === 'function' ? callback() : { one() {} },
    window: { parent: { document: { body: { dataset: {} } } } },
    console: { debug() {}, info() {}, warn: (...args) => assert.fail(args.join(' ')), error: (...args) => assert.fail(args.join(' ')) },
    Mvu: { events: {}, isDuringExtraAnalysis: () => false, getMvuData: getVariables, replaceMvuData: replaceVariables },
    waitGlobalInitialized: async () => {},
    initializeGlobal: (name, value) => services.set(name, value),
    SillyTavern: { getCurrentChatId: () => id },
    tavern_events: {}, eventOn: noOpListener, eventMakeFirst: noOpListener, eventMakeLast: noOpListener, eventEmit: async () => {},
    getLastMessageId: () => rows.length - 1, getChatMessages, getVariables, replaceVariables,
    generateRaw: () => assert.fail('an offline gameplay action called the model'),
    createChatMessages: async messages => {
      for (const { role, message, extra = {}, data } of messages) {
        rows.push({ name: role === 'user' ? header.user_name : header.character_name, is_user: role === 'user', is_system: false,
          mes: message, extra: plain(extra), swipe_id: 0, swipes: [message], variables: [data ? plain(data) : {}] });
      }
    },
    setChatMessages: async changes => {
      for (const { message_id, message, data, extra } of changes) {
        const row = rows[message_id];
        if (message !== undefined) row.mes = row.swipes[row.swipe_id] = message;
        if (extra) row.extra = plain(extra);
        if (data) replaceVariables(data, { type: 'message', message_id });
      }
    },
  };
  const settlement = script('_结算');
  runInNewContext(settlement.replace('globalThis.__星陨结算__ = {',
    'globalThis.__星陨结算__ = { 读状态楼层, 读状态编辑票据,'), context);
  await new Promise(resolve => setImmediate(resolve));
  const tools = context.__星陨结算__;
  return { rows, services, state: () => tools.读状态楼层().状态,
    editTicket: () => tools.读状态编辑票据(rows.length - 1), save: () => jsonl([header, ...rows]) };
}

test('native JSONL and active swipe have bounded synthetic state that round-trips through the card schema', () => {
  assert.ok(source.endsWith('\n'));
  const [header, ...rows] = parseChat(source);
  assert.equal(jsonl([header, ...rows]), source);
  assert.equal(header.user_name, 'Fixture Player');
  assert.equal(header.character_name, card.name);
  assert.deepEqual(header.chat_metadata, { variables: {} });
  assert.deepEqual(rows.map(row => row.is_user), [false, true, false]);
  assert.ok(rows.every(row => row.is_system === false && Date.parse(row.send_date) > 0));
  assert.doesNotMatch(rows.map(row => row.mes).join('\n'), /https?:\/\/|<script\b|<UpdateVariable\b/);
  for (const row of rows.filter(row => !row.is_user)) {
    assert.equal(row.swipe_id, 0);
    assert.deepEqual(row.swipes, [row.mes]);
    assert.equal(row.swipe_info.length, row.swipes.length);
    assert.equal(row.variables.length, row.swipes.length);
    assert.ok(row.mes.endsWith('<StatusPlaceHolderImpl/>'));
    const s = row.variables[row.swipe_id].stat_data;
    assert.deepEqual(plain(Schema.parse(s)), s);
    assert.deepEqual(Object.keys(s.聚落.分工), [...职业名称列表, '空闲']);
    assert.equal(s.聚落.分工.食物收集, s.聚落.总人口);
    assert.deepEqual([s.世界.天数, s.世界.时间, s.世界.当前地点, s.全局.当前路线], [90, '06:00', location, '陆知行']);
    assert.deepEqual([s.开局.已完成, s.开局.已结算首轮, s.开局.灵气冲击已发生, s.开局.脚本初始化实力], [true, true, true, true]);
    assert.deepEqual([s.开局.待补全, s.开局.待补全明细], [[], []]);
    assert.equal(s.战斗, undefined);
  }
  const latest = rows.at(-1);
  const [encounter] = Object.values(latest.variables[0].stat_data.记录.遭遇);
  assert.equal(encounter.对手.名称, opponent);
  assert.equal(encounter.楼层, rows.length - 1);
  assert.equal(encounter.页, latest.swipe_id);
  assert.ok(latest.mes.includes(encounter.证据));
});

test('using one food portion increases satiety and persists without adding a floor', async () => {
  const env = await boot();
  const service = env.services.get('星陨之后_背包食水');
  const read = (chat) => {
    const view = chat.services.get('星陨之后_背包食水').查看(chat.state(), chat.rows.length - 1);
    assert.equal(view.禁用, '');
    assert.equal(view.目标, '陆知行');
    return view;
  };
  const values = view => [view.选项.find(item => item.名称 === food).数量, view.饱食度, view.水分];
  const initial = read(env);
  assert.deepEqual(values(initial), [3, 35, 65]);
  assert.equal(service.使用一份(initial.票据, food).恢复, 40);
  assert.deepEqual(values(read(env)), [2, 75, 65]);
  const reopened = await boot(env.save());
  assert.deepEqual(values(read(reopened)), [2, 75, 65]);
  assert.equal(reopened.rows.length, 3);
});

test('migration then trusted staffing saves a worker and previews half the catalog output', async () => {
  const env = await boot();
  assert.equal(env.state().聚落.总人口, 2);
  const originalInventory = env.state().物资.库存;
  assert.throws(() => env.services.get('星陨数值编辑').调设施人手(env.editTicket(), location, base, 1), /建筑界面/);
  const service = env.services.get('星陨之后_建筑');
  const view = () => service.查看(env.state(), env.rows.length - 1);
  await service.提交(view().票据, { 类型: '迁移' });
  const id = Object.values(view().系统.实例).find(x => x.名称 === base).ID;
  assert.equal(view().系统.版本, 2);
  await assert.rejects(service.提交(view().票据, { 类型: '派工', 实例ID: id, 人数: 1 }), /职业.*明细/);
  await assert.rejects(service.提交(view().票据, { 类型: '派工', 实例ID: id, 人数: 1, 职业派工: { 空闲: 1 } }), /不接受.*空闲|不允许.*空闲/);
  await service.提交(view().票据, { 类型: '派工', 实例ID: id, 人数: 1, 职业派工: { 食物收集: 1 } });
  const reopened = await boot(env.save());
  const reopenService = reopened.services.get('星陨之后_建筑');
  const reopenView = () => reopenService.查看(reopened.state(), reopened.rows.length - 1);
  assert.equal(reopenView().系统.实例[id].投入人手, 1);
  assert.deepEqual(plain(reopenView().系统.实例[id].职业派工), { 食物收集: 1 });
  assert.equal(reopenView().收支.资源.find(x => x.资源ID === '食物').产出, 6);
  assert.equal(reopened.rows.length, 3);
  assert.deepEqual(reopened.state().物资.库存, originalInventory);
  await reopenService.提交(reopenView().票据, { 类型: '派工', 实例ID: id, 人数: 2, 职业派工: { 食物收集: 2 } });
  assert.equal(reopenView().收支.资源.find(x => x.资源ID === '食物').产出, 12);
  await assert.rejects(reopenService.提交(reopenView().票据, { 类型: '派工', 实例ID: id, 人数: 3, 职业派工: { 食物收集: 3 } }), /超出上限/);
});

test('packed staffing rejects pre-change quotes and retains mixed maid staffing after reopening', async () => {
  const records = parseChat(source);
  const workers = records.at(-1).variables[0].stat_data.聚落.分工;
  workers.女仆 = 1;
  workers.食物收集 = 1;
  const env = await boot(jsonl(records));
  const service = env.services.get('星陨之后_建筑');
  const view = () => service.查看(env.state(), env.rows.length - 1);
  await service.提交(view().票据, { 类型: '迁移' });
  const id = Object.values(view().系统.实例).find(x => x.名称 === base).ID;
  const action = { 类型: '派工', 实例ID: id, 人数: 2, 职业派工: { 食物收集: 1, 女仆: 1 } };
  await assert.rejects(service.提交({ ...view().票据, 建筑报价版本: 3 }, action), /建筑报价版本已变化/);
  await service.提交(view().票据, action);
  const reopened = await boot(env.save());
  const saved = reopened.services.get('星陨之后_建筑').查看(reopened.state(), reopened.rows.length - 1);
  assert.deepEqual(plain(saved.系统.实例[id].职业派工), action.职业派工);
  assert.equal(saved.收支.资源.find(x => x.资源ID === '食物').产出, 12);
});

test('actual encounter starts at round zero and fixed flame guard settles without rolls and survives reopening', async () => {
  const env = await boot();
  const service = env.services.get('星陨之后_战斗');
  const read = chat => chat.services.get('星陨之后_战斗').查看(chat.state(), chat.rows.length - 1);
  const messages = env.rows.map(row => row.mes);
  const before = read(env);
  const choice = before.对手.find(item => item.单位.名称 === opponent);
  assert.match(choice.键, /^遭遇:/);
  await service.开始(before.票据, choice.键);
  const opened = read(env);
  assert.equal(opened.战斗.回合, 0);
  assert.deepEqual([opened.主角.能力池.体力, opened.主角.能力池.灵气值, opened.战斗.对手.能力池.体力], [80, 20, 0]);
  const action = opened.动作.find(item => item.名称 === skill);
  assert.deepEqual([action.禁用原因, action.体力, action.灵气], ['', 6, 5]);
  await service.行动(opened.票据, action.键);
  const after = env.state();
  assert.equal(after.战斗.回合, 1);
  assert.equal(after.战斗.结果, '交战中');
  assert.deepEqual([lead(after).能力池.体力, lead(after).能力池.灵气值], [74, 15]);
  assert.ok(lead(after).能力池.生命 <= 100 && after.战斗.对手.能力池.生命 < 100);
  assert.equal(after.战斗.战报[0].行动, skill);
  assert.ok(after.战斗.战报.every(step => step.骰点.length === 0));
  assert.deepEqual(env.rows.map(row => row.mes), messages);
  const reopened = await boot(env.save());
  assert.deepEqual(reopened.rows.map(row => row.mes), messages);
  assert.deepEqual(plain(reopened.state()), plain(after));
  assert.equal(read(reopened).战斗.回合, 1);
});
