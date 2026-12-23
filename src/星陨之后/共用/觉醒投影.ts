import { 规范异能 } from './异能目录.ts'; // @inline

declare const 开局阶位数值: typeof import('./阶位成长.ts').开局阶位数值;

/** 只认可从未觉醒的标准人物在本轮跨入一阶时选择的目录身份。 */
export function 首醒身份(原实力: Record<string, any> | undefined, 新实力: Record<string, any> | undefined, 允许欲系 = false) {
  if (!原实力 || !新实力 || Number(原实力.阶位) !== 0 || !(Number(新实力.阶位) > 0)) return;
  const 原身份 = 规范异能(原实力.主异能 ?? {}, 允许欲系) ?? 规范异能({ 系别ID: '' });
  if (原身份.系别ID) return;
  return 规范异能(新实力.主异能 ?? {}, 允许欲系);
}

/** 阶位变动只扩展标准容量，存量仍取变动前；降阶裁掉溢出，回升不回填。 */
export function 投影阶位资源(原: Record<string, any>, 人: Record<string, any>, 最高阶: number, 标准阶位: typeof 开局阶位数值) {
  const 原阶 = Number(原?.实力?.阶位), 新阶 = Number(人?.实力?.阶位);
  if (!Number.isInteger(原阶) || !Number.isInteger(新阶) || 原阶 < 0 || 新阶 < 0) throw Error(`阶位记录无效（原 ${原阶}，新 ${新阶}）。`);
  if (原阶 === 新阶) return false;
  if (新阶 > 最高阶) throw Error(`阶位超过当前上限 ${最高阶}。`);
  const 池 = 人.能力池 ??= {};
  const 旧标准 = 标准阶位(原阶).池, 新标准 = 标准阶位(新阶).池;
  for (const [当前, 上限] of [['生命', '生命上限'], ['体力', '体力上限'], ['精神力', '精神力上限'], ['灵气值', '灵气上限']] as const) {
    const 原上限 = Number(原.能力池?.[上限]);
    const 容量 = Math.max(0, (Number.isFinite(原上限) ? 原上限 : 旧标准[上限]) + 新标准[上限] - 旧标准[上限]);
    const 存量 = Math.max(0, Number(原.能力池?.[当前]) || 0);
    池[上限] = 容量;
    池[当前] = Math.min(容量, 存量);
  }
  const 五 = 人.实力.五维 ??= {};
  const 原体质 = Number(原.实力.五维?.体质);
  五.体质 = Math.max(0, (Number.isFinite(原体质) ? 原体质 : 10 + 原阶) + 新阶 - 原阶);
  return true;
}
