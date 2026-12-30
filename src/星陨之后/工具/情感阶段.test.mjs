import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import _ from 'lodash';
import { buildCard } from './打包.mjs';
import { 情感阶段, 情感回落, 隐藏情感数值 } from '../共用/情感阶段.ts';

const 资料 = JSON.parse(readFileSync(new URL('../共用/情感剧情资料.json', import.meta.url), 'utf8'));
const card = buildCard();
const source = card.data.extensions.tavern_helper.scripts.find(x => x.name.endsWith('_结算')).content.replace(
  'globalThis.__星陨结算__ =',
  'globalThis.情感测试 = { 生成情感提示, 保护情感结果, 过滤情感移动, 更新情感开关, 隐藏情感数值 }; globalThis.__星陨结算__ =');
function 状态() {
  return { 全局: { 当前路线: '陆知行' }, 开局: { 已完成: true, 已结算首轮: true, 待补全明细: [] },
    世界: { 天数: 90, 时间: '10:00', 当前地点: '青竹' }, 聚落: { 名称: '青竹' },
    人物: {
      陆知行: { 性别: '男', 状态: '同行', 位置: '青竹' },
      苏婉: { 性别: '女', 状态: '同行', 位置: '青竹', 身体: '健康', 情感: { 爱意: 42, 爱意历史最高: 87, 堕落: 37, 堕落日: 90, 堕落当日涨幅: 0,
        与陆知行关系: '夫妻', 心上人: { 季伯常: { 爱意: 17, 历史最高: 17, 关系: '无', 公开: false }, 赵德华: { 爱意: 47, 历史最高: 82, 关系: '无' } } } },
      季伯常: { 性别: '男', 状态: '同行', 位置: '青竹' }, 赵德华: { 性别: '男', 状态: '同行', 位置: '青竹' },
    }, 记录: {} };
}
function 环境(s = 状态(), 上文 = '') {
  const 日志 = [];
  const 楼 = [{ message_id: 0, role: 'assistant', message: '开局' },
    { message_id: 1, role: 'assistant', message: 上文, 变量: s }, { message_id: 2, role: 'user', message: '我问苏婉对陆知行的感情。', 变量: s }];
  const ctx = { _, window: {}, console: { ...console, debug: (...args) => 日志.push(args), warn: (...args) => 日志.push(args) }, $: () => ({ one() {} }),
    SillyTavern: { getCurrentChatId: () => 'emotion-test' }, getLastMessageId: () => 楼.length - 1,
    getChatMessages: (id, opt) => { const list = typeof id === 'string' ? 楼.slice(0, Number(id.split('-').at(-1)) + 1) : 楼.slice(id, id + 1); return opt?.role ? list.filter(x => x.role === opt.role) : list; },
    getVariables: opt => ({ stat_data: 楼[opt.message_id]?.变量 }),
  };
  runInNewContext(source, ctx);
  return { ...ctx.情感测试, s, 楼, 日志 };
}
const 命令 = (type, path, value) => ({ type, args: [path, JSON.stringify(value)] });
const p = '/人物/苏婉/情感/';

test('二十段穷举、末段与历史回落不持久化阶段', () => {
  const 档 = new Set();
  for (let n = 0; n <= 100; n++) { const i = 情感阶段(n); 档.add(i); assert.equal(i, Math.min(19, Math.floor(n / 5))); }
  assert.equal(档.size, 20);
  assert.equal(情感回落(42, 44), false); assert.equal(情感回落(42, 45), true); assert.equal(情感回落(95, 100), false);
});

test('集中资料包含280份基础及133份回落，不含空段或同人重复段', () => {
  assert.equal(资料.通用爱意.length, 20); assert.equal(资料.通用堕落.length, 20); assert.equal(资料.通用回落.length, 19);
  assert.equal(Object.keys(资料.人物).length, 6);
  for (const 人 of Object.values(资料.人物)) for (const [k, n] of [['爱意', 20], ['堕落', 20], ['回落', 19]]) {
    assert.equal(人[k].length, n); assert.equal(new Set(人[k]).size, n); assert.ok(人[k].every(x => x.length > 10));
  }
  assert.ok(资料.审查.原文位置.length > 0);
});

test('隐藏全部情感数值同时保留关系，不修改源状态', () => {
  const s = 状态(), before = structuredClone(s), 后 = 隐藏情感数值(s.人物.苏婉.情感);
  assert.equal(后.与陆知行关系, '夫妻'); assert.equal(后.心上人.季伯常.公开, false);
  assert.doesNotMatch(JSON.stringify(后), /爱意|历史最高|堕落|42|87|37|17|47|82/);
  assert.deepEqual(s, before);
});

test('六位人物全部二十段实际选择正确，专属与通用不串人串段', () => {
  for (const [名, 个人] of Object.entries(资料.人物)) {
    const e = 环境();
    const 人 = structuredClone(e.s.人物.苏婉);
    delete e.s.人物.苏婉; e.s.人物[名] = 人;
    for (let i = 0; i < 20; i++) {
      Object.assign(人.情感, { 爱意: i * 5, 爱意历史最高: i * 5, 堕落: i * 5 });
      const 提示 = e.生成情感提示(e.s, `我问${名}对陆知行的感情。`, 2, 'normal', false);
      assert.ok(提示.includes(个人.爱意[i]), `${名}爱意${i}`);
      assert.ok(提示.includes(个人.堕落[i]), `${名}堕落${i}`);
      assert.ok(提示.includes(资料.通用爱意[i])); assert.ok(提示.includes(资料.通用堕落[i]));
      for (let j = 0; j < 20; j++) if (j !== i) {
        assert.ok(!提示.includes(个人.爱意[j]), `${名}爱意串段${i}/${j}`);
        assert.ok(!提示.includes(个人.堕落[j]), `${名}堕落串段${i}/${j}`);
      }
    }
  }
});

test('只注入当前堕落和对应对象回落反应，普通事务与远端不注入', () => {
  const e = 环境(), text = e.生成情感提示(e.s, '我问苏婉对陆知行的感情。', 2, 'normal', false);
  assert.ok(text.includes(资料.人物.苏婉.回落[8])); assert.ok(text.includes(资料.人物.苏婉.堕落[7]));
  assert.ok(!text.includes(资料.人物.苏婉.爱意[8])); assert.ok(!text.includes(资料.人物.苏婉.堕落[8]));
  assert.doesNotMatch(text, /\d|XY_EMOTION|第.*段|原文位置/);
  for (const 文 of ['我问苏婉今天有多少药。', '我查看仓库。', '我查看苏婉的装备。']) assert.equal(e.生成情感提示(e.s, 文, 2, 'normal', false), '');
  e.s.人物.苏婉.位置 = '远镇'; e.s.人物.苏婉.状态 = '失散';
  assert.equal(e.生成情感提示(e.s, '我问苏婉对陆知行的感情。', 2, 'normal', false), '');
});

test('多对象各自选段，堕落一次，禁用专属保留通用，待补不猜零段', () => {
  const e = 环境();
  const emit = () => e.生成情感提示(e.s, '苏婉谈到对季伯常和赵德华的感情。', 2, 'normal', false);
  const text = emit();
  assert.ok(text.includes(资料.通用爱意[3])); assert.ok(text.includes(资料.通用回落[9]));
  assert.equal(text.split(资料.人物.苏婉.堕落[7]).length, 2);
  e.更新情感开关([[{ uid: 94, disable: true }, { uid: 95, disable: true }, { uid: 60, disable: false }]]);
  assert.ok(!emit().includes(资料.人物.苏婉.堕落[7])); assert.ok(emit().includes(资料.通用堕落[7]));
  e.s.开局.待补全明细 = [{ 路径: ['人物', '苏婉', '情感', '堕落'], 说明: '苏婉：堕落', 格式: '比例', 时机: '在场' }];
  assert.ok(!emit().includes(资料.通用堕落[0])); assert.ok(!emit().includes(资料.通用堕落[7]));
});

test('父级明确数值限幅兼容，历史最高受保护，delta优先且非法值不授权', () => {
  const e = 环境(), 前 = structuredClone(e.s);
  e.s.人物.苏婉.情感 = { 爱意: 99, 爱意历史最高: 100, 堕落: 100, 与陆知行关系: '暧昧', 心上人: {} };
  e.保护情感结果(e.s, 前, [命令('set', p.slice(0, -1), e.s.人物.苏婉.情感)]);
  assert.equal(e.s.人物.苏婉.情感.爱意, 47); assert.equal(e.s.人物.苏婉.情感.堕落, 42);
  assert.equal(e.s.人物.苏婉.情感.爱意历史最高, 87);
  assert.equal(e.s.人物.苏婉.情感.与陆知行关系, '暧昧'); assert.equal(e.s.人物.苏婉.情感.心上人.季伯常.爱意, 17);
  e.保护情感结果(e.s, 前, [命令('add', p+'爱意', 999), 命令('add', p+'堕落', -3), 命令('add', p+'心上人/季伯常/爱意', '非数字')]);
  assert.equal(e.s.人物.苏婉.情感.爱意, 47); assert.equal(e.s.人物.苏婉.情感.堕落, 34); assert.equal(e.s.人物.苏婉.情感.心上人.季伯常.爱意, 17);
});

test('错误写法按小值增量或总值补差，兼容整数字符串且不泄露总值', () => {
  const cases = [[2,44],[-2,40],[0,42],[5,47],[-5,37],[6,37],[44,44],[99,47],[999,47],[-99,37],
    ['2',44],['+2',44],['-2',40],[' 2 ',44],['2.0',44],['2e0',44],['45',45],
    [1.5,42],['1.5',42],['旧值+1',42],['',42],[null,42],[true,42],[{},42],[[2],42]];
  for (const [value, expected] of cases) for (const type of ['set','insert']) {
    const e = 环境(), old = structuredClone(e.s);
    e.保护情感结果(e.s, old, [命令(type, p+'爱意', value)]);
    assert.equal(e.s.人物.苏婉.情感.爱意, expected, `${type} ${JSON.stringify(value)}`);
    assert.doesNotMatch(JSON.stringify(e.日志), /42|87|37/);
  }
});

test('标准delta优先，父级缺失值不制造增量，已有心上人与元数据分别处理', () => {
  const e = 环境(), old = structuredClone(e.s);
  e.保护情感结果(e.s, old, [命令('set', p.slice(0,-1), { 爱意: 3, 堕落日: 999, 堕落当日涨幅: 0,
    心上人: { 季伯常: { 爱意: '2', 历史最高: 100, 关系: '暧昧' } } }), 命令('add', p+'爱意', '1')]);
  const 情 = e.s.人物.苏婉.情感;
  assert.equal(情.爱意, 43); assert.equal(情.堕落, 37);
  assert.equal(情.堕落日, 90); assert.equal(情.堕落当日涨幅, 0);
  assert.equal(情.心上人.季伯常.爱意, 19); assert.equal(情.心上人.季伯常.历史最高, 17);
  e.保护情感结果(e.s, old, [命令('set', p+'爱意', 3), 命令('add', p+'爱意', 0)]);
  assert.equal(情.爱意, 42);
  e.保护情感结果(e.s, old, [{ type: 'set', args: [p+'爱意', '41', '2'] }]);
  assert.equal(情.爱意, 42);
  e.保护情感结果(e.s, old, [{ type: 'set', args: [p+'爱意', '42', '2'] }]);
  assert.equal(情.爱意, 44);
});

test('新动心仅一次1至5初始化，删除由归零和关系双条件核验', () => {
  for (const n of [1, 5, 6, 90]) {
    const e = 环境(), 前 = structuredClone(e.s);
    e.s.人物.苏婉.情感.心上人.新客 = { 爱意: n, 历史最高: 100, 关系: '暧昧' };
    e.保护情感结果(e.s, 前, [命令('set', p+'心上人/新客', { 爱意: n, 关系: '暧昧' })]);
    assert.equal(e.s.人物.苏婉.情感.心上人.新客?.爱意, n <= 5 ? n : undefined);
  }
  const e = 环境(); e.s.人物.苏婉.情感.心上人.季伯常.爱意 = 3;
  const 前 = structuredClone(e.s); delete e.s.人物.苏婉.情感.心上人.季伯常;
  e.保护情感结果(e.s, 前, [{ type: 'delete', args: [p+'心上人/季伯常'] }]);
  assert.equal(e.s.人物.苏婉.情感.心上人.季伯常.爱意, 3);
  e.保护情感结果(e.s, 前, [命令('add', p+'心上人/季伯常/爱意', -3), { type: 'delete', args: [p+'心上人/季伯常'] }]);
  assert.equal(e.s.人物.苏婉.情感.心上人.季伯常, undefined);
  const x = 环境();
  x.s.人物.苏婉.情感.心上人.季伯常 = { 爱意: 3, 历史最高: 17, 关系: '暧昧' };
  const old = structuredClone(x.s); delete x.s.人物.苏婉.情感.心上人.季伯常;
  x.保护情感结果(x.s, old, [命令('set', p+'心上人/季伯常/关系', '无'), 命令('add', p+'心上人/季伯常/爱意', -3),
    { type: 'delete', args: [p+'心上人', '"季伯常"'] }]);
  assert.equal(x.s.人物.苏婉.情感.心上人.季伯常, undefined);
});

test('初始化例外一次有效、模型不能伪造历史最高、新NPC按背景保留初值', () => {
  const e = 环境(), 路径 = ['人物', '苏婉', '情感', '爱意'];
  e.s.开局.待补全明细 = [{ 路径, 说明: '苏婉：爱意', 格式: '比例', 时机: '在场' }];
  const 前 = structuredClone(e.s);
  e.保护情感结果(e.s, 前, [命令('set', p+'爱意', '3')]); assert.equal(e.s.人物.苏婉.情感.爱意, 42);
  e.保护情感结果(e.s, 前, [命令('set', p+'爱意', 63)]); assert.equal(e.s.人物.苏婉.情感.爱意, 63);
  e.s.人物.新客 = { 情感: { 爱意: 88, 堕落: 70, 爱意历史最高: 100, 心上人: { 故人: { 爱意: 82, 历史最高: 100 } } } };
  e.保护情感结果(e.s, 前, []); assert.equal(e.s.人物.新客.情感.爱意历史最高, 88); assert.equal(e.s.人物.新客.情感.心上人.故人.历史最高, 82);
  const commands = [{ type: 'move', args: [p+'爱意','/记录/假总值'] }, 命令('set','/世界/天气','晴')];
  e.过滤情感移动(commands); assert.equal(commands.length, 1); assert.equal(commands[0].args[0], '/世界/天气');
});

test('正式卡的十二个情感开关仅含占位符，阶段全文位于脚本中', () => {
  const ids = [61,62,90,91,92,93,94,95,96,97,98,99];
  for (const id of ids) {
    const e = card.data.character_book.entries.find(e => e.id === id);
    assert.equal(e.enabled, true); assert.equal(e.constant, true); assert.equal(e.content, `[XY_EMOTION_${id}]`);
  }
  assert.ok(source.includes(资料.人物.苏婉.堕落[7]));
  assert.equal(资料.审查.归档原文.length, 14);
  assert.ok(!source.includes('归档原文'));
  for (const item of 资料.审查.归档原文) assert.ok(item.原文.length > 100);
});
