// @inline-module
// @base-panorama
const 建材数量文本 = (值: number) => Number(值).toFixed(1);
import { 建筑蓝图表, 获取建筑蓝图, 建筑等级配置 } from './建筑目录.ts'; // @inline
import { 创建基地摘要 } from './基地摘要.ts'; // @inline
declare function 加载基地全景运行时(目标窗?: Window): any;

type 建筑界面记录 = Record<string, any>;
type 建筑界面服务 = {
  查看: (s: 建筑界面记录, 楼层: number) => 建筑界面记录;
  预览: (票据: any, 操作: 建筑界面记录) => 建筑界面记录 | Promise<建筑界面记录>;
  提交: (票据: any, 操作: 建筑界面记录) => string | 建筑界面记录 | Promise<string | 建筑界面记录>;
};
const 建筑转义 = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const 建筑材料文本 = (表: any[] = []) => 表.map(x => `${x.阶位 ? x.阶位 + '阶' : ''}${x.名称 ?? x.资源ID} ${x.资源ID === '建材' ? 建材数量文本(x.数量) : x.数量} ${x.单位 ?? ''}`).join('、') || '无';
const 建筑资源文本 = (表: 建筑界面记录 = {}) => Object.entries(表).map(([名, 数]) => `${名} ${名 === '建材' ? 建材数量文本(Number(数)) : 数}`).join('、') || '无';
const 建筑职业 = ['女仆', '妓女', '陪酒女', '战斗人员', '食物收集', '工匠', '研究员', '医护', '空闲'];
const 建筑施工动作 = ['建造', '升级', '修缮', '施工派工', '批量升级', '批量施工派工'];
const 建筑派工动作 = [...建筑施工动作, '派工', '批量派工'];
const 建筑需迁移 = (图?: 建筑界面记录) => Boolean(图?.迁移?.需要迁移 || 图?.系统 && Number(图.系统.版本 ?? 0) < 2);
const 建筑合并派工 = (项: 建筑界面记录[]) => 项.reduce((表, x) => {
  for (const [职, 数] of Object.entries(x.职业派工 ?? {})) 表[职] = (表[职] ?? 0) + Number(数);
  return 表;
}, {} as 建筑界面记录);
const 建筑人手字段 = (表: 建筑界面记录) => ({ 职业派工: 表, 人数: Object.values(表).reduce<number>((和, 数) => 和 + Number(数), 0) });

/** 两个宿主共用同一套纯脚本工程操作；每个挂载点拥有独立草稿与报价。 */
export function 创建建筑界面(容器: HTMLElement, 刷新: () => void, 等待 = globalThis.waitGlobalInitialized) {
  if (typeof 加载基地全景运行时 === 'function') return 创建基地摘要(容器, 刷新, 加载基地全景运行时, 等待);
  const 全景 = (globalThis as any).__StarfallBasePanorama;
  if (全景) return 全景.createBridge(容器, 刷新, {
    getService: () => (globalThis as any).星陨之后_建筑,
    ready: () => 等待('星陨之后_建筑'),
    context: () => typeof SillyTavern !== 'undefined' ? SillyTavern.getCurrentChatId() : '',
    getOccupationService: () => (globalThis as any).星陨数值编辑,
    occupationReady: () => 等待('星陨数值编辑'),
  });
  let 已连接 = false, 连接错误 = '';
  let 上次服务: 建筑界面服务 | undefined;
  // 酒馆助手会在热重载时替换共享接口；不能继续持有已卸载 iframe 的函数。
  const 取服务 = () => 已连接 ? (globalThis as any).星陨之后_建筑 as 建筑界面服务 | undefined : undefined;
  let 界面: 建筑界面记录 | undefined, 状态: 建筑界面记录 = {};
  let 上下文 = '', 池 = '基地', 提示 = '', 忙碌 = false, 已销毁 = false;
  let 请求序号 = 0;
  let 报价: { 操作: 建筑界面记录; 结果: 建筑界面记录; 票据: any; 上下文: string } | undefined;
  const 遗物勾选 = new Map<string, string[]>();
  const 草稿 = new Map<string, Record<string, string>>();
  const 分组页 = new Map<string, number>();
  const 展开组 = new Set<string>();
  const esc = 建筑转义;
  const 人数值 = (键: string, 字段: string, 默认: number) => 草稿.get(键)?.[字段] ?? String(默认);
  const 禁用 = () => !界面?.票据 || 忙碌 || Boolean(界面?.只读原因) || 建筑需迁移(界面);
  const 按钮 = (动作: string, 文: string, 键 = '', 额外禁用 = false) => `<button type="button" data-building-action="${esc(动作)}" data-building-id="${esc(键)}" ${禁用() || 额外禁用 ? 'disabled' : ''}>${esc(文)}</button>`;
  const 输入 = (键: string, 字段: string, 标签: string, 默认: number, 最大?: number) => `<label>${标签}<input type="number" min="${字段 === '数量' ? 1 : 0}" step="1" ${最大 === undefined ? '' : `max="${最大}"`} data-building-field="${字段}" data-building-key="${esc(键)}" value="${esc(人数值(键, 字段, 默认))}" ${禁用() ? 'disabled' : ''}></label>`;
  const 可运营职业 = (ID: string) => { const 职 = 获取建筑蓝图(ID)?.允许职业; return 职 === '全部' || !职 ? 建筑职业 : 职; };
  const 职业草稿 = (键: string, 默认: 建筑界面记录 = {}, 前缀 = '职业:') => Object.fromEntries(建筑职业.flatMap(职 => {
    const 值 = 草稿.get(键)?.[前缀 + 职];
    return 值 !== undefined ? [[职, 值.trim() === '' ? NaN : Number(值)]] : 默认[职] ? [[职, 默认[职]]] : [];
  }));
  const 职业表单 = (键: string, 职业: readonly string[], 默认: 建筑界面记录 = {}, 迁移 = false, 前缀 = '职业:', 上限?: 建筑界面记录) => `<div class="bui-workers"><p>逐职业填写合计人数；职业人口在手动编辑中配置。女仆、妓女、陪酒女仅限女性。</p>${职业.map(职 => {
    const 岗 = (迁移 ? 迁移人力() : 界面?.劳动力?.职业)?.[职] ?? {};
    const 原派 = 迁移 ? 职业草稿(键, 默认)[职] ?? 0 : 默认[职] ?? 0;
    const 转入 = !迁移 && 前缀 === '职业:' && 草稿.get(键)?.转派来源 ? 职业草稿(键, {}, '转派职业:')[职] ?? 0 : 0;
    const 可派 = 上限?.[职] ?? Math.max(0, Number(岗.可派 ?? 0) + Number(原派) + Number(转入));
    const 值 = 人数值(键, 前缀 + 职, 默认[职] ?? 0);
    return `<div class="bui-worker"><label>${esc(职)}${['女仆', '妓女', '陪酒女'].includes(职) ? '（女性限定）' : ''}<input type="number" min="0" step="1" max="${可派}" data-building-field="${前缀 + 职}" data-building-key="${esc(键)}" value="${esc(值)}" ${(迁移 ? !界面?.票据 || 忙碌 || 界面?.只读原因 : 禁用()) ? 'disabled' : ''}></label><small>总量 ${esc(岗.总量 ?? 0)} · 运营 ${esc(岗.运营占用 ?? 0)} · 施工 ${esc(岗.施工占用 ?? 0)} · 本次可派 ${可派}${默认[职] ? `（含原派${默认[职]}）` : ''}</small>${Number(值) > 可派 ? `<p role="alert">${esc(职)}不足 ${Number(值) - 可派} 人，请核对职业人口与其他派工占用。</p>` : ''}</div>`;
  }).join('')}</div>`;
  const 迁移建议 = () => 界面?.迁移?.建议职业派工 ?? 报价?.结果.迁移?.建议职业派工 ?? { 实例: {}, 工程: {} };
  const 迁移人力 = () => {
    const 总量 = 界面?.迁移?.职业?.有效分工 ?? 界面?.迁移?.职业?.分工;
    if (!总量) return 界面?.劳动力?.职业;
    const 汇总 = (类: string) => 建筑合并派工(Object.entries<建筑界面记录>(迁移建议()[类] ?? {}).map(([ID, 明细]) => ({ 职业派工: 职业草稿(`迁移:${类}:${ID}`, 明细) })));
    const 运营 = 汇总('实例'), 施工 = 汇总('工程');
    return Object.fromEntries(建筑职业.map(职 => [职, { 总量: 总量[职] ?? 0, 运营占用: 运营[职] ?? 0, 施工占用: 施工[职] ?? 0, 可派: Number(总量[职] ?? 0) - Number(运营[职] ?? 0) - Number(施工[职] ?? 0) }]));
  };
  const 民心预测 = (民?: 建筑界面记录) => 民 ? `<p><b>跨日民心预测</b>：基础变化 ${esc(民.基础变化)} · 经营奖励 +${esc(民.经营奖励)} · 预计民心 ${esc(民.预计民心)}。${esc(Array.isArray(民.说明) ? 民.说明.join('；') : 民.说明)}</p>` : '';

  function 读取(s: 建筑界面记录, 楼层: number) {
    状态 = s;
    const 服务 = 取服务();
    let 新: 建筑界面记录 | undefined;
    try {
      新 = 服务?.查看(s, 楼层);
      连接错误 = '';
    } catch (error) {
      if (!连接错误) console.warn('[星陨之后·建筑界面] 读取失败', error);
      连接错误 = '建筑功能暂时不可用，请稍后再试。';
    }
    const 签 = JSON.stringify([楼层, 新?.票据 ?? null, s?.全局?.当前路线, s?.聚落?.名称]);
    if (上下文 !== 签 || 上次服务 !== 服务) {
      上下文 = 签; 报价 = undefined; 草稿.clear(); 分组页.clear(); 提示 = ''; 请求序号++; 忙碌 = false;
    }
    上次服务 = 服务;
    界面 = 新;
    return [新, 提示, 忙碌, 池, 报价?.结果];
  }
  function 渲染() {
    const 聚 = 状态.聚落 ?? {}, 系统 = 界面?.系统 ?? {}, 迁移 = 界面?.迁移;
    const 有基地 = Boolean(聚.名称 && 聚.名称 !== '无');
    const 季线 = 状态.全局?.当前路线 === '季伯常';
    const 拥有者 = 聚.控制者 && !['无', '待定', '未知'].includes(聚.控制者) ? 聚.控制者 : '据点拥有者';
    const 说明 = 季线 ? `向据点拥有者推动建设 · 当前对象：${拥有者}` : '签发工程单';
    const 只读 = 连接错误 || (!取服务() ? '正在连接建筑服务…' : 界面?.只读原因 || (!有基地 ? '尚无据点：可浏览蓝图，建立据点后才能开工。' : !界面?.票据 ? '历史楼层只读，请到最新楼层操作。' : ''));
    const 实例 = Object.values(系统.实例 ?? {}) as 建筑界面记录[];
    const 转派来源 = [...new Set(实例.filter(x => x.状态 === '完好' && x.投入人手 > 0).map(x => x.蓝图ID))];
    const 转派表单 = (键: string) => {
      const 来源 = 草稿.get(键)?.转派来源, 上限 = 建筑合并派工(实例.filter(x => x.状态 === '完好' && x.蓝图ID === 来源));
      return `<details><summary>从运营岗位转派施工（可选）</summary><label>来源设施群<select data-building-field="转派来源" data-building-key="${esc(键)}" ${禁用() ? 'disabled' : ''}><option value="">只使用各职业当前可派人员</option>${转派来源.map(ID => `<option value="${esc(ID)}" ${来源 === ID ? 'selected' : ''}>${esc(获取建筑蓝图(ID)?.名称)}</option>`).join('')}</select></label>${来源 ? 职业表单(键, 建筑职业.filter(职 => 上限[职] > 0), {}, false, '转派职业:', 上限) : ''}<small>转出人数必须包含在相同职业的施工人数内；来源不足整笔不保存，确认时核对生产损失。</small></details>`;
    };
    const 工程 = (Object.values(系统.工程 ?? {}) as 建筑界面记录[]).sort((a, b) => (a.优先级 ?? 0) - (b.优先级 ?? 0));
    const 收支 = 界面?.收支, 人力 = 界面?.劳动力 ?? 收支?.劳动力, 仓储 = 界面?.仓储 ?? 收支?.仓储;
    const 今日 = 有基地 && (收支 || 人力 || 仓储) ? `<section class="bui-box" aria-label="今日收支预览"><h4>今日收支预览</h4>${收支 ? `<p><b>${收支.可撑天数 === null ? '当前食水收支可维持' : `按当前配置，食水约可撑 ${esc(收支.可撑天数)} 天`}</b> · 公共口粮 ${esc(收支.口粮人数)} 人</p><p>这是下次跨日的预测，不是已到账收益，也不保证永久自给。${esc(收支.说明 || '待领不计入可用库存，人口、民心、派工、断供或事件变化会改变结果。')}</p><details open><summary>资源收支明细</summary>${(收支.资源 ?? []).map((资: any) => `<p><b>${esc(资.名称 ?? 资.资源ID)}</b> · 库存 ${esc(资.库存)} ${esc(资.单位)}<br>基础产出 ${esc(资.基础产出)} → 实产 ${esc(资.产出)}，入库 +${esc(资.入库)}，待领 ${esc(资.待领)}；运营 −${esc(资.运行耗材)}，居民 −${esc(资.居民消耗)}；<b>净额 ${Number(资.净额) > 0 ? '+' : ''}${esc(资.净额)}</b>${资.可撑天数 === null ? '' : ` · 约 ${esc(资.可撑天数)} 天耗尽`}</p>`).join('')}</details>${收支.停产?.length ? `<p><b>当前瓶颈</b>：${收支.停产.map((x: string) => esc(x)).join('；')}</p>` : '<p>当前没有已知停产设施。</p>'}${(收支.事实 ?? []).map((x: string) => `<p>${esc(x)}</p>`).join('')}` : ''}${人力 ? `<p><b>人手去向</b>：总人口 ${esc(人力.总人口)}，可用人数 ${esc(人力.可用人数)}；运营已派 ${esc(人力.运营已派人数)}，施工已派 ${esc(人力.施工已派人数)}，施工可用 ${esc(人力.施工可用人数)}。调整施工前先看现有岗位，不会自动从生产线上抽人。</p>${建筑职业.map(职 => `<p>${职}：总量 ${esc(人力.职业?.[职]?.总量 ?? 0)} · 运营 ${esc(人力.职业?.[职]?.运营占用 ?? 0)} · 施工 ${esc(人力.职业?.[职]?.施工占用 ?? 0)} · 可派 ${esc(人力.职业?.[职]?.可派 ?? 0)}</p>`).join('')}` : ''}${民心预测(收支?.民心预测)}${仓储 ? `<p><b>公共仓容量</b>：${Object.entries(仓储.容量 ?? {}).map(([单位, 容量]) => `${esc(单位)} ${esc(仓储.已用?.[单位] ?? 0)}/${esc(容量)}`).join('；')}（不同单位分别核算）</p>` : ''}</section>` : '';
    const 迁移区 = 建筑需迁移(界面) ? `<section class="bui-box"><h4>旧据点迁移预览</h4><p>旧系统版本低于 2 也需迁移。先核对旧设施、已付工料与建议职业来源；可编辑后重新预览。此操作不修改职业总人数、不请求 AI。</p>${['建筑', '工程', '职业改名', '派工缺口', '警告'].map(键 => `<details><summary>${键}（${迁移?.[键]?.length ?? 0}）</summary><ul>${(迁移?.[键] ?? []).map((项: any) => `<li>${esc(typeof 项 === 'string' ? 项 : JSON.stringify(项))}</li>`).join('')}</ul></details>`).join('')}${['实例', '工程'].map(类 => Object.entries<建筑界面记录>(迁移建议()[类] ?? {}).map(([ID, 明细]) => {
      const 项 = 系统[类]?.[ID], 映射 = (类 === '实例' ? 迁移?.建筑 : 迁移?.工程)?.find((x: any) => (x.ID ?? x.实例ID ?? x.映射?.ID ?? x.键) === ID);
      const 蓝图ID = 项?.蓝图ID ?? 映射?.蓝图ID ?? 映射?.映射?.蓝图ID;
      if (类 === '实例' && 蓝图ID && !建筑等级配置(蓝图ID, 映射?.等级 ?? 项?.等级 ?? 1)?.所需人手) return '';
      return `<details><summary>${类 === '实例' ? '运营' : '施工'} · ${esc(项?.名称 ?? 映射?.名称 ?? 获取建筑蓝图(蓝图ID)?.名称 ?? ID)}</summary>${职业表单(`迁移:${类}:${ID}`, 类 === '工程' ? 建筑职业 : 可运营职业(蓝图ID), 明细, true)}</details>`;
    }).join('')).join('')}<button type="button" data-building-action="迁移" ${!界面?.票据 || 忙碌 || 界面?.只读原因 ? 'disabled' : ''}>预览迁移确认</button></section>` : '';
    const 开局区 = 界面?.开局?.可初始化 ? `<section class="bui-box"><h4>确认据点初始方案</h4><p>基础存量设施方案按已确认人口配置；空白起步不赠送设施。两种方案都不补充库存。</p>${['基础', '空白'].map(方案 => `<button type="button" data-building-action="初始化" data-building-id="${方案}" ${!界面?.票据 || 忙碌 ? 'disabled' : ''}>预览${方案 === '基础' ? '基础存量设施方案' : '空白起步'}</button>`).join(' ')}</section>` : '';
    const 图鉴 = 建筑蓝图表.filter(蓝 => 蓝.池 === 池).map(蓝 => {
      const 级 = 建筑等级配置(蓝.ID, 1)!;
      const 前置 = [...蓝.前置.map(([ID, 等级]: any) => `${获取建筑蓝图(ID)?.名称 ?? ID} Lv${等级}`), 蓝.任选前置?.length ? `满足任一：${蓝.任选前置.map(([ID, 等级]: any) => `${获取建筑蓝图(ID)?.名称 ?? ID} Lv${等级}`).join(' 或 ')}` : '', 蓝.技术 ? `技术或图纸：${蓝.技术}` : '', 蓝.环境 ? `环境：${蓝.环境}` : '', 蓝.最早天数 ? `时代：第${蓝.最早天数}天起` : ''].filter(Boolean).join('；') || '无';
      const 已有 = 实例.filter(x => x.蓝图ID === 蓝.ID);
      const 可建 = 界面?.蓝图状态?.[蓝.ID];
      const 可建说明 = 可建 ? (可建.可执行 ? '可以建设' : 可建.原因) : '查看报价核对建设条件';
      return `<article class="bui-box" data-building-blueprint="${esc(蓝.ID)}" tabindex="-1"><h4>${esc(蓝.名称)} <small>最高 Lv${蓝.最大等级}${蓝.唯一 ? ' · 唯一' : ' · 可重复建造'}</small></h4><p><b>${esc(可建说明)}</b> · 已建 ${已有.length} 座（${[...new Set(已有.map(x => x.等级))].map(x => `Lv${x}`).join("、") || "无"}）</p><p>基础日产：${esc(建筑资源文本(级.产出))}；固定能力：${esc(建筑资源文本(级.效果))}</p><details><summary>一级材料、人手与前置链</summary><p>运营满员 ${级.所需人手} 人 · 日耗 ${esc(建筑资源文本(级.日耗))}</p><p>一级 ${级.总人日} 人日 · 最多 ${级.最大施工人数} 人同时施工</p><p>材料：${esc(建筑材料文本(级.材料))}</p><p>前置：${esc(前置)}</p><div class="bui-row">${[...蓝.前置, ...(蓝.任选前置 ?? [])].map(([ID, 等级]: any) => `<button type="button" data-building-jump="${esc(ID)}">查看${esc(获取建筑蓝图(ID)?.名称 ?? ID)} Lv${等级}</button>`).join('')}</div></details>${蓝.锁定原因 ? `<p role="note">${esc(蓝.锁定原因)}</p>` : ''}<details><summary>查看各级报价与效果</summary>${Array.from({ length: Number(蓝.最大等级) }, (_, i) => {
        const 配 = 建筑等级配置(蓝.ID, i + 1)!;
        return `<p><b>Lv${i + 1}</b> · ${配.总人日} 人日／施工上限 ${配.最大施工人数} 人<br>${esc(建筑材料文本(配.材料))}<br>日产 ${esc(建筑资源文本(配.产出))}；效果 ${esc(建筑资源文本(配.效果))}；满员 ${配.所需人手} 人；日耗 ${esc(建筑资源文本(配.日耗))}</p>`;
      }).join('')}</details><div class="bui-row">${职业表单(蓝.ID, 建筑职业)}${输入(蓝.ID, '优先级', '工程优先级', 0, 100000)}${!蓝.唯一 ? 输入(蓝.ID, '数量', '建造或升级数量', 1) : ''}${按钮('建造', 蓝.锁定原因 ? '尚未开放' : '查看建造报价', 蓝.ID, Boolean(蓝.锁定原因 || 蓝.唯一 && 已有.length))}${!蓝.唯一 && 已有.length ? 按钮('批量升级', '预览批量升级', 蓝.ID) : ''}</div>${转派表单(蓝.ID)}${蓝.唯一 && 已有.length ? '<small>已有该唯一建筑，可在已建列表升级。</small>' : ''}${已有.length || 工程.some(x => x.蓝图ID === 蓝.ID) ? `<details><summary>同型建筑批量派工（全部等级）</summary><p>后端按稳定 ID 顺序分配各职业合计人数，不是每座人数。</p>${已有.some(x => 建筑等级配置(蓝.ID, x.等级)?.所需人手) ? `${职业表单('批量运营:' + 蓝.ID, 可运营职业(蓝.ID), 建筑合并派工(已有))}${按钮('批量派工', '预览批量运营派工', 蓝.ID)}` : ''}${工程.some(x => x.蓝图ID === 蓝.ID) ? `${职业表单('批量施工:' + 蓝.ID, 建筑职业, 建筑合并派工(工程.filter(x => x.蓝图ID === 蓝.ID)))}${按钮('批量施工派工', '预览批量施工派工', 蓝.ID)}` : ''}</details>` : ''}</article>`;
    }).join('');
    const 能力 = 界面?.能力 ?? {};
    const 能力表单 = (项: 建筑界面记录) => {
      if (['identify', 'workshop'].includes(项.蓝图ID)) {
        const 鉴定 = 项.蓝图ID === 'identify', 已选 = 遗物勾选.get(项.ID) ?? [];
        const 遗物 = (界面?.遗物 ?? []).filter((物: any) => !物.排队 && (!鉴定 || !物.已鉴定));
        if (鉴定) return '<h4>遗物鉴定 · 每运营日跨日一件</h4>' +
          遗物.map((物: any) => `<label><input type="checkbox" data-relic-pick="${esc(项.ID)}" value="${esc(物.键)}" ${已选.includes(物.键) ? 'checked' : ''}>${已选.includes(物.键) ? 已选.indexOf(物.键) + 1 : ''} ${esc(物.名称)} · ${esc(物.来源)}</label>`).join('') +
          按钮('鉴定入队', '按顺序加入队列', 项.ID, !已选.length) +
          (项.鉴定队列 ?? []).map((条: any, i: number) => `<p>${i + 1}. ${esc(状态.物资?.库存?.[条.物品]?.名称)}${按钮('取消鉴定', '取消', 项.ID + ':' + 条.物品)}</p>`).join('');
        return '<h4>遗物铸造</h4>' + `<select data-building-field="目标" data-building-key="${esc(项.ID)}"><option value="">请选择遗物</option>${遗物.map((物: any) => `<option value="${esc(物.键)}" ${草稿.get(项.ID)?.目标 === 物.键 ? 'selected' : ''}>${esc(物.名称)} · ${物.已鉴定 ? esc(物.阶位 + '阶·' + 物.品质) : '盲铸'}</option>`).join('')}</select>` +
          `<select data-building-field="分类" data-building-key="${esc(项.ID)}">${['武器', '防具', '饰品'].map(类 => `<option ${草稿.get(项.ID)?.分类 === 类 ? 'selected' : ''}>${类}</option>`).join('')}</select>` + 按钮('遗物铸造', '预览铸造', 项.ID);
      }
      const 组 = 项.蓝图ID === 'research' ? [{ 类型: '研究', 标签: '选择研究项目', 项: (能力.研究选项 ?? []).filter((x: any) => !x.原因 && !x.已解锁).map((x: any) => [x.技术, `${x.技术}（${x.成本}研究点）`]) }]
        : 项.蓝图ID === 'identify' ? [{ 类型: '鉴定', 标签: '鉴定遗物', 项: (能力.鉴定 ?? []).map((x: any) => [x.键, x.名称]) }]
        : 项.蓝图ID === 'teleport' ? [{ 类型: '传送', 标签: '传送目的地', 项: (能力.锚点 ?? []).map((x: any) => [x.ID, x.地点]) }]
        : 项.蓝图ID === 'signal' ? [{ 类型: '绑定远端', 标签: '绑定通信地点', 项: (能力.远端候选 ?? []).map((x: string) => [x, x]) }, { 类型: '解绑远端', 标签: '解除通信绑定', 项: (能力.绑定 ?? []).map((x: string) => [x, x]) }] : [];
      const 预警 = 项.蓝图ID === 'forecast' ? `<p>威胁预警：${(能力.预警 ?? []).map((x: any) => esc(`${x.类型}：第 ${x.天数} 天，剩余 ${x.剩余天数} 天`)).join('；') || '当前观测范围内没有已确认事件。'}</p>` : '';
      const 研究说明 = 项.蓝图ID === 'research' ? `<p>当前研究点：${esc(能力.研究点 ?? 0)}</p><ul>${(能力.研究选项 ?? []).map((x: any) => `<li>${esc(x.技术)} · ${esc(x.成本)} 点 · ${esc(x.已解锁 ? '已解锁' : x.原因 || '可研究')}</li>`).join('')}</ul>` : '';
      return 研究说明 + 预警 + 组.map(组项 => {
        const 键 = 项.ID + ':' + 组项.类型, 值 = 人数值(键, '目标', '' as any);
        return `<div class="bui-row"><label>${组项.标签}<select data-building-field="目标" data-building-key="${esc(键)}" ${禁用() ? 'disabled' : ''}><option value="">请选择已确认目标</option>${组项.项.map(([ID, 名]: string[]) => `<option value="${esc(ID)}" ${值 === ID ? 'selected' : ''}>${esc(名)}</option>`).join('')}</select></label>${按钮(组项.类型, '预览' + 组项.类型, 键, !组项.项.length)}${!组项.项.length ? '<small>暂无已验证的可用目标。</small>' : ''}</div>`;
      }).join('');
    };
    const 实例分组 = new Map<string, 建筑界面记录[]>();
    for (const 项 of 实例) { const 键 = `${项.蓝图ID}:${项.等级}`; if (!实例分组.has(键)) 实例分组.set(键, []); 实例分组.get(键)!.push(项); }
    const 已建 = [...实例分组].map(([组键, 成员]) => {
      const 页数 = Math.max(1, Math.ceil(成员.length / 20)), 页 = Math.min(分组页.get(组键) ?? 0, 页数 - 1);
      const 组名 = `${获取建筑蓝图(成员[0].蓝图ID)?.名称 ?? 成员[0].名称} Lv${成员[0].等级}`;
      const 卡 = 成员.slice(页 * 20, (页 + 1) * 20).map(项 => {
      const 蓝 = 获取建筑蓝图(项.蓝图ID), 配 = 建筑等级配置(项.蓝图ID, 项.等级);
      return `<article class="bui-box"><h4>${esc(项.名称)} · Lv${项.等级} <small>${esc(项.状态)}</small></h4><p>固定日产 ${esc(建筑资源文本(配?.产出))} · 能力 ${esc(建筑资源文本(配?.效果))}</p>${配?.所需人手 ? `<details><summary>运营职业派工 · 当前 ${esc(建筑资源文本(项.职业派工))}</summary>${职业表单('运营:' + 项.ID, 可运营职业(项.蓝图ID), 项.职业派工)}${按钮('派工', '预览派工', 项.ID)}</details>` : '<p>此设施无需运营派工。</p>'}<details><summary>升级／修缮施工职业来源</summary>${职业表单(项.ID, 建筑职业)}${转派表单(项.ID)}<div class="bui-row">${按钮('升级', 项.等级 >= (蓝?.最大等级 ?? 0) ? '已满级' : '预览升级', 项.ID, !蓝 || 项.等级 >= 蓝.最大等级)}${按钮('修缮', '预览修缮', 项.ID)}</div></details>${能力表单(项)}</article>`;
      }).join('');
      return `<details data-building-group="${esc(组键)}" ${展开组.has(组键) ? 'open' : ''}><summary>${esc(组名)} · ${成员.length} 座 · 运营 ${成员.reduce((和, x) => 和 + (x.投入人手 ?? 0), 0)} 人</summary><p>实际运行 ${成员.filter(x => x.运行日 === 状态.世界?.天数 && x.运行状态 === "运行").length} 座；在建/升级 ${工程.filter(x => x.蓝图ID === 成员[0].蓝图ID).length} 单元。<br>本组固定日产 ${esc(建筑资源文本(成员.reduce((表, x) => { for (const [ID, 数] of Object.entries(建筑等级配置(x.蓝图ID, x.等级)?.产出 ?? {})) 表[ID] = (表[ID] ?? 0) + Number(数); return 表; }, {} as 建筑界面记录)))}；最近实际日产 ${esc(建筑资源文本(成员.reduce((表, x) => { for (const [ID, 数] of Object.entries(x.当日产出 ?? {})) 表[ID] = (表[ID] ?? 0) + Number(数); return 表; }, {} as 建筑界面记录)))}；满员总耗材 ${esc(建筑资源文本(成员.reduce((表, x) => { for (const [ID, 数] of Object.entries(建筑等级配置(x.蓝图ID, x.等级)?.日耗 ?? {})) 表[ID] = (表[ID] ?? 0) + Number(数); return 表; }, {} as 建筑界面记录)))}</p><p>第 ${页 + 1}/${页数} 页，每页最多 20 座</p><button type="button" data-building-page="${esc(组键)}" data-building-offset="-1" ${页 <= 0 ? 'disabled' : ''}>上一页</button> <button type="button" data-building-page="${esc(组键)}" data-building-offset="1" ${页 >= 页数 - 1 ? 'disabled' : ''}>下一页</button>${卡}</details>`;
    }).join('') || '<p>暂无已建建筑。</p>';
    const 工程页数 = Math.max(1, Math.ceil(工程.length / 20)), 工程页 = Math.min(分组页.get('__工程') ?? 0, 工程页数 - 1);
    const 工程翻页 = 工程页数 > 1 ? `<p>第 ${工程页 + 1}/${工程页数} 页，每页最多 20 个工程</p><button type="button" data-building-page="__工程" data-building-offset="-1" ${工程页 <= 0 ? 'disabled' : ''}>上一页</button> <button type="button" data-building-page="__工程" data-building-offset="1" ${工程页 >= 工程页数 - 1 ? 'disabled' : ''}>下一页</button>` : '';
    const 工单 = 工程.slice(工程页 * 20, (工程页 + 1) * 20).map(项 => {
      const 配 = 建筑等级配置(项.蓝图ID, 项.目标等级), 总 = Math.max(1, 项.总人日), 完 = Math.min(总, 项.已完成人日 ?? 0);
      return `<article class="bui-box"><h4>${esc(获取建筑蓝图(项.蓝图ID)?.名称 ?? 项.蓝图ID)} · ${esc(项.类型)} Lv${项.目标等级}</h4><p>${esc(项.状态)} · ${完}/${总} 人日（剩余 ${总 - 完}） · ${项.投入人数 ?? 0} 人施工</p><p>预计完工：${界面?.工期?.[项.ID]?.预计完工日 ? `第 ${esc(界面.工期[项.ID].预计完工日)} 天日末` : "未定（暂停、缺人或超出365日预测范围）"}；按当前人口与优先级计算，外部事件可能改变日期。</p><progress max="${总}" value="${完}"></progress><div class="bui-row">${职业表单(项.ID, 建筑职业, 项.职业派工)}${按钮('施工派工', '调整施工职业派工', 项.ID)}${转派表单(项.ID)}${输入(项.ID, '优先级', '优先级', 项.优先级 ?? 0)}${按钮('调序', '调整顺序', 项.ID)}${按钮(项.状态 === '暂停' ? '复工' : '暂停', 项.状态 === '暂停' ? '复工' : '暂停', 项.ID)}${按钮('取消', '查看取消退款', 项.ID)}</div></article>`;
    }).join('') || '<p>暂无工程。选择蓝图后先查看报价，再确认开工。</p>';
    const 历史 = `<details><summary>历史工程与操作回执</summary>${(系统.历史工程 ?? []).slice(-20).reverse().map((x: any) => `<p>第 ${esc(x.竣工日)} 天：${esc(获取建筑蓝图(x.蓝图ID)?.名称)} ${esc(x.类型)} Lv${esc(x.目标等级)}；${x.提交路线 === '季伯常' ? `建设提案对象：${esc(x.提案对象 || '据点拥有者')}` : '签发工程单'}；第 ${esc(x.生效日)} 天可用。</p>`).join('')}${(系统.操作记录 ?? []).slice(-20).reverse().map((x: any) => `<p>第 ${esc(x.天数)} 天：${esc(x.路线)} · ${x.路线 === '季伯常' ? `向${esc(x.对象)}推动建设` : '签发工程单'} · ${esc((x.事实 ?? []).join('；'))}</p>`).join('') || '<p>暂无历史操作。</p>'}</details>`;
    const 日账 = `<details><summary>已结算每日经济账（最近七日）</summary>${Object.values<any>(系统.日账 ?? {}).sort((a, b) => b.天数 - a.天数).slice(0, 7).map(x => `<article class="bui-box"><h4>第 ${esc(x.天数)} 天</h4>${Object.values<any>(x.资源 ?? {}).map(r => `<p>${esc(r.名称)} ${esc(r.单位)}：生产 ${esc(r.产出)}，运营 −${esc(r.运行耗材)}，居民 −${esc(r.居民消耗 ?? 0)}，净变化 ${esc(r.净额 ?? r.入库 - r.运行耗材)}，短缺 ${esc(r.短缺 ?? 0)}，待领 ${esc(r.待领)}</p>`).join('')}<details><summary>岗位与施工明细</summary>${(x.运营 ?? []).slice(0, 100).map((r: any) => `<p>${esc(r.名称)}：${esc(r.人手)} 人，${esc(r.状态)}；产出 ${esc(建筑资源文本(r.产出))}，耗材 ${esc(建筑资源文本(r.运行耗材))}</p>`).join('')}${x.运营?.length > 100 ? '<p>本日完整岗位明细已保存于存档；此处展示前100项。</p>' : ''}${(x.工程 ?? []).slice(0, 100).map((工: any) => `<p>${esc(工.工程ID)}：实际 ${esc(工.实到人数)} 人日，累计 ${esc(工.已完成人日)}/${esc(工.总人日)}${工.竣工 ? '，已竣工' : ''}</p>`).join('')}</details></article>`).join('') || '<p>尚无已结算账目。</p>'}</details>`;
    const 旧设施 = Object.keys(系统.旧设施 ?? {}).length || Object.keys(系统.旧工程 ?? {}).length ? `<details><summary>保留的旧设施与冻结工程</summary><pre>${esc(JSON.stringify({ 旧设施: 系统.旧设施, 冻结工程: 系统.旧工程 }, null, 2))}</pre><p>这些资料不授予新建筑能力；原付款和迁移备份均保留。</p></details>` : '';
    let 确认 = '';
    if (报价) {
      const 预 = 报价.结果;
      确认 = `<section class="bui-box bui-quote" role="region" aria-label="工程确认"><h4>${esc(报价.操作.类型)}确认</h4><p>${esc(说明)}</p>${预.数量 ? `<p>数量：${esc(预.数量)}</p>` : ''}${预.原因 ? `<p>${esc(预.原因)}</p>` : ''}<p>扣料：${esc(建筑材料文本(预.材料))}</p>${(预.库存变化 ?? []).map((x: any) => `<p>${esc(x.名称)} ${esc(x.单位)}：${esc(x.扣前)} → ${esc(x.扣后)}</p>`).join('')}${(预.生产损失 ?? []).map((x: any) => `<p>转派后日产减少：${esc(x.资源ID)} ${esc(x.数量)} ${esc(x.单位)}</p>`).join('')}${预.预计完工日 !== null && 预.预计完工日 !== undefined ? `<p>预计第 ${esc(预.预计完工日)} 天日末竣工，次日可投产。</p>` : ''}${预.缺口 ? `<p>竣工前累计缺口：${esc(建筑资源文本(预.缺口))}</p><p>${esc(预.预测说明)}</p>` : ''}${预.完工后收支 ? `<details><summary>工程完成后的预计每日收支</summary>${预.完工后收支.map((x: any) => `<p>${esc(x.名称)}：净变化 ${esc(x.净额)} ${esc(x.单位)}/日</p>`).join('')}<p>新设施尚未派运营人员；投产后收益还取决于运营派工与供给。</p></details>` : ''}${预.退款 ? `<p>退款：${esc(建筑材料文本(预.退款))}</p>` : ''}${预.总人日 ? `<p>${预.总人日} 人日；拟派 ${预.投入人数 ?? 0} 人，施工上限 ${预.最大施工人数 ?? '—'} 人；预计 ${Number.isFinite(预.预计天数) ? 预.预计天数 + ' 天' : '暂无完工日期'}</p>` : ''}${预.劳动力 ? `<p>人口 ${esc(预.劳动力.总人口)}；可用 ${esc(预.劳动力.可用人数)} 人；运营已派 ${esc(预.劳动力.运营已派人数)} 人；施工已派 ${esc(预.劳动力.施工已派人数)} 人；施工可用 ${esc(预.劳动力.施工可用人数)} 人。<br>本工程预计实到 ${esc(预.预计实到人数 ?? 0)} 人。各职业分别核算，缺人时不会凭空施工。</p>` : ''}${报价.操作.职业派工 ? `<p>职业来源：${esc(建筑资源文本(报价.操作.职业派工))}</p>` : ''}${报价.操作.转派 ? `<p>运营转出职业来源：${esc(建筑资源文本(报价.操作.转派.职业派工))}</p>` : ''}${民心预测(预.收支?.民心预测 ?? 预.民心预测)}${预.迁移 ? `<details open><summary>本次迁移核对</summary>${['职业改名', '派工缺口', '警告'].flatMap(键 => (预.迁移[键] ?? []).map((x: any) => `<p>${esc(typeof x === 'string' ? x : JSON.stringify(x))}</p>`)).join('')}</details>` : ''}${预.满员运营假设 ? `<details><summary>完工后按满员派工的收益假设</summary><p>本次目标设施满员共需 ${esc(预.满员运营假设.所需人手)} 人。${esc(预.满员运营假设.说明)}</p>${预.满员运营假设.资源.map((x: any) => `<p>${esc(x.名称)}：实产 ${esc(x.产出)}，净变化 ${esc(x.净额)} ${esc(x.单位)}/日</p>`).join('')}</details>` : ''}${(预.事实 ?? 预.说明 ?? []).map?.((文: string) => `<p>${esc(文)}</p>`).join('') ?? ''}<p>确认后由脚本直接执行，不发消息、不请求 AI。预计工期以实际可用人手为准。</p><button type="button" data-building-action="确认" ${!预.可执行 || 忙碌 || !界面?.票据 ? 'disabled' : ''}>确认${esc(报价.操作.类型)}</button> <button type="button" data-building-action="返回" ${忙碌 ? 'disabled' : ''}>返回修改</button></section>`;
    }
    return `<section class="building-ui"><style>.building-ui{font-size:13px;line-height:1.6;overflow-wrap:anywhere}.building-ui .bui-box{border:1px solid #8885;border-radius:10px;padding:12px;margin:10px 0}.building-ui h4{margin:0 0 6px}.building-ui p{margin:5px 0}.building-ui small{font-weight:normal;opacity:.8}.building-ui .bui-row{display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin-top:8px}.building-ui label{display:flex;flex-direction:column;max-width:140px}.building-ui input{width:90px;max-width:100%;padding:6px;box-sizing:border-box}.building-ui select{max-width:100%;padding:6px}.building-ui button{min-height:36px;padding:6px 10px;cursor:pointer}.building-ui button:disabled{opacity:.55;cursor:not-allowed}.building-ui progress{width:100%}.building-ui .bui-quote{border:2px solid #7a9e88}.building-ui pre{white-space:pre-wrap;overflow-wrap:anywhere}.building-ui summary{cursor:pointer;padding:5px 0}</style><h3>基地建设</h3><p>${esc(说明)}</p><p>资源产量＝基础日产 × 人手比例 × 民心系数；跨日自动结算，竣工次日生效。</p>${只读 ? `<p role="status">${esc(只读)}</p>` : ''}<div role="status" aria-live="polite">${esc(忙碌 ? '正在处理工程操作…' : 提示)}</div>${确认}${今日}${开局区}${迁移区}${Object.keys(系统.待领产出 ?? {}).length ? `<section class="bui-box"><h4>待领取产出</h4><p>${esc(建筑材料文本(Object.values(系统.待领产出)))}</p>${按钮('领取产出', '预览领取全部')}<small>仅领取仓库可容纳的部分，剩余继续保留。</small></section>` : ''}<div class="bui-row" role="group" aria-label="建筑池"><button type="button" data-building-pool="基地" aria-pressed="${池 === '基地'}">基地建筑池</button><button type="button" data-building-pool="特殊" aria-pressed="${池 === '特殊'}">特殊建筑池</button></div>${图鉴}<details open><summary>已建建筑（${实例.length}）</summary>${已建}</details><details open><summary>工程队列（${工程.length}）</summary>${工程翻页}${工单}</details>${历史}${日账}${旧设施}</section>`;
  }

  const 改输入 = (e: Event) => {
    const 元 = e.target as HTMLInputElement;
    if (元.dataset.relicPick) {
      const ID = 元.dataset.relicPick, 旧 = 遗物勾选.get(ID) ?? [];
      遗物勾选.set(ID, 元.checked ? [...旧, 元.value] : 旧.filter(键 => 键 !== 元.value));
      报价 = undefined; 刷新(); return;
    }
    if (!元.matches('[data-building-field]')) return;
    const 键 = 元.dataset.buildingKey!, 字段 = 元.dataset.buildingField!;
    草稿.set(键, { ...草稿.get(键), [字段]: 元.value });
    报价 = undefined; 请求序号++; 忙碌 = false;
    if (字段 === '转派来源') 刷新();
  };
  const 点击 = async (e: Event) => {
    const 目标 = (e.target as Element).closest<HTMLButtonElement>('[data-building-pool],[data-building-action],[data-building-page],[data-building-jump]');
    if (!目标 || 目标.disabled || 已销毁) return;
    if (目标.dataset.buildingJump) {
      const 蓝 = 获取建筑蓝图(目标.dataset.buildingJump);
      if (!蓝) return;
      池 = 蓝.池; 刷新();
      const 卡 = 容器.querySelector<HTMLElement>(`[data-building-blueprint="${蓝.ID}"]`);
      卡?.scrollIntoView({ block: 'nearest' }); 卡?.focus({ preventScroll: true }); return;
    }
    if (目标.dataset.buildingPage) { const 键 = 目标.dataset.buildingPage; 分组页.set(键, Math.max(0, (分组页.get(键) ?? 0) + Number(目标.dataset.buildingOffset))); 刷新(); return; }
    if (目标.dataset.buildingPool) { 池 = 目标.dataset.buildingPool; 刷新(); return; }
    const 类型 = 目标.dataset.buildingAction!, ID = 目标.dataset.buildingId!;
    if (类型 === '返回') { 报价 = undefined; 刷新(); return; }
    const 服务 = 取服务();
    if (!服务 || !界面?.票据 || 忙碌 || 界面.只读原因) return;
    if (服务 !== 上次服务) { 报价 = undefined; 请求序号++; 刷新(); return; }
    if (建筑需迁移(界面) && 类型 !== '迁移' && !(类型 === '确认' && 报价?.操作.类型 === '迁移')) return;
    const 实例 = 界面.系统?.实例 ?? {}, 工程 = 界面.系统?.工程 ?? {};
    const 键 = 类型 === '批量派工' ? '批量运营:' + ID : 类型 === '批量施工派工' ? '批量施工:' + ID : 类型 === '派工' ? '运营:' + ID : ID;
    const 既有 = 类型 === '派工' ? 实例[ID]?.职业派工 ?? {} : 类型 === '施工派工' ? 工程[ID]?.职业派工 ?? {}
      : 类型 === '批量派工' ? 建筑合并派工(Object.values<建筑界面记录>(实例).filter(x => x.蓝图ID === ID))
      : 类型 === '批量施工派工' ? 建筑合并派工(Object.values<建筑界面记录>(工程).filter(x => x.蓝图ID === ID)) : {};
    if (类型 !== '确认') {
      const 数字字段 = ['建造', '批量升级'].includes(类型) ? ['数量', '优先级'] : 类型 === '调序' ? ['优先级'] : [];
      if (数字字段.some(字段 => 草稿.get(键)?.[字段] !== undefined && !草稿.get(键)![字段].trim())) {
        提示 = '数量和优先级不能为空；需要暂停派工时请明确填写 0。'; 刷新(); return;
      }
    }
    let 操作: 建筑界面记录 = { 类型 };
    if (类型 === '确认') {
      if (!报价 || 报价.上下文 !== 上下文 || !报价.结果.可执行) return;
      操作 = 报价.操作;
    } else if (类型 === '鉴定入队') 操作 = { 类型, 实例ID: ID, 物品: 遗物勾选.get(ID) ?? [] };
    else if (类型 === '取消鉴定') 操作 = { 类型, 实例ID: ID.split(':')[0], 目标: ID.slice(ID.indexOf(':') + 1) };
    else if (类型 === '遗物铸造') 操作 = { 类型, 实例ID: ID, 目标: 草稿.get(ID)?.目标, 分类: 草稿.get(ID)?.分类 || '武器' };
    else if (['建造', '批量升级'].includes(类型)) 操作 = { 类型, 蓝图ID: ID, 优先级: Number(人数值(ID, '优先级', 0)), 数量: Number(人数值(ID, '数量', 1)) };
    else if (类型 === '初始化') 操作 = { 类型, 方案: ID };
    else if (['批量派工', '批量施工派工'].includes(类型)) 操作 = { 类型, 蓝图ID: ID };
    else if (类型 === '领取产出') 操作 = { 类型 };
    else if (['升级', '派工', '修缮'].includes(类型)) 操作 = { 类型, 实例ID: ID };
    else if (['研究', '鉴定', '绑定远端', '解绑远端', '传送'].includes(类型)) {
      const 目标 = 草稿.get(ID)?.目标;
      if (!目标) { 提示 = '请先选择已确认的目标。'; 刷新(); return; }
      操作 = { 类型, 目标 };
    }
    else if (类型 === '迁移') 操作 = { 类型, 迁移派工: Object.fromEntries(['实例', '工程'].map(类 => [类, Object.fromEntries(Object.entries<建筑界面记录>(迁移建议()[类] ?? {}).map(([ID, 明细]) => [ID, 职业草稿(`迁移:${类}:${ID}`, 明细)]))])) };
    else 操作 = { 类型, 工程ID: ID, ...(类型 === '调序' ? { 优先级: Number(人数值(ID, '优先级', 0)) } : {}) };
    if (类型 !== '确认' && 建筑派工动作.includes(类型)) Object.assign(操作, 建筑人手字段(职业草稿(键, 既有)));
    if (类型 !== '确认' && 建筑施工动作.includes(类型) && 草稿.get(键)?.转派来源) {
      操作.转派 = { 蓝图ID: 草稿.get(键)!.转派来源, ...建筑人手字段(职业草稿(键, {}, '转派职业:')) };
    }
    const 待验 = [操作.职业派工, 操作.转派?.职业派工, ...['实例', '工程'].flatMap(类 => Object.values(操作.迁移派工?.[类] ?? {}))].filter(Boolean);
    if (待验.some(表 => Object.entries(表).some(([职, 数]) => !建筑职业.includes(职) || !Number.isSafeInteger(数) || Number(数) < 0))) { 提示 = '每种职业人数须为非负整数，不能为空；不投入请明确填写 0。'; 刷新(); return; }
    if (操作.转派 && 建筑职业.some(职 => (操作.转派.职业派工[职] ?? 0) > (操作.职业派工?.[职] ?? 0))) { 提示 = '每种转出职业人数不得超过该职业施工人数。'; 刷新(); return; }
    for (const 字段 of ['人数', '数量', '优先级']) if (操作[字段] !== undefined && (!Number.isSafeInteger(操作[字段]) || 操作[字段] < (字段 === '数量' ? 1 : 0))) { 提示 = '请输入合法的非负整数；建造数量至少为 1。'; 刷新(); return; }
    const 请求 = ++请求序号, 票据 = 界面.票据, 原上下文 = 上下文;
    忙碌 = true; 提示 = ''; 刷新();
    try {
      if (类型 === '确认') {
        const 结果 = await 服务.提交(票据, 操作);
        if (请求 !== 请求序号 || 原上下文 !== 上下文 || 已销毁) return;
        提示 = typeof 结果 === 'string' ? 结果 : 结果.原因 || (Array.isArray(结果.事实) ? 结果.事实.join('；') : 结果.事实) || '工程操作已完成。';
        报价 = undefined;
      } else {
        const 结果 = await 服务.预览(票据, 操作);
        if (请求 !== 请求序号 || 原上下文 !== 上下文 || 已销毁) return;
        报价 = { 操作, 结果, 票据, 上下文: 原上下文 };
      }
    } catch (error) { if (请求 === 请求序号 && !已销毁) 提示 = (error as Error).message || '工程操作失败，请重新核对状态。'; }
    finally { if (请求 === 请求序号 && !已销毁) { 忙碌 = false; 刷新(); 容器.querySelector('.bui-quote')?.scrollIntoView({ block: 'nearest' }); } }
  };
  const 切换展开 = (e: Event) => { const 元 = e.target as HTMLDetailsElement; const 键 = 元.dataset?.buildingGroup; if (键) { if (元.open) 展开组.add(键); else 展开组.delete(键); } };
  容器.addEventListener('toggle', 切换展开, true);
  容器.addEventListener('input', 改输入);
  容器.addEventListener('click', 点击);
  等待('星陨之后_建筑').then(() => {
    if (已销毁) return;
    已连接 = true;
    刷新();
  }).catch(error => { 提示 = '建筑服务连接失败，请检查结算脚本。'; console.warn('[星陨之后·建筑界面]', error); if (!已销毁) 刷新(); });
  return { 读取, 渲染, 销毁: () => { 已销毁 = true; 请求序号++; 容器.removeEventListener('toggle', 切换展开, true); 容器.removeEventListener('input', 改输入); 容器.removeEventListener('click', 点击); } };
}
