import assert from 'node:assert/strict';
import test from 'node:test';
import { 读取觉醒天赋目录, 读取觉醒天赋 } from '../共用/觉醒技能.ts';

const 人 = (主, 副 = {}, 阶位 = 5) => ({
  实力: { 阶位, 主异能: { 系别ID: 主, 品级: 'D' }, 副异能: 副 },
});

test('十三系各有一项固定天赋，目录不重复且返回值与源隔离', () => {
  const 目录 = 读取觉醒天赋目录();
  assert.equal(目录.length, 13);
  assert.equal(new Set(目录.map(项 => 项.编号)).size, 13);
  assert.equal(new Set(目录.map(项 => 项.系)).size, 13);
  for (const 项 of 目录) {
    assert.ok(项.编号 && 项.名称 && 项.用途 && 项.说明);
    assert.equal(Object.isFrozen(项), false);
  }
  目录[0].名称 = '污染';
  assert.equal(读取觉醒天赋目录()[0].名称, '火焰掌控');
  assert.match(目录.find(项 => 项.编号 === 'fire.control').说明, /每层寒冷的命中惩罚由 6 减至 3/);
  assert.match(读取觉醒天赋目录().find(项 => 项.编号 === 'body.temper').说明, /体力高于一半时.*伤害提高 10%/);
});

test('天赋只授予已觉醒的本命系，双主各自取得，副系、拟态、未觉醒和删除身份不继承', () => {
  assert.deepEqual(读取觉醒天赋(人('fire', { 水: { 系别ID: 'water', 品级: 'F' } }), '甲').map(项 => 项.名称), ['火焰掌控']);
  assert.deepEqual(读取觉醒天赋(人('fire', {}, 0), '甲'), []);
  assert.deepEqual(读取觉醒天赋(人('fire'), '甲', ['甲']).map(项 => 项.名称), ['火焰掌控']);
  const 陆 = 人('space', { 全元素: { 系别ID: 'all', 品级: 'D' } });
  assert.deepEqual(读取觉醒天赋(陆, '陆知行').map(项 => 项.名称), ['元素亲和', '随身空间']);
  assert.deepEqual(读取觉醒天赋(人('space'), '陆知行').map(项 => 项.编号), ['space.storage']);
  assert.deepEqual(读取觉醒天赋(人('desire'), '季伯常', ['季伯常']).map(项 => 项.编号), ['desire.mimic']);
  assert.deepEqual(读取觉醒天赋(人('desire'), '季伯常', ['季伯常'], 1), []);
  assert.deepEqual(读取觉醒天赋(人('desire'), '普通NPC', ['普通NPC']), []);
});
