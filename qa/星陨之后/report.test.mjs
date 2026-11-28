import assert from 'node:assert/strict';
import test from 'node:test';
import { cases, review, template } from './report.mjs';

const hashes = ['1', '2', '3'].map(digit => digit.repeat(64));
const blank = template(hashes);
// Synthetic evidence exercises only the report validator. It is never written as a sign-off.
function synthetic() {
  let text = blank;
  for (const [name, value] of Object.entries({ 测试员: '测试工具自检', 测试日期: '2026-01-02', 'TauriTavern 版本': 'fixture', 酒馆助手版本: 'fixture', 'MVU 版本或构件标识': 'fixture' })) {
    text = text.replace(`${name}: \n`, `${name}: ${value}\n`);
  }
  for (const [id, desc] of Object.entries(cases)) {
    text = text.replace(`| ${id} | ${desc} | NOT RUN | |`, `| ${id} | ${desc} | ${id.startsWith('NEG') ? 'DETECTED' : 'PASS'} | 合成观察用于验证格式 |`);
  }
  return text;
}

test('空白报告和未运行用例不会获得玩家签发', () => {
  const errors = review(blank, hashes);
  assert.ok(errors.includes('OPEN-01: NOT RUN'));
  assert.ok(errors.includes('NEG-START: NOT RUN'));
  assert.ok(errors.includes('BLD-10: NOT RUN'));
  assert.ok(errors.includes('缺少：测试员'));
});

test('要求真实目标、完整用例、独立故障结果、观察与当前三个构件指纹', () => {
  const full = synthetic();
  assert.deepEqual(review(full.replaceAll('\n', '\r\n'), hashes), []);
  for (const bad of [
    full.replace('目标: TauriTavern', '目标: browser'),
    full.replace(/.*\| PHONE-01 .*\n/, ''),
    full.replace(/.*\| BLD-09 .*\n/, ''),
    full + full.split('\n').find(line => line.startsWith('| BAG-01')),
    full.replace('DETECTED | 合成', 'PASS | 合成'),
    full.replace('PASS | 合成观察用于验证格式', 'PASS | '),
    full.replace('PASS |', 'BLOCKED |'),
    full.replace('2026-01-02', '2026-02-31'),
    full.replace(hashes[0], hashes[1]),
    full.replace(hashes[2], hashes[1]),
    full.replace(cases['OPEN-01'], '另一项任务'),
  ]) assert.ok(review(bad, hashes).length > 0);
});
