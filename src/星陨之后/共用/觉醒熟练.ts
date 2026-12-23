// 熟练经验以十分点为整数存入实力._技能进度；档位、奖励与进度条均由此推导。
export const 觉醒熟练阈值 = [0, 200, 600, 1500, 3000] as const;
export const 觉醒熟练奖励 = [
  { 名称: '入门', 命中: 0, 优惠: 0 },
  { 名称: '熟练', 命中: 2, 优惠: 3 },
  { 名称: '精通', 命中: 4, 优惠: 6 },
  { 名称: '大成', 命中: 6, 优惠: 10 },
  { 名称: '圆满', 命中: 8, 优惠: 15 },
] as const;

export type 觉醒熟练投影 = {
  档位: number; 名称: string; 命中: number; 优惠: number;
  经验: number; 本档起点: number; 下一档?: number;
};

export type 觉醒行动事实 = {
  有效: boolean;
  大成功?: boolean;
  有效越阶?: boolean;
  完成攻击?: boolean;
  练习?: boolean;
};

export function 规范技能经验(经验未知: unknown): number {
  if (typeof 经验未知 !== 'number' || !Number.isFinite(经验未知)) return 0;
  return Math.max(0, Math.min(觉醒熟练阈值.at(-1)!, Math.trunc(经验未知)));
}

export function 投影觉醒熟练(经验未知: unknown): 觉醒熟练投影 {
  const 经验 = 规范技能经验(经验未知);
  const 档位 = 觉醒熟练阈值.findLastIndex(门槛 => 经验 >= 门槛);
  const 奖励 = 觉醒熟练奖励[档位];
  const 下一档 = 觉醒熟练阈值[档位 + 1];
  return {
    档位, 名称: 奖励.名称, 命中: 奖励.命中, 优惠: 奖励.优惠, 经验,
    本档起点: 觉醒熟练阈值[档位], ...(下一档 === undefined ? {} : { 下一档 }),
  };
}

// 一次行动只结算一次。未命中但有实际攻击消耗得 0.2；空放与无效恢复、防御得 0。
export function 结算觉醒经验(经验未知: unknown, 事实: 觉醒行动事实, 来源系数未知: unknown = 1): number {
  const 经验 = 规范技能经验(经验未知);
  let 十分点 = 事实.有效 ? 10 + (事实.大成功 ? 10 : 0) + (事实.有效越阶 ? 10 : 0) : 事实.完成攻击 ? 2 : 0;
  if (事实.练习) 十分点 = Math.floor(十分点 * .2);
  const 来源系数 = Number(来源系数未知);
  十分点 = Math.floor(十分点 * Math.max(0, Math.min(1, Number.isFinite(来源系数) ? 来源系数 : 1)));
  return 规范技能经验(经验 + 十分点);
}

export function 折价觉醒消耗(消耗未知: unknown, 优惠未知: unknown, 来源系数未知: unknown = 1): number {
  const 消耗 = Math.max(0, Math.ceil(Number(消耗未知) || 0));
  const 优惠 = Math.max(0, Math.min(15, Number(优惠未知) || 0));
  const 来源系数 = Math.max(1, Number(来源系数未知) || 1);
  return Math.ceil(消耗 * (100 - 优惠) / 100 * 来源系数);
}
