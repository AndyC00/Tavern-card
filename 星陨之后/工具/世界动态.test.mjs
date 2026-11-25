import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { buildCard } from './打包.mjs';

const { data } = buildCard();
const 条目 = new Map(data.character_book.entries.map(项 => [项.id, 项.content]));
const 结算脚本 = data.extensions.tavern_helper.scripts.find(项 => 项.name.endsWith('_结算')).content;
const 内联 = 结算脚本.replace(
  /  if \(typeof \$ === 'function'\) \$\(\(\) => \{ 挂载\(\); \}\); else 挂载\(\);/,
  '  globalThis.测试 = { 末日日期, 生成世界动态, 结算势力钟, 结算世界推荐, 随机事件推荐, 当前世界场景, 挂MVU状态提示 };',
);

function 状态(天 = 230) {
  return {
    全局: { 当前路线: '陆知行' }, 开局: { 已完成: true },
    世界: {
      天数: 天, 时间: '16:59', 时段: '清晨', 当前地点: '山河基地·浦江城', 天气: '阴',
      威胁对比: { 周边最强异兽: 2, 周边最强丧尸: 2 },
      地图: Object.fromEntries(['浦江城', '铁港', '九峰岭', '淀湖渡'].map(名 => [名, { 状态: '已知', 风险: '沿岸险滩' }])),
    },
    聚落: { 名称: '山河基地' }, 记录: {}, 势力: {},
    人物: {
      陆知行: { 状态: '在聚落', 位置: '山河基地·浦江城' },
      沈曼青: { 状态: '在聚落', 位置: '山河基地·值班室', 当前行动: '核对今日的值班簿' },
      沈清禾: { 状态: '同行', 位置: '山河基地·浦江城' },
      沈清溪: { 状态: '外出', 位置: '松树林' },
      苏婉: { 状态: '在聚落', 位置: '山河基地·医疗点', 伤势: { 伤: { 等级: '重伤' } } },
      沈曼丽: { 状态: '失散', 位置: '未知' },
    },
  };
}

function 沙盒(楼 = []) {
  const 事件 = new Map();
  const 注册 = (类型, 函数) => { 事件.set(类型, 函数); return { stop() {} }; };
  const 上下文 = {
    console: { warn: () => {} }, window: {}, $: () => ({ one() {} }),
    SillyTavern: { getCurrentChatId: () => '测试聊天' },
    tavern_events: {
      GENERATION_AFTER_COMMANDS: 'commands', GENERATION_ENDED: 'end', GENERATION_STOPPED: 'stop',
      CHAT_CHANGED: 'switch', CHAT_COMPLETION_PROMPT_READY: 'chat', GENERATE_AFTER_COMBINE_PROMPTS: 'text',
    },
    eventOn: 注册, eventMakeFirst: 注册, eventMakeLast: 注册,
    getLastMessageId: () => 楼.length - 1,
    getChatMessages: (id, 选项) => {
      const rows = typeof id === 'string' ? 楼.slice(0, Number(id.split('-').at(-1)) + 1) : 楼.slice(id, id + 1);
      return rows.filter(m => !选项?.role || m.role === 选项.role);
    },
    getVariables: ({ message_id }) => ({ stat_data: 楼[message_id]?.状态 }),
  };
  runInNewContext(内联, 上下文);
  return { ...上下文.测试, 事件 };
}

const 输入 = (文 = '', 选项 = {}) => ({ 聊天: '测试聊天', 类型: 'continue', 玩家楼层: 1, 输入: 文, 开局: false, 通报: '', ...选项 });

test('日期边界、冲击前后、七天节日及世界动态预算', () => {
  const { 末日日期, 生成世界动态 } = 沙盒();
  const 摘出日期 = 天 => { const { 年, 月, 日, 季节 } = 末日日期(天); return [年, 月, 日, 季节]; };
  assert.deepEqual(摘出日期(0), [0, 5, 31, '春']);
  assert.deepEqual(摘出日期(1), [1, 6, 1, '夏']);
  assert.deepEqual(摘出日期(365), [1, 5, 31, '春']);
  assert.deepEqual(摘出日期(366), [2, 6, 1, '夏']);
  const 首日 = 状态(1);
  首日.世界.威胁对比 = { 周边最强异兽: 0, 周边最强丧尸: 0 };
  assert.match(生成世界动态(首日, 状态(0), 输入('婚礼酒店')).提示, /灵气冲击尚未发生/);
  首日.世界.威胁对比.周边最强异兽 = 1;
  assert.match(生成世界动态(首日, 状态(0), 输入()).提示, /灾变初期·崩塌/);
  assert.doesNotMatch(生成世界动态(首日, 状态(0), 输入()).提示, /灾变纪念日/);
  assert.match(生成世界动态(状态(365), 状态(364), 输入()).提示, /灾变纪念日[^\n]*1 天后/);
  assert.match(生成世界动态(状态(410), 状态(409), 输入('未来年表')).提示, /约 40 天后的变化，角色尚未知晓：.*灵气手环/);
  assert.doesNotMatch(生成世界动态(状态(410), 状态(409), 输入('继续交谈')).提示, /灵气手环/);
  const 跨年 = 生成世界动态(状态(460), 状态(350), 输入()).提示;
  assert.match(跨年, /世界里程碑（约第 450 天）/);
  assert.equal((跨年.match(/世界里程碑/g) ?? []).length, 1);
  const 重档案 = 状态(330);
  重档案.世界.地图.浦江城.风险 = '很长的风险描述'.repeat(1000);
  assert.ok(生成世界动态(重档案, 状态(1), 输入('铁港路线与十七区')).提示.length <= 1600);
});

test('势力自动停在互动前，同一编号经玩家行动与正文实际结果核验才入账', () => {
  const 楼 = [];
  const { 结算势力钟, 生成世界动态 } = 沙盒(楼);
  const 前 = 状态(1);
  const 快进 = 状态(700);
  结算势力钟(快进, 前);
  assert.equal(快进.势力.十七区.进度, 0);
  assert.equal(快进.势力.铁港基地.进度, 2);
  assert.equal(快进.势力.苍狼公会.进度, 1);
  assert.equal(快进.势力.秃鹫.进度, 1);
  assert.equal(快进.势力.归墟圣会.进度, 0);
  assert.equal(快进.势力.第三实验站.进度, 1);
  assert.equal(快进.势力.驼铃商队.进度, 0);
  assert.equal(快进.势力.黑鬃狼王.进度, 4);
  const 提示 = 生成世界动态(快进, 前, 输入('十七区、铁港基地')).提示;
  assert.match(提示, /十七区 0\/8 格/);
  assert.equal((提示.match(/下一阶段方向/g) ?? []).length, 1);

  const 改动 = structuredClone(快进);
  改动.势力.十七区.进度 = 8;
  改动.世界.天数 = 1000;
  const 编号 = 快进.记录.势力事件.十七区.编号, 证据 = '十七区委员会正式签下联防协议';
  改动.记录.势力反馈 = { 名称: '十七区', 阶段: 0, 结果: '阶段落实', 编号, 证据 };
  楼.push({ role: 'user', message_id: 0, message: '我问十七区有什么动静？' });
  楼.push({ role: 'assistant', message_id: 1, message: 证据 });
  const 重放 = structuredClone(改动);
  结算势力钟(重放, 快进);
  assert.equal(重放.势力.十七区.进度, 0);
  楼[0].message = '我去十七区赴约并谈联防。';
  const 同轮重放 = structuredClone(改动);
  结算势力钟(改动, 快进);
  结算势力钟(同轮重放, 快进);
  assert.deepEqual(JSON.parse(JSON.stringify(改动.势力)), JSON.parse(JSON.stringify(同轮重放.势力)));
  assert.equal(改动.势力.十七区.进度, 1);
  assert.equal(改动.势力.十七区.下次推进日, 1070);
  assert.equal(改动.记录.势力反馈, undefined);
  const 提前 = structuredClone(改动);
  提前.记录.势力反馈 = { 名称: '十七区', 阶段: 1, 结果: '阶段落实' };
  结算势力钟(提前, 改动);
  assert.equal(提前.势力.十七区.进度, 1);
  const 终结 = structuredClone(快进);
  终结.势力.铁港基地.状态 = '结盟';
  const 铁港证据 = '铁港基地撤退后签订盟约';
  终结.记录.势力反馈 = { 名称: '铁港基地', 阶段: 2, 结果: '受挫', 编号: 快进.记录.势力事件.铁港基地.编号, 证据: 铁港证据 };
  楼.push({ role: 'user', message_id: 2, message: '与铁港基地交涉并结盟。' });
  楼.push({ role: 'assistant', message_id: 3, message: 铁港证据 });
  结算势力钟(终结, 快进);
  assert.equal(终结.势力.铁港基地.进度, 1);
  const 之后 = structuredClone(终结);
  之后.世界.天数 = 5000;
  结算势力钟(之后, 终结);
  assert.equal(之后.势力.铁港基地.进度, 1);
  assert.equal(之后.势力.铁港基地.状态, '结盟');
});

test('按当前时段和在场条件选择 NPC 日程，当前行动优先', () => {
  const { 生成世界动态 } = 沙盒();
  const s = 状态();
  const 提示 = 生成世界动态(s, undefined, 输入('找沈曼青')).提示;
  assert.match(提示, /沈曼青：核对今日的值班簿/);
  assert.match(提示, /沈清禾：出城未归/);
  assert.doesNotMatch(提示, /沈清溪：|苏婉：|陆知行：|沈曼丽：/);
  s.世界.时间 = '22:59';
  assert.match(生成世界动态(s, undefined, 输入()).提示, /沈清禾：和兄弟们喝点东西/);
  s.世界.时间 = '23:00';
  assert.match(生成世界动态(s, undefined, 输入()).提示, /沈清禾：睡了/);
  s.聚落.名称 = '无';
  assert.doesNotMatch(生成世界动态(s, undefined, 输入('找沈曼青')).提示, /沈曼青：/);
});

test('路线支持别名、方向、行船、分段及封锁；查询不写入状态', () => {
  const { 生成世界动态 } = 沙盒();
  const s = 状态();
  const 原始 = structuredClone(s);
  const 问 = (文, 档 = s) => 生成世界动态(档, undefined, 输入(文)).提示;
  assert.match(问('坐船去吴淞口要多久？'), /浦江城→铁港 顺流约 7 天/);
  assert.match(问('从外滩经佘山到朱家角怎么走？'), /浦江城→九峰岭 7–10 天；九峰岭→淀湖渡 向西半个多月.*23 天起，上限未确认/);
  assert.match(问('从铁港回浦江城要多久？'), /铁港 → 浦江城：地面路线或耗时未登记/);
  assert.match(问('铁港和九峰岭各要多久？'), /需要确认目的地或途经顺序/);
  assert.match(问('从外滩到朱家角，途经佘山要多久？'), /需要确认目的地或途经顺序/);
  assert.match(问('从铁港到听雨塔怎么走？'), /目的地或途经地点尚未确认/);
  assert.match(问('从听雨塔到铁港怎么走？'), /起点、目的地或途经地点尚未确认/);
  assert.deepEqual(s, 原始);
  s.世界.地图.铁港.路线 = '码头封锁';
  assert.match(问('去铁港要多久？'), /地面路线或耗时未登记/);
});

test('地方实测路段覆盖旧设，可按安全偏好绕路，封锁后不反向臆造', () => {
  const { 生成世界动态 } = 沙盒();
  const s = 状态();
  const 段 = (起, 到, 最短天数, 风险) => ({ 起, 到, 方式: '地面', 状态: '已确认', 最短天数, 最长天数: 最短天数, 风险, 依据: '本队勘测' });
  s.世界.路段 = {
    直达: 段('浦江城', '铁港', 2, '高'), 岭口: 段('浦江城', '九峰岭', 3, '低'), 岭口铁港: 段('九峰岭', '铁港', 4, '低'),
  };
  const 问 = 文 => 生成世界动态(s, undefined, 输入(文)).提示;
  assert.match(问('从浦江城去铁港要多久？'), /浦江城→铁港 2 天/);
  assert.match(问('从浦江城到铁港走安全路线'), /浦江城→九峰岭 3 天.*九峰岭→铁港 4 天/);
  s.世界.路段.直达.状态 = '封锁';
  assert.match(问('从浦江城到铁港怎么走？'), /九峰岭→铁港 4 天/);
  assert.match(问('从铁港到浦江城怎么走？'), /地面路线或耗时未登记/);
});

test('随机事件同一输入可重放，战斗、开局、攻城、重试继续时不另抽', () => {
  const { 随机事件推荐, 当前世界场景 } = 沙盒();
  const s = 状态();
  const 场景 = 当前世界场景(s);
  const i = Array.from({ length: 100 }, (_, 玩家楼层) => 输入('休息一会', { 类型: 'normal', 玩家楼层 }))
    .find(候选 => 随机事件推荐(s, 候选, true, 场景));
  assert.ok(i);
  const 首次 = 随机事件推荐(s, i, true, 场景);
  assert.equal(随机事件推荐(s, { ...i, 类型: 'regenerate' }, true, 场景).记录.编号, 首次.记录.编号);
  assert.equal(随机事件推荐(s, { ...i, 类型: 'continue' }, true, 场景), null);
  assert.equal(随机事件推荐(s, { ...i, 开局: true }, true, 场景), null);
  assert.equal(随机事件推荐(s, { ...i, 通报: '【攻城】来袭' }, true, 场景), null);
  s.战斗 = { 结果: '交战中' };
  assert.equal(随机事件推荐(s, i, true, 场景), null);
  delete s.战斗;
  s.记录.最近事件推荐 = 首次.记录;
  assert.equal(随机事件推荐(s, i, true, 场景), null);
});

test('随机征兆仅在对应的正式回复结算时记下', () => {
  const 前 = 状态();
  const 楼 = [
    { role: 'assistant', message_id: 0, message: '开始', 状态: 前 },
    { role: 'user', message_id: 1, message: '开局' },
    { role: 'assistant', message_id: 2, message: '第一幕', 状态: 前 },
  ];
  const { 事件, 挂MVU状态提示, 结算世界推荐, 随机事件推荐, 当前世界场景 } = 沙盒(楼);
  const 请求 = Array.from({ length: 100 }, (_, n) => 输入(`休息 ${n} 分钟`, { 类型: 'normal', 玩家楼层: 3 }))
    .find(候选 => 随机事件推荐(前, 候选, true, 当前世界场景(前)));
  const 推荐 = 随机事件推荐(前, 请求, true, 当前世界场景(前)).记录;
  楼.push({ role: 'user', message_id: 3, message: 请求.输入 });
  挂MVU状态提示();
  事件.get('commands')('normal');
  const 注入 = dryRun => {
    const chat = [{ role: 'system', content: 条目.get(49) }];
    事件.get('chat')({ chat, dryRun });
    assert.match(chat[0].content, /可选征兆/);
  };
  const 回复 = { role: 'assistant', message_id: 4, message: '应答' };
  注入(true);
  楼.push(回复);
  const 预览 = structuredClone(前);
  结算世界推荐(预览, 前);
  assert.equal(预览.记录.最近事件推荐, undefined);
  楼.pop();
  注入(false);
  assert.equal(前.记录.最近事件推荐, undefined);
  楼.push(回复);
  事件.get('end')();
  const 实际 = structuredClone(前);
  结算世界推荐(实际, 前);
  assert.equal(实际.记录.最近事件推荐?.编号, 推荐.编号);
  事件.get('commands')('normal');
  const 此后 = structuredClone(实际);
  结算世界推荐(此后, 实际);
  assert.equal(此后.记录.最近事件推荐?.编号, 推荐.编号);
});

test('打包后六条旧模板已替换，聊天和纯文本请求最多注入一次', () => {
  const 楼 = [
    { role: 'assistant', message_id: 0, message: '开始', 状态: 状态(180) },
    { role: 'user', message_id: 1, message: '去铁港多久？', 状态: 状态(230) },
    { role: 'assistant', message_id: 2, message: '待替换', 状态: 状态(880) },
  ];
  const { 事件, 挂MVU状态提示 } = 沙盒(楼);
  挂MVU状态提示();
  assert.equal(条目.get(49), '[XY_WORLD_DYNAMICS_CONTEXT]');
  for (const id of [64, 66, 67, 83, 102]) assert.ok(!条目.has(id));
  事件.get('commands')('swipe');
  const chat = [{ role: 'system', content: 条目.get(49) + 条目.get(49) }];
  事件.get('chat')({ chat, dryRun: true });
  assert.equal((chat[0].content.match(/<星陨之后·世界动态>/g) ?? []).length, 1);
  assert.match(chat[0].content, /聚落时代·生根/);
  assert.doesNotMatch(chat[0].content, /XY_WORLD_|<%/);
  const data = { prompt: 条目.get(49), dryRun: false };
  事件.get('text')(data);
  assert.match(data.prompt, /地面路线：浦江城→铁港 10–15 天/);
  const short = [{ role: 'system', content: '承接战果。' }, { role: 'user', content: '命中。' }];
  const old = structuredClone(short);
  事件.get('chat')({ chat: short, dryRun: false });
  assert.deepEqual(short, old);
});
