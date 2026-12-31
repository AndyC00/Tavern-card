import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import test from 'node:test';
import * as 编辑字段 from '../共用/数值编辑字段.ts';
import { 异能系别ID, 规范异能, 拥有欲系资格 } from '../共用/异能目录.ts';
import { 是聚落条目组 } from '../共用/聚落条目.ts';
import { 投影阶位资源 } from '../共用/觉醒投影.ts';
import { 开局阶位数值 } from '../共用/阶位成长.ts';
import { 解析外貌, 取人物外貌 } from '../共用/外貌资料.ts';

const 原键 = '季伯常';
const 默认异能 = () => ({ 系别ID: 'fire', 名称: '自由火名', 系别: '自由系', 小系: '自由小系', 品级: 'D', 品级进度: 25,
  熟练度: '圆满', 效果: '旧自由效果' });
const 初值 = (异能 = 默认异能(), 版本 = 2, 欲系觉醒者 = []) => ({
  全局: { 结构版本: 版本, 欲系觉醒者 }, 开局: { 已完成: true }, 世界: { 天数: 5 },
  人物: { [原键]: { 状态: '同行', 实力: { 阶位: 0, 主异能: 异能, 副异能: { 旧副槽: { ...异能 } } } } },
});
const 输入 = 表单 => Object.fromEntries(表单.字段.map(f => [f.键, f.当前]));
const 源码 = stripTypeScriptTypes(readFileSync(new URL('../脚本/结算/手动编辑.ts', import.meta.url), 'utf8')
  .replace(/^import .*;.*$/gm, ''));

function 环境(initial, 最高阶 = 10) {
  let current = structuredClone(initial), 读出, 写入次数 = 0, 原异能引用, 原副异能引用;
  const 派生 = [];
  const 票据 = { 聊天: '标准异能测试', 末楼: 0, 楼层: 0, 页: 0, 消息: '固定消息' };
  const 旧局停写提示 = '请使用旧版继续，或新建聊天；新版不会写入此旧版聊天。';
  const bindings = { ...编辑字段, 解析外貌, 取人物外貌, 规范异能, 拥有欲系资格, 是聚落条目组, 投影阶位资源, 开局阶位数值, 阶位修炼上限: () => 最高阶, 旧局停写提示,
    新版聊天可写: () => current.全局?.结构版本 === 2 && current.开局?.已完成 === true,
    校验新版聊天: () => { if (!bindings.新版聊天可写()) throw Error(旧局停写提示); },
    plain: x => !!x && typeof x === 'object' && !Array.isArray(x),
    window: { parent: { document: { body: { dataset: {} } } } }, Mvu: { isDuringExtraAnalysis: () => false },
    读状态楼层: () => ({ 选项: { message_id: 0 } }), 读状态编辑票据: () => ({ ...票据 }),
    读快照变量: () => {
      读出 = { stat_data: structuredClone(current) };
      原异能引用 = 读出.stat_data.人物[原键].实力.主异能;
      原副异能引用 = 读出.stat_data.人物[原键].实力.副异能.旧副槽;
      return 读出;
    },
    写快照变量: 变量 => {
      assert.strictEqual(变量, 读出, '保持读取快照对象的引用赋值，不另建克隆提交');
      current = 变量.stat_data; 写入次数++;
    },
    eventEmit: () => Promise.resolve(), 背包负重: () => 0, 维护离队超重警告: () => {}, 读开局缺项: () => [],
    派生人物: (人, 名) => 派生.push([名, 人.实力.主异能.系别ID]), 派生世界: () => {},
  };
  const api = new Function(...Object.keys(bindings), `${源码}\nreturn { 打开手动编辑, 保存手动编辑 };`)(...Object.values(bindings));
  return {
    打开: (组 = '主异能', 名 = 原键) => api.打开手动编辑({ 组, 键: 组 === '副异能' ? [名, '旧副槽'] : [名] }, 0),
    保存: (表单, 修改 = {}) => api.保存手动编辑(表单.会话, { ...输入(表单), ...修改 }),
    保存输入: (表单, 值) => api.保存手动编辑(表单.会话, 值),
    读: () => current, 改: fn => fn(current), 写入次数: () => 写入次数,
    原异能引用: (组 = '主异能') => 组 === '主异能' ? 原异能引用 : 原副异能引用, 派生,
  };
}

test('非固定女性外貌可读旧备注、逐项编辑并保存，衣着和其他人物不受影响', () => {
  const s = 初值();
  s.人物.林晓雨 = { 性别: '女', 状态: '同行', 外在: {
    衣着: { 上身: '灰色外套' }, 外貌备注: '发型：短发；发色：黑色；身高：166 cm',
    固有外貌: { 发色: '银色' },
  } };
  const 环 = 环境(s), 表单 = 环.打开('固有外貌', '林晓雨');
  assert.equal(输入(表单).发色, '银色');
  assert.equal(输入(表单).身高, '166 cm');
  assert.equal(输入(表单).体重, '');
  环.保存(表单, { 五官: '左眉有痣', 肤色: '小麦色' });
  assert.deepEqual(环.读().人物.林晓雨.外在.固有外貌, {
    发色: '银色', 肤色: '小麦色', 五官: '左眉有痣',
  });
  assert.deepEqual(输入(环.打开('固有外貌', '林晓雨')), {
    发型: '短发', 发色: '银色', 身高: '166 cm', 三围: '', 体重: '', 肤色: '小麦色', 五官: '左眉有痣',
  });
  assert.deepEqual(环.读().人物.林晓雨.外在.衣着, { 上身: '灰色外套' });
  assert.deepEqual(环.读().人物[原键], s.人物[原键]);
});

test('主副异能只能取得标准动态规格，自由技能字段与无许可规格入口不再存在', () => {
  for (const 组 of ['主异能', '副异能']) {
    const 键 = 组 === '主异能' ? [原键] : [原键, '旧副槽'];
    const 标准 = 编辑字段.数值编辑规格(组, 键, false, { 允许欲系: false });
    assert.deepEqual(Object.keys(标准.字段), ['系别ID', '品级', '品级进度']);
    assert.deepEqual(标准.字段.系别ID.选项, ['', ...异能系别ID.filter(ID => ID !== 'desire')]);
    assert.ok(!标准.字段.品级.选项.includes('神阶'));
    const 获准 = 编辑字段.数值编辑规格(组, 键, false, { 允许欲系: true });
    assert.ok(获准.字段.系别ID.选项.includes('desire'));
    assert.ok(获准.字段.品级.选项.includes('神阶'));
    assert.equal(编辑字段.数值编辑规格(组, 键), null);
    for (const 旧组 of ['技能', '自定义能力']) assert.equal(编辑字段.数值编辑规格(旧组, 键), null);
  }
});

test('v2已完成仍可编辑主副异能，标准换系原位写入并保留对象引用和插件扩展', () => {
  for (const 组 of ['主异能', '副异能']) {
    const 插件扩展 = { 来源: '插件', 计数: 7 };
    const e = 环境(初值({ ...默认异能(), 插件扩展 })), f = e.打开(组);
    assert.deepEqual(Object.keys(输入(f)), ['系别ID', '品级', '品级进度']);
    assert.equal(输入(f).系别ID, 'fire');
    assert.equal(e.写入次数(), 0, '打开不自动规范写入存档');
    e.保存(f, { 系别ID: 'water', 品级: 'A', 品级进度: '60' });
    const 实力 = e.读().人物[原键].实力;
    const 后 = 组 === '主异能' ? 实力.主异能 : 实力.副异能.旧副槽;
    assert.deepEqual(后, { ...规范异能({ 系别ID: 'water', 品级: 'A', 品级进度: 60 }), 插件扩展 });
    assert.equal(后.效果, undefined); assert.equal(后.熟练度, undefined);
    assert.equal(e.写入次数(), 1);
    assert.strictEqual(后, e.原异能引用(组), '目录规范字段原位写入，不能更换已存在的异能对象引用');
    assert.equal(e.派生.length, 1);
    assert.equal(e.打开(组).字段.find(f => f.键 === '系别ID').当前, 'water');
  }
});

test('v2未改变三字段时保存也会落盘标准全对象，不继承旧自由身份', () => {
  const e = 环境(初值()), f = e.打开();
  e.保存(f);
  assert.deepEqual(e.读().人物[原键].实力.主异能, 规范异能({ 系别ID: 'fire', 品级: 'D', 品级进度: 25 }));
});

test('欲系与神阶仅按原人物键的觉醒名单授权，显示名或路线不能代替', () => {
  const s = 初值(默认异能(), 2, ['陆知行']);
  s.全局.当前路线 = 原键; s.人物[原键].显示名 = '陆知行';
  const e = 环境(s), f = e.打开();
  assert.ok(!f.字段[0].规则.选项.includes('desire'));
  assert.throws(() => e.保存(f, { 系别ID: 'desire', 品级: 'D' }), /有效的觉醒系/);
  assert.throws(() => e.保存(f, { 品级: '神阶' }), /有效的品级/);
  assert.equal(e.写入次数(), 0);
  const 获准 = 环境(初值(默认异能(), 2, [原键])), 表单 = 获准.打开();
  assert.throws(() => 获准.保存(表单, { 系别ID: 'fire', 品级: '神阶' }), /神阶仅限/);
  assert.throws(() => 获准.保存(表单, { 系别ID: '', 品级: '神阶' }), /神阶仅限/);
  获准.保存(表单, { 系别ID: 'desire', 品级: '神阶', 品级进度: '100' });
  assert.deepEqual(获准.读().人物[原键].实力.主异能, 规范异能({ 系别ID: 'desire', 品级: '神阶', 品级进度: 100 }, true));
});

test('伪造名单中的普通NPC与删除后同名新人不能获得欲系或神阶', () => {
  for (const 名 of ['林星', 原键]) {
    const s = 初值(默认异能(), 2, [名]);
    if (名 === '林星') s.人物[名] = structuredClone(s.人物[原键]);
    else s.记录 = { NPC删除记录: { [名]: { 身份版本: 1 } } };
    const e = 环境(s), f = e.打开('主异能', 名);
    assert.ok(!f.字段[0].规则.选项.includes('desire'));
    assert.throws(() => e.保存(f, { 系别ID: 'desire', 品级: '神阶' }), /有效的觉醒系/);
    assert.throws(() => e.保存(f, { 品级: '神阶' }), /有效的品级/);
    assert.equal(e.写入次数(), 0); assert.deepEqual(e.读(), s);
  }
});

test('v2拒绝旧DOM额外自由字段，即使三个标准输入未变化也不能旁路', () => {
  for (const 键 of ['名称', '系别', '小系', '效果', '熟练度', '未知']) {
    const e = 环境(初值()), f = e.打开();
    assert.throws(() => e.保存(f, { [键]: '伪造' }), /仅可编辑觉醒系/);
    assert.equal(e.写入次数(), 0);
  }
  const e = 环境(初值()), f = e.打开();
  assert.throws(() => e.保存输入(f, { 系别ID: 'fire', 品级: 'D' }), /仅可编辑觉醒系/);
  assert.equal(e.写入次数(), 0);
});

test('v2非法ID、品级、进度与非字符串输入均不写入', () => {
  for (const 修改 of [{ 系别ID: 'fire-hack' }, { 系别ID: '火焰爆裂' }, { 品级: '超神阶' },
    { 品级进度: '-1' }, { 品级进度: '101' }, { 品级进度: '1.5' }, { 品级进度: 'NaN' }, { 品级进度: 50 }]) {
    const s = 初值(), e = 环境(s), f = e.打开();
    assert.throws(() => e.保存(f, 修改), /有效|整数|请填写/);
    assert.equal(e.写入次数(), 0); assert.deepEqual(e.读(), s);
  }
});

test('v2坏记录可打开标准纠错，不自动选系重置，确认合法值后才写入', () => {
  for (const 修改 of [{ 系别ID: 'illegal' }, { 品级: '神阶' }, { 品级: '坏品级' }, { 品级进度: -1 }]) {
    const 异能 = { ...默认异能(), ...修改 }, s = 初值(异能), e = 环境(s), f = e.打开();
    assert.equal(输入(f).系别ID, '');
    assert.equal(输入(f).品级, 异能.品级);
    assert.equal(输入(f).品级进度, String(异能.品级进度));
    assert.deepEqual(e.读(), s); assert.equal(e.写入次数(), 0);
    assert.throws(() => e.保存(f), /明确选择|有效的品级|整数/);
    assert.deepEqual(e.读(), s);
    e.保存(f, { 系别ID: 'ice', 品级: 'C', 品级进度: '0' });
    assert.deepEqual(e.读().人物[原键].实力.主异能, 规范异能({ 系别ID: 'ice', 品级: 'C', 品级进度: 0 }));
  }
});

test('v2无系别保持无/F未觉醒，正常异能也可显式改为无系别', () => {
  const 无 = 规范异能({ 系别ID: '' }), e = 环境(初值(无)), f = e.打开();
  assert.deepEqual(输入(f), { 系别ID: '', 品级: 'F', 品级进度: '0' });
  e.保存(f); assert.deepEqual(e.读().人物[原键].实力.主异能, 无);
  const 已觉醒 = 环境(初值());
  已觉醒.保存(已觉醒.打开(), { 系别ID: '', 品级: 'D', 品级进度: '25' });
  assert.deepEqual(已觉醒.读().人物[原键].实力.主异能, 无);
});

test('v2票据包含完整原记录与欲系权限，保存时重新读取拒绝陈旧表单', () => {
  for (const 改 of [s => { s.人物[原键].实力.主异能.效果 = '另一效果'; },
    s => { s.人物[原键].实力.主异能.名称 = '另一名称'; },
    s => { s.全局.欲系觉醒者.push(原键); },
    s => { s.记录 = { NPC删除记录: { [原键]: { 身份版本: 1 } } }; }]) {
    const e = 环境(初值()), f = e.打开(); e.改(改);
    assert.throws(() => e.保存(f, { 品级: 'A' }), /字段已变化/);
    assert.equal(e.写入次数(), 0);
  }
  const 旧局 = 环境(初值()), 旧表单 = 旧局.打开();
  旧局.改(s => { s.全局.结构版本 = 1; });
  assert.throws(() => 旧局.保存(旧表单, { 品级: 'A' }), /旧版继续.*新建聊天/);
  assert.equal(旧局.写入次数(), 0);
  const e = 环境(初值(规范异能({ 系别ID: 'desire', 品级: '神阶' }, true), 2, [原键])), f = e.打开();
  e.改(s => { s.全局.欲系觉醒者 = []; });
  assert.throws(() => e.保存(f), /字段已变化/); assert.equal(e.写入次数(), 0);
});

test('v1旧局只读且不写入自由字段，v2技能及自定义能力仍不开放', () => {
  const s = 初值(默认异能(), 1), e = 环境(s);
  assert.throws(() => e.打开(), /旧版继续.*新建聊天/);
  assert.equal(e.写入次数(), 0);
  assert.deepEqual(e.读(), s);
  const 标准 = 环境(初值());
  for (const 组 of ['技能', '自定义能力']) assert.throws(() => 标准.打开(组), /不能录入/);
});

test('手动升降阶沿用标准投影，降阶裁掉溢出，回升不回填且不动熟练与上限外阶位', () => {
  const 二阶 = 开局阶位数值(2), 一阶 = 开局阶位数值(1), 三阶 = 开局阶位数值(3);
  const 起 = 初值(), 人 = 起.人物[原键];
  Object.assign(人, { 能力池: { ...二阶.池 } });
  Object.assign(人.实力, { 阶位: 2, 五维: { ...二阶.五维 }, _技能进度: { 'fire.ball': { 经验: 97 } } });
  const e = 环境(起, 3);
  e.保存(e.打开('实力'), { 阶位: '1' });
  const 降 = e.读().人物[原键];
  assert.deepEqual(降.能力池, 一阶.池);
  assert.equal(降.实力.五维.体质, 一阶.五维.体质);
  assert.deepEqual(降.实力._技能进度, { 'fire.ball': { 经验: 97 } });
  e.保存(e.打开('实力'), { 阶位: '3' });
  const 回 = e.读().人物[原键];
  assert.equal(回.能力池.生命上限, 三阶.池.生命上限);
  assert.ok(Object.keys(一阶.池).filter(键 => !键.endsWith('上限'))
    .every(键 => 回.能力池[键] === 一阶.池[键]), '升阶只扩上限，不回填降阶时裁掉的存量');
  assert.equal(回.实力.五维.体质, 三阶.五维.体质);
  assert.deepEqual(回.实力._技能进度, { 'fire.ball': { 经验: 97 } });
  const 次数 = e.写入次数();
  assert.throws(() => e.保存(e.打开('实力'), { 阶位: '4' }), /最多允许 3 阶/);
  assert.equal(e.写入次数(), 次数);
  const 新手 = 环境(初值());
  const 表 = 新手.打开('实力');
  assert.throws(() => 新手.保存(表, { 阶位: '1' }), /首次觉醒须在灵气冲击现场/);
  assert.equal(新手.写入次数(), 0);
});
