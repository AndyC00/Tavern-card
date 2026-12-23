import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import _ from 'lodash';
import { z } from 'zod';
import { buildCard } from './打包.mjs';
import { 确认建筑开局 } from '../共用/建筑开局.ts';
import { 获取建筑蓝图 } from '../共用/建筑目录.ts';
import { 初始化建筑系统, 建筑可用劳动力 } from '../共用/建筑引擎.ts';
import { 读取设施派工, 写入设施派工 } from '../共用/设施派工.ts';

const 脚本 = buildCard().data.extensions.tavern_helper.scripts;
let Schema;
runInNewContext(脚本.find(x => x.name.endsWith('_变量结构')).content.replace(/^import .*\r?\n/m, '').replace(/^export /gm, ''), {
  z, $: fn => fn(), registerMvuSchema: 值 => { Schema = 值; },
});
const 拷贝 = 值 => JSON.parse(JSON.stringify(值));
const 初值 = (聚落 = {}, 其他 = {}) => Schema.parse({
  全局: { 当前路线: '陆知行', 结构版本: 2 }, 开局: { 已完成: true }, 世界: { 天数: 2, 时间: '12:00', 当前地点: '营地' },
  聚落: { 名称: '营地', 总人口: 12, 男性人数: 6, 女性人数: 6, 民心: 60, ...聚落 },
  人物: { 陆知行: { 状态: '在聚落', 位置: '营地' } }, ...其他,
});
function 现成(s, ID, 职业派工, 蓝图ID = 'rain') {
  s.聚落.建筑系统.实例[ID] = { ID, 蓝图ID, 名称: ID, 等级: 1, 状态: '完好', 耐久: 100,
    投入人手: Object.values(职业派工).reduce((a, b) => a + b, 0), 职业派工 };
}
function 工程(s, 职业派工) {
  const 人数 = Object.values(职业派工).reduce((a, b) => a + b, 0);
  s.聚落.建筑系统.工程.工程甲 = { ID: '工程甲', 实例ID: '房甲', 蓝图ID: 'housing', 名称: '房甲',
    类型: '建造', 目标等级: 1, 总人日: 12, 已完成人日: 0, 投入人数: 人数, 职业派工,
    最大施工人数: 6, 状态: '施工中', 优先级: 1, 已付材料: [] };
}

function 环境(初) {
  const 楼 = [{ role: 'assistant', message: '开场', swipes: ['开场'], data: { stat_data: 初 }, message_id: 0, swipe_id: 0 }];
  const 监听 = new Map(), 服务 = new Map();
  let 序号 = 0;
  const 注册 = (键, 回调) => { const 表 = 监听.get(键) ?? []; 表.push(回调); 监听.set(键, 表); return { stop() {} }; };
  const 读消息 = (索引, 筛选) => {
    const 消息 = typeof 索引 === 'string' ? 楼.slice(0, Number(索引.split('-').at(-1)) + 1) : [楼.at(索引)].filter(Boolean);
    return 筛选?.role ? 消息.filter(x => x.role === 筛选.role) : 消息;
  };
  const 读变量 = ({ type, message_id }) => type === 'message' ? structuredClone(楼.at(message_id)?.data ?? {}) : {};
  const 写变量 = (数据, { message_id }) => { 楼.at(message_id).data = structuredClone(数据); };
  const 新楼 = (role, message) => 楼.push({ role, message, swipes: [message], data: {}, message_id: 楼.length, swipe_id: 0 }) - 1;
  const ctx = {
    _, z, window: { parent: { document: { body: { dataset: {} } } } },
    $: fn => typeof fn === 'function' ? fn() : { one() {}, val: () => '' },
    crypto: { randomUUID: () => `occupation-${++序号}` },
    console: { debug() {}, info() {}, warn() {}, error: (...项) => assert.fail(项.join(' ')) },
    eventOn: 注册, eventMakeFirst: 注册, eventMakeLast: 注册, eventEmit: async () => {},
    initializeGlobal: (键, 值) => 服务.set(键, 值), setTimeout, clearTimeout, performance,
    waitGlobalInitialized: async () => {}, SillyTavern: { getCurrentChatId: () => '职业结算测试' },
    tavern_events: { MESSAGE_RECEIVED: '消息', GENERATION_AFTER_COMMANDS: '生成', CHAT_COMPLETION_PROMPT_READY: '提示词',
      GENERATION_ENDED: '生成结束', GENERATION_STOPPED: '停止', CHAT_CHANGED: '切换', GENERATE_AFTER_COMBINE_PROMPTS: '纯文本',
      GENERATION_STARTED: '生成开始', WORLDINFO_ENTRIES_LOADED: '世界书' },
    Mvu: { events: { VARIABLE_UPDATE_STARTED: '开始', COMMAND_PARSED: '补丁', VARIABLE_UPDATE_ENDED: '结束' },
      getMvuData: 读变量, replaceMvuData: 写变量, isDuringExtraAnalysis: () => false },
    getLastMessageId: () => 楼.length - 1, getChatMessages: 读消息, getVariables: 读变量, replaceVariables: 写变量,
    generateRaw: async () => '', createChatMessages: async 消息 => { for (const 项 of 消息) 新楼(项.role, 项.message); },
    setChatMessages: async 消息 => { for (const { message_id, ...项 } of 消息) Object.assign(楼[message_id], 项); }, triggerSlash: async () => {},
  };
  runInNewContext(脚本.find(x => x.name.endsWith('_结算')).content.replace('globalThis.__星陨结算__ = {',
    'globalThis.__星陨结算__ = { 读快照变量, 同步职业与建筑派工, 结算攻城伤亡, 自动结算远方攻城, 结算时间经过,'), ctx);
  const api = ctx.__星陨结算__, 就绪 = new Promise(resolve => setImmediate(resolve));
  const 发事件 = async (键, ...参数) => { for (const 回调 of 监听.get(键) ?? []) await 回调(...参数); };
  const 末状态 = () => api.读快照变量({ type: 'message', message_id: 楼.length - 1 }).stat_data;
  const 更新 = async 变更 => {
    await 就绪;
    const 前 = { stat_data: 末状态() }, 当前 = structuredClone(前);
    新楼('user', '按实际情况推进。');
    const id = 新楼('assistant', '居民情况有了变化。');
    const 命令 = Object.entries(变更).map(([路径, 值]) => ({ type: 'set', args: [路径, JSON.stringify(值)] }));
    await 发事件('开始', 当前);
    await 发事件('补丁', 当前, 命令, '居民情况有了变化。');
    for (const { args: [路径, 值] } of 命令) _.set(当前.stat_data, api.拆路径(路径), JSON.parse(值));
    当前.stat_data = Schema.parse(当前.stat_data);
    await 发事件('结束', 当前, 前);
    写变量(当前, { message_id: id });
    return 末状态();
  };
  return { api, 楼, 服务, 就绪, 末状态, 更新 };
}

test('基础开局所有实例带职业派工，只有通用设施从空闲派人，职业设施停产', () => {
  const s = 初值({ 总人口: 120, 男性人数: 60, 女性人数: 60,
    建筑开局草案: { 说明: '普通起步', 已确认: false } });
  const 结果 = 确认建筑开局(s);
  assert.equal(结果.成功, true);
  assert.equal(结果.新状态.聚落.建筑系统.版本, 2);
  for (const 项 of Object.values(结果.新状态.聚落.建筑系统.实例)) {
    assert.ok(项.职业派工);
    if (获取建筑蓝图(项.蓝图ID).允许职业 !== '全部') {
      assert.equal(项.投入人手, 0);
      assert.deepEqual(项.职业派工, {});
    } else assert.ok(Object.keys(项.职业派工).every(x => x === '空闲'));
  }
  assert.deepEqual(结果.新状态.物资, s.物资);
  assert.ok(结果.事实.some(x => x.includes('先分配职业')));
});

test('旧设施与旧工程冻结，旧投入保留待迁移，不能从总人口继续生产', async () => {
  const s = 初值({ 设施: { 旧雨棚: { 状态: '完好', 所需人手: 2, 投入人手: 2, 日产出: { 水: 100 }, 日耗: {} } },
    建造队列: { 老工程: { 所需人日: 10, 已完成人日: 3, 投入人数: 4, 状态: '施工中' } } });
  const 派工 = 读取设施派工(s.聚落);
  写入设施派工(派工);
  assert.equal(派工.设施.get('旧雨棚').人手, 0);
  assert.equal(s.聚落.设施.旧雨棚.投入人手, 2);
  const 环 = 环境(s);
  const 后 = await 环.更新({ '/记录/时间推进': { 分钟: 1440 } });
  assert.equal(后.聚落.设施.旧雨棚.投入人手, 2);
  assert.equal(后.聚落.建造队列.老工程.已完成人日, 3);
  assert.equal(Object.values(后.物资.库存).filter(x => x.名称 === '水').length, 0);
  assert.match(后.记录.结算.报告, /等待职业派工迁移确认/);
});

test('旧新职业混合超额在跨日人口下降前后保留原值，确认迁移才规范并备份原分工', async () => {
  const s = 初值({ 分工: { 采集: 9, 女仆: 8, 战斗人员: 8 } });
  const 原分工 = 拷贝(s.聚落.分工), 环 = 环境(s);
  const 人口下降 = await 环.更新({ '/聚落/总人口': 6, '/聚落/男性人数': 3, '/聚落/女性人数': 3 });
  assert.equal(人口下降.聚落.总人口, 6);
  assert.deepEqual(拷贝(人口下降.聚落.分工), 原分工);
  const 待确认 = await 环.更新({ '/记录/时间推进': { 分钟: 1440 } });
  assert.equal(待确认.世界.天数, 3);
  assert.equal(待确认.聚落.总人口, 6);
  assert.deepEqual(拷贝(待确认.聚落.分工), 原分工);
  assert.equal(待确认.聚落.职业迁移备份, undefined);

  const 服务 = 环.服务.get('星陨之后_建筑'), 操作 = { 类型: '迁移' };
  const 票据 = 服务.查看(待确认, 环.楼.length - 1).票据;
  assert.equal(服务.预览(票据, 操作).可执行, true);
  assert.deepEqual(拷贝(环.末状态().聚落.分工), 原分工);
  await 服务.提交(票据, 操作);
  const 后 = 环.末状态(), 分工 = 后.聚落.分工;
  assert.deepEqual(拷贝(后.聚落.职业迁移备份.分工), 原分工);
  assert.equal(分工.采集, undefined);
  assert.ok((分工.女仆 ?? 0) + (分工.妓女 ?? 0) + (分工.陪酒女 ?? 0) <= 3);
  assert.ok(Object.entries(分工).filter(([键]) => 键 !== '空闲').reduce((和, [, 数]) => 和 + 数, 0) <= 6);
  assert.equal(后.聚落.建筑系统.版本, 2);
});

test('AI人口下降同时规范职业并收缩工程，事实进入报告和最近事件', async () => {
  const s = 初始化建筑系统(初值({ 分工: { 工匠: 6, 战斗人员: 6 } }));
  现成(s, '雨棚', { 战斗人员: 2 }); 工程(s, { 工匠: 6 });
  const 环 = 环境(s), 后 = await 环.更新({ '/聚落/总人口': 6, '/聚落/男性人数': 3, '/聚落/女性人数': 3 });
  assert.equal(后.聚落.分工.工匠, 3);
  assert.equal(后.聚落.分工.战斗人员, 3);
  assert.equal(后.聚落.建筑系统.工程.工程甲.职业派工.工匠, 3);
  assert.match(后.记录.结算.报告, /职业派工/);
  assert.ok(后.记录.最近事件.some(x => /缩减|收缩/.test(x)));
});

test('逐日节点人口减少在后续时间前收缩职业与施工', async () => {
  const s = 初始化建筑系统(初值({ 分工: { 工匠: 12 } })); 工程(s, { 工匠: 6 });
  const 环 = 环境(s), 后 = await 环.更新({ '/记录/时间推进': { 分钟: 1, 节点: [{ 分钟: 0, 变化: [
    { 路径: '/聚落/总人口', 值: 3 }, { 路径: '/聚落/男性人数', 值: 1 }, { 路径: '/聚落/女性人数', 值: 2 },
  ] }] } });
  assert.equal(后.聚落.分工.工匠, 3);
  assert.equal(后.聚落.建筑系统.工程.工程甲.投入人数, 3);
  assert.equal(后.聚落.建筑系统.工程.工程甲.已完成人日, 0);
});

test('未知男女人数不清除原女性职业，攻城伤亡优先战斗人员而非陪酒女', async () => {
  const 环 = 环境(初值()); await 环.就绪;
  const 未知 = 初值({ 总人口: 10, 男性人数: 0, 女性人数: 0, 分工: { 女仆: 2, 妓女: 1, 陪酒女: 3 } });
  环.api.同步职业与建筑派工(未知);
  assert.deepEqual([未知.聚落.分工.女仆, 未知.聚落.分工.妓女, 未知.聚落.分工.陪酒女], [2, 1, 3]);
  const s = 初值({ 总人口: 8, 男性人数: 4, 女性人数: 4, 分工: { 战斗人员: 4, 陪酒女: 4 } });
  环.api.结算攻城伤亡(s, 2, 2, 0);
  assert.equal(s.聚落.总人口, 6);
  assert.equal(s.聚落.分工.战斗人员, 2);
  assert.equal(s.聚落.分工.陪酒女, 4);
});

test('远方攻城驻军仅取未占用战斗人员，陪酒女不能替代守军', async () => {
  const 环 = 环境(初值()); await 环.就绪;
  const 基础 = () => 初始化建筑系统(初值({ 总人口: 120, 男性人数: 60, 女性人数: 60,
    分工: { 战斗人员: 4, 陪酒女: 60 }, 防御工事: '无', 工事耐久: 100, 觉醒者人数: 0 }));
  const 空闲 = 基础(), 占用 = 基础(); 现成(占用, '雨棚甲', { 战斗人员: 2 }); 现成(占用, '雨棚乙', { 战斗人员: 2 });
  assert.equal(建筑可用劳动力(占用).职业.战斗人员.可派, 0);
  for (const s of [空闲, 占用]) 环.api.自动结算远方攻城(s, '测试潮', { 日期: 3, 类型: '兽潮', 规模: '大型', 已处理: false }, [3]);
  assert.ok(占用.聚落.攻城.记录.测试潮.工事损失 > 空闲.聚落.攻城.记录.测试潮.工事损失);
  const 无战斗 = 基础(); 无战斗.聚落.分工.战斗人员 = 0;
  环.api.自动结算远方攻城(无战斗, '测试潮', { 日期: 3, 类型: '兽潮', 规模: '大型', 已处理: false }, [3]);
  assert.equal(无战斗.聚落.攻城.记录.测试潮.工事损失, 占用.聚落.攻城.记录.测试潮.工事损失);
});

test('已有version1建筑仍可确认迁移，预览和提交都传递修改后的职业派工', async () => {
  const s = 初始化建筑系统(初值({ 分工: { 战斗人员: 4 } })); 现成(s, '雨棚', { 战斗人员: 2 });
  s.聚落.建筑系统.版本 = 1; delete s.聚落.建筑系统.实例.雨棚.职业派工;
  const 环 = 环境(s); await 环.就绪;
  const 服务 = 环.服务.get('星陨之后_建筑'), 操作 = { 类型: '迁移', 迁移派工: { 实例: { 雨棚: { 战斗人员: 1 } } } };
  const 前 = 环.末状态(), 预 = 服务.预览(服务.查看(前, 0).票据, 操作);
  assert.equal(预.可执行, true);
  assert.equal(预.迁移.建议职业派工.实例.雨棚.战斗人员, 1);
  await 服务.提交(服务.查看(前, 0).票据, 操作);
  const 后 = 环.末状态();
  assert.equal(后.聚落.建筑系统.版本, 2);
  assert.deepEqual(拷贝(后.聚落.建筑系统.实例.雨棚.职业派工), { 战斗人员: 1 });
});

test('跨日口粮短缺在建筑民心之后不被自然恢复覆盖，日账不重复结算', async () => {
  const s = 初始化建筑系统(初值({ 总人口: 120, 男性人数: 60, 女性人数: 60, 分工: { 陪酒女: 6 } }));
  现成(s, '酒馆', { 陪酒女: 6 }, 'tavern');
  const 环 = 环境(s), 后 = await 环.更新({ '/记录/时间推进': { 分钟: 1440 } });
  assert.equal(后.聚落.民心, 55, JSON.stringify({ 人口: 后.聚落.总人口, 日账: 后.聚落.建筑系统.日账, 报: 后.记录.结算.报告 }));
  assert.equal(后.聚落.建筑系统.日账[3].民心已登记, true);
  assert.equal(后.聚落.建筑系统.日账[3].民心预测.经营奖励, 0);
  const 再算 = 拷贝(后);
  环.api.结算时间经过(再算, { 天数: 2, 时间: '12:00' });
  assert.equal(再算.聚落.民心, 55);
});
