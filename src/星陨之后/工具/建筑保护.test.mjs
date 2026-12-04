import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { 是聚落库存 } from '../共用/库存.ts';

const source = name => readFileSync(new URL(`../脚本/结算/${name}.js`, import.meta.url), 'utf8');
const tools = source('数据与路径工具');
const api = new Function('是聚落库存', `${tools}\nconst 改名映射 = () => [], 根键 = ['聚落', '物资', '世界', '人物'], 已知人物 = [], 已知男 = [];\n${source('命令改道')}\n${source('字段保护')}\nreturn {改道命令, 过滤建筑命令, 恢复受保护, 建筑只读字段};`)(是聚落库存);

test('建筑命令拒绝全部保护子树、父级和 move 两端；保留人事叙事', () => {
  const commands = api.建筑只读字段.flatMap(field => [
    {type: 'set', args: [`聚落.${field}.某项`, 1]},
    {type: 'remove', args: [`/聚落/${field}`]},
    {type: 'move', args: [`聚落.${field}`, '聚落.普通备注']},
    {type: 'move', args: ['聚落.普通备注', `聚落.${field}`]},
  ]);
  commands.push({type: 'set', args: ['聚落', {}]}, {type: 'remove', args: ['/']},
    {type: 'set', args: ['聚落.总人口', 120]}, {type: 'set', args: ['聚落.控制者', '议事会']});
  api.过滤建筑命令(commands);
  assert.deepEqual(commands, [{type: 'set', args: ['聚落.总人口', 120]}, {type: 'set', args: ['聚落.控制者', '议事会']}]);
});

test('可信建筑整树恢复；旧值缺失时删除AI新增，开局未完成也保护', () => {
  const before = {开局: {已完成: false}, 聚落: {设施: {水站: {等级: 1}}, 工事耐久: 65}};
  const state = {聚落: Object.fromEntries(api.建筑只读字段.map(field => [field, {伪造: true}]))};
  api.恢复受保护(state, before);
  assert.deepEqual(state.聚落, before.聚落);
  assert.notEqual(state.聚落.设施, before.聚落.设施);
  assert.deepEqual(before.聚落.设施, {水站: {等级: 1}});
});

test('没有可信前档时不能让AI开局造建筑；保留非建筑字段', () => {
  const state = {聚落: {名称: '河边营地', 设施: {免费塔: {}}, 研究: {已解锁: ['一切']}}};
  api.恢复受保护(state, null);
  assert.deepEqual(state, {聚落: {名称: '河边营地'}});
});

for (const 版本 of [1, 2]) test(`v${版本}公共库存直接、父级、删除、move及新增归属写入都被拦截，个人拾取仍可写`, () => {
  const s = { 聚落: { 名称: '青竹', 建筑系统: { 版本 } }, 物资: { 库存: {
    公材: { 名称: '建材', 数量: 10, 归属: '聚落', 位置: '仓库' },
    私物: { 名称: '旧刀', 数量: 1, 归属: '陆知行', 位置: '随身' },
  } } };
  const cmds = [
    { type: 'set', args: ['/物资/库存/公材/数量', '999'] },
    { type: 'remove', args: ['/物资/库存/公材'] },
    { type: 'set', args: ['/物资', '{}'] },
    { type: 'set', args: ['/物资/库存', '{}'] },
    { type: 'move', args: ['/物资/库存/公材', '/物资/库存/私物'] },
    { type: 'move', args: ['/物资/库存/私物', '/物资/库存/公材'] },
    { type: 'set', args: ['/物资/库存/新产水', JSON.stringify({ 名称: '水', 数量: 100, 归属: '聚落' })] },
    { type: 'set', args: ['/物资/库存/私物/归属', '"青竹"'] },
    { type: 'set', args: ['/物资/库存/私物/数量', '2'] },
  ];
  api.过滤建筑命令(cmds, s);
  assert.deepEqual(cmds, [{ type: 'set', args: ['/物资/库存/私物/数量', '2'] }]);
  const 新 = structuredClone(s); 新.物资.库存 = { 新粮: { 数量: 999, 归属: '聚落' }, 私物: { ...s.物资.库存.私物, 数量: 2 } };
  api.恢复受保护(新, s);
  assert.equal(新.物资.库存.公材.数量, 10); assert.equal(新.物资.库存.新粮, undefined);
  assert.equal(新.物资.库存.私物.数量, 2);
});

for (const 配置 of [{ 建筑系统: { 版本: 1 } }, { 建筑系统: { 版本: 2 } }, { 职业迁移版本: 1 }]) {
  test(`迁移保护：${JSON.stringify(配置)}锁定职业配置及确认记录，但允许人口剧情变化`, () => {
    const before = { 聚落: { ...配置, 分工: { 工匠: 3, 医护: 1 }, 总人口: 10, 女性人数: 6, 男性人数: 4,
      职业迁移备份: { 可信: true }, 职业人口调整记录: ['原记录'] } };
    const cmds = [
      { type: 'set', args: ['据点.分工', '{"工匠":999}'] },
      { type: 'set', args: ['世界.所在聚落.分工.未经批准职业', '10'] },
      { type: 'set', args: ['聚落.职业迁移版本', '99'] },
      { type: 'remove', args: ['聚落.职业迁移备份'] },
      { type: 'set', args: ['聚落.总人口', '8'] },
      { type: 'set', args: ['聚落.女性人数', '5'] },
      { type: 'set', args: ['聚落.男性人数', '3'] },
    ];
    api.改道命令({ stat_data: before }, cmds);
    api.过滤建筑命令(cmds, before);
    assert.deepEqual(cmds.map(cmd => cmd.args[0]), ['聚落.总人口', '聚落.女性人数', '聚落.男性人数']);
    const state = structuredClone(before);
    Object.assign(state.聚落, { 分工: { 工匠: 999, 未经批准职业: 10 }, 总人口: 8, 女性人数: 5, 男性人数: 3,
      职业迁移版本: 99, 职业迁移备份: {}, 职业人口调整记录: [] });
    api.恢复受保护(state, before);
    assert.deepEqual(state.聚落.分工, before.聚落.分工);
    assert.notEqual(state.聚落.分工, before.聚落.分工);
    assert.equal(state.聚落.职业迁移版本, before.聚落.职业迁移版本);
    assert.deepEqual(state.聚落.职业迁移备份, before.聚落.职业迁移备份);
    assert.deepEqual(state.聚落.职业人口调整记录, before.聚落.职业人口调整记录);
    assert.equal(state.聚落.总人口, 8);
    assert.equal(state.聚落.女性人数, 5);
    assert.equal(state.聚落.男性人数, 3);
  });
}

test('未配置开局不能由AI创建职业分工或迁移确认，保留待补人口', () => {
  const before = { 开局: { 已完成: false }, 聚落: { 总人口: 0 } };
  const state = { 聚落: { 分工: { 工匠: 99 }, 职业迁移版本: 1, 总人口: 12, 女性人数: 7, 男性人数: 5 } };
  api.恢复受保护(state, before);
  assert.deepEqual(state.聚落, { 总人口: 12, 女性人数: 7, 男性人数: 5 });
});
