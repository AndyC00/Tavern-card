import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import test from 'node:test';
import { 外貌栏位, 解析外貌, 取人物外貌 } from '../共用/外貌资料.ts';
import { 规范外在, 衣着部位 } from '../共用/衣着.ts';
import { 使用衣着记录 } from '../共用/衣着范围.ts';

const 源 = stripTypeScriptTypes(readFileSync(new URL('../脚本/结算/衣着记录.ts', import.meta.url), 'utf8').replace(/^import .*$/gm, ''));
const 整理 = new Function('规范外在', '衣着部位', '使用衣着记录', '解析外貌', 'plain', `${源}\nreturn 整理人物衣着;`)(
  规范外在, 衣着部位, 使用衣着记录, 解析外貌, x => x && typeof x === 'object' && !Array.isArray(x),
);

test('新女性无预设外貌，旧备注兼容，显式存储覆盖旧记录且不推算缺项', () => {
  assert.deepEqual(取人物外貌('林晓雨'), {});
  assert.deepEqual(外貌栏位.filter(x => x in 取人物外貌('沈曼青')), ['发型', '身高', '肤色', '五官']);
  assert.deepEqual(取人物外貌('林晓雨', { 外貌备注: '发色：黑色；身高：166 cm', 固有外貌: { 发色: '银色' } }),
    { 发色: '银色', 身高: '166 cm' });
  assert.deepEqual(解析外貌('{"发型":"短发","体重":"未记录"}'), { 发型: '短发' });
});

test('衣着编辑写入拒绝男性和两名主角，女性编辑保留其他外在字段', () => {
  const 编辑源 = stripTypeScriptTypes(readFileSync(new URL('../共用/衣着编辑.ts', import.meta.url), 'utf8').replace(/^import .*$/gm, '').replace(/^export /gm, ''));
  const 写 = new Function('规范外在', '衣着部位', '使用衣着记录', `${编辑源}\nreturn 写入衣着;`)(规范外在, 衣着部位, 使用衣着记录);
  for (const [名, 性别] of [['陆知行', '未知'], ['季伯常', '男'], ['访客', '男'], ['林晓雨', '女']]) {
    const 变量 = { stat_data: { 人物: { [名]: { 性别, 外在: { 固有外貌: { 发型: '短发' } } } } } };
    assert.equal(写(变量, { 名, 部位: '上身' }, '蓝外套'), 性别 === '女');
    const 外在 = 变量.stat_data.人物[名].外在;
    if (性别 === '女') assert.equal(外在.衣着.上身, '蓝外套');
    else assert.equal(外在.衣着, undefined);
    assert.deepEqual(外在.固有外貌, { 发型: '短发' });
  }
});

test('换衣与部分外在覆盖保留前次外貌及旧备注，明确外貌变化仅替换对应项', () => {
  const 前 = { 人物: { 林晓雨: { 外在: { 衣着: { 上身: '灰外套' }, 外貌备注: '身高：166 cm',
    固有外貌: { 发型: '长发', 发色: '黑色', 五官: '左眉有痣' } } } } };
  const 原 = structuredClone(前);
  const 后 = { 人物: { 林晓雨: { 外在: { 衣着: { 上身: '白衬衫' }, 固有外貌: { 发型: '短发' } } } } };
  整理(后, 前);
  assert.deepEqual(后.人物.林晓雨.外在.固有外貌, { 发型: '短发', 发色: '黑色', 五官: '左眉有痣' });
  assert.equal(后.人物.林晓雨.外在.外貌备注, '身高：166 cm');
  assert.equal(后.人物.林晓雨.外在.衣着.上身, '白衬衫');
  const 重开 = JSON.parse(JSON.stringify(后));
  整理(重开, 后);
  assert.deepEqual(取人物外貌('林晓雨', 重开.人物.林晓雨.外在), { 身高: '166 cm', 发型: '短发', 发色: '黑色', 五官: '左眉有痣' });
  assert.deepEqual(前, 原);
});
