// @inline-module
import { 聚落库存, 汇总库存 } from './库存.ts'; // @inline
import { 获取建筑蓝图, 建筑等级配置 } from './建筑目录.ts'; // @inline

// Display-only projections: retain raw record references and never settle or assign workers here.
const 基地派工人数 = (明细: any, 旧人数: number) =>
  明细 === undefined ? Number(旧人数 ?? 0) : Object.values(明细).reduce<number>((和, 数) => 和 + Number(数), 0);
const 基地工程进度 = (工程: any) => 工程.已完成人日 / Math.max(1, 工程.总人日);
function 基地编号顺序(a: any, b: any): number {
  const 左 = a.id.match(/^建筑-(\d+)$/),
    右 = b.id.match(/^建筑-(\d+)$/);
  return 左 && 右
    ? Number(左[1]) - Number(右[1]) || a.id.localeCompare(b.id)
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
  return Object.values<any>(视图.系统?.实例 ?? {})
    .map(实例 => {
      const 项目 = 关联工程.get(实例.ID);
      const 预测 = 视图.设施运行预测?.[实例.ID];
      const 待生效 = 实例.生效日 > 今日;
      const 生效等级 = 待生效 ? (实例.前等级 ?? 0) : 实例.等级;
      const 配置 = 建筑等级配置(实例.蓝图ID, 生效等级 || 实例.等级);
      const 无人运营 = Boolean(配置?.所需人手 && !基地派工人数(实例.职业派工, 实例.投入人手));
      const status =
        实例.状态 === '损坏' || 实例.状态 === '暂停'
          ? 实例.状态
          : 待生效 && !生效等级
            ? '次日生效'
            : (预测?.状态 ??
              (无人运营
                ? '缺员'
                : 视图.预测中
                  ? '预测中'
                  : ((实例.运行日 === 今日 ? 实例.运行状态 : undefined) ?? (配置?.所需人手 ? '待预测' : '完好'))));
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
    })
    .sort((a, b) => Number(Boolean(b.reasons.length)) - Number(Boolean(a.reasons.length)) || 基地编号顺序(a, b));
}

function 基地粮水(视图: any) {
  const 需迁移 = 视图.迁移?.需要迁移 || (视图.系统 && Number(视图.系统.版本 ?? 0) < 2);
  const 收支 = 视图.预测中 || 视图.预测错误 || 需迁移 ? undefined : 视图.收支;
  const 资源 = ['食物', '水'].map(id => 收支?.资源?.find((项: any) => 项.资源ID === id));
  return { 需迁移, 收支, 资源 };
}

const 基地已建立 = (状态: any) => Boolean(状态.聚落?.名称 && 状态.聚落.名称 !== '无');

/** 只定位预览对象。缺口来自日结预测，不把蓝图满产或待领产出当成入库。 */
export function 基地今日要事(
  状态: any,
  视图: any,
  设施: Pick<ReturnType<typeof 基地设施列表>[number], 'id' | 'blueprint' | 'level' | 'raw' | 'status'>[] = 基地设施列表(
    状态,
    视图,
  ),
  工程: Pick<ReturnType<typeof 基地工程列表>[number], 'id' | 'status' | 'reasons'>[] = 基地工程列表(状态, 视图),
): { 资源: string; 缺口: number; 设施ID: string; 工程ID: string } {
  const {
    资源: [食物, 水],
  } = 基地粮水(视图);
  const 明细 = [水, 食物].filter(项 => 项 && Number.isFinite(项.库存) && Number.isFinite(项.净额));
  const 短缺 = 明细.find(项 => 项.库存 + 项.净额 < 0);
  const 资源 = 短缺 ? 短缺.资源ID : '',
    缺口 = 短缺 ? -短缺.净额 - 短缺.库存 : 0;
  if (视图.只读原因 || !基地已建立(状态) || !明细.length) return { 资源, 缺口, 设施ID: '', 工程ID: '' };

  const 职业账 = Object.entries<any>(视图.劳动力?.职业 ?? {});
  const 目标 = 设施.find(项 => {
    // 有缺口时也可以给正在运行、尚未满员的生产设施增派人手。
    if (项.status !== '缺员' && !(资源 && 项.status === '运行')) return false;
    const 蓝图 = 获取建筑蓝图(项.blueprint);
    const 配置 = 建筑等级配置(项.blueprint, 项.level);
    const 人数 = 基地派工人数(项.raw.职业派工, 项.raw.投入人手);
    if (!配置?.所需人手 || 人数 >= 配置.所需人手 || 蓝图.锁定原因 || (资源 && !(配置.产出[资源] > 0))) return false;
    return (
      !职业账.length ||
      职业账.some(([职, 岗]) => 岗.可派 > 0 && (蓝图.允许职业 === '全部' || 蓝图.允许职业.includes(职)))
    );
  });
  const 停工 = 工程.find(项 => 项.status === '施工中' && 项.reasons.includes('无人施工'));
  return { 资源, 缺口, 设施ID: 目标 ? 目标.id : '', 工程ID: 停工 ? 停工.id : '' };
}

export const 基地功能 = {
  设施: '设施运营',
  建造: '新建建筑',
  工程: '在建工程',
  人口: '人口分工',
  账目: '仓库收支',
  专项: '专项功能',
};
export const 档案主题 = `
  --pine:#243f35;--paper:#f4eddc;--leaf:#fcf8ee;--ink:#342f26;--dim:#706554;
  --gold:#b39760;--rule:#d9cbae;--seal:#a33f32;--gain:#37664a;
  --song:"Songti SC","Source Han Serif SC","Noto Serif CJK SC",STSong,SimSun,serif;
  --hei:"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif;
  color:var(--ink);font:14px/1.45 var(--hei);font-variant-numeric:tabular-nums;
`;

const 基地摘要样式 = `
.base-summary{${档案主题}container-type:inline-size;background:var(--paper);overflow-wrap:anywhere;border-radius:6px;overflow:hidden}
.base-summary *{box-sizing:border-box;min-width:0}
.base-summary button,.base-summary summary{cursor:pointer;color:var(--pine);font:inherit;font-variant-numeric:tabular-nums;min-height:44px;background:var(--leaf);border:0;padding:5px;border-radius:4px}
.base-summary .title{background:linear-gradient(105deg,#203e34,#365646);color:#fff8e6;display:flex;justify-content:space-between;gap:6px;padding:5px 9px;align-items:center;border-bottom:2px solid var(--gold)}
.base-summary .title b{font:700 20px/1.25 var(--song);letter-spacing:.06em}
.base-summary .title span{font-size:12px;color:#f8e8c9}
.base-summary .grid{display:grid;grid-template-columns:repeat(3,1fr)}
.base-summary .stores{padding:3px 0;background:var(--leaf);border-bottom:1px solid var(--rule)}
.base-summary .stores button{display:flex;flex-direction:column;align-items:center;padding:0 2px;font-size:13px;line-height:1.25;border-radius:0}
.base-summary .stores button+button{border-left:1px solid var(--rule)}
.base-summary .stores b{font:700 20px/1.2 ui-monospace,Consolas,monospace}
.base-summary .stores small{font-size:12px;color:var(--dim)}
.base-summary .grid br{display:none}
.base-summary .up{color:var(--gain)}
.base-summary .down{color:var(--seal)}
.base-summary .food-forecast summary{padding:12px 10px;background:transparent;font-size:13px;line-height:20px;color:var(--pine)}
.base-summary details p,.base-summary [role=status]{margin:0;padding:4px 10px}
.base-summary .stats{padding:2px 6px;border-block:1px solid var(--rule);line-height:1.4;font-size:13px}
.base-summary .stats div{display:grid;grid-template-columns:repeat(4,1fr);gap:3px}
.base-summary .stats span:first-child{color:var(--pine);font-weight:650}
.base-summary .stats div:not(:first-child) span:last-child{grid-column:span 2}
.base-summary .alert{display:flex;gap:7px;align-items:center;width:100%;background:transparent;color:var(--seal);text-align:left;padding:4px 7px;font-size:13px}
.base-summary .alert:before{content:"!";flex:none;font:bold 14px/17px var(--song);border:1.5px solid;width:17px;text-align:center;transform:rotate(-6deg);border-radius:2px}
.base-summary .alert:after{content:"›";font-size:19px;margin-left:auto}
.base-summary .entries{grid-template-columns:repeat(2,1fr);gap:6px;padding:1px 4px 4px}
.base-summary .entries button{display:flex;align-items:center;justify-content:center;gap:9px;font-weight:650;border:1px solid var(--rule);border-bottom-color:var(--gold);padding:4px 2px;background:linear-gradient(105deg,#fffaf0,#f7efda)}
.base-summary .entries i{width:30px;height:30px;padding:2px;border:1.5px solid;box-shadow:inset 0 0 0 1px var(--leaf),inset 0 0 0 2px #243f3540;border-radius:6px 4px 5px 4px;transform:rotate(-3deg)}
.base-summary .entries i:before{content:"";display:block;width:100%;height:100%;background:currentColor}
.base-summary .entries button:nth-child(even) i{transform:rotate(3deg)}
.base-summary button:is(:hover,:focus-visible),.base-summary summary:focus-visible{background:#e1ecde;outline:2px solid #427367;outline-offset:-2px}
@container (min-width:315px){
.base-summary .stats{padding:7px 10px;line-height:1.65;font-size:14px}
.base-summary .title{padding:8px 12px}
.base-summary .stores{padding:9px 0}
.base-summary .stores b{font-size:22px;margin:2px 0}
.base-summary .entries button{padding:8px 4px;gap:12px}
.base-summary .entries i{width:34px;height:34px}
}
@container (min-width:480px){.base-summary .entries{grid-template-columns:repeat(3,1fr)}}`;

export function 基地列表摘要(状态: any, 视图: any): string {
  const esc = (value: unknown) =>
    String(value ?? '').replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
    );
  const 设施 = 基地设施列表(状态, 视图),
    工程 = 基地工程列表(状态, 视图);
  const { 需迁移, 收支, 资源 } = 基地粮水(视图);
  const 聚落 = 状态.聚落 ?? {},
    有基地 = 基地已建立(状态);
  const 人 = 视图.劳动力 ?? {},
    要事 = 基地今日要事(状态, 视图, 设施, 工程);
  const 动作 = (页: string, 文: string, 属性 = '') =>
    `<button type="button" data-base-open="${页}" ${属性}>${文}</button>`;
  const 头 = `<section class="base-summary"><style>${基地摘要样式}</style><div class="title"><b>${esc(有基地 ? 聚落.名称 : '尚无据点')}</b><span>${esc(聚落.类型)} · 民心 ${esc(聚落.民心 ?? '—')}</span></div>`;
  const 只读 = 视图.只读原因 ? `<p role="status">${esc(视图.只读原因)}</p>` : '';
  if (!有基地 || 需迁移 || 视图.开局?.可初始化)
    return (
      头 +
      只读 +
      (!有基地
        ? '<p>尚无设施或工程 · 0 座设施 · 0 项工程</p>' + (视图.预测中 ? '预测中…' : '') + 动作('建造', '浏览建筑图鉴')
        : 动作('设施', 需迁移 ? '核对旧据点迁移' : '选择营地起点')) +
      '</section>'
    );
  const 明细 = (项: any, 名: string) => {
    const 材 = 名 === '建材',
      值 = (n: number) => (材 ? n.toFixed(1) : esc(n));
    const 缺 = 项 && -项.库存 - 项.净额;
    return 动作(
      '账目',
      名 +
        (项
          ? `<b>${值(项.库存)}</b><span class="${项.净额 < 0 ? 'down' : 'up'}">${项.净额 > 0 ? '+' : ''}${值(项.净额)}/日</span>` +
            (!材 && 项.净额 < 0
              ? `<br><small>${缺 > 0 ? '明日缺 ' + 缺 : '可撑 ' + esc(项.可撑天数 ?? Math.floor(项.库存 / -项.净额)) + ' 天'}</small>`
              : '')
          : '<b>—</b>'),
      'data-resource="' + 名 + '"',
    );
  };
  const 待领 = 视图.仓储?.待领 ?? Object.values(视图.系统?.待领产出 ?? {});
  const 瓶颈 = 资源.filter(x => x && x.库存 + x.净额 < 0);
  const 汇 = 汇总库存(聚落库存(状态).map(([, 物]) => 物));
  const 其他 = ['药品', '燃料', '电力', '晶核', '机件'].map(id => {
    const 账 = 收支?.资源.find((x: any) => x.资源ID === id);
    const 数 =
      id === '晶核'
        ? Object.values(汇.晶核).reduce((a, b) => a + b, 0)
        : (账?.库存 ?? 汇[id as '药品' | '燃料' | '电力']);
    return 数 === undefined
      ? ''
      : '<p>' + esc((账?.名称 ?? id) + ' ' + 数 + (账 ? ' · ' + 账.净额 + '/日' : '')) + '</p>';
  });
  const 近期 = 工程
    .filter(x => 视图.工期?.[x.id]?.预计完工日)
    .sort((a, b) => 视图.工期[a.id].预计完工日 - 视图.工期[b.id].预计完工日)[0];
  const 提醒: string[] = [];
  const 提示 = (页: string, 文: string, 属性 = '') =>
    提醒.push(动作(页, esc(文), 'class="alert" ' + 属性));
  const 目标 = 设施.find(x => x.id === 要事.设施ID && 视图.票据);
  if (目标) 提示('设施', 目标.name + ' · 预览运营派工', 'data-base-suggest="' + esc(目标.id) + '"');
  else if (要事.缺口) 提示('账目', '粮水不足 · 查看收支');
  const 仓 = 视图.仓储;
  const 仓提示 = Object.entries(仓?.容量 ?? {})
    .filter(([u, n]) => 仓.已用[u] >= Number(n))
    .map(
      ([u, n]) =>
        '已满 ' +
        仓.已用[u] +
        '/' +
        n +
        ' ' +
        u +
        ' · 当前待领 ' +
        待领.filter((x: any) => x.单位 === u).reduce((a: number, x: any) => a + x.数量, 0) +
        ' ' +
        u,
    );
  for (const x of 收支?.资源 ?? [])
    if (x.待领) 仓提示.push('预计下次跨日 ' + x.名称 + ' ' + x.待领 + ' ' + x.单位 + ' 无法入库');
  if (仓提示.length || 待领.length) 提示('账目', 仓提示.join(' · ') || '查看待领产出', 'data-warehouse');
  const 异常 = 设施.filter(x => x.reasons.length);
  for (const 原因 of new Set(异常.filter(x => x !== 目标).map(x => x.status)))
    提示(
      '设施',
      原因 + ' ' + 异常.filter(x => x !== 目标 && x.status === 原因).length,
      'data-base-reason="' + esc(原因) + '"',
    );
  if (要事.工程ID && 视图.票据 && 人.施工可用人数 > 0)
    提示('工程', '无人施工 · 预览施工派工', 'data-base-project="' + esc(要事.工程ID) + '"');
  else if (工程.some(x => x.reasons.length)) 提示('工程', '查看停工项目', 'data-base-attention="true"');
  const 数据行 = (...列: string[]) => '<div>' + 列.map(文 => '<span>' + esc(文) + '</span>').join('') + '</div>';
  const 入口 = Object.entries(基地功能)
    .map(([页, 名], i) =>
      动作(
        页,
        '<i aria-hidden="true"></i>' + 名,
        'data-phone-key="base-' + 页 + '"' + (i ? '' : ' data-base-resume="true"'),
      ),
    )
    .join('');
  return (
    头 +
    只读 +
    `<div class="grid stores" aria-label="库存与每日预测">${明细(资源[0], '食物')}${明细(资源[1], '水')}${明细(收支?.可用建材, '建材')}</div>
  ${收支 ? '' : esc(视图.预测错误 || (视图.预测中 ? '正在核算日净额…' : '等待收支记录'))}
  <details data-phone-key="base-food" class="food-forecast"><summary>更多资源与预测</summary>
  ${瓶颈.length ? 瓶颈.map(x => esc(x.资源ID)).join('、') + '下次日结不足 · ' + 瓶颈.map(x => esc(x.资源ID) + '下次缺 ' + (-x.库存 - x.净额)).join(' · ') : 收支?.可撑天数 === null ? '粮水平衡或有结余' : ''}
  ${收支?.民心预测 ? '<p>民心预计 ' + esc(收支.民心预测.预计民心) + '</p>' : ''}
  ${其他.join('')}
  ${待领.length ? '<p>待领未计入库存 · ' + 待领.map((x: any) => esc(x.名称 + x.数量 + x.单位)).join('、') + '</p>' : ''}
  ${动作('账目', '查看收支')}</details>
  <div class="stats">
  ${数据行('人口 ' + (人.总人口 ?? '—'), '运营 ' + (人.运营已派人数 ?? '—'), '施工 ' + (人.施工已派人数 ?? '—'), '可派 ' + (人.施工可用人数 ?? '—'))}
  ${数据行('设施 ' + 设施.length + ' 座', 设施.filter(x => x.status === '运行').length + ' 运行', 异常.length + ' 待处理')}
  ${工程.length ? 数据行('工程 ' + 工程.length + ' 项', 工程.filter(x => x.reasons.length).length + ' 项停工') : '暂无在建工程'}
  ${近期 ? esc(近期.name) + ' ' + Math.floor(近期.progress * 100) + '% · 预计第 ' + esc(视图.工期[近期.id].预计完工日) + ' 天竣工' : ''}</div>
  ${提醒.slice(0, 1).join('')}<div class="grid entries">${入口}</div>${提醒.slice(1).join('')}</section>`
  );
}
