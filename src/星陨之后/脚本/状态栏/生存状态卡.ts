type 能力池字段 = '生命' | '体力' | '精神力';
type 能力池上限字段 = `${能力池字段 | '灵气'}上限`;
type 生存字段 = '饱食度' | '水分' | '感染度' | '理智';

const 生存条颜色 = {
  生命: '#b0302a',
  体力: '#bd851a',
  精神力: '#3f55ab',
  灵气: '#21836f',
  饱食度: '#986140',
  水分: '#1684b9',
  感染度: '#66831e',
  理智: '#88389f',
};

type 人物生存数据 = {
  能力池?: Partial<Record<能力池字段 | 能力池上限字段 | '灵气值', unknown>> | null;
  生存?: Partial<Record<生存字段, unknown>> | null;
};

function 读取状态值(值: unknown): number | null {
  if (typeof 值 !== 'number' && (typeof 值 !== 'string' || !值.trim())) return null;
  const 数字 = Number(值);
  return Number.isFinite(数字) ? 数字 : null;
}

function 生存数值项(名称: keyof typeof 生存条颜色, 原值: unknown, 原上限: unknown, 成对显示: boolean): string {
  const 值 = 读取状态值(原值);
  const 上限 = 读取状态值(原上限);
  const 文本 = 成对显示 ? `${值 ?? '—'} / ${上限 ?? '—'}` : (值 ?? '—');
  const 比例 = 值 !== null && 上限 !== null && 上限 > 0 ? Math.max(0, Math.min(100, (值 / 上限) * 100)) : 0;
  return `<div class="survival-stat"><dt>${名称}</dt><dd>${文本}
    <div class="meter" aria-hidden="true"><i style="width:${比例}%;background:${生存条颜色[名称]}"></i></div></dd></div>`;
}

export function 生存状态卡({ 能力池, 生存 }: 人物生存数据): string {
  const 能力 = [
    生存数值项('生命', 能力池?.生命, 能力池?.生命上限, true),
    生存数值项('体力', 能力池?.体力, 能力池?.体力上限, true),
    生存数值项('精神力', 能力池?.精神力, 能力池?.精神力上限, true),
    生存数值项('灵气', 能力池?.灵气值, 能力池?.灵气上限, true),
  ];
  const 状态 = (['饱食度', '水分', '感染度', '理智'] as const).map(名称 => 生存数值项(名称, 生存?.[名称], 100, false));
  return `<section class="card survival-card" aria-label="生存状态">
    <h4 class="h-title">生存状态</h4>
    <dl class="survival-grid">${能力.join('')}${状态.join('')}</dl>
  </section>`;
}
