import { runInNewContext } from 'node:vm';
import _ from 'lodash';
import { z } from 'zod';
import { buildCard } from './打包.mjs';

export const { data: card } = buildCard();
const scripts = card.extensions.tavern_helper.scripts;
export const 结算脚本 = scripts.find(item => item.name.endsWith('_结算')).content;
const 结构脚本 = scripts.find(item => item.name.endsWith('_变量结构')).content;
export let Schema;
runInNewContext(结构脚本.replace(/^import .*\r?\n/m, '').replace(/^export /gm, ''), {
  z, $: callback => callback(), registerMvuSchema: value => { Schema = value; },
});

const testCode = 结算脚本.replace(
  /  if \(typeof \$ === 'function'\) \$\(\(\) => \{ 挂载\(\); \}\); else 挂载\(\);/,
  `  globalThis.battle = { 基础战斗动作, 读取战斗单位, 结算单挑, 结算队伍回合, 读取参战队友, 战斗判定, 查看战斗, 开始战斗,
    执行战斗回合, 战斗正文事实, 转义战斗名称, 强制终止战斗, 补录实际遭遇, 恢复脚本战斗, 挂战斗服务, 挂装备服务, 战斗装备加成, 保护装备状态, 恢复受保护, 读快照变量, 对手固定招式, 选择对手应对,
    读取对手固定技能组, 对手物种招式, 对手物种类型, 开局阶位数值, 读取觉醒技能, 觉醒技能战斗报价, 战斗基础命中修正, 准备参战装备 };`,
);

export function 模拟(路线 = '陆知行') {
  const 人物资料 = {
    状态: '同行', 位置: '渡口',
    能力池: { 生命: 100, 生命上限: 100, 体力: 100, 体力上限: 100, 灵气值: 20, 灵气上限: 20 },
    实力: { 阶位: 2, 主异能: { 品级: 'D' }, 技能: { 火矢: { 类型: '异能招式' }, 种植: { 类型: '生活技能' } } },
  };
  const 状态 = Schema.parse({
    全局: { 当前路线: 路线, 结构版本: 2 }, 开局: { 已完成: true, 改名: { 陆知行: { 名: '远山' }, 季伯常: { 名: '长川' } } },
    世界: { 天数: 30, 当前地点: '渡口', 当前世界最高阶: 3, 威胁对比: { 周边最强异兽: 4 } },
    人物: {
      陆知行: { ...人物资料, 位置: '未知' }, 季伯常: 人物资料,
      对练者: { ...人物资料, 状态: '外出' },
      远处: { ...人物资料, 位置: '森林' },
      倒地者: { ...人物资料, 能力池: { ...人物资料.能力池, 生命: 0 } },
    },
  });
  const 聊天 = [{ role: 'assistant', message: '渡口。', data: { stat_data: 状态 }, extra: {}, page: 0 }];
  const 模拟状态 = { 聊天名: 'a', 随机次数: 0, 现有聊天: {}, 选自: new Map(), 请求: [], 回答: async () => '对手退了一步。', 扰动写入: false, 扰动装备: false,
    处理新助手楼: undefined, 渲染: [] };
  const 事件 = new Map();
  const 原型 = {
    _,
    Math: Object.create(Math), console: { info: () => {}, warn: () => {} }, crypto: { randomUUID: () => 'test-combat' },
    $: () => ({ one() {} }), window: {},
    tavern_events: {
      GENERATION_STARTED: 'start', GENERATION_ENDED: 'end', GENERATION_STOPPED: 'stop', CHAT_CHANGED: 'changed',
    },
    eventOn: (name, handler) => { 事件.set(name, handler); return { stop() {} }; },
    eventMakeLast: () => ({ stop() {} }),
    eventEmit: async () => {},
    initializeGlobal: (name, value) => { 模拟状态.选自.set(name, value); },
    SillyTavern: { getCurrentChatId: () => 模拟状态.聊天名 },
    Mvu: {
      isDuringExtraAnalysis: () => false,
      getMvuData: ({ message_id }) => structuredClone(聊天[message_id]?.data),
      replaceMvuData: async (data, { message_id }) => { 聊天[message_id].data = structuredClone(data); },
    },
    getLastMessageId: () => 聊天.length - 1,
    getChatMessages: (id, options) => {
      if (typeof id === 'string') return 聊天.slice(0, Number(id.split('-').at(-1)) + 1)
        .map((msg, message_id) => ({ ...structuredClone(msg), message_id, swipe_id: msg.page ?? 0 }))
        .filter(msg => !options?.role || msg.role === options.role);
      const index = id < 0 ? 聊天.length + id : id;
      const msg = 聊天[index];
      if (!msg) return [];
      return [{ ...structuredClone(msg), message_id: index, swipe_id: msg.page ?? 0 }];
    },
    createChatMessages: async messages => {
      for (const msg of messages) {
        const 记录 = structuredClone(msg);
        if (模拟状态.扰动写入 && 记录.data?.stat_data) delete 记录.data.stat_data.战斗;
        if (模拟状态.扰动装备) {
          for (const 物 of Object.values(记录.data?.stat_data?.物资?.库存 ?? {})) 物.耐久 = 100;
        }
        const 上楼 = 聊天.at(-1);
        聊天.push(记录);
        模拟状态.处理新助手楼?.(记录, 上楼);
      }
    },
    setChatMessages: async (changes, options) => {
      for (const { message_id, ...fields } of changes) {
        Object.assign(聊天[message_id], structuredClone(fields));
        if (options?.refresh !== 'none') 模拟状态.渲染.push(structuredClone(聊天[message_id]));
      }
    },
    getVariables: ({ type, message_id }) => structuredClone(type === 'message' ? 聊天[message_id]?.data : 模拟状态.现有聊天),
    replaceVariables: (data, { type, message_id }) => {
      if (type === 'message') 聊天[message_id].data = structuredClone(data);
      else 模拟状态.现有聊天 = structuredClone(data);
    },
    generateRaw: config => { 模拟状态.请求.push(config); return 模拟状态.回答(); },
  };
  原型.Math.random = () => { 模拟状态.随机次数++; return 0.69; };
  runInNewContext(testCode, 原型);
  const 最后 = () => 聊天.at(-1);
  const 末层 = () => 最后().data.stat_data ?? 原型.battle.读快照变量({ type: 'message', message_id: 聊天.length - 1 }).stat_data;
  const 票据 = () => 原型.battle.查看战斗(末层(), 聊天.length - 1).票据;
  return { battle: 原型.battle, 聊天, 模拟状态, 最后, 末层, 票据, 事件 };
}
