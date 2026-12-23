// 固定训练不属于觉醒名录：不能当成本命战斗招式，也不随觉醒阶位改写定义。
export type 固定训练定义 = {
  编号: 'training.guard' | 'training.firstaid'; 名称: string; 种类: '武技' | '生活技能'; 说明: string; 用途: string;
};
const 固定训练目录: readonly 固定训练定义[] = Object.freeze([
  Object.freeze({ 编号: 'training.guard', 名称: '格挡', 种类: '武技', 说明: '用前臂和重心卸开来袭的正面攻击，不代替走位。',
    用途: '防御时额外减伤；熟练每升一档加 2%，圆满加 8%。必须选择防御才能触发。' }),
  Object.freeze({ 编号: 'training.firstaid', 名称: '急救', 种类: '生活技能', 说明: '辨认随身药品与伤处，完成清创、包扎和固定。',
    用途: '达到熟练后可在战外消耗一份随身药品回血；每档提高效果，不替代治愈异能，也不处理骨折等叙事伤势。' }),
]);
export type 固定训练当前 = 固定训练定义 & { 经验: number; 熟练: 觉醒熟练投影; 已熟练: boolean; 格挡减伤: number };

export function 读取固定训练(人: Record<string, any> | undefined): 固定训练当前[] {
  const 进度 = 人?.实力?._技能进度 ?? {};
  return 固定训练目录.map(定义 => {
    const 经验 = 规范技能经验(进度[定义.编号]?.经验), 熟练 = 投影觉醒熟练(经验);
    return { ...定义, 经验, 熟练, 已熟练: 熟练.档位 >= 1, 格挡减伤: 定义.编号 === 'training.guard' ? 熟练.档位 * 0.02 : 0 };
  });
}

export function 固定训练格挡(人: Record<string, any> | undefined) {
  return 读取固定训练(人).find(项 => 项.编号 === 'training.guard')!.格挡减伤;
}
