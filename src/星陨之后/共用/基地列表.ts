// @inline-module
import { 获取建筑蓝图, 建筑等级配置 } from './建筑目录.ts'; // @inline

// Display-only projections: retain raw record references and never settle or assign workers here.
const 基地派工人数 = (明细: any, 旧人数: number) => 明细 === undefined
  ? Number(旧人数 ?? 0)
  : Object.values(明细).reduce<number>((和, 数) => 和 + Number(数), 0);
const 基地工程进度 = (工程: any) => 工程.已完成人日 / Math.max(1, 工程.总人日);
function 基地编号顺序(a: any, b: any): number {
  const 左 = a.id.match(/^建筑-(\d+)$/), 右 = b.id.match(/^建筑-(\d+)$/);
  return 左 && 右 ? Number(左[1]) - Number(右[1]) || a.id.localeCompare(b.id)
    : Number(Boolean(右)) - Number(Boolean(左)) || a.id.localeCompare(b.id);
}

export function 基地工程列表(状态: any, 视图: any) {
  return Object.values<any>(视图.系统?.工程 ?? {})
    .sort((a, b) => a.优先级 - b.优先级 || a.ID.localeCompare(b.ID))
    .map(工程 => {
      const reasons: string[] = [];
      if (工程.状态 === '暂停') reasons.push('暂停');
      const 人数 = 基地派工人数(工程.职业派工, 工程.投入人数);
      const 首日人数 = 视图.工期?.[工程.ID]?.首日人数;
      if (!人数 || (工程.状态 === '施工中' && 首日人数 === 0 && !视图.预测中)) reasons.push('无人施工');
      return {
        id: 工程.ID,
        instance: 工程.实例ID,
        blueprint: 工程.蓝图ID,
        name: 获取建筑蓝图(工程.蓝图ID)?.名称 ?? 工程.蓝图ID,
        level: 工程.目标等级,
        status: 工程.状态,
        progress: 基地工程进度(工程),
        raw: 工程,
        reasons,
      };
    });
}

export function 基地设施列表(状态: any, 视图: any) {
  const 工程 = 基地工程列表(状态, 视图);
  const 关联工程 = new Map(工程.map(项 => [项.instance, 项]));
  const 今日 = Number(状态.世界?.天数 ?? 0);
  return Object.values<any>(视图.系统?.实例 ?? {}).map(实例 => {
    const 项目 = 关联工程.get(实例.ID);
    const 预测 = 视图.设施运行预测?.[实例.ID];
    const 待生效 = 实例.生效日 > 今日;
    const 生效等级 = 待生效 ? 实例.前等级 ?? 0 : 实例.等级;
    const 配置 = 建筑等级配置(实例.蓝图ID, 生效等级 || 实例.等级);
    const 无人运营 = Boolean(配置?.所需人手 && !基地派工人数(实例.职业派工, 实例.投入人手));
    const status = 实例.状态 === '损坏' || 实例.状态 === '暂停' ? 实例.状态
      : 待生效 && !生效等级 ? '次日生效'
        : 预测?.状态 ?? (无人运营 ? '缺员'
          : 视图.预测中 ? '预测中'
            : (实例.运行日 === 今日 ? 实例.运行状态 : undefined) ?? (配置?.所需人手 ? '待预测' : '完好'));
    const reasons: string[] = [];
    if (['损坏', '暂停', '缺员', '缺耗材'].includes(status)) reasons.push(status);
    if (无人运营 && !reasons.includes('缺员')) reasons.push('缺员');
    return {
      id: 实例.ID,
      blueprint: 实例.蓝图ID,
      name: 实例.名称,
      level: 实例.等级,
      status,
      project: 项目?.id,
      progress: 项目?.progress,
      raw: 实例,
      reasons,
    };
  }).sort((a, b) => Number(Boolean(b.reasons.length)) - Number(Boolean(a.reasons.length)) || 基地编号顺序(a, b));
}

export function 基地列表摘要(状态: any, 视图: any): string {
  const esc = (value: unknown) => String(value ?? '').replace(
    /[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
  const 设施 = 基地设施列表(状态, 视图), 工程 = 基地工程列表(状态, 视图);
  const 待办 = (列: { reasons: string[] }[], 原因: string) => 列.filter(项 => 项.reasons.includes(原因)).length;
  const 快捷 = (名称: string, 数量: number, 页: string) => 数量
    ? `<button type="button" data-base-open="${页}" data-base-attention="true">${名称} ${数量}</button>` : '';
  const 资源 = ['食物', '水'].map(id => 视图.收支?.资源?.find((项: any) => 项.资源ID === id));
  const 人力 = 视图.劳动力 ?? {}, 民心 = 视图.收支?.民心预测;
  const 民心文本 = 民心
    ? `<p>跨日民心预测：基础 ${esc(民心.基础变化)} · 经营奖励 +${esc(民心.经营奖励)} · 预计 ${esc(民心.预计民心)}。${esc(Array.isArray(民心.说明) ? 民心.说明.join('；') : 民心.说明)}</p>` : '';
  const 待处理设施 = 设施.filter(项 => 项.reasons.length).length, 待处理工程 = 工程.filter(项 => 项.reasons.length).length;
  const 空白 = !设施.length && !工程.length ? '<p>尚无设施或工程；进入管理基地，从建造开始。</p>' : '';
  return `<section class="base-summary"><style>.base-summary{color:#343b2d;font:14px/1.5 system-ui,sans-serif;overflow-wrap:anywhere}.base-summary .base-preview{background:radial-gradient(ellipse at 40% 30%,#6c7458,#344a3a);border:1px solid #758164;border-radius:12px;padding:20px 18px;color:#ede4c4}.base-summary h3{font:22px SimSun,serif;margin:0 0 7px}.base-summary p{font-size:12px;margin:5px 0}.base-summary .base-stats,.base-summary .base-actions{display:flex;flex-wrap:wrap;gap:10px;margin:14px 0}.base-summary .base-stats b{display:block;font:20px Georgia,serif}.base-summary button{min-height:44px;max-width:100%;border:1px solid #c5b590;border-radius:6px;background:#e9d8b0;color:#354631;padding:9px 15px;font:700 14px system-ui;cursor:pointer}.base-summary button:focus-visible{outline:3px solid #6193a2}.base-summary [data-base-attention]{background:#f0c8a1}.base-summary .base-note{color:#ddd4b6;font-size:11px}</style><div class="base-preview"><h3>${esc(状态.聚落?.名称 && 状态.聚落.名称 !== '无' ? 状态.聚落.名称 : '聚落建设')}</h3><p>${设施.length} 座设施 · ${工程.length} 项工程</p><p>待处理：${待处理设施} 座设施 · ${待处理工程} 项工程</p>${空白}<div class="base-stats">${资源.map((项, i) => `<span><small>${['食物', '水'][i]}</small><b>${esc(项?.库存 ?? '—')}</b><small>${项 ? `${项.净额 > 0 ? '+' : ''}${esc(项.净额)} / 日 · 预测` : 视图.预测中 ? '预测中…' : '等待记录'}</small></span>`).join('')}<span><small>施工可用</small><b>${esc(人力.施工可用人数 ?? '—')}</b><small>人</small></span><span><small>当前民心</small><b>${esc(状态.聚落?.民心 ?? '—')}</b></span></div><p>总人口 ${esc(人力.总人口 ?? '—')} · 可用 ${esc(人力.可用人数 ?? '—')} · 运营 ${esc(人力.运营已派人数 ?? '—')} · 施工 ${esc(人力.施工已派人数 ?? '—')}</p>${民心文本}<div class="base-actions"><button type="button" data-base-resume="true" data-base-open="设施">管理基地 ↗</button><button type="button" data-base-open="工程">工程 ${工程.length}</button></div><div class="base-actions">${快捷('待派运营', 待办(设施, '缺员'), '设施')}${快捷('缺耗材', 待办(设施, '缺耗材'), '设施')}${快捷('损坏', 待办(设施, '损坏'), '设施')}${快捷('运营暂停', 待办(设施, '暂停'), '设施')}${快捷('无人施工', 待办(工程, '无人施工'), '工程')}${快捷('暂停工程', 待办(工程, '暂停'), '工程')}</div><p class="base-note">${esc(视图.预测错误 || 视图.只读原因 || '查看设施 · 安排人手 · 规划建设')}</p></div></section>`;
}
