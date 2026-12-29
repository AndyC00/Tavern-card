import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import { performance } from 'node:perf_hooks';

const 源 = readFileSync(new URL('../脚本/结算/身体正文.ts', import.meta.url), 'utf8');
const 环 = {};
runInNewContext(stripTypeScriptTypes(源) + '\nglobalThis.api={ 创建身体依据匹配, 身体编辑距离 };', 环);
const 匹配 = (正文, 依据) => 环.api.创建身体依据匹配(正文, ['苏婉', '陈明'])(依据);

test('身体摘录先精确及排版匹配，保留位置且拒绝过短有效文字', () => {
  const 文 = '她说：“苏婉 **口腔** 已发生一次独立接触。”';
  const 果 = 匹配(文, '苏婉口腔已发生一次独立接触');
  assert.equal(typeof 果, 'object');
  assert.match(文.slice(果.起点, 果.终点), /苏婉/);
  assert.equal(typeof 匹配('她', '“她”'), 'string');
  assert.equal(typeof 匹配('他说ABC１２３。', 'ABC123'), 'object');
});

test('身体编辑距离边界、短摘录及增删改符合10%与四字上限', () => {
  for (const [长度, 差异, 可用] of [[9, 1, false], [10, 1, true], [19, 2, false], [20, 2, true],
    [30, 3, true], [40, 4, true], [80, 5, false], [240, 4, true]]) {
    const 文 = Array.from({ length: 长度 }, (_, i) => String.fromCharCode(0x5200 + i)).join('');
    const 摘 = '啊'.repeat(差异) + 文.slice(差异);
    assert.equal(typeof 匹配(文, 摘), 可用 ? 'object' : 'string', `${长度}/${差异}`);
  }
  for (const 摘 of ['苏婉口腔已经发生一次独立接触', '苏婉口腔发生一次独立接触', '苏婉口腔已发生一次独立接处']) {
    assert.equal(typeof 匹配('苏婉口腔已发生一次独立接触。', 摘), 'object', 摘);
  }
});

test('近似正文关键事实冲突及歧义拒绝，不额外要求事件词或姓名', () => {
  for (const [文, 摘] of [
    ['苏婉口腔并没有发生一次独立接触。', '苏婉口腔已经发生一次独立接触'],
    ['陈明口腔已发生一次独立接触。', '苏婉口腔已发生一次独立接触'],
    ['苏婉阴道已发生一次独立接触。', '苏婉口腔已发生一次独立接触'],
    ['苏婉口腔已发生两次独立接触。', '苏婉口腔已发生一次独立接触'],
    ['苏婉已经有保护并完成了这次同房。', '苏婉已经无保护并完成了这次同房'],
    ['苏婉打算和陈明完成一次同房。', '苏婉已经和陈明完成一次同房'],
    ['她和他相拥着睡下。没有。后来她和他安然醒来。', '她和他相拥着睡下。后来她和他安然醒来。'],
    ['她和他相拥着安然睡下。她和他相拥着安稳睡下。', '她和他相拥着安静睡下'],
  ]) assert.equal(typeof 匹配(文, 摘), 'string', 文);
  assert.equal(typeof 匹配('她和他相拥着安然睡下。', '她和他相拥着安稳睡下'), 'object');
});

test('正文匹配压力与重复摘录缓存，64项长正文不反复标准化', () => {
  const 文 = '窗外细雨轻落，走廊依旧安静。'.repeat(1500) + '她和他相拥着安然睡下。';
  const 查 = 环.api.创建身体依据匹配(文, ['苏婉']);
  const 开始 = performance.now();
  for (let i = 0; i < 64; i++) {
    assert.equal(typeof 查('她和他相拥着安稳睡下'), 'object');
    assert.equal(typeof 查('完全不同的很长正文摘录'.repeat(8) + i), 'string');
    assert.equal(typeof 查('窗外细雨轻落走廊依旧安' + String.fromCharCode(0x5400 + i)), 'string');
  }
  const 耗时 = performance.now() - 开始;
  console.log(`身体匹配64项，正文${文.length}字，${耗时.toFixed(1)}ms`);
  assert.ok(耗时 < 5000, '本地压力上限5秒');
});
