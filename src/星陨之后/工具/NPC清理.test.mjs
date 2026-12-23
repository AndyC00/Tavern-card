import assert from 'node:assert/strict';
import test from 'node:test';
import { 清理NPC变量, NPC删除阻塞, 登记NPC删除, NPC身份版本, 是已删除NPC旧资料, NPC图片存储键 } from '../共用/NPC清理.ts';
import { 查NPC数据库行, 删除NPC数据库行 } from '../共用/NPC数据库.ts';

const 初值 = () => ({ stat_data: { 世界: { 天数: 8 }, 人物: { 林晓雨: { 性别: '女' }, 林晓雨晴: { 年龄: 22 },
  伙伴: { 情感: { 爱意: 66, 心上人: { 林晓雨: {}, 林晓雨晴: {} }, 心爱之人: '林晓雨', 名分伴侣: '林晓雨、林晓雨晴' },
    身体记录: { 阴道: 12, 最近: '时间　第 8 天 22:35\n对象　林晓雨\n地点　卧室' } } },
  通讯: { 联系人: { 林晓雨: {} } }, 记录: { 最近事件: ['林晓雨来到车站'], 纪要: [{ 摘要: '林晓雨来到车站' }] } }, 年龄: { 林晓雨: 24 } });
test('删除清理精确关系、联系人和年龄，保留数值、相似姓名和历史原文', () => {
  const v = 初值(), s = v.stat_data;
  登记NPC删除(s, '林晓雨', 5, 0, ['晓雨']);
  清理NPC变量(v, '林晓雨', '年龄');
  assert.equal(s.人物.林晓雨, undefined);
  assert.equal(v.年龄.林晓雨, undefined);
  assert.equal(s.通讯.联系人.林晓雨, undefined);
  assert.deepEqual(s.人物.林晓雨晴, { 年龄: 22 });
  assert.equal(s.人物.伙伴.情感.名分伴侣, '林晓雨晴');
  assert.equal(s.人物.伙伴.情感.爱意, 66);
  assert.equal(s.人物.伙伴.身体记录.阴道, 12);
  assert.match(s.人物.伙伴.身体记录.最近, /对象　已删除人物/);
  assert.equal(s.记录.纪要[0].摘要, '林晓雨来到车站');
  assert.equal(是已删除NPC旧资料(s, '林晓雨来到车站', 4), true);
  assert.equal(是已删除NPC旧资料(s, '林晓雨来到车站', 6), false);
  assert.equal(是已删除NPC旧资料(s, '林晓雨来到车站', 5, '同楼续写新纪要'), false);
  assert.equal(是已删除NPC旧资料(s, '林晓雨来到车站'), true);
  assert.equal(是已删除NPC旧资料(s, '林晓雨晴来到车站', 4), false);
  assert.equal(是已删除NPC旧资料(s, '林晓雨晴和林晓雨来到车站', 4), true);
});
test('战斗、委托、契约和独立物资阻止删除且预览不写状态', () => {
  const s = 初值().stat_data;
  s.委托 = { 任务: { 发布者: '林晓雨', 状态: '待交付' } };
  s.物资 = { 库存: { 枪: { 归属: '林晓雨', 数量: 1 } } };
  s.人物.伙伴.情感.契约 = { 合约: { 立约者: '林晓雨', 状态: '进行中' } };
  const 原 = JSON.stringify(s);
  assert.equal(NPC删除阻塞(s, '林晓雨').length, 3);
  assert.equal(JSON.stringify(s), 原);
  s.战斗 = { 对手: { 人物键: '林晓雨' }, 结果: '交战中' };
  s.记录.遭遇 = { 人类: { 对手: { 人物键: '林晓雨' }, 状态: '倒地' } };
  assert.equal(NPC删除阻塞(s, '林晓雨').length, 5);
});
test('同名新人身份版本可保存，独立图片键隔离其他聊天和旧图', () => {
  const s = 初值().stat_data;
  assert.deepEqual(NPC图片存储键(s, 'a', '林晓雨', '头像'), ['头像', '林晓雨']);
  登记NPC删除(s, '林晓雨', 5, 0, []);
  清理NPC变量({ stat_data: s }, '林晓雨', '年龄');
  s.人物.林晓雨 = { 性别: '女' };
  const 新 = JSON.parse(JSON.stringify(s));
  assert.equal(NPC身份版本(新, '林晓雨'), 1);
  assert.equal(新.人物.林晓雨.年龄, undefined);
  assert.notDeepEqual(NPC图片存储键(新, 'a', '林晓雨', '头像'), NPC图片存储键(新, 'b', '林晓雨', '头像'));
  登记NPC删除(新, '林晓雨', 7, 0, []);
  assert.equal(NPC身份版本(新, '林晓雨'), 2);
});
const 数据 = () => ({ a: { uid: 'sheet_xy_women', name: '女性角色表', content: [['row_id', '别称', '姓名'], [9, '晓雨', '林晓雨'], [12, '', '林晓雨晴']] },
  b: { name: '重要角色表', content: [['row_id', '姓名'], [7, '林晓雨']] }, other: { name: '纪要表', content: [['姓名'], ['林晓雨']] } });
test('数据库精确删除两表档案及重复行，按运行时索引操作并刷新', async () => {
  const d = 数据(); d.a.content.push([16, '小雨', '林晓雨']);
  let 刷新 = 0;
  const api = { exportTableAsJson: () => d, getTableHistoryContext: () => ({ chatId: 'a', isolationKey: '' }),
    deleteRow: async (表名, 行) => { Object.values(d).find(t => t.name === 表名).content.splice(行, 1); return true; },
    refreshDataAndWorldbook: async () => { 刷新++; } };
  const 行 = 查NPC数据库行(d, '林晓雨');
  assert.equal(行.length, 3);
  assert.deepEqual(行[0].别称, ['晓雨']);
  await 删除NPC数据库行(api, 行, () => true);
  assert.equal(刷新, 1);
  assert.deepEqual(d.a.content[1], [12, '', '林晓雨晴']);
  assert.equal(d.b.content.length, 1);
  assert.equal(d.other.content.length, 2);
});
test('数据库档案变化和切换聊天均拒绝写入，不误删同名新档案', async () => {
  const d = 数据(), 行 = 查NPC数据库行(d, '林晓雨');
  let 写入 = 0;
  const api = { exportTableAsJson: () => d, getTableHistoryContext: () => ({ chatId: 'a' }),
    deleteRow: async () => { 写入++; return true; }, refreshDataAndWorldbook: async () => true };
  d.a.content[1][1] = '新人别称';
  await assert.rejects(删除NPC数据库行(api, 行, () => true), /已变化/);
  await assert.rejects(删除NPC数据库行(api, 行, () => false), /来源已变化/);
  assert.equal(写入, 0);
});

test('共享别称不用于隔离其他人物，表头调整及同名索引值仍精确匹配', () => {
  const d = 数据();
  d.a.content[2][1] = '晓雨';
  assert.deepEqual(查NPC数据库行(d, '林晓雨')[0].别称, []);
  assert.equal(查NPC数据库行(d, '林晓').length, 0);
  assert.equal(查NPC数据库行(JSON.stringify(d), '林晓雨').length, 2);
});

test('数据库部分失败和刷新失败可见，不假报成功，旧索引读取验证失败', async () => {
  for (const 模式 of ['delete', 'refresh', 'readback']) {
    const d = 数据(); let 次数 = 0;
    const api = { exportTableAsJson: () => d, getTableHistoryContext: () => ({ chatId: 'a' }),
      deleteRow: async (表名, i) => {
        if (模式 === 'delete' && ++次数 === 2) return false;
        if (模式 !== 'readback') Object.values(d).find(t => t.name === 表名).content.splice(i, 1);
        return true;
      }, refreshDataAndWorldbook: async () => 模式 !== 'refresh' };
    await assert.rejects(删除NPC数据库行(api, 查NPC数据库行(d, '林晓雨'), () => true), /失败|仍有旧人物/);
  }
});

test('数据库异步期间切换来源时停止后续删行和刷新', async () => {
  const d = 数据(); let 聊天 = 'a', 次数 = 0;
  const api = { exportTableAsJson: () => d, getTableHistoryContext: () => ({ chatId: 聊天 }),
    deleteRow: async (表名, i) => { 次数++; Object.values(d).find(t => t.name === 表名).content.splice(i, 1); 聊天 = 'b'; return true; },
    refreshDataAndWorldbook: async () => { throw Error('不应刷新'); } };
  await assert.rejects(删除NPC数据库行(api, 查NPC数据库行(d, '林晓雨'), () => true), /来源已变化/);
  assert.equal(次数, 1);
  assert.equal(d.b.content.length, 2);
});
