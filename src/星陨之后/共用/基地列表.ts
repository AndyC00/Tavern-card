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

function 基地粮水(视图: any) {
  const 需迁移 = 视图.迁移?.需要迁移 || (视图.系统 && Number(视图.系统.版本 ?? 0) < 2);
  const 收支 = 视图.预测中 || 视图.预测错误 || 需迁移 ? undefined : 视图.收支;
  const 资源 = ['食物', '水'].map(id => 收支?.资源?.find((项: any) => 项.资源ID === id));
  return { 需迁移, 收支, 资源 };
}

const 基地已建立 = (状态: any) => Boolean(状态.聚落?.名称 && 状态.聚落.名称 !== '无');

/** 只定位预览对象。缺口来自日结预测，不把蓝图满产或待领产出当成入库。 */
export function 基地今日要事(
  状态: any, 视图: any,
  设施: Pick<ReturnType<typeof 基地设施列表>[number], 'id' | 'blueprint' | 'level' | 'raw' | 'status'>[] = 基地设施列表(状态, 视图),
  工程: Pick<ReturnType<typeof 基地工程列表>[number], 'id' | 'status' | 'reasons'>[] = 基地工程列表(状态, 视图),
): { 资源: string; 缺口: number; 设施ID: string; 工程ID: string } {
  const { 资源: [食物, 水] } = 基地粮水(视图);
  const 明细 = [水, 食物].filter(项 => 项 && Number.isFinite(项.库存) && Number.isFinite(项.净额));
  const 短缺 = 明细.find(项 => 项.库存 + 项.净额 < 0);
  const 资源 = 短缺 ? 短缺.资源ID : '', 缺口 = 短缺 ? -短缺.净额 - 短缺.库存 : 0;
  if (视图.只读原因 || !基地已建立(状态) || !明细.length)
    return { 资源, 缺口, 设施ID: '', 工程ID: '' };

  const 职业账 = Object.entries<any>(视图.劳动力?.职业 ?? {});
  const 目标 = 设施.find(项 => {
    // 有缺口时也可以给正在运行、尚未满员的生产设施增派人手。
    if (项.status !== '缺员' && !(资源 && 项.status === '运行')) return false;
    const 蓝图 = 获取建筑蓝图(项.blueprint);
    const 配置 = 建筑等级配置(项.blueprint, 项.level);
    const 人数 = 基地派工人数(项.raw.职业派工, 项.raw.投入人手);
    if (!配置?.所需人手 || 人数 >= 配置.所需人手 || 蓝图.锁定原因 || (资源 && !(配置.产出[资源] > 0))) return false;
    return !职业账.length || 职业账.some(([职, 岗]) => 岗.可派 > 0 && (蓝图.允许职业 === '全部' || 蓝图.允许职业.includes(职)));
  });
  const 停工 = 工程.find(项 => 项.status === '施工中' && 项.reasons.includes('无人施工'));
  return { 资源, 缺口, 设施ID: 目标 ? 目标.id : '', 工程ID: 停工 ? 停工.id : '' };
}

// 摘要也在未加载管理器的手机里使用，山脊、灯火与资源图案不依赖插画包。
const 基地摘要样式 = `
.base-summary{margin-bottom:8px;color:#263831;font:14px/1.5 system-ui,sans-serif;overflow-wrap:anywhere;--base-paper:#fff9ed;--base-ink:#1b473e}
.base-summary *{box-sizing:border-box}
.base-summary .base-preview{display:grid;grid-template-columns:minmax(0,1fr);gap:10px;border-radius:12px;background:linear-gradient(130deg,#fcf6e9,#f2e6d2);padding:0 10px 10px}
.base-summary p{font-size:12px;margin:0;color:#635545}
.base-summary button{min-width:0;min-height:44px;max-width:100%;border:1px solid #c5ad86;border-radius:7px;background:#fffaf080;color:var(--base-ink);padding:6px;font:700 14px/1.4 system-ui,sans-serif;cursor:pointer;touch-action:manipulation}
.base-summary button:active{filter:brightness(.9)}
.base-summary :is(button,summary):focus-visible{outline:3px solid #b97629;outline-offset:1px}
.base-summary .base-dawn{position:relative;isolation:isolate;margin:0 -10px;padding:10px 14px;height:72px;border-radius:12px 12px 0 0;overflow:hidden;color:#fffbeb;text-shadow:0 1px 4px #122f2d;background:linear-gradient(90deg,#113733 3%,#123a35e8 31%,transparent 64%),radial-gradient(circle at 70% 42%,#fffbd2 0 10px,#f7d088 11px,transparent 28%),linear-gradient(#4c7070,#e4bb85 53%,#183a36)}
.base-summary .base-dawn:before,.base-summary .base-dawn:after{content:'';position:absolute;inset:0;z-index:-1;background:#264941ad;clip-path:polygon(0 75%,34% 42%,41% 55%,48% 37%,54% 50%,59% 43%,66% 57%,75% 34%,79% 40%,92% 11%,100% 30%,100% 100%,0 100%)}
.base-summary .base-dawn:after{background:#153d35;clip-path:polygon(0 90%,42% 66%,49% 72%,53% 57%,56% 64%,58% 34%,60% 61%,62% 48%,64% 69%,68% 74%,72% 61%,77% 57%,83% 70%,90% 46%,93% 54%,95% 27%,97% 55%,100% 46%,100% 100%,0 100%)}
.base-summary .base-dawn i{position:absolute;right:10%;bottom:17px;width:36px;height:18px;background:repeating-linear-gradient(#694532 0 2px,#563a29 2px 4px);box-shadow:0 3px 0 #392b23;z-index:0}
.base-summary .base-dawn i:before{content:'';position:absolute;inset:-16px -5px 15px;background:linear-gradient(130deg,#382d28 40%,#a7673d 42%,#684231 85%);clip-path:polygon(0 100%,32% 0,73% 0,100% 100%)}
.base-summary .base-dawn i:after{content:'';position:absolute;top:4px;left:7px;width:6px;height:8px;background:#ffdc81;box-shadow:17px 0 #ffdc81,0 0 9px #ffb643,17px 0 9px #ffb643}
.base-summary .base-dawn h3,.base-summary .base-dawn p{position:relative;width:65%;margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.base-summary .base-dawn h3{font:700 21px/30px 'Noto Serif CJK SC',serif}
.base-summary .base-dawn p{color:#fff0d0}
.base-summary .base-today,.base-summary .base-stats,.base-summary .base-report{border:1px solid #d6bc94;border-radius:10px;background:var(--base-paper);padding:10px;box-shadow:0 2px 4px #77512d0d}
.base-summary .base-today{background:radial-gradient(100px 80px at right 30%,#efe0bc,transparent),linear-gradient(120deg,#fffbf2,#f9efd7)}
.base-summary .base-today-copy{position:relative;display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:18px 29px 18px 18px;margin-bottom:10px}
.base-summary .base-today-copy>*{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.base-summary .base-today-copy b{font-size:12px;color:var(--base-ink)}
.base-summary .base-today-copy strong{font:700 18px/29px 'Noto Serif CJK SC',serif}
.base-summary .base-today.urgent b{color:#a53516}
.base-summary .base-today.urgent b:before{content:'⚠︎';margin-right:5px}
.base-summary .base-drop{position:absolute;right:6%;top:24px;width:33px;height:33px;border-radius:2px 70% 55%;transform:rotate(45deg);background:radial-gradient(ellipse at 28% 79%,#e9f8f7 0 6%,transparent 12%),linear-gradient(100deg,#b6dad4,#468996 65%,#255c6e);box-shadow:inset 0 0 0 2px #fffbeca0,0 0 0 1px #3d7277,5px 5px 8px #96744555}
.base-summary .base-grain{position:absolute;right:9%;top:25px;width:2px;height:46px;background:#916133;transform:rotate(33deg);overflow:visible}
.base-summary .base-grain:before,.base-summary .base-grain:after{content:'';position:absolute;right:1px;top:0;width:10px;height:12px;border-radius:0 90%;background:#dca449;box-shadow:0 12px #c38c31,0 24px #a66c2c}
.base-summary .base-grain:after{right:auto;left:1px;transform:scaleX(-1)}
.base-summary .urgent :is(strong,p){padding-right:44px}
.base-summary .base-today button{display:block;width:100%;padding-inline:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#fffbef;background:linear-gradient(115deg,#26594b,#194237);border:1px solid #173f35;box-shadow:inset 0 0 0 2px #2b5e50,inset 0 0 0 3px #ad986d80,0 2px 4px #55402133}
.base-summary .base-today button:after{content:' →';color:#efce85}
.base-summary .base-actions,.base-summary .base-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.base-summary .base-stats{padding:7px 0;gap:0;grid-template-columns:repeat(4,minmax(0,1fr));text-align:center;color:#665845;font:13px/18px system-ui,sans-serif}
.base-summary .base-stats span+span{border-left:1px solid #e3cfac}
.base-summary .base-stats b{display:block;font:700 21px/25px Georgia,serif;color:#28342c}
.base-summary .base-report{display:grid;grid-template-columns:minmax(0,1fr);gap:6px}
.base-summary .base-report summary{cursor:pointer;min-height:44px;line-height:22px;padding:11px 0;font-weight:700}
.base-summary .food-forecast{border-block:1px solid #e0d0b6}
.base-summary .food-forecast button{width:100%;margin:8px 0}
`;

export function 基地列表摘要(状态: any, 视图: any): string {
  const esc = (value: unknown) => String(value ?? '').replace(
    /[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
  const 设施 = 基地设施列表(状态, 视图), 工程 = 基地工程列表(状态, 视图);
  const 待办 = (列: { reasons: string[] }[], 原因: string) => 列.filter(项 => 项.reasons.includes(原因)).length;
  const 快捷 = (名称: string, 页: '设施' | '工程', 原因 = 名称) => {
    const 数量 = 待办(页 === '设施' ? 设施 : 工程, 原因);
    return 数量 ? `<button type="button" data-phone-key="base-${页}-${原因}" data-base-reason="${原因}" data-base-open="${页}" data-base-attention="true">${名称} ${数量}</button>` : '';
  };
  const { 需迁移, 收支, 资源 } = 基地粮水(视图);
  const 聚落 = 状态.聚落 ?? {}, 有基地 = 基地已建立(状态);
  const 粮水预测 = () => {
    if (!有基地) return '';
    if (需迁移) return '<p>完成基地迁移后可预测粮水。</p>';
    if (视图.预测错误) return '<p>粮水预测暂时不可用。</p>';
    if (视图.预测中) return '<p>粮水预测中…</p>';
    if (!资源.every(项 => 项 && (项.可撑天数 === null || Number.isFinite(项.可撑天数)))) return '<p>等待粮水收支记录。</p>';
    const 天 = 视图.收支.可撑天数;
    const 瓶颈 = 资源.filter(项 => 项.可撑天数 === 天).map(项 => 项.资源ID).join('、');
    const 标题 = 天 === null ? '粮水收支平衡或有结余'
      : 天 === 0 ? `${瓶颈}下次日结不足` : `${瓶颈}预计可撑 ${天} 天`;
    const 明细 = 资源.map(项 => {
      const 缺口 = Math.max(0, -项.净额 - 项.库存);
      return `<p>${esc(项.资源ID)} · 入库 ${esc(项.入库)} − 运行 ${esc(项.运行耗材)} − 居民 ${esc(项.居民消耗)}
        · ${项.可撑天数 === null ? '无净消耗' : '可撑 ' + esc(项.可撑天数) + ' 天'}${缺口 ? ' · 下次缺 ' + esc(缺口) + esc(项.单位) : ''}</p>`;
    }).join('');
    const 待领 = Object.values<any>(视图.系统?.待领产出 ?? {}).filter(项 => ['食物', '水'].includes(项.资源ID) && 项.数量 > 0);
    return `<details class="food-forecast" data-phone-key="base-food"><summary style="color:${天 === null || 天 > 7 ? 'inherit' : 天 <= 3 ? '#9a361b' : '#80501b'}">${esc(标题)}</summary>
      ${明细}${待领.length ? '<p>待领（未计入库存） ' + 待领.map(项 => esc(项.名称 + 项.数量 + 项.单位)).join('、') + '</p>' : ''}
      <p>按当前收支估算，人口、派工或库存变化会影响结果。</p>
      <button type="button" data-phone-key="base-balance" data-base-open="账目">查看收支</button></details>`;
  };
  const 人力 = 视图.劳动力 ?? {}, 民心 = 收支?.民心预测;
  const 民心文本 = 民心
    ? `<p>跨日民心预测：基础 ${esc(民心.基础变化)} · 经营奖励 +${esc(民心.经营奖励)} · 预计 ${esc(民心.预计民心)}。${esc(Array.isArray(民心.说明) ? 民心.说明.join('；') : 民心.说明)}</p>` : '';
  const 待处理设施 = 设施.filter(项 => 项.reasons.length).length, 待处理工程 = 工程.filter(项 => 项.reasons.length).length;
  const 空白 = !设施.length && !工程.length;
  const 简介 = [聚落.类型, 聚落.控制者].filter(Boolean).join(' · ');
  const 要事 = 基地今日要事(状态, 视图, 设施, 工程);
  const 目标 = 设施.find(项 => 项.id === 要事.设施ID), 项目 = 工程.find(项 => 项.id === 要事.工程ID);
  const 概况 = `${设施.length} 座设施 · ${工程.length} 项工程`;
  const 说明 = 视图.预测错误 || 视图.只读原因;
  const 行动 = () => {
    if (!有基地) return { 标题: '还没有聚落', 提示: '建立据点后才能开工', 按钮: '浏览建筑图鉴', 页: '建造' };
    if (需迁移) return { 标题: '基地资料待迁移', 提示: '核对职业和派工后再预测收支', 按钮: '查看迁移方案', 页: '设施' };
    if (视图.预测错误) return { 标题: '收支预测暂不可用', 提示: '请稍后重新打开基地', 按钮: '查看设施', 页: '设施' };
    if (视图.预测中) return { 标题: '粮水预测中…', 提示: 概况, 按钮: '查看设施', 页: '设施' };
    if (视图.开局?.可初始化) return { 标题: '选择营地起点', 提示: '先核对初始设施与物资', 按钮: '查看开局方案', 页: '设施' };
    if (要事.缺口) {
      const 账 = 资源.find(项 => 项.资源ID === 要事.资源);
      return {
        标题: `明天还缺 ${要事.缺口} ${账.单位 ?? '份'}${要事.资源}`,
        提示: `库存 ${账.库存} ${账.单位 ?? '份'} · 日净耗 ${-账.净额} ${账.单位 ?? '份'}`,
        按钮: `查看${要事.资源}的收支`, 页: '账目',
      };
    }
    if (视图.只读原因) return { 标题: '基地概况', 提示: 概况, 按钮: '查看设施', 页: '设施' };
    if (目标) return { 标题: `${目标.name}缺员`, 提示: '先预览产出，再确认人手', 按钮: '查看设施', 页: '设施' };
    if (项目) return { 标题: '工程无人施工', 提示: `${项目.name} · ${项目.raw.类型}`, 按钮: '查看施工安排', 页: '工程' };
    if (待处理设施 || 待处理工程) return { 标题: '检查停工原因', 提示: `待处理：${待处理设施} 座设施 · ${待处理工程} 项工程`, 按钮: '查看待处理项', 页: 待处理设施 ? '设施' : '工程', 待处理: true };
    if (空白) return { 标题: '从第一座设施开始', 提示: '查看材料与工期，确认后再开工', 按钮: '选择建筑', 页: '建造' };
    const 够用 = 资源.every(项 => 项 && 项.库存 + 项.净额 >= 0);
    return { 标题: 够用 ? '明天粮水够用' : '等待粮水收支记录', 提示: 概况, 按钮: '查看粮水账目', 页: '账目' };
  };
  const { 标题, 提示, 按钮, 页, 待处理 } = 行动();
  const 派工 = 视图.票据 && 目标;
  const 施工 = 视图.票据 && !要事.缺口 && !派工 && 项目 && 人力.施工可用人数 > 0;
  const 在岗 = 派工 ? `${目标.name} · ${基地派工人数(目标.raw.职业派工, 目标.raw.投入人手)}/${建筑等级配置(目标.blueprint, 目标.level)!.所需人手} 人在岗` : '';
  const 动作 = 派工 ? `data-base-open="营地" data-base-suggest="${esc(目标.id)}"`
    : 施工 ? `data-base-open="营地" data-base-project="${esc(项目.id)}"`
      : `data-base-open="${页}"${待处理 ? ' data-base-attention="true"' : ''}`;
  const 标签 = 要事.缺口 ? (要事.资源 === '水' ? '供水告急' : '食物告急') : '今日要事';
  const 原因入口 = 快捷('待派运营', '设施', '缺员') + 快捷('缺耗材', '设施') + 快捷('损坏', '设施')
    + 快捷('运营暂停', '设施', '暂停') + 快捷('无人施工', '工程') + 快捷('暂停工程', '工程', '暂停');
  return `<section class="base-summary"><style>${基地摘要样式}</style>
    <div class="base-preview">
      <div class="base-dawn"><i aria-hidden="true"></i><h3>${esc(有基地 ? 聚落.名称 : '聚落建设')}</h3><p>${esc(简介 || 概况)}</p></div>
      <div class="base-today${要事.缺口 ? ' urgent' : ''}">
        <div class="base-today-copy">
          <b>${标签}${视图.只读原因 ? ' · 只读' : ''}</b>
          <strong>${esc(标题)}</strong><p>${esc(提示)}</p><p>${esc(在岗 || 说明 || (施工 ? '先预览工期，再确认人手' : ''))}</p>
          ${要事.缺口 ? `<i aria-hidden="true" class="${要事.资源 === '水' ? 'base-drop' : 'base-grain'}"></i>` : ''}
        </div>
        <button type="button" data-phone-key="base-today" ${动作}>${esc(派工 ? `给${目标.name}派工` : 施工 ? `给${项目.name}安排施工` : 按钮)}</button>
      </div>
      <div class="base-actions"><button type="button" data-phone-key="base-manage" data-base-resume="true" data-base-open="设施">管理基地 ↗</button><button type="button" data-phone-key="base-projects" data-base-open="工程">工程 ${工程.length}</button></div>
      <div class="base-stats"><span>水<b>${esc(资源[1]?.库存 ?? '—')}</b></span><span>食物<b>${esc(资源[0]?.库存 ?? '—')}</b></span><span>民心<b>${esc(聚落.民心 ?? '—')}</b></span><span>可派<b>${esc(人力.施工可用人数 ?? '—')}</b></span></div>
      <div class="base-report">
        <p>${概况}</p><p>待处理：${待处理设施} 座设施 · ${待处理工程} 项工程</p>${空白 ? '<p>尚无设施或工程。</p>' : ''}
        ${原因入口 ? `<div class="base-actions">${原因入口}</div>` : ''}
        ${粮水预测()}
        <p>${资源.map((项, i) => `${['食物', '水'][i]} ${项 ? `${项.净额 > 0 ? '+' : ''}${esc(项.净额)} / 日 · 预测` : 视图.预测中 ? '预测中…' : '等待记录'}`).join(' · ')}</p>
        <p>总人口 ${esc(人力.总人口 ?? '—')} · 可用 ${esc(人力.可用人数 ?? '—')} · 运营 ${esc(人力.运营已派人数 ?? '—')} · 施工 ${esc(人力.施工已派人数 ?? '—')}</p>
        <p>施工可用 ${esc(人力.施工可用人数 ?? '—')} 人 · 当前民心 ${esc(聚落.民心 ?? '—')}</p>${民心文本}
      </div>
    </div></section>`;
}
