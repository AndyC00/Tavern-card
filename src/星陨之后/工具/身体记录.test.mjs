import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import _ from 'lodash';

const 源 = readFileSync(new URL('../脚本/结算/身体记录.ts', import.meta.url), 'utf8');
const 正文源 = readFileSync(new URL('../脚本/结算/身体正文.ts', import.meta.url), 'utf8');
const 工具 = readFileSync(new URL('../脚本/结算/数据与路径工具.js', import.meta.url), 'utf8').split('// @include')[0];
function 环境() {
  const ctx = { _, 已知人物: ['苏婉'], 已知男: [], 读开局缺项: s => s.开局.待补全明细, 本轮玩家输入: () => ({ message: '继续' }),
    灾变已经发生: () => true, 世界动态点名: (_s, 文, 名) => 文.includes(名),
    开局补全是否适用: (_s, 项) => 项.时机 === '在场',
    校验补全值: (_项, 值) => Number.isSafeInteger(值) && 值 >= 0 && 值 <= 999999999,
    getLastMessageId: () => 2, 读当前消息页: () => ({ swipe_id: 0 }),
    SillyTavern: { getCurrentChatId: () => 'test' }, 人物输入正文: s => s,
    人物实际在场: (_s, 人) => 人.位置 === '甲地', 开局字段待补: () => false,
    人物场景地点: () => '甲地', 保存开局缺项: (s, 项) => { s.开局.待补全明细 = 项; },
    生理: () => ({ 生理期: '受孕窗' }), 结算欲系事件: () => {},
  };
  runInNewContext(工具 + stripTypeScriptTypes(正文源 + '\n' + 源) + '\nglobalThis.api = { 是身体记录申请, 过滤身体记录命令, 保护身体记录, 结算身体记录反馈 };', ctx);
  return ctx.api;
}
const 初值 = () => ({ 开局: { 已完成: true, 待补全明细: [] }, 世界: { 天数: 8, 时间: '22:35' }, 记录: {},
  人物: { 苏婉: { 性别: '女', 状态: '同行', 位置: '甲地', 身体记录: { 口腔: 20, 阴道: 30, 肛门: 40, 无保护内射: 50, 受孕窗风险: 7, 最近: '' } } } });
const 申请 = (增加 = 1, 依据 = '苏婉口腔已发生一次独立接触') => ({ 人物: '苏婉', 项目: '口腔', 增加, 依据 });

test('身体事件省略增加次数，兼容旧整数1～3，拒绝非法输入', () => {
  const { 是身体记录申请 } = 环境();
  for (const 增加 of [1, 2, 3]) assert.equal(是身体记录申请(申请(增加)), true);
  const 事件 = { 人物: '苏婉', 项目: '阴道', 对象: '陈明', 地点: '卧室', 依据: '她和他相拥。' };
  assert.equal(是身体记录申请(事件), true);
  assert.equal(是身体记录申请({ ...事件, 对象: {} }), false);
  assert.equal(是身体记录申请({ ...事件, 地点: 1 }), false);
  for (const 增加 of [-1, 0, 4, 1.5, '2', NaN, Infinity]) assert.equal(是身体记录申请(申请(增加)), false);
});

test('身体记录命令封堵末级、父级、move来源及insert/delete附加键，保留天气', () => {
  const api = 环境(), 前 = 初值();
  const 命令 = [
    { type: 'set', args: ['/人物/苏婉/身体记录/口腔', '21'] },
    { type: 'add', args: ['苏婉.身体记录.口腔', '1'] }, // 实际改道前的别名由既有改道器处理，以下使用正规路径
    { type: 'set', args: ['人物.苏婉.身体记录.阴道', '999'] },
    { type: 'set', args: ['/人物/苏婉', '{}'] },
    { type: 'set', args: ['/人物', '{}'] },
    { type: 'delete', args: ['/人物', '"苏婉"'] },
    { type: 'delete', args: ['/人物/苏婉/身体记录', '"口腔"'] },
    { type: 'insert', args: ['/人物/苏婉/身体记录', '"口腔"', '999'] },
    { type: 'move', args: ['/人物/苏婉/身体记录/肛门', '/世界/天气'] },
    { type: 'move', args: ['/世界/天气', '/人物/苏婉/身体记录/口腔'] },
    { type: 'set', args: ['/记录/身体记录回执/额度', '{}'] },
    { type: 'set', args: ['/人物/苏婉/身体记录/最近', '"伪造"'] },
    { type: 'set', args: ['/世界/天气', '"雨天"'] },
  ];
  // 独立单测从改道后的正规路径开始。
  命令[1].args[0] = '人物.苏婉.身体记录.口腔';
  api.过滤身体记录命令(命令, 前);
  assert.equal(命令.length, 1);
  assert.equal(命令[0].args[0], '/世界/天气');
});

test('身体记录恢复可信前值、删除人物及风险，不受性别和回执伪造影响', () => {
  const api = 环境(), 前 = 初值(), s = structuredClone(前);
  s.人物.苏婉 = { 性别: '男', 身体记录: { 口腔: 999, 无保护内射: 999, 受孕窗风险: 999 } };
  s.记录.身体记录回执 = { 轮次: '伪造', 额度: {}, 近期: ['伪造'] };
  api.保护身体记录(s, 前, [], []);
  assert.deepEqual(s.人物.苏婉.身体记录, 前.人物.苏婉.身体记录);
  assert.equal(s.记录.身体记录回执.近期.length, 0);
  delete s.人物.苏婉;
  api.保护身体记录(s, 前, [], []);
  assert.deepEqual(JSON.parse(JSON.stringify(s.人物.苏婉)), 前.人物.苏婉);
});

test('身体记录缺少正文或额度不增长，旧格式每次只加一，坏项不拖累好项', () => {
  const api = 环境(), 前 = 初值(), s = structuredClone(前), 报 = [];
  const 初始化 = api.保护身体记录(s, 前, [], 报);
  const 文 = '苏婉口腔已发生第二次独立接触。苏婉口腔已完成第三次独立接触。';
  api.结算身体记录反馈(s, 前, [申请(-1), 申请(2, '苏婉口腔没有发生独立接触'), 申请(2, '苏婉口腔已发生第二次独立接触')], 文, 初始化, 报);
  assert.equal(s.人物.苏婉.身体记录.口腔, 21);
  api.结算身体记录反馈(s, 前, [申请(2, '苏婉口腔已发生第二次独立接触')], 文, 初始化, 报);
  assert.equal(s.人物.苏婉.身体记录.口腔, 21);
  api.结算身体记录反馈(s, 前, [申请(2, '苏婉口腔已完成第三次独立接触')], 文, 初始化, 报);
  assert.equal(s.人物.苏婉.身体记录.口腔, 21);
  api.结算身体记录反馈(s, 前, [申请(1, '苏婉口腔已完成第三次独立接触')], 文, 初始化, 报);
  assert.equal(s.人物.苏婉.身体记录.口腔, 21);
});

test('身体记录上界可恰好加一到顶，到顶后拒绝，旧档缺字段从零开始', () => {
  const api = 环境(), 前 = 初值();
  前.人物.苏婉.身体记录.口腔 = 999999998;
  const s = structuredClone(前), 文 = '苏婉口腔已完成两次独立接触';
  api.保护身体记录(s, 前, [], []);
  api.结算身体记录反馈(s, 前, [申请(2, 文)], 文, new Set(), []);
  assert.equal(s.人物.苏婉.身体记录.口腔, 999999999);
  const 满 = structuredClone(s);
  delete 满.记录.身体记录回执;
  api.保护身体记录(s, 满, [], []);
  api.结算身体记录反馈(s, 满, [申请(1, '她完成了。')], '她完成了。', new Set(), []);
  assert.equal(s.人物.苏婉.身体记录.口腔, 999999999);
  delete 前.人物.苏婉.身体记录;
  api.保护身体记录(s, 前, [], []);
  assert.equal(s.人物.苏婉.身体记录.口腔, 0);
});

test('旧存档本楼已用两次或三次的回执保留，升级后不能再次加一', () => {
  for (const 已用 of [2, 3]) {
    const api = 环境(), 前 = 初值(), 键 = JSON.stringify(['苏婉', '口腔']);
    前.人物.苏婉.身体记录.最近 = '历史记录';
    前.记录.身体记录回执 = { 轮次: JSON.stringify(['test', 2, 0]), 额度: { [键]: 已用 }, 近期: [] };
    const s = structuredClone(前);
    api.保护身体记录(s, 前, [], []);
    api.结算身体记录反馈(s, 前, [申请()], 申请().依据, new Set(), []);
    assert.equal(s.人物.苏婉.身体记录.口腔, 20);
    assert.equal(s.人物.苏婉.身体记录.最近, '历史记录');
    assert.equal(s.记录.身体记录回执.额度[键], 已用);
  }
});
