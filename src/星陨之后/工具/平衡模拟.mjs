import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';
import { 模拟 } from './战斗夹具.mjs';

export const 标准路线 = ['fire', 'water', 'ice', 'thunder', 'wind', 'earth', 'all', 'space', 'time', 'mind', 'heal', 'body', 'desire'];
export const 普通敌人 = '普通敌人';

export function 固定种子(seed = 1) {
  let 状态 = seed >>> 0;
  return () => {
    状态 = (Math.imul(状态, 1664525) + 1013904223) >>> 0;
    return Math.floor(状态 / 4294967296 * 100) + 1;
  };
}

export function 路线资料(battle, 系, 阶位) {
  const 标准 = battle.开局阶位数值(阶位);
  const 池 = 标准.池;
  return {
    能力池: { ...池, 生命: 池.生命上限, 体力: 池.体力上限, 灵气值: 池.灵气上限 },
    实力: { 阶位, 主异能: { 系别ID: 系, 品级: 'C' }, 五维: { 力量: 标准.五维.力量, 体质: 标准.五维.体质, 敏捷: 标准.五维.敏捷, 精神: 标准.五维.精神 } },
  };
}

export function 技能动作(battle, 人, 名, 欲系名单 = []) {
  return battle.读取觉醒技能(人, 名, 欲系名单).flatMap(技能 => {
    const 报价 = battle.觉醒技能战斗报价(技能);
    return 报价 ? [{ 名称: 技能.名称, ...报价, 技能: true, 技能编号: 技能.编号, 系: 技能.系 }] : [];
  });
}

export function 路线身份(系, 名) {
  return 系 === 'desire' ? ['陆知行', ['陆知行']] : [名, []];
}

export function 普通敌人资料(battle, 阶位) {
  const 标准 = battle.开局阶位数值(阶位);
  const 池 = 标准.池;
  return {
    能力池: { ...池, 生命: 池.生命上限, 体力: 池.体力上限, 灵气值: 池.灵气上限 },
    实力: { 阶位, 主异能: { 品级: 'C' }, 五维: 标准.五维 },
  };
}

export function 普通敌人技能(battle) {
  return battle.读取对手固定技能组('人类').map(项 => ({ ...项, 灵气: 0, 技能: false }));
}

function 付得起(单位, 动作) {
  return 单位.能力池.生命 > 0 && 单位.能力池.体力 >= (动作.体力 ?? 0) && 单位.能力池.灵气值 >= (动作.灵气 ?? 0);
}

export function 整理玩家技能(单位, 技能) {
  const 危重 = 单位.能力池.生命 <= 单位.能力池.生命上限 * .4;
  const 顺序 = 危重 ? ['恢复', '防御', '攻击'] : ['攻击', '防御', '恢复'];
  const 强度 = 招 => (招.指定伤害 ?? 0) + (招.指定防护 ?? 0) + (招.治疗 ?? 0);
  return [...技能].sort((左, 右) => 顺序.indexOf(左.类型) - 顺序.indexOf(右.类型) || 强度(右) - 强度(左));
}

function 选择玩家动作(battle, 单位, 技能, 阶位, 已恢复) {
  const 基础 = battle.基础战斗动作;
  const 可付 = 技能.filter(招 => 付得起(单位, 招));
  if (单位.能力池.生命 * 10 <= 单位.能力池.生命上限 * 4) {
    const 恢复上限 = 3 + (阶位 >= 6 ? 1 : 0) + (阶位 >= 11 ? 1 : 0);
    const 治疗 = 可付.filter(招 => 招.类型 === '恢复' && 招.治疗 > 0 && 已恢复 < 恢复上限)
      .sort((甲, 乙) => 乙.治疗 - 甲.治疗)[0];
    if (治疗) return { 动作: 治疗, 类型: '恢复' };
  }
  const 攻击 = 可付.filter(招 => 招.类型 === '攻击' && 招.指定伤害 > 0)
    .sort((甲, 乙) => 乙.指定伤害 - 甲.指定伤害)[0];
  if (攻击) return { 动作: 攻击, 类型: '技能攻击' };
  if (付得起(单位, 基础.攻击)) return { 动作: 基础.攻击, 类型: '普通攻击' };
  const 防御 = 可付.filter(招 => 招.类型 === '防御').sort((甲, 乙) => (乙.指定防护 ?? 0) - (甲.指定防护 ?? 0))[0];
  if (防御) return { 动作: 防御, 类型: '技能防御' };
  if (付得起(单位, 基础.防御)) return { 动作: 基础.防御, 类型: '普通防御' };
  return undefined;
}

function 交换状态(状态) {
  if (!状态) return undefined;
  const 换上招 = 状态.上招 ? { 主角: 状态.上招.对手, 对手: 状态.上招.主角 } : undefined;
  return {
    ...状态, 主角: 状态.对手, 对手: 状态.主角, 上招: 换上招,
    连续防御: { 主角: 状态.连续防御?.对手 ?? 0, 对手: 状态.连续防御?.主角 ?? 0 },
    护盾: { 主角: 状态.护盾?.对手 ?? 0, 对手: 状态.护盾?.主角 ?? 0 },
    已恢复: 状态.对手恢复, 对手恢复: 状态.已恢复,
    上轮损失: { 主角: 状态.上轮损失?.对手 ?? 0, 对手: 状态.上轮损失?.主角 ?? 0 },
  };
}

function 应对玩家动作(battle, 己, 敌, 候选, 状态) {
  return battle.选择对手应对(己, 敌, 候选, 交换状态(状态));
}

export function 模拟对局(battle, 左系, 右系, 阶位, seed = 1, 回合上限 = 100, 策略 = '应对', 右阶位 = 阶位) {
  const 左人 = 路线资料(battle, 左系, 阶位);
  const 右人 = 右系 === 普通敌人 ? 普通敌人资料(battle, 右阶位) : 路线资料(battle, 右系, 右阶位);
  const 左身份 = 路线身份(左系, '甲');
  const 右身份 = 路线身份(右系, '乙');
  const 左 = battle.读取战斗单位('甲', 左人);
  const 右 = battle.读取战斗单位('乙', 右人);
  const 左技能 = 技能动作(battle, 左人, 左身份[0], 左身份[1]);
  const 右技能 = 右系 === 普通敌人 ? 普通敌人技能(battle) : 整理玩家技能(右, 技能动作(battle, 右人, 右身份[0], 右身份[1]));
  const 随机 = 固定种子(seed);
  const 使用 = { 技能: 0, 普通攻击: 0, 普通防御: 0, 恢复: 0 };
  const 技能次数 = {};
  const 基础 = battle.基础战斗动作;
  const 伤害 = [0, 0], 治疗 = [0, 0], 反应 = {}, 减益 = [0, 0];
  const 控制回合 = [0, 0];
  let 状态, 报, 回合数 = 0;
  for (let 回合 = 1; 回合 <= 回合上限; 回合++) {
    const 选 = 策略 === '激进'
      ? 选择玩家动作(battle, 左, 左技能, 阶位, 状态?.已恢复 ?? 0)?.动作
      : 应对玩家动作(battle, 左, 右, [...整理玩家技能(左, 左技能), 基础.攻击, 基础.防御], 状态);
    if (!选) return { 结果: '无法行动', 回合: 回合数, 使用, 剩余生命: [左.能力池.生命, 右.能力池.生命], 阶位: [左人.实力.阶位, 右人.实力.阶位] };
    使用[选.技能 ? '技能' : 选.类型 === '防御' ? '普通防御' : 选.类型 === '攻击' ? '普通攻击' : '恢复']++;
    if (选.技能) 技能次数[选.技能编号] = (技能次数[选.技能编号] ?? 0) + 1;
    报 = battle.结算单挑(左, 右, 选, 随机, 右技能, 状态);
    const 本回合控制 = [false, false];
    for (const 步 of 报.战报) {
      const 方 = 步.行动者 === '主角' ? 0 : 1;
      伤害[方] += 步.伤害;
      治疗[方] += (步.治疗 ?? 0) + (步.再生 ?? 0) + (步.吸血 ?? 0);
      if (步.反应) 反应[步.反应] = (反应[步.反应] ?? 0) + 1;
      const 目标异常 = (步.异常 ?? []).filter(话 => 话.startsWith('目标'));
      减益[方] += 目标异常.length;
      if (目标异常.length) 本回合控制[方] = true;
    }
    for (let 方 = 0; 方 < 2; 方++) if (本回合控制[方]) 控制回合[方]++;
    状态 = 报.状态;
    回合数 = 回合;
    if (报.结果 !== '交战中') break;
  }
  return {
    结果: 报.结果 === '交战中' ? '回合上限' : 报.结果, 回合: 回合数, 使用, 技能次数,
    剩余生命: [左.能力池.生命, 右.能力池.生命],
    阶位: [左人.实力.阶位, 右人.实力.阶位],
    剩余资源: [左.能力池, 右.能力池].map(池 => ({ 生命: 池.生命, 体力: 池.体力, 灵气: 池.灵气值 })),
    伤害, 治疗, 反应, 减益, 控制回合,
  };
}

export function 汇总矩阵(矩阵) {
  const 路线 = {}, 回合分布 = {};
  for (const { 左, 右, 统计 } of 矩阵) {
    const 行 = 路线[左] ??= { 对局数: 0, 胜利: 0, 败北: 0, 未结: 0, 回合数: 0, 剩余灵气: 0, 剩余体力: 0, 伤害: 0, 治疗: 0, 减益: 0, 控制回合: 0 };
    for (const [结果, 项] of Object.entries(统计)) {
      行.对局数 += 项.次数;
      if (结果 === '胜利') 行.胜利 += 项.次数;
      else if (结果 === '败北') 行.败北 += 项.次数;
      else 行.未结 += 项.次数;
      行.回合数 += 项.回合数;
      行.剩余灵气 += 项.剩余资源合计[0];
      行.剩余体力 += 项.体力合计[0];
      行.伤害 += 项.伤害合计[0];
      行.治疗 += 项.治疗合计[0];
      行.减益 += 项.减益合计[0];
      行.控制回合 += 项.控制回合合计?.[0] ?? 0;
      for (const [回合, 次数] of Object.entries(项.回合分布)) 回合分布[回合] = (回合分布[回合] ?? 0) + 次数;
    }
  }
  for (const 行 of Object.values(路线)) {
    行.胜率 = Number((行.胜利 / 行.对局数).toFixed(4));
    行.平均回合 = Number((行.回合数 / 行.对局数).toFixed(2));
    行.平均剩余灵气 = Number((行.剩余灵气 / 行.对局数).toFixed(2));
    行.平均剩余体力 = Number((行.剩余体力 / 行.对局数).toFixed(2));
    行.场均伤害 = Number((行.伤害 / 行.对局数).toFixed(1));
    行.场均治疗 = Number((行.治疗 / 行.对局数).toFixed(1));
    行.场均减益 = Number((行.减益 / 行.对局数).toFixed(2));
    行.控制占比 = Number((行.控制回合 / 行.回合数).toFixed(4));
    delete 行.剩余灵气; delete 行.剩余体力; delete 行.伤害; delete 行.治疗; delete 行.减益; delete 行.控制回合;
  }
  return { 路线, 回合分布 };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const 取值 = name => process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined;
  const 次数 = Number(取值('--runs')) || 200;
  const 阶位 = Number(取值('--rank')) || 4;
  const 右阶位 = Number(取值('--enemy-rank')) || 阶位;
  const 策略 = 取值('--policy') === 'aggressive' ? '激进' : '应对';
  const 基准 = process.argv.includes('--ordinary');
  const { battle } = 模拟();
  const 范围 = 标准路线.filter(系 => {
    const [名, 名单] = 路线身份(系, '甲');
    return 技能动作(battle, 路线资料(battle, 系, 阶位), 名, 名单).length > 0;
  });
  const 总预算 = Number(取值('--games')) || 0;
  const 任务 = [];
  for (const [左序, 左] of 范围.entries()) for (const [右序, 右] of 基准 ? [[0, 普通敌人]] : 范围.entries()) 任务.push({ 左序, 右序, 左, 右 });
  const 配额 = 任务.map((_, 序) => 总预算 ? Math.floor(总预算 / 任务.length) + (序 < 总预算 % 任务.length ? 1 : 0) : 次数);
  const 矩阵 = [];
  const 开始 = performance.now();
  for (const [序, { 左序, 右序, 左, 右 }] of 任务.entries()) {
    const 本格次数 = 配额[序];
    if (!本格次数) continue;
    const 统计 = {};
    for (let i = 0; i < 本格次数; i++) {
      const 局 = 模拟对局(battle, 左, 右, 阶位, (左序 * 1000 + 右序) * 本格次数 + i + 1, 100, 策略, 右阶位);
      const 项 = 统计[局.结果] ??= { 次数: 0, 回合数: 0 };
      项.次数++; 项.回合数 += 局.回合;
      (项.回合分布 ??= {})[局.回合] = (项.回合分布[局.回合] ?? 0) + 1;
      const 资源合计 = 项.剩余资源合计 ??= [0, 0], 体力合计 = 项.体力合计 ??= [0, 0];
      const 伤害合计 = 项.伤害合计 ??= [0, 0], 治疗合计 = 项.治疗合计 ??= [0, 0], 减益合计 = 项.减益合计 ??= [0, 0], 控制回合合计 = 项.控制回合合计 ??= [0, 0];
      for (let 方 = 0; 方 < 2; 方++) {
        资源合计[方] += 局.剩余资源[方].灵气;
        体力合计[方] += 局.剩余资源[方].体力;
        伤害合计[方] += 局.伤害[方];
        治疗合计[方] += 局.治疗[方];
        减益合计[方] += 局.减益[方];
        控制回合合计[方] += 局.控制回合[方];
      }
    }
    矩阵.push({ 左, 右, 统计 });
  }
  const 毫秒 = Math.round(performance.now() - 开始);
  const 实际配额 = 配额.filter(Boolean);
  const 总对局 = 实际配额.reduce((总, 次数) => 总 + 次数, 0);
  const 报告 = JSON.stringify({ 场景: 基准 ? '普通敌人' : '路线互测', 阶位, 右阶位,
    每格次数: 总预算 ? { 最少: Math.min(...实际配额), 最多: Math.max(...实际配额) } : 次数,
    总对局, 策略, 毫秒, 每局毫秒: Number((毫秒 / 总对局).toFixed(3)), 汇总: 汇总矩阵(矩阵), 矩阵 });
  const 输出 = 取值('--output');
  if (输出) writeFileSync(输出, 报告, 'utf8');
  else console.log(报告);
}
