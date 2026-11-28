import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { 是聚落库存 } from '../共用/库存.ts';

const source = name => readFileSync(new URL(`../脚本/结算/${name}.js`, import.meta.url), 'utf8');
const tools = source('数据与路径工具');
const api = new Function('是聚落库存', `${tools}\n${source('命令改道')}\n${source('字段保护')}\nreturn {过滤建筑命令, 恢复受保护, 建筑只读字段};`)(是聚落库存);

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

test('公共库存直接、父级、删除、move及新增归属写入都被拦截，个人拾取仍可写', () => {
  const s = { 聚落: { 名称: '青竹', 建筑系统: { 版本: 1 } }, 物资: { 库存: {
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
