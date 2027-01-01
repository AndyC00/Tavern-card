import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import _ from 'lodash';
import { z } from 'zod';
import { buildCard } from './打包.mjs';
import { 初始化建筑系统 } from '../共用/建筑引擎.ts';
import { 开局阶位数值 } from '../共用/阶位成长.ts';
import { 觉醒熟练阈值, 觉醒熟练奖励, 规范技能经验, 投影觉醒熟练, 结算觉醒经验, 折价觉醒消耗 } from '../共用/觉醒熟练.ts';
import { 计算觉醒技能, 读取传承技能目录, 读取觉醒技能, 比较觉醒技能变化, 觉醒技能变化摘要 } from '../共用/觉醒技能.ts';
import { readPackedBottom } from './读取打包界面.mjs';

const { data } = buildCard();
const 脚本 = data.extensions.tavern_helper.scripts;
let Schema;
runInNewContext(脚本.find(x => x.name.endsWith('_变量结构')).content.replace(/^import .*\r?\n/m, '').replace(/^export /gm, ''), {
  z, $: fn => fn(), registerMvuSchema: s => { Schema = s; },
});
const 测试脚本 = 脚本.find(x => x.name.endsWith('_结算')).content.replace(
  /  if \(typeof \$ === 'function'\) \$\(\(\) => \{ 挂载\(\); \}\); else 挂载\(\);/,
  '  globalThis.修炼测试 = { 预览修炼, 计算修炼, 查看修炼, 执行修炼, 执行修炼登记, 续写修炼, 开始战斗, 查看战斗, 执行战斗回合, 结算战斗契机, 恢复脚本实力, 恢复脚本修炼, 挂战斗服务, 强制终止战斗, 发送战果, 结算, 读状态楼层, 查看物资转移, 执行物资转移, 查看背包食水, 消耗背包食水, 恢复末尾操作楼, 应用物资条款, 整理搜刮物品, 技能外勤查看, 技能外勤预览, 技能外勤执行, 技能外勤指纹, 技能外勤计算, 技能传承查看, 技能传承预览, 技能传承执行, 技能传承指纹, 读取觉醒技能, 读取觉醒技能目录, 觉醒技能成长摘要, 觉醒技能战斗报价, 恢复受保护, 投影首醒身份, 触发灵气冲击, 技能觉醒查看, 技能觉醒预览, 技能觉醒执行, 技能觉醒指纹, 技能觉醒计算, 结算单挑 };',
);

const 主 = '陆知行';
const 功力 = (s, 阶位, 品级 = 'SSS') => Object.assign(s.人物[主].实力, { 阶位, 修炼进度: 100,
  主异能: { 名称: '烈焰', 系别: '元素系', 小系: '火系', 品级 } });
const 突破 = (模式 = '普通', 其它 = {}) => ({ 类型: '突破', 模式, ...其它 });
const 规则 = (s, 条目) => Object.assign(s.人物[主].实力.规则感悟, 条目);
const 同阶晶核 = { 名称: '赤色晶核', 分类: '晶核', 阶位: 2, 品质: '蓝', 晶核来源: '非人', 归属: 主, 位置: '随身', 数量: 2 };
const 成功药 = { 名称: '破境丹', 分类: '丹药', 阶位: 2, 归属: 主, 位置: '随身', 数量: 2 };

test('正式构件的底栏保留战外练习选择、结果提示和执行入口', () => {
  const 底栏 = readPackedBottom(data);
  assert.match(底栏, /data-skill-action="practice-choose"/);
  assert.match(底栏, /data-skill-action="aid-choose"/);
  assert.match(底栏, /界面\.选择 === '练习' \? 界面\.练习招式/);
  assert.match(底栏, /data-skill-action="legacy-choose"/);
  assert.match(底栏, /data-skill-action="legacy"/);
  assert.match(底栏, /data-skill-action="actor-choose"/);
  assert.match(底栏, /界面\.名\);/);
  assert.match(底栏, /项\.锁定原因/);
  assert.match(底栏, /重新启用对应功法后恢复/);
  assert.match(底栏, /项\.来源 === '拟态' \? '（拟态）'/);
  assert.match(底栏, /已进化：\$\{x\.已进化\.map/);
  assert.match(底栏, /下次进化：\$\{num\(x\.下次进化\.阶位\)\}阶/);
});

function 状态() {
  return Schema.parse({
    全局: { 当前路线: 主, 结构版本: 2 }, 开局: { 已完成: true },
    世界: { 天数: 97, 时间: '10:15', 当前地点: '山河基地', 灵气浓度: '普通' },
    聚落: { 名称: '山河基地', 建筑系统: { 版本: 2, 最后结算日: 97, 实例: {
      修炼塔: { ID: '修炼塔', 蓝图ID: 'tower', 名称: '修炼塔', 等级: 2, 状态: '完好', 职业派工: {}, 实际职业人手: {} },
      破屋: { ID: '破屋', 蓝图ID: 'training', 名称: '修炼室', 等级: 1, 状态: '损坏', 职业派工: {}, 实际职业人手: {} },
    } } },
    人物: { [主]: { 位置: '山河基地', 状态: '在聚落', 体质: 10, 能力池: { 生命: 84, 灵气值: 20, 灵气上限: 50 },
      实力: { 阶位: 2, 主异能: { 名称: '烈焰', 品级: 'D', 小系: '火系', 系别: '元素系' },
        副异能: { 寒冰: { 名称: '寒冰' } } } }, 同伴: { 实力: { 阶位: 2, 主异能: { 品级: 'F' } } } },
    物资: { 库存: { 核: 同阶晶核, 丹: 成功药 } },
  });
}

test('新版结构不再生成退役技能栏，历史旧字段保留给只读兼容', () => {
  const 新 = 状态();
  const 新人 = 新.人物[主];
  assert.equal(新人.实力.技能, undefined);
  assert.equal(新人.自定义能力, undefined);
  assert.equal(新人.实力.主异能.熟练度, undefined);
  assert.equal(新人.实力.主异能.效果, undefined);
  const 历史 = 状态();
  Object.assign(历史.人物[主].实力, { 技能: { 旧招: { 类型: '异能招式', 体力: 1, 灵气: 1 } } });
  Object.assign(历史.人物[主].实力.主异能, { 熟练度: '大成', 效果: '旧效果' });
  历史.人物[主].自定义能力 = '旧定义';
  const 读回 = Schema.parse(历史).人物[主];
  assert.deepEqual(读回.实力.技能, { 旧招: { 类型: '异能招式', 体力: 1, 灵气: 1 } });
  assert.equal(读回.实力.主异能.效果, '旧效果');
  assert.equal(读回.实力.主异能.熟练度, '大成');
  assert.equal(读回.自定义能力, '旧定义');
});

function 环境(s = 状态()) {
  const 楼 = [{ role: 'assistant', message: '开局页', data: { stat_data: s }, extra: {} },
    { role: 'assistant', message: '玩家见证了遗迹传承。', data: { stat_data: s }, extra: {} }];
  let 聊天 = '测试', uuid = 0;
  const 请求 = [], 监听 = new Map();
  const 控制 = { 骰点: 1, 掷骰次数: 0, 新楼请求数: 0, 卡住新增: false, 刷新通知: async () => {}, 生成: async () => '光从指尖缓缓散去。' };
  const ctx = {
    _, z, setTimeout, Math: Object.create(Math), window: {}, $: () => ({ one() {} }), eventEmit: () => 控制.刷新通知(),
    console: { info() {}, warn() {} }, crypto: { randomUUID: () => `结果-${++uuid}` },
    SillyTavern: { getCurrentChatId: () => 聊天, stopGeneration: () => true }, initializeGlobal() {},
    tavern_events: { GENERATION_STARTED: 'start', GENERATION_ENDED: 'end', GENERATION_STOPPED: 'stop', CHAT_CHANGED: 'switch' },
    eventOn: (name, fn) => { 监听.set(name, fn); return { stop() {} }; },
    eventMakeLast: () => ({ stop() {} }),
    getChatMessages: (id, options) => {
      const row = id < 0 ? 楼.at(id) : 楼[id];
      if (!row) return [];
      const 页 = row.page ?? 0, message_id = id < 0 ? 楼.length + id : id;
      const 公共 = { message_id, role: row.role, is_hidden: false };
      if (options?.include_swipes) return [{ ...公共, message: row.message, extra: row.extra, swipe_id: 页, swipes: { [页]: row.message },
        swipes_data: { [页]: row.data }, swipes_info: { [页]: { extra: row.extra } } }];
      return [{ ...公共, message: row.message, data: row.data, extra: { extra: row.extra } }];
    },
    getLastMessageId: () => 楼.length - 1,
    Mvu: {
      getMvuData: ({ message_id }) => structuredClone(楼[message_id]?.data), isDuringExtraAnalysis: () => false,
      replaceMvuData: async (val, { message_id }) => { 楼[message_id].data = structuredClone(val); },
    },
    getVariables: ({ type, message_id }) => type === 'message' ? 楼[message_id]?.data ?? {} : {},
    replaceVariables: (data, { message_id }) => {
      楼[message_id].data = structuredClone(data);
      控制.写入时?.();
    },
    createChatMessages: async rows => {
      控制.新楼请求数++;
      if (控制.卡住新增) await new Promise(() => {});
      for (const row of rows) {
        楼.push(structuredClone(row));
      }
      await 控制.刷新通知();
    },
    setChatMessages: async list => list.forEach(({ message_id, ...row }) => Object.assign(楼[message_id], structuredClone(row))),
    generateRaw: opts => { 请求.push(opts); return 控制.生成(); },
  };
  ctx.Math.random = () => { 控制.掷骰次数++; return (控制.骰点 - 0.5) / 100; };
  runInNewContext(测试脚本, ctx);
  const api = ctx.修炼测试;
  api.挂战斗服务();
  const 读 = () => api.读状态楼层(楼.length - 1)?.状态;
  const 页 = () => api.查看修炼(读(), 楼.length - 1);
  const 确认 = 操作 => JSON.stringify(api.预览修炼(读(), 操作));
  return { api, 楼, 读, 页, 确认, 请求, 控制, 监听,
    执行: 操作 => api.执行修炼(页().票据, 操作, 确认(操作)), 切换: () => { 聊天 = '其他聊天'; 监听.get('switch')(); } };
}

test('打坐按功法、设施和环境计算，小进度跨 MVU 保存', () => {
  const { api } = 环境();
  const s = 状态();
  assert.equal(api.预览修炼(s, { 类型: '打坐' }).收益, 5);
  s.修炼 = { 功法品级: 'F', 契机: {}, 来源: [] };
  assert.ok(Math.abs(api.预览修炼(s, { 类型: '打坐', 设施: '修炼塔' }).收益 - 16) < 1e-10);
  assert.ok(api.预览修炼(s, { 类型: '打坐', 设施: '破屋' }).原因.length);
  功力(s, 10);
  s.人物[主].实力.修炼进度 = 0;
  const { 新 } = api.计算修炼(s, { 类型: '打坐' });
  assert.ok(新.人物[主].实力.修炼进度 > 0 && 新.人物[主].实力.修炼进度 < 0.01);
  assert.equal(Schema.parse(新).人物[主].实力.修炼进度, 新.人物[主].实力.修炼进度);
  assert.equal(s.人物[主].实力.修炼进度, 0);
});

test('新版修炼塔在修炼页提升一档灵气并应用独立倍率，不与修炼室叠加', async () => {
  const s = 初始化建筑系统(状态());
  s.聚落.建筑系统.实例 = {
    室: { ID: '室', 蓝图ID: 'training', 名称: '修炼室', 等级: 3, 状态: '完好', 投入人手: 0, 职业派工: {}, 实际职业人手: {} },
    塔: { ID: '塔', 蓝图ID: 'tower', 名称: '修炼塔', 等级: 1, 状态: '完好', 投入人手: 0, 职业派工: {}, 实际职业人手: {} },
  };
  const env = 环境(s), 原 = env.api.预览修炼(s, { 类型: '打坐' }), 塔 = env.api.预览修炼(s, { 类型: '打坐', 设施: '塔' });
  assert.equal(塔.场地.名称, '浓郁'); assert.equal(塔.场地.倍率, 2.25);
  assert.equal(塔.收益, 原.收益 * 2.25);
  await env.执行({ 类型: '打坐', 设施: '塔' });
  assert.equal(env.读().人物[主].实力.修炼进度, 塔.收益);
  assert.equal(env.请求.length, 0);
});

test('旧档修炼没有契机表或来源数组时，仍能打开修炼页并保存结果', async () => {
  const s = 状态();
  s.修炼 = { 功法品级: 'D' };
  const env = 环境(s);
  assert.equal(env.页().品级, 'D');
  assert.equal(env.页().契机.length, 0);
  await env.执行({ 类型: '打坐' });
  assert.equal(env.读().修炼.功法品级, 'D');
  assert.equal(env.读().修炼.来源.length, 0);
  assert.equal(Object.keys(env.读().修炼.契机).length, 0);
});

test('合规晶核扣一份，跨午夜运行一次换日结算', async () => {
  const s = 状态();
  s.世界.时间 = '23:40';
  s.人物[主].实力.修炼进度 = 90;
  const env = 环境(s);
  await env.执行({ 类型: '晶核', 物品: '核' });
  const 后 = env.读();
  assert.equal(后.物资.库存.核.数量, 1);
  assert.equal(后.人物[主].实力.修炼进度, 100);
  assert.equal(后.世界.天数, 98);
  assert.equal(后.世界.时间, '00:40');
  assert.equal(后.世界.时段, '深夜');
  assert.equal(后.记录.结算.上次结算天数, 98);
  assert.equal(env.请求.length, 0);
  for (const 字段 of [{ 晶核来源: '人类未处理' }, { 阶位: 3 }, { 归属: '同伴' }]) {
    Object.assign(s.物资.库存.核, 同阶晶核, 字段);
    assert.throws(() => env.api.计算修炼(s, { 类型: '晶核', 物品: '核' }));
    assert.equal(s.物资.库存.核.数量, 2);
  }
});

test('普通突破使用同阶丹药，强行失败扣进度、受伤及冷却', () => {
  const { api } = 环境();
  const s = 状态();
  s.人物[主].实力.修炼进度 = 100;
  assert.match(api.预览修炼(s, 突破()).原因.join(''), /普通突破至 3 阶需要普通或更高等级的契机，或同阶破境丹/);
  const 达成 = api.计算修炼(s, 突破('普通', { 物品: '丹' }), () => 95);
  const 人 = 达成.新.人物[主];
  assert.equal(达成.成功率, 95);
  assert.equal(人.实力.阶位, 3);
  assert.equal(人.实力.修炼进度, 0);
  assert.equal(人.实力.五维.体质, 11);
  assert.equal(人.能力池.生命上限, 110);
  assert.equal(人.能力池.生命, 84);
  assert.equal(人.能力池.灵气上限, 55);
  assert.equal(人.实力.技能, undefined);
  assert.equal(达成.新.物资.库存.丹.数量, 1);
  const 失败 = api.计算修炼(s, 突破('强行'), () => 51).新;
  assert.equal(失败.人物[主].实力.修炼进度, 90);
  assert.equal(Object.values(失败.人物[主].伤势)[0].等级, '轻伤');
  失败.人物[主].实力.修炼进度 = 100;
  assert.match(api.预览修炼(失败, 突破('强行')).原因.join(''), /上次结算完成日/);
  assert.equal(s.人物[主].实力.阶位, 2);
});

test('默认及手选突破成功或失败均按已确认模式记录', () => {
  for (const 指定 of [false, true]) for (const 模式 of ['普通', '强行']) for (const 骰点 of [1, 100]) {
    const s = 状态();
    s.人物[主].实力.修炼进度 = 100;
    if (模式 === '强行') delete s.物资.库存.丹;
    const env = 环境(s);
    env.控制.骰点 = 骰点;
    env.执行({ 类型: '突破', ...(指定 && { 模式 }), ...(模式 === '普通' && { 物品: '丹' }) });
    assert.equal(env.读().人物[主].当前行动, 模式 + '突破');
    assert.equal(env.读().修炼.最近结算.动作, 模式 + '突破');
    assert.equal(env.控制.掷骰次数, 1);
  }
});

test('突破预览与成功结果分别列出新招、进化、费用和威力变化', () => {
  const 人 = 阶位 => ({ 实力: { 阶位, 主异能: { 系别ID: 'fire', 品级: 'D' } } });
  const 一阶 = 读取觉醒技能(人(1), '甲'), 二阶 = 读取觉醒技能(人(2), '甲'), 三阶 = 读取觉醒技能(人(3), '甲');
  const 升二 = 比较觉醒技能变化(一阶, 二阶);
  assert.deepEqual(升二.新招.map(项 => 项.名称), ['流焰护体']);
  assert.equal(升二.进化.length, 0);
  const 火球 = 升二.数值.find(项 => 项.名称 === '火球');
  assert.equal(火球.费用.体力, undefined);
  assert.ok(火球.费用.灵气 > 0 && 火球.效果.伤害 > 0 && 火球.效果.命中 > 0);
  assert.match(觉醒技能变化摘要(升二), /^新招：流焰护体（2阶）；火球：灵气 \+1、伤害 \+0\.3%、命中 \+1$/);
  const 升三 = 比较觉醒技能变化(二阶, 三阶);
  assert.deepEqual(升三.进化.map(项 => `${项.技能名称}·${项.名称}`), ['火球·余烬入骨']);
  assert.ok(升三.数值.find(项 =>项.名称 === '火球').效果.吸血 > 0);
  assert.match(觉醒技能变化摘要(升三), /进化：火球·余烬入骨/);
  assert.equal(一阶[0].体力, 5, '差分不改写突破前投影');

  const s = 状态();
  s.人物[主].实力.阶位 = 1;
  delete s.人物[主].实力.副异能;
  s.人物[主].实力.修炼进度 = 100;
  const env = 环境(s);
  const 预览 = env.api.预览修炼(s, { 类型: '突破', 模式: '强行' });
  assert.deepEqual([...预览.技能变化.新招.map(项 => 项.名称)], ['流焰护体']);
  env.执行({ 类型: '突破', 模式: '强行' });
  const 事实 = env.读().修炼.最近结算.事实;
  assert.match(事实, /技能变化：新招：流焰护体（2阶）；火球：灵气 \+/);
  assert.match(事实, /伤害 \+/);
});

test('突破默认选下一阶，有普通门槛时选普通，否则选强行并等待确认', () => {
  const s = 状态();
  const env = 环境(s);
  const { api } = env;
  const 操作 = { 类型: '突破' };
  s.人物[主].实力.修炼进度 = 100;
  assert.equal(api.预览修炼(s, 操作).模式, '普通');
  s.物资.库存.丹.阶位 = 1;
  const 预览 = api.预览修炼(s, 操作);
  assert.equal(预览.目标, 3);
  assert.equal(预览.模式, '强行');
  assert.equal(预览.成功率, 50);
  assert.equal(预览.原因.length, 0);
  assert.equal(env.控制.掷骰次数, 0);
  assert.equal(env.读().人物[主].实力.阶位, 2);
  env.执行(操作);
  assert.equal(env.读().人物[主].实力.阶位, 3);
  assert.equal(env.控制.掷骰次数, 1);
  assert.equal(env.请求.length, 0);

  s.修炼 = { 契机: { 遗迹: { 等级: '普通', 名称: '遗迹' } } };
  assert.equal(api.预览修炼(s, 操作).模式, '普通');
  s.世界.天数 = 11000;
  功力(s, 4);
  s.物资.库存.丹.阶位 = 4;
  assert.equal(api.预览修炼(s, 操作).模式, '强行');
  s.修炼.契机.遗迹.等级 = '重大';
  assert.equal(api.预览修炼(s, 操作).模式, '普通');
  功力(s, 10);
  assert.throws(() => api.计算修炼(s, 操作), /只允许达到 10 阶/);
});

test('七至十一阶逐级校验环境、去重规则、唯一机缘和欲系例外', () => {
  const { api } = 环境();
  const s = 状态();
  s.世界.天数 = 11000;
  const 强行 = 突破('强行');
  功力(s, 6);
  assert.match(api.预览修炼(s, 强行).原因.join(''), /初窥.*浓郁/);
  规则(s, { 火: { 系别: '火系', 档位: '初窥' } });
  assert.equal(api.预览修炼(s, { ...强行, 设施: '修炼塔' }).原因.length, 0);
  功力(s, 7);
  s.世界.灵气浓度 = '极浓';
  assert.match(api.预览修炼(s, 强行).原因.join(''), /入微/);
  功力(s, 8);
  s.世界.灵气浓度 = '狂暴';
  规则(s, { 火: { 系别: '火', 档位: '小成' }, 水: { 系别: '水', 档位: '入微' }, 水别名: { 系别: '水系', 档位: '入微' } });
  assert.match(api.预览修炼(s, 强行).原因.join(''), /需要 5 条，当前 2 条/);
  功力(s, 9);
  规则(s, { 火: { 系别: '火', 档位: '大成' }, ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`系${i}`, { 系别: `法则${i}`, 档位: '小成' }])) });
  s.修炼 = { 来源: ['遗迹'], 契机: { 遗迹: { 等级: '唯一', 名称: '传承' } } };
  assert.match(api.预览修炼(s, { ...强行, 契机: '遗迹' }).原因.join(''), /唯一机缘/);
  const 十 = api.计算修炼(s, 突破('普通', { 契机: '遗迹', 机缘: '遗迹' }), () => 1).新;
  assert.equal(十.人物[主].实力.阶位, 10);
  assert.equal(十.修炼.契机.遗迹, undefined);
  功力(s, 10);
  s.世界.天数 = 30;
  s.世界.灵气浓度 = '稀薄';
  s.全局.欲系觉醒者 = [主];
  assert.match(api.预览修炼(s, 强行).原因.join(''), /欲规则达到圆满/);
  规则(s, { 欲: { 系别: '欲', 档位: '圆满' } });
  assert.equal(api.预览修炼(s, 强行).原因.length, 0);
  assert.equal(api.计算修炼(s, 强行, () => 1).新.人物[主].实力.阶位, 11);
});

test('低阶普通突破有两种门槛时要求明确选择，预览只显示实际消耗', () => {
  const { api } = 环境(), s = 状态();
  s.人物[主].实力.修炼进度 = 100;
  s.修炼 = { 来源: ['契机甲'], 契机: { 契机甲: { 等级: '普通', 名称: '参悟石碑' } } };
  const 两项 = { 物品: '丹', 契机: '契机甲' };
  assert.match(api.预览修炼(s, 突破('普通', 两项)).原因.join(''), /明确选择本次突破门槛/);
  const 丹 = api.计算修炼(s, 突破('普通', { ...两项, 门槛: '丹药' }), () => 1).新;
  assert.equal(丹.物资.库存.丹.数量, 1);
  assert.ok(丹.修炼.契机.契机甲);
  const 契 = api.计算修炼(s, 突破('普通', { 契机: '契机甲', 门槛: '契机' }), () => 1).新;
  assert.equal(契.物资.库存.丹.数量, 2);
  assert.equal(契.修炼.契机.契机甲, undefined);
});

test('登记与战斗奖励按来源去重，剧情可更新主角进度并校验阶位上限', async () => {
  const env = 环境();
  const { api } = env;
  env.读().记录.修炼事件 = { 传承: { 类型: '契机', 来源编号: '遗迹', 名称: '远古传承', 等级: '罕见',
    证据: env.楼[1].message, 主角: 主, 楼层: 1, 页: 0, 地点: '山河基地' } };
  const 登记 = { 类型: '事件', 编号: '传承' };
  await api.执行修炼登记(env.页().票据, 登记);
  assert.throws(() => api.执行修炼登记(env.页().票据, 登记), /已领取/);
  const s = env.读();
  s.记录.遭遇 = { 异兽甲: {}, 异兽乙: {} };
  const 战斗 = { 编号: '对战1', 遭遇编号: '异兽甲', 结果: '胜利', 契机对手: true, 对手: { 阶位: 3, 名称: '异兽' } };
  const 人 = { 阶位: 2, 能力池: { 生命: 20, 生命上限: 100 } };
  api.结算战斗契机(s, 战斗, 人);
  delete s.修炼.契机['遭遇:异兽甲'];
  api.结算战斗契机(s, { ...战斗, 编号: '同一只再战' }, 人);
  assert.equal(s.修炼.契机['遭遇:异兽甲'], undefined);
  api.结算战斗契机(s, { ...战斗, 编号: '对战2', 遭遇编号: '异兽乙' }, 人);
  assert.equal(s.修炼.契机['遭遇:异兽乙'].等级, '重大');
  api.结算战斗契机(s, { ...战斗, 编号: '预设', 遭遇编号: undefined, 契机对手: true }, 人);
  assert.ok(!s.修炼.来源.includes('战斗:预设'));
  const 模型 = structuredClone(s);
  模型.人物[主].实力.阶位 = 11;
  模型.人物[主].实力.修炼进度 = 97;
  模型.人物.同伴.实力.阶位 = 10;
  delete 模型.修炼;
  api.恢复脚本实力(模型, s);
  api.恢复脚本修炼(模型, s);
  assert.equal(模型.人物[主].实力.阶位, 2);
  assert.equal(模型.人物[主].实力.修炼进度, 97);
  assert.equal(模型.人物.同伴.实力.阶位, 2);
  assert.ok(模型.修炼.契机['事件:传承']);
});

test('新开局完成补全后才可行动，登记感悟每次只升一档', async () => {
  const s = 状态();
  s.开局.待补全 = ['主角能力池'];
  const env = 环境(s);
  assert.throws(() => env.执行({ 类型: '打坐' }), /完成开局补全/);
  s.开局.待补全 = [];
  s.世界.天数 = 3000;
  功力(s, 6);
  const 记 = (编号, 系别, 楼层 = 1) => (env.读().记录.修炼事件 ??= {})[编号] = {
    类型: '感悟', 来源编号: 编号, 名称: 编号, 系别, 证据: env.楼[楼层].message, 楼层, 页: 0, 主角: 主, 地点: '山河基地',
  };
  记('水感悟', '水');
  记('火感悟', '火之规则');
  assert.throws(() => env.api.执行修炼登记(env.页().票据, { 类型: '事件', 编号: '水感悟' }), /八阶/);
  await env.api.执行修炼登记(env.页().票据, { 类型: '事件', 编号: '火感悟' });
  assert.equal(env.读().人物[主].实力.规则感悟.火.档位, '初窥');
  assert.throws(() => env.api.执行修炼登记(env.页().票据, { 类型: '事件', 编号: '火感悟' }), /已领取/);
  env.楼.push({ role: 'assistant', message: '新的遗迹研究完成。', data: { stat_data: env.读() }, extra: {} });
  记('新火感悟', '火', env.楼.length - 1);
  await env.api.执行修炼登记(env.页().票据, { 类型: '事件', 编号: '新火感悟' });
  assert.equal(env.读().人物[主].实力.规则感悟.火.档位, '入微');
  assert.equal(env.读().世界.时间, '10:15');
  assert.equal(env.请求.length, 0);
});

test('修档唯一机缘明确标记玩家修正，换功法只读取已经登记的品级', async () => {
  const env = 环境();
  const 修档 = { 类型: '修档唯一', 名称: '旧档遗失的机缘' };
  assert.throws(() => env.api.执行修炼登记(env.页().票据, { 类型: '事件', 编号: '乱填' }), /尚未登记/);
  await env.api.执行修炼登记(env.页().票据, 修档);
  assert.equal(env.读().修炼.契机['修档唯一:旧档遗失的机缘'].来源, '玩家修正');
  assert.match(env.读().修炼.最近结算.事实, /玩家修正/);
  assert.throws(() => env.api.执行修炼登记(env.页().票据, 修档), /已修档补发/);
  env.楼.at(-1).data.stat_data.物资.库存.功法 = { 名称: '旧书', 分类: '功法秘籍', 功法品级: 'B', 数量: 1, 归属: 主, 位置: '随身' };
  await env.api.执行修炼登记(env.页().票据, { 类型: '功法', 名称: '旧书', 品级: 'SSS' });
  assert.equal(env.读().修炼.功法品级, 'B');
});

test('服丹突破写玩家行动，旧票据不能重掷骰，非服丹续写失败可重试', async () => {
  const s = 状态(); s.人物[主].实力.修炼进度 = 100;
  const env = 环境(s), op = 突破('普通', { 物品: '丹' });
  const 票据 = env.页().票据, 引用 = env.确认(op);
  await env.api.执行修炼(票据, op, 引用);
  assert.equal(env.读().物资.库存.丹.数量, 1);
  assert.equal(env.控制.掷骰次数, 1);
  assert.equal(env.楼.length, 3);
  assert.equal(env.楼.at(-1).role, 'user');
  assert.match(env.楼.at(-1).message, /已结算/);
  assert.equal(env.控制.新楼请求数, 1);
  assert.throws(() => env.api.执行修炼(票据, op, 引用), /楼层已变化/);
  const 另 = 环境(状态()), 动作 = { 类型: '打坐' }, 原文 = 另.楼.at(-1).message;
  await 另.执行(动作);
  另.控制.生成 = async () => { throw Error('模拟网络失败'); };
  await assert.rejects(另.api.续写修炼(另.页().票据), /模拟网络失败/);
  另.控制.生成 = async () => '光线撞在墙壁上。<UpdateVariable>忽略</UpdateVariable>';
  await 另.api.续写修炼(另.页().票据);
  assert.equal(另.请求.length, 2);
  assert.equal(另.请求[0].max_chat_history, 0);
  assert.doesNotMatch(另.请求[0].user_input, /骰点|成功率|3375/);
  assert.equal(另.楼.at(-1).message, 原文);
  assert.equal(另.读().修炼.最近结算.正文, '光线撞在墙壁上。');
  assert.equal(env.控制.掷骰次数, 1);
  await assert.rejects(另.api.续写修炼(另.页().票据), /没有可续写/);
});

test('楼层通知挂起时可连续修炼并接着操作背包、库存与战斗', { timeout: 1200 }, async () => {
  const s = 状态();
  s.人物[主].生存.饱食度 = 35;
  s.物资.库存.干粮 = { 名称: '压缩干粮', 分类: '食物', 位置: '随身', 归属: 主, 数量: 2 };
  const env = 环境(s), { api } = env;
  const 刷新观察 = [], 写入观察 = [];
  env.控制.写入时 = () => 写入观察.push(env.页().繁忙);
  env.控制.刷新通知 = () => {
    刷新观察.push(env.页().繁忙);
    return new Promise(() => {});
  };
  const 动作 = { 类型: '晶核', 物品: '核' };
  const 源票据 = env.页().票据, 确认 = env.确认(动作);
  api.执行修炼(源票据, 动作, 确认);
  assert.throws(() => api.执行修炼(源票据, 动作, 确认), /楼层已变化/);
  await Promise.resolve();
  assert.deepEqual(写入观察, ['']);
  assert.deepEqual(刷新观察, ['']);
  const 进度 = env.页().进度;
  assert.equal(env.页().锁定, false);
  assert.equal(env.读().物资.库存.核.数量, 1);
  assert.equal(env.楼.length, 2);
  assert.equal(env.控制.新楼请求数, 0);
  await env.执行(动作);
  assert.ok(env.页().进度 > 进度);
  assert.equal(env.读().物资.库存.核, undefined);
  const 当前楼 = () => env.楼.length - 1;
  const 背包 = api.查看背包食水(env.读(), 当前楼());
  await api.消耗背包食水(背包.票据, '干粮');
  assert.equal(env.读().物资.库存.干粮.数量, 1);
  const 库存 = api.查看物资转移(env.读(), 当前楼());
  api.执行物资转移(库存.票据, '干粮', '入库', 库存.项目.干粮.签名);
  assert.ok(Object.values(env.读().物资.库存).some(物 => 物.名称 === '压缩干粮' && 物.归属 === '聚落'));
  await api.开始战斗(api.查看战斗(env.读(), 当前楼()).票据, '自定义', '对练者');
  await api.执行战斗回合(api.查看战斗(env.读(), 当前楼()).票据, '攻击');
  assert.equal(env.读().战斗.回合, 1);
  assert.equal(api.查看战斗(env.读(), 当前楼()).锁定, false);
  assert.equal(env.请求.length, 0);
});

test('聊天楼层尚未写入时，共用锁会到期并允许就地修炼', { timeout: 4000 }, async () => {
  const env = 环境();
  const 战斗页 = env.api.查看战斗(env.读(), env.楼.length - 1);
  await env.api.开始战斗(战斗页.票据, '自定义', '对练');
  await env.api.强制终止战斗(env.api.查看战斗(env.读(), env.楼.length - 1).票据);
  env.控制.卡住新增 = true;
  const 新增 = env.api.发送战果(env.api.查看战斗(env.读(), env.楼.length - 1).票据, '');
  assert.match(env.页().繁忙, /正在写入聊天楼层/);
  assert.throws(() => env.执行({ 类型: '打坐' }), /正在生成或结算/);
  await assert.rejects(新增, /聊天楼层写入尚未确认/);
  assert.equal(env.页().锁定, false);
  await env.执行({ 类型: '打坐' });
  assert.equal(env.楼.length, 2);
  assert.equal(env.页().进度, 5);
});

test('恢复只留下操作楼的旧修炼结果，不重算时间和物品', async () => {
  const env = 环境();
  const { 新: 旧状态, 事实 } = env.api.计算修炼(env.读(), { 类型: '晶核', 物品: '核' });
  const 编号 = '旧修炼结果';
  旧状态.修炼.最近结算 = { 编号, 主角: 主, 动作: '晶核', 事实, 续写: false };
  env.楼.push({ role: 'user', message: '[修炼操作] 晶核', data: { stat_data: 旧状态 }, extra: { xingyun_cultivation: { 编号 } } });
  env.api.恢复末尾操作楼();
  await new Promise(resolve => setImmediate(resolve));
  assert.match(env.楼.at(-1).message, /^\[修炼结果\]/);
  assert.equal(env.读().物资.库存.核.数量, 1);
  assert.equal(env.页().可续写, true);
  env.楼.at(-1).data = {}; // 读回时也兼容只有标记的旧结果楼。
  assert.equal(env.读().物资.库存.核.数量, 1);
  assert.equal(env.页().锁定, false);
});

test('等可选续写时可提交下一次修炼，迟到正文不会改写旧分支', async () => {
  const env = 环境();
  const 动作 = { 类型: '晶核', 物品: '核' };
  await env.执行(动作);
  const 原结果 = env.楼.at(-1), 原文 = 原结果.message;
  let 返回正文;
  env.控制.生成 = () => new Promise(resolve => { 返回正文 = resolve; });
  const 续写结果 = env.api.续写修炼(env.页().票据);
  await env.执行(动作);
  返回正文('迟到的正文。');
  await 续写结果;
  assert.equal(原结果.message, 原文);
  assert.equal(env.读().修炼.最近结算.正文, undefined);
  assert.equal(env.读().物资.库存.核, undefined);
});

test('续写期间换备选页或切聊天时只保留已经结算的卡片', async () => {
  for (const 改变 of [env => { env.楼.at(-1).page = 1; }, env => env.切换()]) {
    const env = 环境();
    const 原文 = env.楼.at(-1).message;
    await env.执行({ 类型: '打坐' });
    let 收到;
    env.控制.生成 = () => new Promise(done => { 收到 = done; });
    const 续写 = env.api.续写修炼(env.页().票据);
    改变(env);
    收到('这段正文不会写入其他备选。');
    await 续写;
    assert.equal(env.楼.at(-1).message, 原文);
    assert.equal(env.读().修炼.最近结算.正文, undefined);
    assert.equal(env.请求.length, 1);
    assert.equal(env.读().人物[主].实力.修炼进度, 5);
  }
});

test('缺失晶核资料会一次列出全部原因，资料完整后才可吸收', () => {
  const s = 状态();
  delete s.物资.库存.核.阶位;
  delete s.物资.库存.核.晶核来源;
  const env = 环境(s), 项 = env.页().物品.find(物 => 物.键 === '核');
  assert.deepEqual(Array.from(项.问题), ['物品阶位尚未登记。', '晶核来源尚未登记。']);
  assert.match(项.禁用, /物品阶位尚未登记。.*晶核来源尚未登记。/);
  assert.deepEqual(Array.from(env.api.预览修炼(s, { 类型: '晶核', 物品: '核' }).原因),
    ['物品阶位尚未登记。', '晶核来源尚未登记。']);
  Object.assign(s.物资.库存.核, { 阶位: 2, 晶核来源: '人类未处理' });
  assert.deepEqual(Array.from(env.api.预览修炼(s, { 类型: '晶核', 物品: '核' }).原因), ['人类晶核尚未处理，不能直接吸收。']);
  s.物资.库存.核.晶核来源 = '特殊';
  assert.deepEqual(Array.from(env.api.预览修炼(s, { 类型: '晶核', 物品: '核' }).原因), ['特殊晶核不能用于普通吸收。']);
  s.物资.库存.核 = { ...同阶晶核, 阶位: 3 };
  assert.match(env.api.预览修炼(s, { 类型: '晶核', 物品: '核' }).原因.join(' '), /物品阶位高于主角（当前 2 阶）。/);
  Object.assign(s.物资.库存.核, 同阶晶核);
  assert.equal(env.api.预览修炼(s, { 类型: '晶核', 物品: '核' }).原因.length, 0);
});

test('晶核补全只填缺失项，保留数量、进度、时间和最近结算', async () => {
  const s = 状态();
  s.物资.库存.核 = { ...同阶晶核, 阶位: 0, 晶核来源: '未知' };
  const env = 环境(s);
  await env.执行({ 类型: '打坐' });
  const 最近 = structuredClone(env.读().修炼.最近结算), 时钟 = { ...env.读().世界 }, 进度 = env.页().进度;
  const 原 = structuredClone(env.页().物品.find(物 => 物.键 === '核').原资料);
  assert.throws(() => env.api.执行修炼登记(env.页().票据, { 类型: '补全晶核', 物品: '核', 原, 阶位: 2 }),
    /请选择晶核来源/);
  const 事实 = await env.api.执行修炼登记(env.页().票据, { 类型: '补全晶核', 物品: '核', 原, 阶位: 2, 来源: '非人' });
  assert.match(事实, /已补全晶核「赤色晶核」.*阶位 未登记 → 2.*来源 未知 → 非人.*整组 2 枚/);
  const 后 = env.读(), 核 = 后.物资.库存.核;
  assert.equal(核.阶位, 2); assert.equal(核.晶核来源, '非人'); assert.equal(核.数量, 2);
  assert.equal(后.人物[主].实力.修炼进度, 进度);
  assert.deepEqual(JSON.parse(JSON.stringify(后.世界)), JSON.parse(JSON.stringify(时钟)));
  assert.deepEqual(JSON.parse(JSON.stringify(后.修炼.最近结算)), JSON.parse(JSON.stringify(最近)));
  assert.equal(env.页().物品.find(物 => 物.键 === '核').问题.length, 0);
  const 现行 = structuredClone(env.页().物品.find(物 => 物.键 === '核').原资料);
  assert.throws(() => env.api.执行修炼登记(env.页().票据, { 类型: '补全晶核', 物品: '核', 原: 现行, 阶位: 3, 来源: '非人' }),
    /已有阶位只能用「手动修正」更改/);
  assert.throws(() => env.api.执行修炼登记(env.页().票据, { 类型: '补全晶核', 物品: '核', 原: 现行, 阶位: 2, 来源: '人类已处理' }),
    /已有来源只能用「手动修正」更改/);
  env.楼.at(-1).data.stat_data.物资.库存.核.数量 = 1;
  assert.throws(() => env.api.执行修炼登记(env.页().票据, { 类型: '补全晶核', 物品: '核', 原: 现行, 阶位: 2, 来源: '非人' }),
    /晶核资料、数量或位置已变化/);
});

test('修档与已处理只改声明资料，可恢复吸收且不耗晶核或覆盖最近结算', async () => {
  const env = 环境();
  await env.执行({ 类型: '打坐' });
  const 最近 = JSON.parse(JSON.stringify(env.读().修炼.最近结算)), 进度 = env.页().进度;
  const 当前原 = () => structuredClone(env.页().物品.find(物 => 物.键 === '核').原资料);
  assert.throws(() => env.api.执行修炼登记(env.页().票据, { 类型: '修档晶核', 物品: '核', 原: 当前原(), 阶位: 2, 来源: '非人' }),
    /没有需要保存的晶核资料变更/);
  let 事实 = await env.api.执行修炼登记(env.页().票据, { 类型: '修档晶核', 物品: '核', 原: 当前原(), 阶位: 3, 来源: '人类未处理' });
  assert.match(事实, /已手动修正晶核.*阶位 2 → 3.*来源 非人 → 人类未处理/);
  assert.match(env.页().物品.find(物 => 物.键 === '核').问题.join(' '), /物品阶位高于主角.*人类晶核尚未处理/);
  assert.throws(() => env.api.执行修炼登记(env.页().票据, { 类型: '晶核已处理', 物品: '核', 原: { ...当前原(), 数量: 1 } }),
    /晶核资料、数量或位置已变化/);
  事实 = await env.api.执行修炼登记(env.页().票据, { 类型: '晶核已处理', 物品: '核', 原: 当前原() });
  assert.match(事实, /已确认晶核.*阶位 3 → 3.*来源 人类未处理 → 人类已处理/);
  assert.equal(env.读().物资.库存.核.晶核来源, '人类已处理');
  await env.api.执行修炼登记(env.页().票据, { 类型: '修档晶核', 物品: '核', 原: 当前原(), 阶位: 2, 来源: '人类已处理' });
  const 项 = env.页().物品.find(物 => 物.键 === '核');
  assert.equal(项.问题.length, 0);
  assert.equal(env.api.预览修炼(env.读(), { 类型: '晶核', 物品: '核' }).原因.length, 0);
  const 后 = env.读();
  assert.equal(后.物资.库存.核.数量, 2); assert.equal(后.人物[主].实力.修炼进度, 进度);
  assert.deepEqual(JSON.parse(JSON.stringify(后.修炼.最近结算)), 最近);
  for (const 补丁 of [{ 阶位: 1.5 }, { 阶位: 12 }, { 来源: '伪造来源' }]) {
    assert.throws(() => env.api.执行修炼登记(env.页().票据, { 类型: '修档晶核', 物品: '核', 原: 当前原(), 阶位: 2, 来源: '非人', ...补丁 }));
  }
});

test('新获得晶核资料不全或未知时拒绝整笔入库，完整资料可入账', () => {
  const { api } = 环境();
  const s = 状态(), 核 = { 名称: '赤色晶核', 分类: '晶核', 归属: 主, 位置: '随身', 数量: 2 };
  for (const 资料 of [{}, { 阶位: 2 }, { 晶核来源: '非人' }, { 阶位: 0, 晶核来源: '非人' },
    { 阶位: 12, 晶核来源: '非人' }, { 阶位: 2.5, 晶核来源: '非人' }, { 阶位: 2, 晶核来源: '未知' }]) {
    assert.throws(() => api.应用物资条款(s, { 类型: '搜刮', 来源: '测试', 给出: [], 获得: [{ 键: '新核', ...核, ...资料 }] }),
      /须登记阶位|须登记来源/);
  }
  assert.equal(s.物资.库存.新核, undefined);
  assert.throws(() => api.应用物资条款(s, { 类型: '交易', 来源: '商人', 给出: [{ 键: '丹', 数量: 1 }],
    获得: [{ 键: '新核', ...核, 阶位: 2 }] }), /须登记来源/);
  assert.equal(s.物资.库存.丹.数量, 2);
  api.应用物资条款(s, { 类型: '搜刮', 来源: '测试', 给出: [], 获得: [{ 键: '新核', ...核, 阶位: 2, 晶核来源: '非人' }] });
  assert.equal(s.物资.库存.新核.数量, 2);
  assert.equal(s.物资.库存.新核.晶核来源, '非人');
});

test('残缺旧晶核不能被新晶核合并洗白，阶位冲突保持原条目', () => {
  const { api } = 环境();
  const s = 状态(), 获得 = { 键: '核', 名称: '赤色晶核', 分类: '晶核', 阶位: 2, 晶核来源: '非人', 数量: 1 };
  for (const 资料 of [{ 阶位: 0, 晶核来源: '非人' }, { 阶位: 2, 晶核来源: '未知' }]) {
    Object.assign(s.物资.库存.核, 资料);
    assert.throws(() => api.应用物资条款(s, { 类型: '搜刮', 来源: '测试', 给出: [], 获得: [获得] }), /现有晶核/);
    assert.equal(s.物资.库存.核.数量, 2);
  }
  Object.assign(s.物资.库存.核, 同阶晶核);
  assert.throws(() => api.应用物资条款(s, { 类型: '搜刮', 来源: '测试', 给出: [], 获得: [{ ...获得, 阶位: undefined }] }), /须登记阶位/);
  assert.throws(() => api.应用物资条款(s, { 类型: '搜刮', 来源: '测试', 给出: [], 获得: [{ ...获得, 分类: undefined, 晶核来源: undefined }] }), /须登记来源/);
  assert.equal(s.物资.库存.核.数量, 2);
  Object.assign(s.物资.库存.核, 同阶晶核, { 阶位: 3 });
  assert.throws(() => api.应用物资条款(s, { 类型: '搜刮', 来源: '测试', 给出: [], 获得: [获得] }), /与现有库存条目不一致/);
  assert.equal(s.物资.库存.核.数量, 2);
  assert.equal(s.物资.库存.核.阶位, 3);
});

test('搜刮清单整理保留晶核申报，资料缺失或非法不拒绝登记', () => {
  const { api } = 环境();
  const 骨核 = { 名称: '骨核', 分类: '晶核', 阶位: 2, 晶核来源: '非人' };
  assert.deepEqual([api.整理搜刮物品({ ...骨核, 晶核来源: undefined }).分类, api.整理搜刮物品({ ...骨核, 晶核来源: undefined }).晶核来源],
    ['晶核', undefined]);
  assert.equal(api.整理搜刮物品({ ...骨核, 阶位: undefined }).阶位, undefined);
  assert.equal(api.整理搜刮物品({ ...骨核, 阶位: 0 }).阶位, 0);
  assert.equal(api.整理搜刮物品({ ...骨核, 晶核来源: '未知' }).晶核来源, undefined);
  assert.equal(api.整理搜刮物品(骨核).分类, '晶核');
  assert.equal(api.整理搜刮物品({ 名称: '骨核', 分类: '其他' }).分类, '其他');
});

test('预定义觉醒技能按本命系与阶位解锁，成长改变数值而不改写定义', () => {
  const { api } = 环境();
  const 人 = 状态().人物[主];
  人.实力.副异能 = {};
  人.实力.阶位 = 1;
  const 初 = api.读取觉醒技能(人, 主, []);
  assert.equal(初.length, 6);
  assert.equal(初.filter(项 => 项.已解锁).length, 1);
  assert.equal(初.find(项 => 项.名称 === '火球').体力, 5);
  assert.deepEqual({ ...初[0].下一阶 }, { 阶位: 2, 体力: 0, 灵气: 1, 伤害: 0.003, 防护: 0, 护盾: 0, 反伤: 0, 命中: 1, 治疗: 0, 回复体力: 0, 回复灵气: 0, 附加层: 0 });
  assert.match(api.觉醒技能成长摘要(初[0].下一阶), /^2阶：灵气\+1、伤害\+0\.3%、命中\+1$/);
  assert.equal(初[1].下一阶, undefined, '未解锁技能只提示解锁阶位');
  人.实力.阶位 = 7;
  const 高 = api.读取觉醒技能(人, 主, []);
  assert.equal(高.filter(项 => 项.已解锁).length, 4);
  const 成长 = 高.find(项 => 项.名称 === '火球');
  assert.equal(成长.编号, 初[0].编号);
  assert.ok(成长.伤害 > 初[0].伤害 && 成长.灵气 > 初[0].灵气 && 成长.体力 > 初[0].体力);
  人.实力.阶位 = 11;
  const 顶 = api.读取觉醒技能(人, 主, []);
  assert.equal(顶.filter(项 => 项.已解锁).length, 6);
  const 满 = 顶.find(项 => 项.编号 === 成长.编号);
  assert.ok(满.伤害 > 成长.伤害 && 满.灵气 > 成长.灵气 && 满.体力 > 成长.体力);
  assert.equal(满.下一阶, undefined, '十一阶已是末档');
  assert.equal(api.读取觉醒技能(人, 主, [主]).every(项 => 项.系 === '火'), true, '欲系许可不覆盖实际主异能');
  人.实力.主异能 = { 系别ID: 'desire', 品级: '神阶' };
  const 欲系全 = api.读取觉醒技能(人, 主, [主]);
  assert.equal(欲系全.filter(项 => 项.来源 === '本命').length, 6);
  assert.equal(欲系全.filter(项 => 项.来源 === '本命').every(项 => 项.系 === '欲'), true);
  assert.equal(欲系全.filter(项 => 项.来源 === '拟态').every(项 => 项.系 !== '欲'), true);
  assert.equal(api.读取觉醒技能(人, 主, []).length, 0, '未获许可不能用欲系或神阶');
  assert.equal(api.读取觉醒技能({ 实力: { 阶位: 2 } }, 主, []).length, 0);
});

test('副异能分账折价并按独立来源列招，熟练经验使用来源系数', () => {
  const { api } = 环境();
  const 人 = 状态().人物[主];
  人.实力.阶位 = 10;
  人.实力.主异能 = { 系别ID: 'fire', 品级: 'D' };
  人.实力.副异能 = { 甲: { 系别ID: 'ice', 品级: 'D' }, 乙: { 名称: '寒冰', 品级: 'D' }, 丙: { 系别ID: 'fire' } };
  const 全 = api.读取觉醒技能(人, 主, []);
  const 本命 = 全.filter(项 => 项.来源 === '本命'), 副 = 全.filter(项 => 项.来源 === '副异能');
  assert.equal(本命.length, 6);
  assert.equal(副.length, 6, '重复寒冰和主系火不重复列招');
  assert.ok(本命.every(项 => 项.系 === '火' && 项.效果系数 === 1 && 项.消耗系数 === 1 && 项.经验系数 === 1));
  assert.ok(副.every(项 => 项.系 === '冰' && 项.效果系数 === 0.8 && 项.消耗系数 === 1.1 && 项.经验系数 === 0.8));
  const 冰刃 = 副.find(项 => 项.编号 === 'ice.shard'), 报价 = api.觉醒技能战斗报价(冰刃);
  assert.equal(报价.指定伤害, Number((冰刃.伤害 * 0.8).toFixed(4)));
  assert.equal(报价.指定防护, 0);
  assert.equal(报价.治疗, 0);
  assert.equal(报价.体力, Math.ceil(冰刃.体力 * 1.1));
  assert.equal(报价.灵气, Math.ceil(冰刃.灵气 * 1.1));
  assert.equal(报价.指定命中, 冰刃.命中 + 冰刃.熟练.命中, '命中随熟练成长，没有来源折价');
  const 冰甲定义 = 副.find(项 => 项.编号 === 'ice.armor'), 冰甲 = api.觉醒技能战斗报价(冰甲定义);
  assert.equal(冰甲.指定防护, Number((冰甲定义.防护 * 0.8).toFixed(4)));
  assert.equal(结算觉醒经验(0, { 有效: true }, 冰刃.经验系数), 8);
  assert.equal(结算觉醒经验(0, { 有效: true, 大成功: true, 有效越阶: true }, 冰刃.经验系数), 24);
  assert.equal(结算觉醒经验(0, { 有效: true, 练习: true }, 冰刃.经验系数), 1);
  assert.equal(折价觉醒消耗(10, 0, 1.1), 11);
  assert.equal(折价觉醒消耗(10, 15, 1.1), 10, '先计熟练优惠再向上取整');
  assert.equal(计算觉醒技能(api.读取觉醒技能目录()[0], 1).效果系数, 1, '导出参数表仍以本命为基准');
  const 陆 = { 实力: { 阶位: 3, 主异能: { 系别ID: 'space' }, 副异能: { 元素: { 系别ID: 'all' }, 寒冰: { 系别ID: 'ice' } } } };
  const 双主 = api.读取觉醒技能(陆, '陆知行', []);
  assert.ok(双主.filter(项 => ['空间', '全元素'].includes(项.系)).every(项 => 项.来源 === '本命'));
  assert.ok(双主.filter(项 => 项.系 === '冰').every(项 => 项.来源 === '副异能' && 项.效果系数 === 0.8));
  const 禁欲 = { 实力: { 阶位: 3, 主异能: { 系别ID: 'fire' }, 副异能: { 禁: { 系别ID: 'desire', 品级: '神阶' } } } };
  assert.equal(api.读取觉醒技能(禁欲, '陆知行', []).length, 6, '主系合法也不能借副系绕过欲系许可');
});

test('固定目录声明进化节点，到达阶位才改变同一技能的报价', () => {
  const { api } = 环境();
  const 目录 = api.读取觉醒技能目录();
  const 火球 = 目录.find(项 => 项.编号 === 'fire.ball');
  const 流焰 = 目录.find(项 => 项.编号 === 'fire.flameguard');
  const 切割 = 目录.find(项 => 项.编号 === 'space.cut');
  const 雷场 = 目录.find(项 => 项.编号 === 'thunder.field');
  const 护生 = 目录.find(项 => 项.编号 === 'heal.guard');
  assert.equal(JSON.stringify(火球.进化.map(项 => [项.阶位, 项.名称])), JSON.stringify([[3, '余烬入骨']]));
  assert.equal(JSON.stringify(流焰.进化.map(项 => [项.阶位, 项.名称])), JSON.stringify([[5, '护火反噬']]));
  assert.equal(JSON.stringify(切割.进化.map(项 => [项.阶位, 项.名称])), JSON.stringify([[7, '裂盾']]));
  assert.equal(JSON.stringify(护生.进化.map(项 => [项.阶位, 项.名称])), JSON.stringify([[8, '生息护膜']]));

  const 火球二阶 = 计算觉醒技能(火球, 2), 火球三阶 = 计算觉醒技能(火球, 3);
  assert.equal(火球二阶.已进化.length, 0);
  assert.equal(火球二阶.下次进化.编号, 'fire.ball.inferno');
  assert.equal(火球二阶.吸血, 0);
  assert.equal(火球三阶.已进化[0].编号, 'fire.ball.inferno');
  assert.equal(火球三阶.下次进化, undefined);
  assert.equal(火球三阶.吸血, .06);
  assert.equal(api.觉醒技能战斗报价(火球三阶).吸血, .06);
  assert.equal(计算觉醒技能(火球, 1).吸血, 0, '高阶报价不得改写共享目录或低阶投影');

  assert.equal(计算觉醒技能(流焰, 4).附加层, 1);
  assert.equal(计算觉醒技能(流焰, 5).附加层, 2);
  assert.equal(计算觉醒技能(切割, 6).破甲, 0.6);
  assert.equal(计算觉醒技能(切割, 7).破甲, 0.85);
  assert.equal(计算觉醒技能(切割, 7).已进化[0].名称, '裂盾');
  const 雷场六阶 = 计算觉醒技能(雷场, 6);
  assert.equal(雷场六阶.反伤, .12);
  assert.equal(雷场六阶.下一阶.反伤, .01);
  assert.match(api.觉醒技能成长摘要(雷场六阶.下一阶), /反伤\+1\.0%/);
  assert.equal(计算觉醒技能(雷场, 11).反伤, .14, '普通系十一阶仍沿十阶封顶的成长投影');
  const 护生七阶 = 计算觉醒技能(护生, 7), 护生八阶 = 计算觉醒技能(护生, 8);
  assert.equal(护生七阶.护盾, 0);
  assert.equal(护生七阶.下次进化.名称, '生息护膜');
  assert.equal(护生八阶.护盾, .08);
  assert.equal(api.觉醒技能战斗报价(护生八阶).护盾, .08);
  assert.equal(api.觉醒技能战斗报价(计算觉醒技能(护生, 8, true, 0, '副异能')).护盾, .064,
    '进化先计入当前阶位，再按副异能来源折价');
  assert.equal(计算觉醒技能(护生, 11).护盾, .08, '普通系十一阶不高于十阶投影');
  for (const 系 of ['火', '水', '冰', '雷', '风', '土', '全元素', '空间', '时间', '精神', '治愈', '强化', '欲'])
    assert.ok(目录.some(项 => 项.系 === 系 && 项.进化.length > 0), `${系}应固定声明至少一个进化节点`);

  const 八阶进化 = [
    ['water.bubble', '返还灵气', .20], ['ice.mirror', '附加层', 1], ['thunder.field', '附加层', 1],
    ['wind.whirl', '返还灵气', .15], ['earth.wall', '返还体力', .12], ['all.prism', '返还灵气', .15],
    ['time.return', '治疗', .06], ['mind.barrier', '反伤', .08], ['body.titan', '返还体力', .15],
  ];
  for (const [编号, 字段, 增幅] of 八阶进化) {
    const 定义 = 目录.find(项 => 项.编号 === 编号);
    assert.equal(定义.进化.length, 1, `${编号}应只声明固定节点`);
    assert.equal(定义.进化[0].阶位, 8, `${编号}应在八阶进入进化`);
    const 七阶 = 计算觉醒技能(定义, 7), 八阶 = 计算觉醒技能(定义, 8);
    assert.equal(七阶.已进化.length, 0);
    assert.equal(七阶.下次进化.编号, 定义.进化[0].编号);
    assert.equal(八阶.已进化[0].编号, 定义.进化[0].编号);
    assert.equal(八阶.下次进化, undefined);
    assert.equal(Number((八阶[字段] - 七阶[字段]).toFixed(4)), 增幅, `${编号}的${字段}应在八阶增加`);
    assert.equal(api.觉醒技能战斗报价(八阶)[字段], 八阶[字段], `${编号}的${字段}应进入实际报价`);
  }
  const 织障七阶 = 计算觉醒技能(目录.find(项 => 项.编号 === 'desire.shroud'), 7);
  const 织障八阶 = 计算觉醒技能(目录.find(项 => 项.编号 === 'desire.shroud'), 8);
  assert.equal(织障七阶.附加, undefined);
  assert.equal(织障七阶.附加层, 1);
  assert.equal(织障八阶.附加, '再生');
  assert.equal(织障八阶.附加层, 2, '进化基础层计入八阶既有成长层，随后仍受三层上限约束');
  assert.equal(api.觉醒技能战斗报价(织障八阶).附加, '再生');
  assert.equal(api.觉醒技能战斗报价(织障八阶).附加层, 2);
  火球.进化[0].加成.吸血 = 1;
  assert.equal(api.读取觉醒技能目录().find(项 => 项.编号 === 'fire.ball').进化[0].加成.吸血, .06,
    '目录返回的进化加成不得改写共享定义');
});

test('战斗动作只消费目录报价，锁定技能不可报价，攻击防护恢复与附带回血各取所需', () => {
  const { api } = 环境();
  const 人 = 状态().人物[主];
  人.实力.阶位 = 1;
  const 初 = api.读取觉醒技能(人, 主, []);
  const 火球 = 初.find(项 => 项.编号 === 'fire.ball');
  assert.deepEqual({ ...api.觉醒技能战斗报价(火球) }, {
    类型: '攻击', 阶位: 1, 体力: 5, 灵气: 8, 伤害基点: 3000, 指定伤害: 0.3, 指定防护: 0, 护盾: 0, 反伤: 0, 指定命中: 0,
    治疗: 0, 回复体力: 0, 回复灵气: 0, 破甲: 0, 吸血: 0, 自损: 0,
    返还灵气: 0, 返还体力: 0, 附加: '灼烧', 附加层: 1,
  });
  assert.equal(api.觉醒技能战斗报价(初.find(项 => 项.编号 === 'fire.flameguard')), undefined);
  人.实力.阶位 = 2;
  const 护体 = api.觉醒技能战斗报价(api.读取觉醒技能(人, 主, []).find(项 => 项.编号 === 'fire.flameguard'));
  assert.equal(护体.指定伤害, 0);
  assert.ok(护体.指定防护 > 0 && 护体.治疗 === 0);
  人.实力.主异能 = { 名称: '治愈', 系别: '治愈系', 小系: '治愈', 品级: 'SSS' };
  const 治伤 = api.觉醒技能战斗报价(api.读取觉醒技能(人, 主, []).find(项 => 项.编号 === 'heal.close'));
  assert.equal(治伤.指定伤害, 0);
  assert.ok(治伤.治疗 > 0 && 治伤.回复体力 > 0 && 治伤.回复灵气 > 0);
  assert.equal(api.觉醒技能战斗报价({ ...火球, 已解锁: false }), undefined);
});

test('十三觉醒系各有独立目录，稳定编号唯一且固定阶位解锁', () => {
  const { api } = 环境();
  const 目录 = api.读取觉醒技能目录();
  const 系 = ['火', '水', '冰', '雷', '风', '土', '全元素', '空间', '时间', '精神', '治愈', '强化', '欲'];
  assert.deepEqual([...new Set(目录.map(项 => 项.系))].sort(), [...系].sort());
  assert.equal(new Set(目录.map(项 => 项.编号)).size, 目录.length);
  for (const 名 of 系) {
    const 组 = 目录.filter(项 => 项.系 === 名 && !项.双系);
    assert.ok(组.length >= 5, `${名}的技能不足`);
    assert.ok(组.every(项 => /^[a-z]+\.[a-z]+$/.test(项.编号)), 名);
    assert.ok(组.every(项 => [1, 2, 4, 6, 8, 10].includes(项.解锁)), 名);
    assert.ok(组.some(项 => 项.解锁 === 1) && 组.some(项 => 项.解锁 === 4) && 组.some(项 => 项.解锁 > 4), 名);
    const 人 = { 实力: { 阶位: 1, 主异能: { 名称: 名, 系别: 名 } } };
    const 人名 = 名 === '欲' ? '季伯常' : '测试';
    assert.equal(api.读取觉醒技能(人, 人名, 名 === '欲' ? [人名] : []).filter(项 => 项.已解锁 && 项.系 === 名).length,
      名 === '治愈' ? 2 : 1, `${名}的一阶起手招数`);
    assert.equal(api.读取觉醒技能({ ...人, 实力: { ...人.实力, 阶位: 0 } }, 人名, 名 === '欲' ? [人名] : []).filter(项 => 项.已解锁).length, 0);
  }
  assert.equal(api.读取觉醒技能目录().find(项 => 项.编号 === 'fire.ball').名称, '火球');
});

test('空间与全元素双主按三、五、七、九阶解锁四招专属组合，其余来源与角色不可借用', () => {
  const { api } = 环境();
  const 陆 = { 实力: { 阶位: 2, 主异能: { 系别ID: 'space' }, 副异能: { 元素: { 系别ID: 'all' } } } };
  assert.equal(api.读取觉醒技能(陆, '陆知行', []).filter(项 => 项.编号.startsWith('spaceall.') && 项.已解锁).length, 0);
  陆.实力.阶位 = 3;
  const 三阶 = api.读取觉醒技能(陆, '陆知行', []).filter(项 => 项.编号.startsWith('spaceall.'));
  assert.equal(三阶.filter(项 => 项.已解锁).map(项 => 项.编号).join(), 'spaceall.riftfire');
  assert.ok(三阶.every(项 => 项.来源 === '本命' && 项.消耗系数 === 1 && 项.效果系数 === 1));
  assert.equal(api.觉醒技能战斗报价(三阶.find(项 => 项.编号 === 'spaceall.riftfire')).附加层, 2);
  for (const [阶位, 编号] of [[5, 'spaceall.storm'], [7, 'spaceall.cage'], [9, 'spaceall.catastrophe']]) {
    陆.实力.阶位 = 阶位;
    const 招 = api.读取觉醒技能(陆, '陆知行', []).find(项 => 项.编号 === 编号);
    assert.equal(招.已解锁, true);
    assert.equal(招.双系.length, 2);
    assert.equal([...招.双系].sort().join('+'), '全元素+空间');
  }
  陆.实力.阶位 = 10;
  assert.equal(api.读取觉醒技能(陆, '陆知行', []).filter(项 => 项.编号.startsWith('spaceall.') && 项.已解锁).length, 4);
  const 普通人 = { 实力: { 阶位: 10, 主异能: { 系别ID: 'space' }, 副异能: { 元素: { 系别ID: 'all' } } } };
  assert.equal(api.读取觉醒技能(普通人, '测试者', []).filter(项 => 项.编号.startsWith('spaceall.')).length, 0);
  陆.实力.副异能 = { 火: { 系别ID: 'fire' } };
  assert.equal(api.读取觉醒技能(陆, '陆知行', []).filter(项 => 项.编号.startsWith('spaceall.')).length, 0);
});

test('新版结算规范主副异能身份，非法ID保持可信旧值，新NPC不能由模型伪造欲系或神阶', () => {
  const 前 = 状态();
  前.全局.结构版本 = 2;
  const { api } = 环境(前);
  const 当前 = { stat_data: structuredClone(前) };
  const 人 = 当前.stat_data.人物[主];
  const 原引用 = 人.实力.主异能;
  人.实力.主异能.插件扩展 = { 已登记: true };
  Object.assign(人.实力.主异能, { 系别ID: 'unknown', 名称: '火', 小系: '火系', 效果: '凭空授招' });
  人.实力.副异能.伪造 = { 系别ID: 'desire', 品级: '神阶' };
  当前.stat_data.人物.新人物 = { 状态: '同行', 实力: { 阶位: 1, 主异能: { 系别ID: 'desire', 品级: '神阶' }, 副异能: {} } };
  api.结算(当前, 前);
  const 后 = 当前.stat_data;
  assert.strictEqual(后.人物[主].实力.主异能, 原引用, '已有异能原位规范，不更换引用');
  assert.deepEqual({ ...后.人物[主].实力.主异能 }, { 系别ID: 'fire', 名称: '火', 系别: '元素系', 小系: '火系', 品级: 'D', 品级进度: 0, 插件扩展: { 已登记: true } });
  assert.equal(后.人物[主].实力.副异能.寒冰.系别ID, 'ice');
  assert.equal(后.人物[主].实力.副异能.伪造, undefined);
  assert.equal(后.人物.新人物.实力.主异能.系别ID, '');
  assert.equal(api.读取觉醒技能(后.人物.新人物, '新人物', []).length, 0);
  assert.equal(前.人物[主].实力.主异能.名称, '烈焰', '不改写可信前态');
  assert.equal(后.人物[主].能力池.灵气值, 前.人物[主].能力池.灵气值, '规范身份不补满资源');
  const 重开 = Schema.parse(JSON.parse(JSON.stringify(后)));
  assert.equal(重开.人物[主].实力.主异能.系别ID, 'fire');
  const 二次 = { stat_data: structuredClone(后) };
  Object.assign(二次.stat_data.人物[主].实力.主异能, { 系别ID: 'water', 品级: 'SSS' });
  二次.stat_data.人物[主].实力.副异能.模型增派 = { 系别ID: 'mind', 品级: 'A' };
  api.结算(二次, 后);
  assert.equal(二次.stat_data.人物[主].实力.主异能.系别ID, 'fire', '合法ID也不能借普通回复自行换系');
  assert.equal(二次.stat_data.人物[主].实力.主异能.品级, 'D');
  assert.equal(二次.stat_data.人物[主].实力.副异能.模型增派, undefined);
});

test('可信删除版本阻断同名欲系新人，前态名单和显示名不能恢复旧特权', () => {
  const 前 = 状态();
  前.全局.结构版本 = 2;
  前.全局.欲系觉醒者 = ['季伯常'];
  前.记录.NPC删除记录 = { 季伯常: { 删除楼层: 0, 删除备选: 0, 删除天数: 97, 身份版本: 1, 历史别称: ['新名字'], 旧事件: [] } };
  前.人物.季伯常 = structuredClone(前.人物[主]);
  前.人物.季伯常.实力.主异能 = { 系别ID: 'desire', 品级: '神阶' };
  const { api } = 环境(前), 当前 = { stat_data: structuredClone(前) };
  当前.stat_data.记录.NPC删除记录 = {};
  api.结算(当前, 前);
  assert.equal(当前.stat_data.人物.季伯常.实力.主异能.系别ID, '');
  assert.equal(当前.stat_data.记录.NPC删除记录.季伯常.身份版本, 1);
  assert.equal(api.读取觉醒技能(当前.stat_data.人物.季伯常, '季伯常', ['季伯常'], 1).length, 0);
});

test('战外调息扣时间、回灵气并留下可核回执，旧票据不能重复结算', async () => {
  const s = Object.assign(状态(), { 全局: { 当前路线: 主, 结构版本: 2 } });
  Object.assign(s.人物[主].能力池, { 灵气值: 20, 体力: 50, 灵气上限: 50 });
  s.人物[主].生存 = { 饱食度: 100, 水分: 100, 理智: 100 };
  s.聚落.建筑系统.最后结算日 = 500;
  s.世界.天数 = 97;
  s.世界.地图 = { 古塔: { 类型: '遗迹', 状态: '已探索', 灵气浓度: '普通', 发现天数: 1, 最后到访天数: 2 } };
  s.记录.搜刮点 = { 现场: { 名称: '残破碑室', 地点: '山河基地', 风险: '低', 已打开: true, 物品: [] } };
  const env = 环境(s);
  const 查 = () => env.api.技能外勤查看(env.读(), env.楼.length - 1);
  const 初 = 查();
  const 预 = env.api.技能外勤预览(env.读(), 初.票据, '调息');
  assert.equal(预.原因.length, 0);
  assert.equal(预.灵气成本, 0);
  assert.equal(预.分钟, 30);
  await env.api.技能外勤执行(初.票据, '调息', env.api.技能外勤指纹(预));
  const 后 = env.读();
  assert.equal(后.人物[主].能力池.灵气值, 26);
  assert.equal(后.世界.时间, '10:45');
  assert.equal(后.世界.地图.古塔.状态, '已探索', '调息只推进世界时钟，不丢弃其他世界字段');
  assert.equal(后.记录.搜刮点.现场.已打开, true);
  assert.equal(后.记录.技能外勤.动作, '调息');
  assert.equal(后.记录.技能外勤.主角, 主);
  assert.throws(() => env.api.技能外勤执行(初.票据, '调息', env.api.技能外勤指纹(预)), /状态已变化/);
  assert.equal(env.读().人物[主].能力池.灵气值, 后.人物[主].能力池.灵气值);
});

test('战外练习只接受本命已解锁招式，低收益计经验，旧票据和模型改经验不生效', async () => {
  const s = Object.assign(状态(), { 全局: { 当前路线: 主, 结构版本: 2 } });
  Object.assign(s.人物[主].能力池, { 灵气值: 20, 体力: 50, 灵气上限: 50 });
  s.人物[主].生存 = { 饱食度: 100, 水分: 100, 理智: 100 };
  Object.assign(s.人物[主].实力, { 阶位: 1, 主异能: { 名称: '烈焰', 系别ID: 'fire', 小系: '火系', 品级: 'D' } });
  s.人物[主].实力.副异能 = {};
  s.聚落.建筑系统.最后结算日 = 500;
  s.世界.天数 = 97;
  const env = 环境(s), 查 = () => env.api.技能外勤查看(env.读(), env.楼.length - 1);
  const 初 = 查();
  assert.equal(初.动作.find(项 => 项.类型 === '练习').解锁, true);
  assert.equal(初.可练习.map(项 => 项.编号).join(','), 'fire.ball,training.guard,training.firstaid');
  const 预 = env.api.技能外勤预览(env.读(), 初.票据, '练习', 'fire.ball');
  assert.equal(预.原因.length, 0);
  assert.equal(预.分钟, 120);
  assert.equal(预.灵气成本, 0);
  assert.equal(预.目标, 'fire.ball');
  assert.notEqual(env.api.技能外勤指纹(预), env.api.技能外勤指纹({ ...预, 目标: 'water.step' }));
  const 未解锁 = env.api.技能外勤预览(env.读(), 初.票据, '练习', 'fire.flameguard');
  assert.ok(未解锁.原因.some(原因 => 原因.includes('已解锁')));
  assert.throws(() => env.api.技能外勤执行(初.票据, '练习', env.api.技能外勤指纹(预), 'water.step'), /请选择/);
  const 楼数 = env.楼.length;
  await env.api.技能外勤执行(初.票据, '练习', env.api.技能外勤指纹(预), 'fire.ball');
  const 后 = env.读();
  assert.equal(后.人物[主].实力._技能进度['fire.ball'].经验, 2);
  assert.equal(后.记录.技能外勤.目标, 'fire.ball');
  assert.ok(后.记录.技能外勤.事实.includes('+0.2 点'));
  assert.equal(后.人物[主].能力池.灵气值, 20);
  assert.equal(env.楼.length, 楼数, '练习不创建额外楼层');
  assert.throws(() => env.api.技能外勤执行(初.票据, '练习', env.api.技能外勤指纹(预), 'fire.ball'), /状态已变化/);
  const 篡改 = { stat_data: structuredClone(后) };
  篡改.stat_data.人物[主].实力._技能进度['fire.ball'].经验 = 3000;
  env.api.结算(篡改, 后);
  assert.equal(篡改.stat_data.人物[主].实力._技能进度['fire.ball'].经验, 2);
});

test('战外练习副异能招式按自己的低速系数累计，旧票据不可重放', async () => {
  const s = Object.assign(状态(), { 全局: { 当前路线: 主, 结构版本: 2 } });
  Object.assign(s.人物[主].能力池, { 灵气值: 20, 体力: 50, 灵气上限: 50 });
  s.人物[主].生存 = { 饱食度: 100, 水分: 100, 理智: 100 };
  Object.assign(s.人物[主].实力, { 阶位: 1, 主异能: { 系别ID: 'fire', 品级: 'D' }, 副异能: { 寒冰: { 系别ID: 'ice', 品级: 'D' } } });
  s.聚落.建筑系统.最后结算日 = 500;
  s.世界.天数 = 97;
  const env = 环境(s), 初 = env.api.技能外勤查看(env.读(), env.楼.length - 1);
  const 冰棱 = 初.可练习.find(项 => 项.编号 === 'ice.shard');
  assert.ok(冰棱);
  assert.equal(冰棱.熟练.名称, '入门');
  const 预 = env.api.技能外勤预览(env.读(), 初.票据, '练习', 'ice.shard');
  assert.equal(预.原因.length, 0);
  assert.equal(预.经验系数, 0.8);
  await env.api.技能外勤执行(初.票据, '练习', env.api.技能外勤指纹(预), 'ice.shard');
  const 后 = env.读();
  assert.equal(后.人物[主].实力._技能进度['ice.shard'].经验, 1);
  assert.equal(后.人物[主].实力._技能进度['fire.ball'], undefined);
  assert.ok(后.记录.技能外勤.事实.includes('+0.1 点'));
  assert.throws(() => env.api.技能外勤执行(初.票据, '练习', env.api.技能外勤指纹(预), 'ice.shard'), /状态已变化/);
  assert.equal(env.读().人物[主].实力._技能进度['ice.shard'].经验, 1);
});

test('欲系战外练习拟态只写独立进度，票据绑定来源与进度键', async () => {
  const s = Object.assign(状态(), { 全局: { 当前路线: 主, 结构版本: 2, 欲系觉醒者: [主] } });
  Object.assign(s.人物[主].能力池, { 灵气值: 20, 体力: 50, 灵气上限: 50 });
  s.人物[主].生存 = { 饱食度: 100, 水分: 100, 理智: 100 };
  Object.assign(s.人物[主].实力, { 阶位: 1, 主异能: { 系别ID: 'desire', 品级: 'D' }, 副异能: {},
    _技能进度: { 'fire.ball': { 经验: 600 }, '拟态:fire.ball': { 经验: 100 } } });
  s.聚落.建筑系统.最后结算日 = 500;
  s.世界.天数 = 97;
  const env = 环境(s), 初 = env.api.技能外勤查看(env.读(), env.楼.length - 1);
  const 火球 = 初.可练习.find(项 => 项.编号 === 'fire.ball');
  assert.ok(火球);
  assert.equal(火球.来源, '拟态');
  assert.equal(火球.进度键, '拟态:fire.ball');
  assert.equal(初.可练习.filter(项 => 项.编号 === 'fire.ball').length, 1);
  const 预 = env.api.技能外勤预览(env.读(), 初.票据, '练习', 'fire.ball');
  assert.equal(预.原因.length, 0);
  assert.equal(预.目标来源, '拟态');
  assert.equal(预.进度键, '拟态:fire.ball');
  assert.equal(预.经验系数, 1);
  assert.notEqual(env.api.技能外勤指纹(预), env.api.技能外勤指纹({ ...预, 进度键: 'fire.ball' }));
  await env.api.技能外勤执行(初.票据, '练习', env.api.技能外勤指纹(预), 'fire.ball');
  const 后 = env.读();
  assert.equal(后.人物[主].实力._技能进度['拟态:fire.ball'].经验, 102);
  assert.equal(后.人物[主].实力._技能进度['fire.ball'].经验, 600);
  assert.equal(后.记录.技能外勤.目标, 'fire.ball');
  assert.ok(后.记录.技能外勤.事实.includes('+0.2 点'));
  assert.throws(() => env.api.技能外勤执行(初.票据, '练习', env.api.技能外勤指纹(预), 'fire.ball'), /状态已变化/);
});

test('治疗和凝水按固定价回血产水，凝水进入当前主角的随身库存', () => {
  const { api, 读 } = 环境();
  const s = 状态();
  s.全局.结构版本 = 2;
  s.人物[主].生存 = { 饱食度: 100, 水分: 100, 理智: 100 };
  Object.assign(s.人物[主].能力池, { 生命: 84, 生命上限: 100, 灵气值: 20, 灵气上限: 50, 体力: 50 });
  s.人物[主].实力.主异能 = { 名称: '生命', 系别: '治愈', 小系: '生命', 品级: 'D' };
  // 该用例只验证纯计算，提交路径由上一个用例覆盖。
  const 预 = api.技能外勤预览(s, undefined, '治疗');
  assert.ok(预.原因.some(原因 => 原因.includes('最新助手楼层')));
  const 计算 = api.技能外勤计算(s, '治疗', { ...预, 原因: [] });
  assert.ok(计算.人物[主].能力池.生命 > 84);
  assert.equal(计算.人物[主].能力池.灵气值, 20 - 预.灵气成本);
  s.人物[主].实力.主异能 = { 名称: '火', 系别: '元素', 小系: '火', 品级: 'D' };
  const 火预 = api.技能外勤预览(s, undefined, '凝水');
  assert.ok(火预.原因.some(原因 => 原因.includes('尚未解锁')));
  s.人物[主].实力.主异能 = { 名称: '清溪水', 系别: '水', 小系: '水', 品级: 'D' };
  Object.assign(s.人物[主].能力池, { 灵气值: 50 });
  const 水预 = api.技能外勤预览(s, undefined, '凝水');
  const 水 = api.技能外勤计算(s, '凝水', { ...水预, 原因: [] });
  const 新水 = Object.values(水.物资.库存).find(项 => 项.名称 === '凝水');
  assert.ok(新水);
  assert.equal(新水.归属, 主);
  assert.equal(新水.数量, 9);
  assert.equal(Object.values(s.物资.库存).some(项 => 项.名称 === '凝水'), false);
});

test('恢复时长、标准灵气比例、理智与凝水产水表按批准数值增长', () => {
  const s = 状态(), 人 = s.人物[主];
  const { api } = 环境(s);
  s.全局.结构版本 = 2;
  Object.assign(人.生存, { 理智: 50, 饱食度: 100, 水分: 100 });
  Object.assign(人.能力池, { 生命: 84, 灵气值: 0, 灵气上限: 68 });
  Object.assign(人.实力, { 阶位: 4, 主异能: { 名称: '清溪水', 品级: 'D', 系别: '水', 小系: '水' } });
  const 算 = (动作, 额 = {}) => {
    const 预 = { ...api.技能外勤预览(s, undefined, 动作), ...额 };
    return { 预, 后: api.技能外勤计算(s, 动作, { ...预, 原因: [] }) };
  };
  for (const [动作, 分钟, 灵气] of [['调息', 30, 7], ['打坐', 120, 17], ['安全休息', 240, 34], ['睡眠', 480, 68]]) {
    const { 预, 后 } = 算(动作);
    assert.equal(预.分钟, 分钟);
    assert.equal(后.人物[主].能力池.灵气值, 灵气);
    assert.equal(后.人物[主].能力池.生命, 84, '恢复灵气不附赠治疗');
  }
  assert.equal(算('治疗').后.人物[主].能力池.生命, 98);
  assert.equal(算('治疗').后.人物[主].能力池.灵气值, 0);
  for (const [阶, 理智] of [[2, 60], [6, 68], [10, 70]]) {
    Object.assign(人.实力, { 阶位: 阶, 主异能: { 名称: '澄心', 品级: 'D', 系别: '精神', 小系: '精神' } });
    assert.equal(算('安神').预.安神量, 理智 - 50);
  }
  const 预期 = [6, 9, 13, 18, 25, 35, 42, 49, 56, 63];
  Object.assign(人.实力, { 主异能: { 名称: '清溪水', 品级: 'D', 系别: '水', 小系: '水' } });
  for (const [索引, 数量] of 预期.entries()) {
    Object.assign(人.能力池, { 灵气值: 99 });
    Object.assign(人.实力, { 阶位: 索引 + 1 });
    const { 预, 后 } = 算('凝水');
    assert.equal(预.分钟, 60);
    assert.equal(预.灵气成本, Math.ceil(开局阶位数值(索引 + 1).池.灵气上限 * 0.25));
    assert.equal(预.产物数量, 数量);
    const 水 = Object.values(后.物资.库存).find(项 => 项.名称 === '凝水');
    assert.equal(水.数量, 数量);
    assert.equal(水.归属, 主);
    assert.equal(水.位置, '随身');
  }
});

test('净水只转换本人随身且明确标记污染的饮用水，扣灵气耗时并保留总量', async () => {
  const s = Object.assign(状态(), { 全局: { 当前路线: 主, 结构版本: 2 } });
  Object.assign(s.人物[主].能力池, { 灵气值: 50, 灵气上限: 50, 生命: 100, 生命上限: 100, 体力: 50 });
  s.人物[主].生存 = { 饱食度: 100, 水分: 100, 理智: 100 };
  Object.assign(s.人物[主].实力, { 阶位: 1, 主异能: { 名称: '清溪水', 系别: '水', 小系: '水', 品级: 'D' }, 副异能: {} });
  s.物资.库存 = {
    污水: { 名称: '脏瓶水', 分类: '饮水', 归属: 主, 位置: '随身', 数量: 2, 单位: '瓶', 重量: 0.5, 阶位: 1, 品质: '白', 污染: true },
    饮水: { 名称: '瓶装水', 分类: '饮水', 归属: 主, 位置: '随身', 数量: 3, 单位: '瓶', 重量: 0.5 },
    他人物资: { 名称: '营地污水', 分类: '饮水', 归属: '同行队友', 位置: '随身', 数量: 5, 单位: '桶', 重量: 1, 污染: true },
  };
  s.聚落.建筑系统.最后结算日 = 500;
  s.世界.天数 = 97;
  const env = 环境(s), 初 = env.api.技能外勤查看(env.读(), env.楼.length - 1);
  assert.equal(初.可净水.map(项 => 项.键).join(','), '污水', '干净水、他人污染水不能拿来净水');
  const 预 = env.api.技能外勤预览(env.读(), 初.票据, '净水', '污水');
  assert.equal(预.原因.length, 0);
  assert.equal(预.目标, '污水');
  assert.equal(预.净水量, 1);
  assert.equal(预.分钟, 30);
  assert.equal(预.灵气成本, 5);
  const 前键 = Object.keys(env.读().物资.库存);
  await env.api.技能外勤执行(初.票据, '净水', env.api.技能外勤指纹(预), '污水');
  const 后 = env.读(), 新水项 = Object.entries(后.物资.库存).find(([键]) => !前键.includes(键));
  assert.equal(后.物资.库存.污水.数量, 1);
  assert.equal(后.物资.库存.饮水.数量, 3, '干净水不会被误消耗');
  assert.equal(后.物资.库存.他人物资.数量, 5, '他人污染水不可动用');
  assert.ok(新水项, '只新增一份净化后的水');
  const [新键, 新水] = 新水项;
  assert.equal(新水.名称, '净水');
  assert.equal(新水.数量, 1);
  assert.equal(新水.单位, '瓶');
  assert.equal(新水.重量, 0.5);
  assert.equal(新水.污染, undefined);
  assert.equal(新水.归属, 主);
  assert.equal(新水.位置, '随身');
  assert.equal(后.人物[主].能力池.灵气值, 45);
  assert.equal(后.记录.技能外勤.动作, '净水');
  assert.equal(后.记录.技能外勤.目标, '污水');
  assert.ok(后.记录.技能外勤.事实.includes('净化了一份随身污染水'), 后.记录.技能外勤.事实);
  assert.throws(() => env.api.技能外勤执行(初.票据, '净水', env.api.技能外勤指纹(预), '他人物资'), /状态已变化/);
  const 新票 = env.api.技能外勤查看(后, env.楼.length - 1).票据;
  const 他预 = env.api.技能外勤预览(后, 新票, '净水', '他人物资');
  assert.ok(他预.原因.some(原因 => 原因.includes('请选择')));
  assert.throws(() => env.api.技能外勤执行(新票, '净水', env.api.技能外勤指纹(他预), '他人物资'), /请选择/);
  const 净预 = env.api.技能外勤预览(后, 新票, '净水', '饮水');
  assert.ok(净预.原因.some(原因 => 原因.includes('请选择')));
  assert.throws(() => env.api.技能外勤执行(新票, '净水', env.api.技能外勤指纹(净预), '饮水'), /请选择/);
  assert.equal(env.读().物资.库存[新键].数量, 1, '无效目标不会产生额外净水');
});

test('安全休息与睡眠只在当前安全聚落生效，聚落外不扣时间也不回复灵气', async () => {
  const 外 = 状态();
  Object.assign(外, { 全局: { 当前路线: 主, 结构版本: 2 } });
  Object.assign(外.人物[主].能力池, { 灵气值: 0, 灵气上限: 68 });
  Object.assign(外.人物[主].生存, { 饱食度: 100, 水分: 100 });
  Object.assign(外.世界, { 当前地点: '城外营地' });
  外.人物[主].位置 = '城外营地';
  外.聚落.建筑系统.最后结算日 = 500;
  外.世界.天数 = 97;
  const 野 = 环境(外), 野初 = 野.api.技能外勤查看(野.读(), 野.楼.length - 1);
  for (const 动作 of ['安全休息', '睡眠']) {
    const 预 = 野.api.技能外勤预览(野.读(), 野初.票据, 动作);
    assert.ok(预.原因.some(原因 => 原因.includes('安全聚落')), `${动作}在聚落外应被拦截`);
    assert.throws(() => 野.api.技能外勤执行(野初.票据, 动作, 野.api.技能外勤指纹(预)), /安全聚落/);
    assert.equal(野.读().人物[主].能力池.灵气值, 0);
    assert.equal(野.读().世界.时间, 外.世界.时间);
  }
  const 内 = 状态();
  Object.assign(内, { 全局: { 当前路线: 主, 结构版本: 2 } });
  Object.assign(内.人物[主].能力池, { 灵气值: 0, 灵气上限: 68 });
  Object.assign(内.人物[主].生存, { 饱食度: 100, 水分: 100 });
  内.聚落.建筑系统.最后结算日 = 500;
  内.世界.天数 = 97;
  const 家 = 环境(内), 家初 = 家.api.技能外勤查看(家.读(), 家.楼.length - 1);
  const 预 = 家.api.技能外勤预览(家.读(), 家初.票据, '安全休息');
  assert.equal(预.原因.length, 0);
  await 家.api.技能外勤执行(家初.票据, '安全休息', 家.api.技能外勤指纹(预));
  assert.equal(家.读().人物[主].能力池.灵气值, Math.round(预.标准灵气上限 * 0.5));
});

test('安全休息、睡眠、演练与传承研读不被眼前的未应遭遇穿透，离开现场或处理后才可继续', async () => {
  const 有敌 = 状态();
  Object.assign(有敌.人物[主].能力池, { 灵气值: 0, 灵气上限: 68 });
  Object.assign(有敌.人物[主].生存, { 饱食度: 100, 水分: 100 });
  有敌.聚落.建筑系统.最后结算日 = 500;
  有敌.世界.天数 = 97;
  有敌.世界.地图 = { 古塔: { 类型: '遗迹', 状态: '已探索', 灵气浓度: '普通', 发现天数: 1, 最后到访天数: 2 } };
  有敌.记录 = { 遭遇: { 当前: { 地点: '山河基地', 状态: '遭遇', 对手: { 人物键: '' }, 来源: '剧情', 楼层: 0, 页: 0, 证据: '裂爪兽挡在门口。' } } };
  const 现场 = 环境(有敌), 初 = 现场.api.技能外勤查看(现场.读(), 现场.楼.length - 1);
  for (const 动作 of ['安全休息', '睡眠']) {
    const 预 = 现场.api.技能外勤预览(现场.读(), 初.票据, 动作);
    assert.ok(预.原因.some(原因 => 原因.includes('尚未应对的遭遇')), `${动作}不能无视眼前的遭遇`);
    assert.throws(() => 现场.api.技能外勤执行(初.票据, 动作, 现场.api.技能外勤指纹(预)), /尚未应对的遭遇/);
    assert.equal(现场.读().人物[主].能力池.灵气值, 0);
    assert.equal(现场.读().世界.时间, 有敌.世界.时间);
  }
  const 演练 = 现场.api.技能外勤预览(现场.读(), 初.票据, '练习', 'fire.ball');
  assert.ok(演练.原因.some(原因 => 原因.includes('尚未应对的遭遇')));
  assert.throws(() => 现场.api.技能外勤执行(初.票据, '练习', 现场.api.技能外勤指纹(演练), 'fire.ball'), /尚未应对的遭遇/);
  assert.equal(现场.读().人物[主].实力._技能进度, undefined);
  const 传票 = 现场.api.技能传承查看(现场.读(), 现场.楼.length - 1).票据;
  const 研读 = 现场.api.技能传承预览(现场.读(), 传票, 'legacy.bloodburn|遗迹:古塔');
  assert.ok(研读.原因.some(原因 => 原因.includes('尚未应对的遭遇')));
  assert.throws(() => 现场.api.技能传承执行(传票, 'legacy.bloodburn|遗迹:古塔', 现场.api.技能传承指纹(研读)), /尚未应对的遭遇/);
  assert.equal(现场.读().人物[主].实力._传承技能, undefined);
  const 别处 = structuredClone(有敌);
  别处.记录.遭遇.当前.地点 = '城外营地';
  const 邻 = 环境(别处);
  assert.equal(邻.api.技能外勤预览(邻.读(), 邻.api.技能外勤查看(邻.读(), 1).票据, '安全休息').原因.length, 0);
  const 处理完 = structuredClone(有敌);
  处理完.记录.遭遇.当前.状态 = '倒地';
  const 安 = 环境(处理完), 安初 = 安.api.技能外勤查看(安.读(), 安.楼.length - 1);
  const 预 = 安.api.技能外勤预览(安.读(), 安初.票据, '睡眠');
  assert.equal(预.原因.length, 0);
  await 安.api.技能外勤执行(安初.票据, '睡眠', 安.api.技能外勤指纹(预));
  assert.equal(安.读().人物[主].能力池.灵气值, 68);
});

test('聚落外的危险场景不能演练招式或刷取固定训练，凝水仍可正常使用', async () => {
  const 外 = 状态();
  Object.assign(外, { 全局: { 当前路线: 主, 结构版本: 2 } });
  Object.assign(外.人物[主].能力池, { 灵气值: 99, 灵气上限: 68 });
  Object.assign(外.世界, { 当前地点: '城外营地' });
  外.人物[主].位置 = '城外营地';
  外.聚落.建筑系统.最后结算日 = 500;
  外.世界.天数 = 97;
  const 野 = 环境(外), 初 = 野.api.技能外勤查看(野.读(), 野.楼.length - 1);
  for (const 目标 of ['fire.ball', 'training.guard']) {
    const 预 = 野.api.技能外勤预览(野.读(), 初.票据, '练习', 目标);
    assert.ok(预.原因.some(原因 => 原因.includes('安全聚落')), `${目标}在聚落外不能演练`);
    assert.throws(() => 野.api.技能外勤执行(初.票据, '练习', 野.api.技能外勤指纹(预), 目标), /安全聚落/);
    assert.equal(野.读().人物[主].实力._技能进度, undefined);
    assert.equal(野.读().世界.时间, 外.世界.时间);
  }
  Object.assign(野.读().人物[主].实力, { 主异能: { 名称: '清溪水', 品级: 'D', 系别ID: 'water', 系别: '水', 小系: '水' } });
  const 水 = 野.api.技能外勤预览(野.读(), 初.票据, '凝水');
  assert.equal(水.原因.length, 0, JSON.stringify(水.原因));
});

test('治疗清除轻度感染，四阶净化清除重度感染或压制濒死恶化且不可叠加', () => {
  const s = 状态(), 人 = s.人物[主], { api } = 环境(s);
  Object.assign(人.实力, { 阶位: 4, 主异能: { 名称: '生命', 品级: 'D', 系别: '治愈', 系别ID: 'heal', 小系: '生命' } });
  Object.assign(人.能力池, { ...开局阶位数值(4).池, 生命: 80, 灵气值: 50 });
  Object.assign(人.生存, { 饱食度: 100, 水分: 100, 理智: 100, 感染度: 35 });
  const 原因 = 预 => 预.原因.filter(项 => !项.includes('最新助手楼层'));
  const 查 = () => api.技能外勤查看(s, -1);
  const 轻预 = api.技能外勤预览(s, undefined, '治疗');
  assert.equal(原因(轻预).length, 0, JSON.stringify(原因(轻预)));
  const 轻后 = api.技能外勤计算(s, '治疗', { ...轻预, 原因: [] });
  assert.equal(轻后.人物[主].能力池.生命, 80 + 轻预.治疗量);
  assert.equal(轻后.人物[主].生存.感染度, 0);
  assert.match(轻后.记录.技能外勤.事实, /清除了 35 点感染/);
  s.人物[主].能力池.灵气值 = 50;
  s.人物[主].能力池.生命 = 80;
  s.人物[主].生存.感染度 = 60;
  assert.equal(查().动作.find(项 => 项.类型 === '净化')?.解锁, true);
  const 重预 = api.技能外勤预览(s, undefined, '净化');
  assert.equal(原因(重预).length, 0, JSON.stringify(原因(重预)));
  assert.equal(重预.分钟, 30);
  assert.equal(重预.灵气成本, Math.ceil(开局阶位数值(4).池.灵气上限 * .1));
  assert.equal(重预.净化量, 60);
  assert.equal(重预.压制感染, false);
  const 重后 = api.技能外勤计算(s, '净化', { ...重预, 原因: [] });
  assert.equal(重后.人物[主].生存.感染度, 0);
  assert.equal(重后.人物[主].能力池.灵气值, 50 - 重预.灵气成本);
  assert.equal(重后.人物[主].生存.感染压制, undefined);
  const 压制前 = structuredClone(s);
  Object.assign(压制前.人物[主].生存, { 感染度: 90, 感染压制: undefined });
  const 压预 = api.技能外勤预览(压制前, undefined, '净化');
  assert.equal(原因(压预).length, 0, JSON.stringify(原因(压预)));
  assert.equal(压预.净化量, 0);
  assert.equal(压预.压制感染, true);
  const 压后 = api.技能外勤计算(压制前, '净化', { ...压预, 原因: [] });
  assert.equal(压后.人物[主].生存.感染度, 90);
  assert.equal(压后.人物[主].生存.感染压制, true);
  assert.match(压后.记录.技能外勤.事实, /压制/);
  assert.ok(api.技能外勤预览(压后, undefined, '净化').原因.some(项 => /不能叠加/.test(项)));
  const 七阶 = structuredClone(压制前);
  delete 七阶.人物[主].生存.感染压制;
  Object.assign(七阶.人物[主].实力, { 阶位: 7 });
  Object.assign(七阶.人物[主].能力池, { ...开局阶位数值(7).池, 灵气值: 90, 生命: 100 });
  const 七预 = api.技能外勤预览(七阶, undefined, '净化');
  assert.equal(原因(七预).length, 0, JSON.stringify(原因(七预)));
  assert.equal(七预.净化量, 30);
  assert.equal(七预.压制感染, false);
  const 七后 = api.技能外勤计算(七阶, '净化', { ...七预, 原因: [] });
  assert.equal(七后.人物[主].生存.感染度, 60);
  assert.equal(七后.人物[主].生存.感染压制, undefined);
  Object.assign(s.人物[主].生存, { 感染度: 100 });
  assert.ok(api.技能外勤预览(s, undefined, '净化').原因.some(项 => /无法逆转/.test(项)));
  const 一阶 = structuredClone(s);
  Object.assign(一阶.人物[主].实力, { 阶位: 1 });
  Object.assign(一阶.人物[主].能力池, { ...开局阶位数值(1).池, 生命: 30, 灵气值: 40 });
  Object.assign(一阶.人物[主].生存, { 感染度: 50 });
  assert.equal(api.技能外勤查看(一阶, -1).动作.find(项 => 项.类型 === '净化')?.解锁, false);
  const 一治预 = api.技能外勤预览(一阶, undefined, '治疗');
  assert.equal(原因(一治预).length, 0, JSON.stringify(原因(一治预)));
  const 一治后 = api.技能外勤计算(一阶, '治疗', { ...一治预, 原因: [] });
  assert.equal(一治后.人物[主].生存.感染度, 50, '低阶治疗不能清除重度感染');
});

test('四阶净化压制只由下一次跨日结算消耗一次', async () => {
  const s = 状态(), 人 = s.人物[主];
  Object.assign(人.实力, { 阶位: 4, 主异能: { 名称: '生命', 品级: 'D', 系别: '治愈', 系别ID: 'heal', 小系: '生命' } });
  Object.assign(人.能力池, { ...开局阶位数值(4).池, 生命: 120, 灵气值: 60 });
  Object.assign(人.生存, { 饱食度: 100, 水分: 100, 理智: 80, 感染度: 90 });
  Object.assign(s.世界, { 时间: '23:50', 天数: 97 });
  s.聚落.建筑系统.最后结算日 = 500;
  const env = 环境(s), 初 = env.api.技能外勤查看(env.读(), env.楼.length - 1);
  const 预 = env.api.技能外勤预览(env.读(), 初.票据, '净化');
  assert.equal(预.原因.length, 0, JSON.stringify(预.原因));
  await env.api.技能外勤执行(初.票据, '净化', env.api.技能外勤指纹(预));
  const 后 = env.读();
  assert.equal(后.世界.天数, 98);
  assert.equal(后.世界.时间, '00:20');
  assert.equal(后.人物[主].能力池.灵气值, 60 - 预.灵气成本);
  assert.equal(后.人物[主].生存.感染度, 90, '压制者当天不会自然加重');
  assert.equal(后.人物[主].生存.理智, 80, '压制者当天不承受感染侵蚀');
  assert.equal(后.人物[主].生存.感染压制, undefined, '跨日结算消费压制标记');
  env.楼.at(-1).data.stat_data.世界.时间 = '23:40';
  const 次日 = env.api.技能外勤查看(env.读(), env.楼.length - 1);
  const 调预 = env.api.技能外勤预览(env.读(), 次日.票据, '调息');
  assert.equal(调预.原因.length, 0, JSON.stringify(调预.原因));
  await env.api.技能外勤执行(次日.票据, '调息', env.api.技能外勤指纹(调预));
  const 再后 = env.读();
  assert.equal(再后.世界.天数, 99);
  assert.ok(再后.人物[主].生存.感染度 > 90, '压制标记不能被重复消费');
  assert.ok(再后.人物[主].生存.理智 < 80);
});

test('战外行动与研读不得跨过灵气冲击，恰好到达冲击时刻也不能借此取得完整收益', () => {
  const s = 状态();
  Object.assign(s.开局, { 时间点: '陨石当天', 灵气冲击已发生: false });
  Object.assign(s.世界, { 天数: 1, 时间: '11:20' });
  const env = 环境(s), 初 = env.api.技能外勤查看(env.读(), env.楼.length - 1);
  const 预 = env.api.技能外勤预览(env.读(), 初.票据, '调息');
  assert.equal(预.时钟.时间, '11:50');
  assert.ok(预.原因.some(项 => 项.includes('灵气冲击')));
  assert.throws(() => env.api.技能外勤执行(初.票据, '调息', env.api.技能外勤指纹(预)), /灵气冲击/);
  assert.equal(env.读().世界.时间, '11:20');
  assert.equal(env.读().人物[主].能力池.灵气值, 20);

  const 传承状态 = 状态();
  Object.assign(传承状态.开局, { 时间点: '陨石当天', 灵气冲击已发生: false });
  Object.assign(传承状态.世界, { 天数: 1, 时间: '10:15' });
  传承状态.记录.搜刮点 = { 现场: { 名称: '残破碑室', 地点: '山河基地', 风险: '低', 已打开: true, 物品: [] } };
  const 传承环境 = 环境(传承状态), 查 = 传承环境.api.技能传承查看(传承环境.读(), 传承环境.楼.length - 1);
  const 研读 = 传承环境.api.技能传承预览(传承环境.读(), 查.票据, 'legacy.bloodburn|搜刮点:现场');
  assert.equal(研读.时钟.时间, '12:15');
  assert.ok(研读.原因.some(项 => 项.includes('灵气冲击')));
  assert.throws(() => 传承环境.api.技能传承执行(查.票据, 'legacy.bloodburn|搜刮点:现场', 传承环境.api.技能传承指纹(研读)), /灵气冲击/);
  assert.equal(传承环境.读().人物[主].实力._传承技能, undefined);
  assert.equal(传承环境.读().世界.时间, '10:15');

  const 冲击后 = structuredClone(s);
  Object.assign(冲击后.开局, { 时间点: '陨石当天', 灵气冲击已发生: true });
  Object.assign(冲击后.世界, { 天数: 1, 时间: '11:50' });
  const 后环境 = 环境(冲击后), 后查看 = 后环境.api.技能外勤查看(后环境.读(), 后环境.楼.length - 1);
  assert.equal(后环境.api.技能外勤预览(后环境.读(), 后查看.票据, '调息').原因.length, 0);
});

function 觉醒前() {
  const s = 状态();
  s.全局.结构版本 = 2;
  s.人物[主].实力 = { 阶位: 0, 修炼进度: 0, 主异能: { 系别ID: '', 品级: 'F' }, 副异能: {} };
  s.人物[主].能力池 = structuredClone(开局阶位数值(0).池);
  s.开局.灵气冲击已发生 = false;
  s.开局.时间点 = '陨石当天';
  s.世界.天数 = 1;
  s.世界.时间 = '10:00';
  return s;
}

test('首次觉醒只接受冲击现场的标准身份；不在现场或越权候选连同阶位资源一起还原', () => {
  const { api } = 环境(), 前 = 觉醒前();
  const 足前 = () => structuredClone(前);
  const 合法后 = () => {
    const s = 足前();
    s.开局.灵气冲击已发生 = true;
    s.世界.时间 = '11:50';
    s.人物[主].实力.阶位 = 1;
    s.人物[主].实力.主异能 = { 名称: '寒冰', 品级: 'F' };
    s.人物[主].能力池 = structuredClone(开局阶位数值(1).池);
    return s;
  };
  const 现场 = 合法后();
  api.恢复受保护(现场, 前);
  api.触发灵气冲击(现场);
  api.投影首醒身份(现场, 前);
  assert.equal(现场.人物[主].实力.主异能.系别ID, 'ice');
  assert.equal(现场.人物[主].实力.阶位, 1);
  assert.equal(api.读取觉醒技能(现场.人物[主], 主, []).filter(项 => 项.已解锁).length, 1);

  const 越前 = 合法后();
  越前.开局.灵气冲击已发生 = false;
  越前.世界.时间 = '10:00';
  api.恢复受保护(越前, 前);
  assert.equal(越前.人物[主].实力.主异能.系别ID, 'ice', '保护层仅暂存合法标准候选');
  api.投影首醒身份(越前, 前);
  assert.equal(越前.人物[主].实力.阶位, 0);
  assert.equal(越前.人物[主].实力.主异能.系别ID, '');
  assert.deepEqual({ ...越前.人物[主].能力池 }, { ...前.人物[主].能力池 });

  const 越权 = 合法后();
  越权.人物[主].实力.主异能 = { 系别ID: 'desire', 品级: '神阶' };
  api.恢复受保护(越权, 前);
  api.投影首醒身份(越权, 前);
  assert.equal(越权.人物[主].实力.阶位, 0);
  assert.equal(越权.人物[主].实力.主异能.系别ID, '');

  const 已醒 = 合法后();
  api.恢复受保护(已醒, 前);
  const 改系 = structuredClone(已醒);
  改系.人物[主].实力.阶位 = 2;
  改系.人物[主].实力.主异能 = { 系别ID: 'fire', 品级: 'F' };
  api.恢复受保护(改系, 已醒);
  api.投影首醒身份(改系, 已醒);
  assert.equal(改系.人物[主].实力.主异能.系别ID, 'ice');
});

test('首次觉醒按钮只写标准目录，原地按一阶标准初始化并核销旧票据', async () => {
  const 前 = 觉醒前(), 现场 = structuredClone(前);
  现场.开局.灵气冲击已发生 = true;
  现场.世界.时间 = '11:50';
  现场.人物[主].实力.技能 = { '模型自填': { 名称: '禁招', 伤害: 999 } };
  const env = 环境(现场);
  env.楼[0].data.stat_data = 前;
  const 查 = env.api.技能觉醒查看(env.读(), 1);
  assert.equal(查.原因.length, 0);
  assert.equal(查.选项.length, 12, '未获欲系资格不显示欲系');
  assert.ok(查.选项.every(项 => 项.系别ID !== 'desire'));
  assert.equal(查.选项.find(项 => 项.系别ID === 'ice').名称, '冰');
  const 预 = env.api.技能觉醒预览(env.读(), 查.票据, 'ice');
  assert.equal(预.原因.length, 0);
  await env.api.技能觉醒执行(查.票据, 'ice', env.api.技能觉醒指纹(预));
  const 后 = env.读(), 人 = 后.人物[主];
  assert.equal(人.实力.阶位, 1);
  assert.equal(人.实力.主异能.系别ID, 'ice');
  assert.equal(人.实力.主异能.品级, 'F');
  assert.deepEqual({ ...人.能力池 }, { ...开局阶位数值(1).池 });
  assert.equal(人.实力.五维.体质, 11);
  assert.equal(人.实力.技能, undefined);
  assert.equal(后.记录.技能觉醒.动作, '首次觉醒');
  assert.equal(后.记录.技能觉醒.楼层, 1);
  assert.equal(env.api.读取觉醒技能(人, 主, []).filter(项 => 项.已解锁).length, 1);
  assert.throws(() => 环境(后).api.技能觉醒执行(查.票据, 'ice', 环境(后).api.技能觉醒指纹(预)), /状态已变化/);
  assert.equal(env.api.技能觉醒查看(后, 1).选项.length, 0);
});

test('技能熟练按固定阈值投影，攻击事实只累计十分点且练习折半封顶', () => {
  assert.deepEqual([...觉醒熟练阈值], [0, 200, 600, 1500, 3000]);
  for (let 档 = 0; 档 < 觉醒熟练奖励.length; 档++) {
    const 经 = 觉醒熟练阈值[档];
    assert.equal(投影觉醒熟练(经).档位, 档);
    assert.equal(投影觉醒熟练(经).名称, 觉醒熟练奖励[档].名称);
    assert.equal(投影觉醒熟练(经).命中, 觉醒熟练奖励[档].命中);
    assert.equal(投影觉醒熟练(经).优惠, 觉醒熟练奖励[档].优惠);
    assert.equal(投影觉醒熟练(经).下一档, 觉醒熟练阈值[档 + 1]);
    if (档) assert.equal(投影觉醒熟练(经 - 1).档位, 档 - 1);
  }
  assert.equal(投影觉醒熟练(3000).下一档, undefined);
  assert.equal(投影觉醒熟练(觉醒熟练阈值.at(-1)).名称, '圆满');
  for (const 非数 of [undefined, null, NaN, Infinity, -10, '100']) {
    assert.equal(规范技能经验(非数), 0);
  }
  assert.equal(规范技能经验(2999.9), 2999);
  assert.equal(规范技能经验(99999), 3000);
  assert.equal(结算觉醒经验(1500, { 有效: false, 完成攻击: false }), 1500, '空放不得刷熟练');
  assert.equal(结算觉醒经验(1500, { 有效: false, 完成攻击: true }), 1502, '未命中完成攻击只计0.2点');
  assert.equal(结算觉醒经验(1500, { 有效: true, 完成攻击: true }), 1510, '有效命中计1点');
  assert.equal(结算觉醒经验(1500, { 有效: true, 完成攻击: true, 大成功: true }), 1520);
  assert.equal(结算觉醒经验(1500, { 有效: true, 完成攻击: true, 有效越阶: true }), 1520);
  assert.equal(结算觉醒经验(1500, { 有效: true, 完成攻击: true, 大成功: true, 有效越阶: true }), 1530);
  assert.equal(结算觉醒经验(1500, { 有效: false, 完成攻击: true, 大成功: true, 有效越阶: true }), 1502, '大成功与越阶仅在有效时奖励');
  assert.equal(结算觉醒经验(1500, { 有效: true, 练习: true }), 1502);
  assert.equal(结算觉醒经验(1500, { 有效: true, 完成攻击: true, 练习: true }), 1502, '练习按本次应得奖励的两成折算，不叠加两次');
  assert.equal(结算觉醒经验(1500, { 有效: true, 练习: true, 大成功: true, 有效越阶: true }), 1506, '练习按本次三分奖励的两成发得6十分点');
  assert.equal(结算觉醒经验(2999, { 有效: true, 完成攻击: true }), 3000);
  assert.equal(结算觉醒经验(1500, { 有效: true, 完成攻击: true, 大成功: false, 有效越阶: false }), 1510);
  assert.equal(折价觉醒消耗(20, 6), 19);
  assert.equal(折价觉醒消耗(20, 15), 17);
  assert.equal(折价觉醒消耗(20, 999), 17);
  assert.equal(折价觉醒消耗(20, -99), 20);
});

test('技能进度是独立整数数据，命中与优惠进入真实报价并随保存重开保留', () => {
  const s = 状态(), 人 = s.人物[主], { api } = 环境();
  s.全局.结构版本 = 2;
  Object.assign(人.实力, { 阶位: 11, 主异能: { 名称: '烈焰', 系别ID: 'fire', 小系: '火系', 品级: 'D' }, _技能进度: { 'fire.ball': { 经验: 600 } } });
  const 技能 = api.读取觉醒技能(人, 主, []);
  const 火球 = 技能.find(项 => 项.编号 === 'fire.ball');
  assert.equal(火球.熟练.名称, '精通');
  assert.equal(火球.熟练.命中, 4);
  assert.equal(火球.熟练.优惠, 6);
  assert.equal(api.觉醒技能战斗报价(火球).指定命中, 火球.命中 + 4);
  assert.equal(api.觉醒技能战斗报价(火球).体力, 折价觉醒消耗(火球.体力, 6));
  assert.equal(api.觉醒技能战斗报价(火球).灵气, 折价觉醒消耗(火球.灵气, 6));
  const 降幅 = 技能.map(项 => {
    const 基础 = api.觉醒技能战斗报价(项);
    const 满 = api.读取觉醒技能({ ...人, 实力: { ...人.实力, _技能进度: { [项.编号]: { 经验: 3000 } } } }, 主, []).find(它 => 它.编号 === 项.编号);
    return (基础.体力 + 基础.灵气) - (api.觉醒技能战斗报价(满).体力 + api.觉醒技能战斗报价(满).灵气);
  });
  assert.ok(降幅.some(值 => 值 > 0), '圆满折扣须在真实报价中降低至少一项消耗');
  const 前 = Schema.parse(JSON.parse(JSON.stringify(s)));
  assert.equal(前.人物[主].实力._技能进度['fire.ball'].经验, 600);
  const 当前 = { stat_data: structuredClone(前) };
  Object.assign(当前.stat_data.人物[主].实力._技能进度['fire.ball'], { 经验: 3000 });
  当前.stat_data.人物[主].实力._技能进度['fire.flameguard'] = { 经验: 3000 };
  api.结算(当前, 前);
  assert.equal(当前.stat_data.人物[主].实力._技能进度['fire.ball'].经验, 600, '模型不能重写已有熟练进度');
  assert.equal(当前.stat_data.人物[主].实力._技能进度['fire.flameguard'], undefined, '模型不能凭空授经验');
});

test('真实火球命中增加一次熟练并持久化，旧票据与AI改写都不能重复刷取', async () => {
  const s = 状态(), 人 = s.人物[主];
  s.全局.结构版本 = 2;
  Object.assign(人.实力, { 阶位: 1, 主异能: { 名称: '烈焰', 系别ID: 'fire', 小系: '火系', 品级: 'D' }, _技能进度: { 'fire.ball': { 经验: 1500 } } });
  const env = 环境(s);
  const 末 = () => env.读();
  const 查 = env.api.查看战斗(末(), env.楼.length - 1);
  assert.ok(查.票据, '应在全新遭遇前生成可执行票据');
  env.控制.骰点 = 50;
  assert.ok(查.对手.length);
  await env.api.开始战斗(查.票据, 查.对手[0].键);
  let 页 = env.api.查看战斗(末(), env.楼.length - 1);
  const 招 = 页.动作.find(项 => 项.键 === '觉醒技能:fire.ball');
  assert.ok(招);
  assert.equal(招.技能熟练, '大成');
  assert.equal(招.技能经验, 1500);
  assert.equal(招.技能下一档, 3000);
  await env.api.执行战斗回合(页.票据, 招.键);
  const 后 = 末();
  assert.equal(后.人物[主].实力._技能进度['fire.ball'].经验, 1510);
  assert.equal(后.战斗.战报[0].技能效果, true);
  const 旧票据 = 页.票据;
  await assert.rejects(() => env.api.执行战斗回合(旧票据, 招.键), /聊天或战斗回合已变化/);
  assert.equal(末().人物[主].实力._技能进度['fire.ball'].经验, 1510, '旧票据不得再结算');
  const 当前 = { stat_data: structuredClone(后) };
  Object.assign(当前.stat_data.人物[主].实力._技能进度['fire.ball'], { 经验: 3000 });
  env.api.结算(当前, 后);
  assert.equal(当前.stat_data.人物[主].实力._技能进度['fire.ball'].经验, 1510);
  const 重开 = Schema.parse(JSON.parse(JSON.stringify(后)));
  assert.equal(重开.人物[主].实力._技能进度['fire.ball'].经验, 1510);
});

test('固定训练可学格挡和急救；急救只收本人随身药品并一次扣除回血', async () => {
  const s = 状态();
  s.全局.结构版本 = 2;
  Object.assign(s.人物[主].能力池, { 生命: 50, 生命上限: 100, 灵气值: 20, 体力: 50 });
  Object.assign(s.人物[主].实力, { 阶位: 1, 主异能: { 名称: '烈焰', 系别ID: 'fire', 小系: '火系', 品级: 'D' }, _技能进度: {} });
  s.聚落.建筑系统.最后结算日 = 500;
  s.世界.天数 = 97;
  const 药 = (变化 = {}) => ({ 名称: '净白绷带', 分类: '药品', 位置: '随身', 归属: 主, 数量: 2, ...变化 });
  s.物资.库存 = { 绷带: 药(), 别人的药: 药({ 归属: '白露' }), 库房药: 药({ 位置: '山河基地' }), 干粮: 药({ 分类: '食物' }), 空药: 药({ 数量: 0 }) };
  const env = 环境(s), { api } = env, 查 = () => api.技能外勤查看(env.读(), env.楼.length - 1);
  const 初 = 查();
  assert.equal(初.固定训练.map(项 => `${项.编号}:${项.经验}:${项.已熟练}`).join(','), 'training.guard:0:false,training.firstaid:0:false');
  assert.equal(初.可急救.map(项 => 项.键).join(','), '绷带');
  const 早 = api.技能外勤预览(env.读(), 初.票据, '急救', '绷带');
  assert.ok(早.原因.some(项 => 项.includes('固定训练')));
  assert.throws(() => api.技能外勤执行(初.票据, '急救', api.技能外勤指纹(早), '绷带'), /固定训练/);
  assert.equal(env.读().人物[主].能力池.生命, 50);
  const 练 = api.技能外勤预览(env.读(), 初.票据, '练习', 'training.guard');
  assert.equal(练.原因.length, 0);
  assert.equal(练.分钟, 120);
  await api.技能外勤执行(初.票据, '练习', api.技能外勤指纹(练), 'training.guard');
  let 后 = env.读();
  assert.equal(后.人物[主].实力._技能进度['training.guard'].经验, 10, '固定训练一次给1.0点，不等同战斗练习0.2点');
  assert.match(后.记录.技能外勤.事实, /完成固定训练.*\+1\.0 点/);
  const 二 = 查(), 练二 = api.技能外勤预览(env.读(), 二.票据, '练习', 'training.firstaid');
  await api.技能外勤执行(二.票据, '练习', api.技能外勤指纹(练二), 'training.firstaid');
  后 = env.读();
  assert.equal(后.人物[主].实力._技能进度['training.firstaid'].经验, 10);
  assert.equal(后.人物[主].能力池.生命, 50);
  assert.equal(后.物资.库存.绷带.数量, 2);

  const 会 = 状态();
  会.全局.结构版本 = 2;
  Object.assign(会.人物[主].能力池, { 生命: 50, 生命上限: 100, 灵气值: 20, 体力: 50 });
  Object.assign(会.人物[主].实力, { 阶位: 1, 主异能: { 名称: '烈焰', 系别ID: 'fire', 小系: '火系', 品级: 'D' }, _技能进度: { 'training.firstaid': { 经验: 200 } } });
  会.聚落.建筑系统.最后结算日 = 500;
  会.世界.天数 = 97;
  会.物资.库存 = { 绷带: 药(), 别人的药: 药({ 归属: '白露' }), 库房药: 药({ 位置: '山河基地' }), 干粮: 药({ 分类: '食物' }), 空药: 药({ 数量: 0 }) };
  const 医 = 环境(会), 看 = () => 医.api.技能外勤查看(医.读(), 医.楼.length - 1);
  const 初医 = 看();
  assert.equal(初医.固定训练.find(项 => 项.编号 === 'training.firstaid').已熟练, true);
  assert.equal(初医.可急救.map(项 => 项.键).join(','), '绷带');
  const 救 = 医.api.技能外勤预览(医.读(), 初医.票据, '急救', '绷带');
  assert.equal(救.原因.length, 0);
  assert.equal(救.分钟, 15);
  assert.equal(救.急救量, 14);
  assert.equal(救.灵气成本, 0);
  assert.throws(() => 医.api.技能外勤执行(初医.票据, '急救', 医.api.技能外勤指纹(救), '别人的药'), /药品/);
  await 医.api.技能外勤执行(初医.票据, '急救', 医.api.技能外勤指纹(救), '绷带');
  const 救后 = 医.读();
  assert.equal(救后.人物[主].能力池.生命, 64);
  assert.equal(救后.物资.库存.绷带.数量, 1);
  assert.equal(救后.物资.库存['别人的药'].数量, 2);
  assert.equal(救后.记录.技能外勤.目标, '绷带');
  assert.match(救后.记录.技能外勤.事实, /回复 14 点生命/);
  assert.equal(Schema.parse(救后).记录.技能外勤.动作, '急救');
  assert.throws(() => 医.api.技能外勤执行(初医.票据, '急救', 医.api.技能外勤指纹(救), '绷带'), /已变化/);
  assert.equal(医.读().人物[主].能力池.生命, 64, '旧票据不能重复回血或扣药');
});

test('传承只接受已完成且在场来源并签发一次固定奖励，旧票据、伪造和未核验来源均不授技能', async () => {
  const s = 状态();
  s.全局.结构版本 = 2;
  Object.assign(s.人物[主].实力, { 阶位: 2, 主异能: { 名称: '烈焰', 系别ID: 'fire', 小系: '火系', 品级: 'D' }, _技能进度: {} });
  s.记录.搜刮点 = {
    现场: { 名称: '残破碑室', 地点: '山河基地', 风险: '低', 已打开: true, 物品: [] },
    未开: { 名称: '上锁石室', 地点: '山河基地', 风险: '低', 已打开: false, 物品: [] },
    远处: { 名称: '渡口旧柜', 地点: '旧渡口', 风险: '低', 已打开: true, 物品: [] },
  };
  s.世界.地图 = {
    古塔: { 类型: '遗迹', 状态: '已探索', 灵气浓度: '普通', 发现天数: 1, 最后到访天数: 2 },
    未勘: { 类型: '遗迹', 状态: '已知', 灵气浓度: '普通', 发现天数: 1, 最后到访天数: 2 },
    林地: { 类型: '资源区', 状态: '已探索', 灵气浓度: '普通', 发现天数: 1, 最后到访天数: 2 },
  };
  const 目录 = 读取传承技能目录();
  assert.equal(目录.length, 2);
  assert.deepEqual(目录.map(项 => 项.编号), ['legacy.bloodburn', 'legacy.breath']);
  assert.equal(计算觉醒技能(目录[0], 8, true).伤害 > 计算觉醒技能(目录[0], 2, true).伤害, true);
  assert.equal(计算觉醒技能(目录[0], 8, true).体力 > 计算觉醒技能(目录[0], 2, true).体力, true);
  assert.equal(读取觉醒技能(structuredClone(s.人物[主]), 主).some(项 => 项.系 === '传承'), false);
  const env = 环境(s), { api } = env, 查 = () => api.技能传承查看(env.读(), env.楼.length - 1);
  const 初 = 查();
  assert.equal(初.可研读.map(项 => 项.键).sort().join(','), 'legacy.bloodburn|搜刮点:现场,legacy.bloodburn|遗迹:古塔,legacy.breath|搜刮点:现场,legacy.breath|遗迹:古塔');
  const 早 = api.技能传承预览(env.读(), 初.票据, '搜刮点:未开');
  assert.ok(早.原因.some(项 => /来源/.test(项)));
  assert.throws(() => api.技能传承执行(初.票据, '搜刮点:未开', api.技能传承指纹(早)), /来源/);
  assert.equal(env.读().人物[主].实力._传承技能, undefined);
  const 远 = api.技能传承预览(env.读(), 初.票据, '搜刮点:远处');
  assert.ok(远.原因.some(项 => /来源/.test(项)));
  const 缺图 = api.技能传承预览(env.读(), 初.票据, '遗迹:未勘');
  assert.ok(缺图.原因.some(项 => /来源/.test(项)));
  const 预 = api.技能传承预览(env.读(), 初.票据, 'legacy.bloodburn|搜刮点:现场');
  assert.equal(预.原因.length, 0);
  assert.equal(预.分钟, 120);
  assert.equal(预.时钟.时间, '12:15');
  assert.throws(() => api.技能传承执行(初.票据, 'legacy.bloodburn|搜刮点:现场', api.技能传承指纹(缺图)), /预览已变化/);
  await api.技能传承执行(初.票据, 'legacy.bloodburn|搜刮点:现场', api.技能传承指纹(预));
  const 后 = env.读();
  assert.deepEqual(后.人物[主].实力._传承技能['legacy.bloodburn'], { 编号: 'legacy.bloodburn', 来源: '搜刮点:现场', 楼层: 1 });
  assert.equal(后.世界.时间, '12:15');
  assert.match(后.记录.技能传承.事实, /固定技能燃血术/);
  assert.equal(后.人物[主].能力池.灵气值, 20, '研读不消耗灵气');
  assert.equal(后.世界.地图.古塔.状态, '已探索', '研读只推进时钟，不覆盖地图');
  assert.equal(Object.keys(后.记录.搜刮点).length, 3, '研读只推进时钟，不覆盖搜刮点');
  const 学 = 读取觉醒技能(后.人物[主], 主).find(项 => 项.编号 === 'legacy.bloodburn');
  assert.equal(学.来源, '传承');
  assert.equal(学.已解锁, true);
  assert.ok(api.觉醒技能战斗报价(学), '学会的固定传承须自动进入正式战斗报价');
  assert.equal(Schema.parse(后).人物[主].实力._传承技能['legacy.bloodburn'].编号, 'legacy.bloodburn');
  const 二 = 查();
  assert.equal(二.原因.length, 0);
  assert.equal(二.可研读.length, 2, JSON.stringify({ 二, 地图: Object.keys(后.世界.地图 ?? {}), 搜刮点: Object.keys(后.世界.搜刮点 ?? {}) }));
  assert.equal(二.已学传承[0].名称, '燃血术');
  assert.throws(() => api.技能传承执行(初.票据, 'legacy.bloodburn|搜刮点:现场', api.技能传承指纹(预)), /已变化/);
  assert.equal(Object.keys(env.读().人物[主].实力._传承技能).length, 1);
  const 功预 = api.技能传承预览(env.读(), 二.票据, 'legacy.breath|遗迹:古塔');
  assert.equal(功预.原因.length, 0);
  assert.equal(功预.类型, '功法附技');
  assert.equal(功预.技能, '敛息诀');
  await api.技能传承执行(二.票据, 'legacy.breath|遗迹:古塔', api.技能传承指纹(功预));
  const 功后 = env.读();
  assert.deepEqual(功后.人物[主].实力._传承技能['legacy.breath'],
    { 编号: 'legacy.breath', 来源: '遗迹:古塔', 楼层: 1, 功法: '玄息归元功' });
  assert.equal(功后.世界.时间, '14:15');
  assert.equal(功后.世界.地图.古塔.状态, '已探索');
  assert.equal(Object.keys(功后.记录.搜刮点).length, 3);
  assert.equal(功后.人物[主].实力.功法, '玄息归元功');
  assert.deepEqual(功后.修炼.已学功法.玄息归元功, { 品级: 'C', 来源: '研读固定传承' });
  assert.equal(功后.修炼.功法品级, 'C');
  assert.equal(Schema.parse(功后).人物[主].实力._传承技能['legacy.breath'].功法, '玄息归元功');
  assert.equal(查().可研读.length, 0);
  const 附技 = 读取觉醒技能(功后.人物[主], 主).find(项 => 项.编号 === 'legacy.breath');
  assert.equal(附技.已解锁, true);
  assert.equal(附技.来源, '传承');
  assert.equal(附技.类型, '防御');
  assert.ok(api.觉醒技能战斗报价(附技));
  const 换功 = structuredClone(功后);
  换功.人物[主].实力.功法 = '其他功法';
  const 锁定 = 读取觉醒技能(换功.人物[主], 主).find(项 => 项.编号 === 'legacy.breath');
  assert.equal(锁定.已解锁, false);
  assert.match(锁定.锁定原因, /玄息归元功/);
  assert.equal(api.觉醒技能战斗报价(锁定), undefined);
  const 空 = 状态();
  空.全局.结构版本 = 2;
  Object.assign(空.人物[主].实力, { 阶位: 2, 主异能: { 名称: '烈焰', 系别ID: 'fire', 小系: '火系', 品级: 'D' } });
  const 改 = structuredClone(空);
  改.人物[主].实力._传承技能 = { 'legacy.bloodburn': { 编号: 'legacy.bloodburn', 来源: '伪造', 楼层: 1 },
    'legacy.breath': { 编号: 'legacy.breath', 来源: '伪造', 楼层: 1, 功法: '玄息归元功' } };
  api.结算({ stat_data: 改 }, 空);
  assert.equal(改.人物[主].实力._传承技能, undefined, 'AI 模型输出不能凭空授传承技能');
  const 改记录 = structuredClone(后);
  改记录.记录.技能传承.奖励 = 'legacy.free';
  api.结算({ stat_data: 改记录 }, 后);
  assert.equal(改记录.记录.技能传承.奖励, 'legacy.bloodburn');
});

test('剧情升阶只扩标准容量，忽略模型填满的当前值和体质，保留进度与经验', () => {
  const 前 = 状态();
  前.全局.结构版本 = 2;
  const 人 = 前.人物[主];
  Object.assign(人, { 能力池: { ...开局阶位数值(1).池 } });
  Object.assign(人.实力, { 阶位: 1, 五维: { ...开局阶位数值(1).五维 }, _技能进度: { 'fire.ball': { 经验: 97 } } });
  const 改 = structuredClone(前), 三阶 = 开局阶位数值(3), 一阶 = 开局阶位数值(1);
  Object.assign(改.人物[主], { 能力池: { ...三阶.池 } });
  Object.assign(改.人物[主].实力, { 阶位: 3, 五维: { ...三阶.五维 } });
  const { api } = 环境(改);
  api.结算({ stat_data: 改 }, 前);
  const 后 = 改.人物[主], 预期池 = { ...三阶.池 };
  for (const 键 of ['生命', '体力', '精神力', '灵气值']) 预期池[键] = 一阶.池[键];
  assert.equal(后.实力.阶位, 3);
  assert.deepEqual(后.能力池, 预期池, '不能让模型同轮填满资源，也不改变标准上限增长');
  assert.equal(后.实力.五维.体质, 三阶.五维.体质);
  assert.equal(后.实力._技能进度['fire.ball'].经验, 97);
  assert.equal(后.实力.技能, undefined);
});

const 连携防守 = { 名称: '防御', 类型: '防御', 体力: 0, 灵气: 0, 技能: false };
const 连携修士 = (阶位, 系, 伤 = 700) => ({
  人物键: '试招者', 名称: '试招者', 阶位, 品级: 'D', 格挡: 0,
  能力池: { 生命: 伤, 生命上限: 1000, 体力: 200, 体力上限: 200, 灵气值: 200, 灵气上限: 200 },
  五维: { 力量: 10, 敏捷: 10, 体质: 10, 精神: 10 }, 系,
});
const 连携人 = 系 => ({ 实力: { 阶位: 4, 主异能: { 系别ID: 系, 品级: 'D' } } });
const 连携招 = (api, 技能) => {
  const 报价 = api.觉醒技能战斗报价(技能);
  assert.ok(报价);
  return { 名称: 技能.名称, 技能: true, 技能编号: 技能.编号, ...报价 };
};
const 连携打 = (api, 动作, 状态, 骰 = 70) => api.结算单挑(连携修士(4, '主'), 连携修士(4, '敌'), 动作, () => 骰, [连携防守], 状态);

test('生效的元素连携提高下一招伤害与异常层数，后续可接续新招', () => {
  const { api } = 环境();
  const 招表 = api.读取觉醒技能(连携人('water'), '试招者', []);
  const 前置 = 连携招(api, 招表.find(技能 => 技能.编号 === 'water.arrow'));
  const 后招 = 连携招(api, 招表.find(技能 => 技能.编号 === 'water.pierce'));
  const 起势 = 连携打(api, 前置);
  assert.equal(起势.状态.上招.主角, 'water.arrow');
  assert.equal(起势.状态.对手.潮湿.层, 1);
  const 无势 = structuredClone(起势.状态);
  delete 无势.上招.主角;
  const 普通 = 连携打(api, 后招, 无势);
  const 连携 = 连携打(api, 后招, structuredClone(起势.状态));
  const 普通步 = 普通.战报.find(步 => 步.行动者 === '主角');
  const 连携步 = 连携.战报.find(步 => 步.行动者 === '主角');
  assert.equal(普通步.连携, undefined);
  assert.equal(连携步.连携, '叠浪追流');
  assert.ok(普通步.伤害 > 0);
  assert.ok(连携步.伤害 > 普通步.伤害);
  assert.equal(普通.状态.对手.潮湿.层, 2);
  assert.equal(连携.状态.对手.潮湿.层, 2);
  assert.equal(连携.状态.上招.主角, 'water.pierce');
});

test('治愈连携只提高本次额度，仍需先产生前置效果并受治疗上限约束', () => {
  const { api } = 环境();
  const 招表 = api.读取觉醒技能(连携人('heal'), '试招者', []);
  const 前置 = 连携招(api, 招表.find(技能 => 技能.编号 === 'heal.close'));
  const 后招 = 连携招(api, 招表.find(技能 => 技能.编号 === 'heal.bloom'));
  const 起势 = 连携打(api, 前置);
  assert.equal(起势.状态.上招.主角, 'heal.close');
  const 无势 = structuredClone(起势.状态);
  delete 无势.上招.主角;
  const 普通 = 连携打(api, 后招, 无势);
  const 连携 = 连携打(api, 后招, structuredClone(起势.状态));
  const 普通步 = 普通.战报.find(步 => 步.行动者 === '主角');
  const 连携步 = 连携.战报.find(步 => 步.行动者 === '主角');
  assert.equal(普通步.连携, undefined);
  assert.equal(连携步.连携, '回春续脉');
  assert.equal(普通步.治疗, 220);
  assert.equal(连携步.治疗, 250);
  assert.equal(连携步.治疗 - 普通步.治疗, 30);
  assert.ok(连携步.治疗 <= 250);
});

test('失手或改换普攻会断连，错误前置不增伤', () => {
  const { api } = 环境();
  const 招表 = api.读取觉醒技能(连携人('water'), '试招者', []);
  const 后招 = 连携招(api, 招表.find(技能 => 技能.编号 === 'water.pierce'));
  const 已有势 = { 主角: {}, 对手: {}, 上招: { 主角: 'water.arrow' } };
  const 普攻 = { 名称: '攻击', 类型: '攻击', 体力: 6, 灵气: 0, 技能: false };
  const 失手 = 连携打(api, 后招, structuredClone(已有势), 1);
  assert.equal(失手.战报.find(步 => 步.行动者 === '主角').连携, undefined);
  assert.equal(失手.状态.上招.主角, undefined);
  assert.equal(失手.状态.对手.潮湿, undefined);
  const 普攻后 = 连携打(api, 普攻, structuredClone(已有势));
  assert.equal(普攻后.状态.上招.主角, undefined);
  const 防后 = 连携打(api, 连携防守, structuredClone(已有势));
  assert.equal(防后.状态.上招.主角, 'water.arrow');
  const 错前置 = 连携打(api, 后招, { 主角: {}, 对手: {}, 上招: { 主角: 'fire.ball' } });
  const 无前置 = 连携打(api, 后招, { 主角: {}, 对手: {} });
  assert.equal(错前置.战报.find(步 => 步.行动者 === '主角').伤害, 无前置.战报.find(步 => 步.行动者 === '主角').伤害);
  assert.equal(错前置.战报.find(步 => 步.行动者 === '主角').连携, undefined);
});

test('同行水系技能从主角背包净水，产物与凝水归主角，负重失败不消耗', () => {
  const s = 状态();
  s.人物.同伴 = structuredClone(s.人物[主]);
  Object.assign(s.人物.同伴, { 状态: '同行', 位置: '山河基地' });
  Object.assign(s.人物.同伴.实力, { 阶位: 2, 主异能: { 系别ID: 'water', 品级: 'D' } });
  s.人物.同伴.能力池 = { ...开局阶位数值(2).池 };
  s.物资.库存 = { 浊水: { 名称: '浊水', 分类: '饮水', 归属: 主, 位置: '随身', 污染: true, 数量: 2, 重量: 0.5 } };
  const env = 环境(s), 查 = env.api.技能外勤查看(s, env.楼.length - 1, '同伴');
  assert.equal(查.可净水[0].键, '浊水');
  const 预 = env.api.技能外勤预览(s, 查.票据, '净水', '浊水', '同伴');
  assert.equal(预.原因.length, 0, JSON.stringify(预.原因));
  const 后 = env.api.技能外勤计算(s, '净水', 预);
  assert.equal(后.物资.库存.浊水.数量, 1);
  const 净水 = Object.values(后.物资.库存).find(物 => 物.名称 === '净水');
  assert.equal(净水.归属, 主);
  assert.equal(s.物资.库存.浊水.数量, 2);
  const 凝预 = env.api.技能外勤预览(s, 查.票据, '凝水', '', '同伴');
  const 凝后 = env.api.技能外勤计算(s, '凝水', 凝预);
  assert.equal(Object.values(凝后.物资.库存).find(物 => 物.名称 === '凝水').归属, 主);
  s.物资.库存.重物 = { 名称: '重物', 分类: '材料', 归属: 主, 位置: '随身', 数量: 1, 重量: 100 };
  const 前 = structuredClone(s);
  assert.throws(() => env.api.技能外勤计算(s, '凝水', 凝预), /载重不足/);
  assert.deepEqual(s, 前);
});

test('战外技能可选择同场可行动的同行队友，个人池独立且药品来自主角背包', async () => {
  const s = 状态(), 人 = s.人物[主];
  Object.assign(人.实力, { 阶位: 2, 主异能: { 名称: '烈焰', 品级: 'D', 系别: '元素', 小系: '火', 系别ID: 'fire' } });
  Object.assign(人.能力池, { 生命: 70, 生命上限: 120, 灵气值: 40, 体力: 60 });
  Object.assign(人.生存, { 饱食度: 100, 水分: 100, 理智: 100, 感染度: 35 });
  人.位置 = '山河基地';
  const 队友 = s.人物.同伴 = structuredClone(人);
  Object.assign(队友, { 位置: '山河基地', 状态: '同行', 身体: '健全' });
  Object.assign(队友.实力, { 阶位: 4, 主异能: { 名称: '生命', 品级: 'D', 系别: '治愈', 小系: '生命', 系别ID: 'heal' } });
  Object.assign(队友.能力池, { ...开局阶位数值(4).池, 生命: 60, 灵气值: 50 });
  Object.assign(队友.生存, { 理智: 100, 感染度: 35, 饱食度: 100, 水分: 100 });
  s.物资.库存 = {
    主药: { 名称: '主药', 分类: '药品', 位置: '随身', 归属: 主, 数量: 1 },
    队药: { 名称: '队药', 分类: '药品', 位置: '随身', 归属: '同伴', 数量: 1 },
  };
  const env = 环境(s), 楼 = () => env.楼.length - 1, 首 = env.api.技能外勤查看(env.读(), 楼(), '同伴');
  assert.equal([...首.行动者名单].join(','), [主, '同伴'].join(','));
  assert.equal(首.名, '同伴');
  assert.equal(首.系, '治愈');
  assert.equal(首.可急救.map(项 => 项.键).join(','), '主药');
  assert.ok(首.可练习.some(项 => 项.编号 === 'heal.close'));
  assert.equal(首.可练习.some(项 => 项.编号 === 'fire.ball'), false);
  队友.状态 = '在聚落';
  const 分处查看 = env.api.技能外勤查看(env.读(), 楼());
  assert.equal([...分处查看.行动者名单].join(','), 主);
  assert.equal(env.api.技能外勤查看(env.读(), 楼(), '同伴').名, 主);
  const 分处预 = env.api.技能外勤预览(env.读(), 分处查看.票据, '调息', '', '同伴');
  assert.ok(分处预.原因.some(项 => 项.includes('只能选择本人或同场')));
  队友.状态 = '同行';
  队友.位置 = '城外营地';
  assert.equal([...env.api.技能外勤查看(env.读(), 楼()).行动者名单].join(','), 主);
  队友.位置 = '山河基地';
  队友.能力池.生命 = 0;
  assert.equal([...env.api.技能外勤查看(env.读(), 楼()).行动者名单].join(','), 主);
  assert.ok(env.api.技能外勤预览(env.读(), 首.票据, '治疗', '', '同伴').原因.some(项 => 项.includes('无法行动')));
  队友.能力池.生命 = 60;
  const 预 = env.api.技能外勤预览(env.读(), 首.票据, '治疗', '', '同伴');
  assert.equal(预.原因.length, 0, JSON.stringify(预.原因));
  assert.equal(预.行动者, '同伴');
  const 练预 = env.api.技能外勤预览(env.读(), 首.票据, '练习', 'heal.close', '同伴');
  assert.equal(练预.原因.length, 0, JSON.stringify(练预.原因));
  const 练后 = env.api.技能外勤计算(env.读(), '练习', 练预);
  assert.equal(练后.人物.同伴.实力._技能进度['heal.close'].经验, 2);
  assert.equal(练后.人物[主].实力._技能进度?.['heal.close'], undefined);
  await env.api.技能外勤执行(首.票据, '治疗', env.api.技能外勤指纹(预), '', '同伴');
  const 后 = env.读(), 队后 = 后.人物.同伴;
  assert.equal(队后.能力池.生命, 60 + 预.治疗量);
  assert.equal(队后.能力池.灵气值, 50 - 预.灵气成本);
  assert.equal(队后.生存.感染度, 0);
  assert.equal(后.人物[主].能力池.生命, 70, '队友治疗不借用主角的生命池');
  assert.equal(后.人物[主].能力池.灵气值, 40, '队友治疗不扣除主角灵气');
  assert.equal(后.人物[主].生存.感染度, 35);
  assert.equal(后.记录.技能外勤.主角, '同伴');
  assert.match(后.记录.技能外勤.事实, /清除了 35 点感染/);
  const 主查 = env.api.技能外勤查看(后, 楼());
  const 越权 = env.api.技能外勤预览(后, 主查.票据, '调息', '', '非队友');
  assert.ok(越权.原因.some(项 => 项.includes('只能选择本人或同场')));
  assert.throws(() => env.api.技能外勤执行(主查.票据, '调息', env.api.技能外勤指纹(越权), '', '非队友'), /只能选择/);
  assert.equal(env.读().人物[主].能力池.灵气值, 40);
});
