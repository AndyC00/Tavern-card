import { 规范异能 } from './异能目录.ts'; // @inline

/** 只认可从未觉醒的标准人物在本轮跨入一阶时选择的目录身份。 */
export function 首醒身份(原实力: Record<string, any> | undefined, 新实力: Record<string, any> | undefined, 允许欲系 = false) {
  if (!原实力 || !新实力 || Number(原实力.阶位) !== 0 || !(Number(新实力.阶位) > 0)) return;
  const 原身份 = 规范异能(原实力.主异能 ?? {}, 允许欲系) ?? 规范异能({ 系别ID: '' });
  if (原身份.系别ID) return;
  return 规范异能(新实力.主异能 ?? {}, 允许欲系);
}
