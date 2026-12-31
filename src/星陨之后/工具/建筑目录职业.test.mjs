import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import YAML from 'yaml';
import { 建筑目录版本, 建筑蓝图表, 获取建筑蓝图, 建筑等级配置 } from '../共用/建筑目录.ts';
import { inspectBaseAssets } from './检查基地素材.mjs';

const 职业准入 = {
  rain: '全部', fish: ['食物收集'], gather: ['食物收集'],
  tavern: ['陪酒女'], 'maid-cafe': ['女仆'], brothel: ['妓女'],
  salvage: ['工匠', '食物收集'], water: ['工匠', '研究员'],
  fuel: ['工匠'], power: ['工匠'], ranch: ['食物收集'],
  'spirit-farm': ['食物收集', '研究员'], herb: ['食物收集', '医护'],
  workshop: ['工匠'], housing: '全部', warehouse: '全部', wall: '全部',
  research: ['研究员'], training: '全部', tower: '全部', hospital: ['医护'],
  signal: ['工匠', '研究员'], identify: ['研究员'], forecast: ['研究员'],
  teleport: ['工匠', '研究员'],
};
const 正式职业 = ['女仆', '妓女', '陪酒女', '战斗人员', '食物收集', '工匠', '研究员', '医护'];
const 经营建筑 = ['tavern', 'maid-cafe', 'brothel'];
const 基地文件 = name => new URL(`../界面/基地全景/${name}`, import.meta.url);
const 世界书 = async name => YAML.parse(await readFile(new URL(`../世界书/${name}.yaml`, import.meta.url), 'utf8'));

test('目录v4的25项蓝图均使用准确且不可变的正式职业准入', () => {
  assert.equal(建筑目录版本, 4);
  assert.equal(建筑蓝图表.length, 25);
  assert.deepEqual(建筑蓝图表.map(x => x.ID).sort(), Object.keys(职业准入).sort());
  for (const 蓝图 of 建筑蓝图表) {
    const 原职业 = 职业准入[蓝图.ID];
    const 补位 = 原职业 !== '全部' && !经营建筑.includes(蓝图.ID);
    assert.deepEqual(蓝图.允许职业, 补位 ? [...原职业, '女仆'] : 原职业, 蓝图.ID);
    assert.ok(Object.isFrozen(蓝图));
    if (Array.isArray(蓝图.允许职业)) {
      assert.ok(Object.isFrozen(蓝图.允许职业));
      assert.ok(蓝图.允许职业.every(x => 正式职业.includes(x)));
    } else assert.equal(蓝图.允许职业, '全部');
  }
});

test('三种经营建筑无前置、可重复、三级成本产出及民心贡献完全固定', () => {
  for (const ID of 经营建筑) {
    const 蓝图 = 获取建筑蓝图(ID);
    assert.equal(蓝图.池, '基地');
    assert.equal(蓝图.最大等级, 3);
    assert.deepEqual(蓝图.前置, []);
    assert.ok(!蓝图.唯一 && !蓝图.技术 && !蓝图.锁定原因 && !蓝图.环境);
    for (let 等级 = 1; 等级 <= 3; 等级++) {
      const 配置 = 建筑等级配置(ID, 等级);
      assert.deepEqual(配置.材料, [{ 资源ID: '建材', 名称: '建材', 单位: '份', 数量: 24 * 等级 }]);
      assert.equal(配置.总人日, 12 * 等级);
      assert.equal(配置.最大施工人数, 6);
      assert.equal(配置.所需人手, 20 * 等级);
      assert.deepEqual(配置.产出, { 食物: 40 * 等级, 水: 40 * 等级 });
      assert.deepEqual(配置.日耗, {});
      assert.deepEqual(配置.效果, { 民心贡献: 等级 });
    }
    assert.equal(建筑等级配置(ID, 4), null);
  }
});

test('无人手建筑保持零岗，全职业标记不解锁鉴定和传送', () => {
  for (const ID of ['housing', 'warehouse', 'wall', 'training', 'tower']) {
    const 蓝图 = 获取建筑蓝图(ID);
    assert.equal(蓝图.允许职业, '全部');
    for (let 等级 = 1; 等级 <= 蓝图.最大等级; 等级++) assert.equal(建筑等级配置(ID, 等级).所需人手, 0);
  }
  assert.ok(获取建筑蓝图('teleport').锁定原因); assert.equal(获取建筑蓝图('identify').锁定原因, undefined);
});

test('返回的逐级收入和效果副本不能反写可信目录', () => {
  const 配置 = 建筑等级配置('tavern', 2);
  配置.产出.食物 = 999;
  配置.效果.民心贡献 = 999;
  配置.材料[0].数量 = 999;
  const 新配置 = 建筑等级配置('tavern', 2);
  assert.equal(新配置.产出.食物, 80);
  assert.equal(新配置.效果.民心贡献, 2);
  assert.equal(新配置.材料[0].数量, 48);
});

test('全新档八职业为零，开局AI不再补写职业与收益', async () => {
  const 初值 = await 世界书('变量/initvar');
  assert.deepEqual(Object.keys(初值.聚落.分工).sort(), [...正式职业].sort());
  assert.ok(Object.values(初值.聚落.分工).every(x => x === 0));
  const 开局 = (await 世界书('系统/开局补全')).content;
  assert.ok(开局.includes('AI 开局补全也不得生成职业分配、设施收益'));
  assert.ok(!开局.includes('设施写成「食物+30，水+20」'));
  const 建筑 = (await 世界书('聚落/聚落与建筑')).content;
  assert.ok(建筑.includes('合计不得超过已确认女性人数'));
  assert.ok(建筑.includes('不额外扣建筑经营耗材'));
  assert.ok(建筑.includes('全聚落所有这三类建筑的贡献先合计再向下取整'));
  assert.ok(建筑.includes('饥荒日不奖励'));
  assert.ok(建筑.includes('采集站等建筑仍保留原名'));
});

test('职业细则只在专项展开，常驻短入口保持四分之一长度预算', async () => {
  const 短规则 = (await 世界书('变量/变量更新规则')).content;
  const 细则 = (await 世界书('变量/变量更新细则')).content;
  assert.ok(短规则.length < 细则.length / 4, `${短规则.length} / ${细则.length}`);
  assert.ok(短规则.includes('职业准入和女性人数上限由脚本核验'));
  assert.ok(细则.includes('/聚落/分工'));
  assert.ok(细则.includes('女仆、妓女、陪酒女、战斗人员、食物收集、工匠、研究员、医护'));
});

test('25种蓝图91张插画完整且每级独立，无重复路径或内容', async () => {
  const report = await inspectBaseAssets();
  assert.equal(report.status, 'PASS', JSON.stringify(report));
  assert.equal(report.required, 91);
  assert.equal(report.supplied, 91);
  assert.deepEqual(report.missing, []);
  assert.deepEqual(report.errors, []);
});

test('九张新增建筑图均为384透明WebP且记录真实生成来源与裁切', async () => {
  const manifest = JSON.parse(await readFile(基地文件('assets.json'), 'utf8'));
  const prompts = JSON.parse(await readFile(基地文件('illustration-prompts.json'), 'utf8'));
  assert.equal(prompts.business_generations.length, 3);
  const generations = new Map(prompts.business_generations.map(x => [x.id, x]));
  for (const ID of 经营建筑) for (let 等级 = 1; 等级 <= 3; 等级++) {
    const key = `${ID}:${等级}`, file = `assets/${ID}-${等级}.webp`;
    assert.equal(manifest[key], file);
    const records = prompts.records.filter(x => x.key === key);
    assert.equal(records.length, 1);
    const record = records[0], generation = generations.get(record.generation);
    assert.equal(record.file, file);
    assert.equal(record.tool, 'codex_image_generate');
    assert.equal(generation.tool, 'codex_image_generate');
    assert.match(generation.source_attachment, /^sha256:[a-f0-9]{64}$/);
    assert.deepEqual(generation.source_dimensions, [2172, 724]);
    assert.equal(record.source_crop.length, 4);
    const bytes = await readFile(基地文件(file));
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    assert.equal(bytes.toString('ascii', 12, 16), 'VP8X');
    assert.ok(bytes[20] & 0x10, `${key} requires alpha`);
    assert.equal(bytes.readUIntLE(24, 3) + 1, 384);
    assert.equal(bytes.readUIntLE(27, 3) + 1, 384);
  }
});
