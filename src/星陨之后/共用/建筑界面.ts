// @inline-module
import { 建筑蓝图表, 获取建筑蓝图, 建筑等级配置 } from './建筑目录.ts'; // @inline

type 建筑界面记录 = Record<string, any>;
type 建筑界面服务 = {
  查看: (s: 建筑界面记录, 楼层: number) => 建筑界面记录;
  预览: (票据: any, 操作: 建筑界面记录) => 建筑界面记录 | Promise<建筑界面记录>;
  提交: (票据: any, 操作: 建筑界面记录) => string | 建筑界面记录 | Promise<string | 建筑界面记录>;
};
const 建筑转义 = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const 建筑材料文本 = (表: any[] = []) => 表.map(x => `${x.阶位 ? x.阶位 + '阶' : ''}${x.名称 ?? x.资源ID} ${x.数量} ${x.单位 ?? ''}`).join('、') || '无';
const 建筑资源文本 = (表: 建筑界面记录 = {}) => Object.entries(表).map(([名, 数]) => `${名} ${数}`).join('、') || '无';

/** 两个宿主共用同一套纯脚本工程操作；每个挂载点拥有独立草稿与报价。 */
export function 创建建筑界面(容器: HTMLElement, 刷新: () => void) {
  let 服务: 建筑界面服务 | undefined;
  let 界面: 建筑界面记录 | undefined, 状态: 建筑界面记录 = {};
  let 上下文 = '', 池 = '基地', 提示 = '', 忙碌 = false, 已销毁 = false;
  let 请求序号 = 0;
  let 报价: { 操作: 建筑界面记录; 结果: 建筑界面记录; 票据: any; 上下文: string } | undefined;
  const 草稿 = new Map<string, Record<string, string>>();
  const 分组页 = new Map<string, number>();
  const 展开组 = new Set<string>();
  const esc = 建筑转义;
  const 人数值 = (键: string, 字段: string, 默认: number) => 草稿.get(键)?.[字段] ?? String(默认);
  const 禁用 = () => !界面?.票据 || 忙碌 || Boolean(界面?.迁移?.需要迁移);
  const 按钮 = (动作: string, 文: string, 键 = '', 额外禁用 = false) => `<button type="button" data-building-action="${esc(动作)}" data-building-id="${esc(键)}" ${禁用() || 额外禁用 ? 'disabled' : ''}>${esc(文)}</button>`;
  const 输入 = (键: string, 字段: string, 标签: string, 默认: number, 最大?: number) => `<label>${标签}<input type="number" min="${字段 === '数量' ? 1 : 0}" step="1" ${最大 === undefined ? '' : `max="${最大}"`} data-building-field="${字段}" data-building-key="${esc(键)}" value="${esc(人数值(键, 字段, 默认))}" ${禁用() ? 'disabled' : ''}></label>`;

  function 读取(s: 建筑界面记录, 楼层: number) {
    状态 = s;
    const 新 = 服务?.查看(s, 楼层);
    const 签 = JSON.stringify([楼层, 新?.票据 ?? null, s?.全局?.当前路线, s?.聚落?.名称]);
    if (上下文 !== 签) {
      上下文 = 签; 报价 = undefined; 草稿.clear(); 分组页.clear(); 提示 = ''; 请求序号++; 忙碌 = false;
    }
    界面 = 新;
    return [新, 提示, 忙碌, 池, 报价?.结果];
  }
  function 渲染() {
    const 聚 = 状态.聚落 ?? {}, 系统 = 界面?.系统 ?? {}, 迁移 = 界面?.迁移;
    const 有基地 = Boolean(聚.名称 && 聚.名称 !== '无');
    const 季线 = 状态.全局?.当前路线 === '季伯常';
    const 拥有者 = 聚.控制者 && !['无', '待定', '未知'].includes(聚.控制者) ? 聚.控制者 : '据点拥有者';
    const 说明 = 季线 ? `向据点拥有者推动建设 · 当前对象：${拥有者}` : '签发工程单';
    const 只读 = !服务 ? '正在连接建筑服务…' : 界面?.只读原因 || (!有基地 ? '尚无据点：可浏览蓝图，建立据点后才能开工。' : !界面?.票据 ? '历史楼层只读，请到最新楼层操作。' : '');
    const 实例 = Object.values(系统.实例 ?? {}) as 建筑界面记录[];
    const 工程 = (Object.values(系统.工程 ?? {}) as 建筑界面记录[]).sort((a, b) => (a.优先级 ?? 0) - (b.优先级 ?? 0));
    const 收支 = 界面?.收支, 人力 = 界面?.劳动力 ?? 收支?.劳动力, 仓储 = 界面?.仓储 ?? 收支?.仓储;
    const 今日 = 有基地 && (收支 || 人力 || 仓储) ? `<section class="bui-box" aria-label="今日收支预览"><h4>今日收支预览</h4>${收支 ? `<p><b>${收支.可撑天数 === null ? '当前食水收支可维持' : `按当前配置，食水约可撑 ${esc(收支.可撑天数)} 天`}</b> · 公共口粮 ${esc(收支.口粮人数)} 人</p><p>这是下次跨日的预测，不是已到账收益，也不保证永久自给。${esc(收支.说明 || '待领不计入可用库存，人口、民心、派工、断供或事件变化会改变结果。')}</p><details open><summary>资源收支明细</summary>${(收支.资源 ?? []).map((资: any) => `<p><b>${esc(资.名称 ?? 资.资源ID)}</b> · 库存 ${esc(资.库存)} ${esc(资.单位)}<br>基础产出 ${esc(资.基础产出)} → 实产 ${esc(资.产出)}，入库 +${esc(资.入库)}，待领 ${esc(资.待领)}；运营 −${esc(资.运行耗材)}，居民 −${esc(资.居民消耗)}；<b>净额 ${Number(资.净额) > 0 ? '+' : ''}${esc(资.净额)}</b>${资.可撑天数 === null ? '' : ` · 约 ${esc(资.可撑天数)} 天耗尽`}</p>`).join('')}</details>${收支.停产?.length ? `<p><b>当前瓶颈</b>：${收支.停产.map((x: string) => esc(x)).join('；')}</p>` : '<p>当前没有已知停产设施。</p>'}${(收支.事实 ?? []).map((x: string) => `<p>${esc(x)}</p>`).join('')}` : ''}${人力 ? `<p><b>人手去向</b>：总人口 ${esc(人力.总人口)}，独立岗位占用 ${esc(人力.独立岗位人数)}；运营已派 ${esc(人力.运营已派人数)}，施工已派 ${esc(人力.施工已派人数)}，施工可用 ${esc(人力.施工可用人数)}。调整施工前先看现有岗位，不会自动从生产线上抽人。</p>` : ''}${仓储 ? `<p><b>公共仓容量</b>：${Object.entries(仓储.容量 ?? {}).map(([单位, 容量]) => `${esc(单位)} ${esc(仓储.已用?.[单位] ?? 0)}/${esc(容量)}`).join('；')}（不同单位分别核算）</p>` : ''}</section>` : '';
    const 迁移区 = 迁移?.需要迁移 ? `<section class="bui-box"><h4>旧据点迁移预览</h4><p>先核对旧设施和已付工料，再确认迁移。此操作不会请求 AI。</p>${['建筑', '工程', '警告'].map(键 => `<details><summary>${键}（${迁移[键]?.length ?? 0}）</summary><ul>${(迁移[键] ?? []).map((项: any) => `<li>${esc(typeof 项 === 'string' ? 项 : JSON.stringify(项))}</li>`).join('')}</ul></details>`).join('')}<button type="button" data-building-action="迁移" ${!界面?.票据 || 忙碌 ? 'disabled' : ''}>预览迁移确认</button></section>` : '';
    const 开局区 = 界面?.开局?.可初始化 ? `<section class="bui-box"><h4>确认据点初始方案</h4><p>基础存量设施方案按已确认人口配置；空白起步不赠送设施。两种方案都不补充库存。</p>${['基础', '空白'].map(方案 => `<button type="button" data-building-action="初始化" data-building-id="${方案}" ${!界面?.票据 || 忙碌 ? 'disabled' : ''}>预览${方案 === '基础' ? '基础存量设施方案' : '空白起步'}</button>`).join(' ')}</section>` : '';
    const 图鉴 = 建筑蓝图表.filter(蓝 => 蓝.池 === 池).map(蓝 => {
      const 级 = 建筑等级配置(蓝.ID, 1)!;
      const 前置 = [...蓝.前置.map(([ID, 等级]: any) => `${获取建筑蓝图(ID)?.名称 ?? ID} Lv${等级}`), 蓝.任选前置?.length ? `满足任一：${蓝.任选前置.map(([ID, 等级]: any) => `${获取建筑蓝图(ID)?.名称 ?? ID} Lv${等级}`).join(' 或 ')}` : '', 蓝.技术 ? `技术或图纸：${蓝.技术}` : '', 蓝.环境 ? `环境：${蓝.环境}` : '', 蓝.最早天数 ? `时代：第${蓝.最早天数}天起` : ''].filter(Boolean).join('；') || '无';
      const 已有 = 实例.filter(x => x.蓝图ID === 蓝.ID);
      return `<article class="bui-box" data-building-blueprint="${esc(蓝.ID)}" tabindex="-1"><h4>${esc(蓝.名称)} <small>最高 Lv${蓝.最大等级}${蓝.唯一 ? ' · 唯一' : ' · 可重复建造'}</small></h4><p>基础日产：${esc(建筑资源文本(级.产出))}；固定能力：${esc(建筑资源文本(级.效果))}</p><p>运营满员 ${级.所需人手} 人 · 日耗 ${esc(建筑资源文本(级.日耗))}</p><p>一级 ${级.总人日} 人日 · 最多 ${级.最大施工人数} 人同时施工</p><p>材料：${esc(建筑材料文本(级.材料))}</p><p>前置：${esc(前置)}</p><div class="bui-row">${[...蓝.前置, ...(蓝.任选前置 ?? [])].map(([ID, 等级]: any) => `<button type="button" data-building-jump="${esc(ID)}">查看${esc(获取建筑蓝图(ID)?.名称 ?? ID)} Lv${等级}</button>`).join('')}</div>${蓝.锁定原因 ? `<p role="note">${esc(蓝.锁定原因)}</p>` : ''}<details><summary>查看各级报价与效果</summary>${Array.from({ length: Number(蓝.最大等级) }, (_, i) => {
        const 配 = 建筑等级配置(蓝.ID, i + 1)!;
        return `<p><b>Lv${i + 1}</b> · ${配.总人日} 人日／施工上限 ${配.最大施工人数} 人<br>${esc(建筑材料文本(配.材料))}<br>日产 ${esc(建筑资源文本(配.产出))}；效果 ${esc(建筑资源文本(配.效果))}；满员 ${配.所需人手} 人；日耗 ${esc(建筑资源文本(配.日耗))}</p>`;
      }).join('')}</details><div class="bui-row">${输入(蓝.ID, '人数', '施工人数', 级.最大施工人数, 级.最大施工人数)}${!蓝.唯一 ? 输入(蓝.ID, '数量', '建造数量', 1) : ''}${按钮('建造', 蓝.锁定原因 ? '尚未开放' : '查看建造报价', 蓝.ID, Boolean(蓝.锁定原因 || 蓝.唯一 && 已有.length))}</div>${蓝.唯一 && 已有.length ? '<small>已有该唯一建筑，可在已建列表升级。</small>' : ''}${已有.length || 工程.some(x => x.蓝图ID === 蓝.ID) ? `<details><summary>同型建筑批量派工（全部等级）</summary><p>按稳定顺序优先派满整座；这里填写的是同型建筑合计人数，不是每座人数。</p><div class="bui-row">${输入('批量:' + 蓝.ID, '人数', '合计人数', 0)}${按钮('批量派工', '预览批量运营派工', 蓝.ID, !已有.length)}${按钮('批量施工派工', '预览批量施工派工', 蓝.ID, !工程.some(x => x.蓝图ID === 蓝.ID))}</div></details>` : ''}</article>`;
    }).join('');
    const 能力 = 界面?.能力 ?? {};
    const 能力表单 = (项: 建筑界面记录) => {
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
      return `<article class="bui-box"><h4>${esc(项.名称)} · Lv${项.等级} <small>${esc(项.状态)}</small></h4><p>固定日产 ${esc(建筑资源文本(配?.产出))} · 能力 ${esc(建筑资源文本(配?.效果))}</p><div class="bui-row">${输入(项.ID, '人数', '运营人数', 项.投入人手 ?? 0, 配?.所需人手)}${按钮('派工', '预览派工', 项.ID)}${按钮('升级', 项.等级 >= (蓝?.最大等级 ?? 0) ? '已满级' : '预览升级', 项.ID, !蓝 || 项.等级 >= 蓝.最大等级)}${按钮('修缮', '预览修缮', 项.ID)}</div>${能力表单(项)}</article>`;
      }).join('');
      return `<details data-building-group="${esc(组键)}" ${展开组.has(组键) ? 'open' : ''}><summary>${esc(组名)} · ${成员.length} 座 · 运营 ${成员.reduce((和, x) => 和 + (x.投入人手 ?? 0), 0)} 人</summary><p>第 ${页 + 1}/${页数} 页，每页最多 20 座</p><button type="button" data-building-page="${esc(组键)}" data-building-offset="-1" ${页 <= 0 ? 'disabled' : ''}>上一页</button> <button type="button" data-building-page="${esc(组键)}" data-building-offset="1" ${页 >= 页数 - 1 ? 'disabled' : ''}>下一页</button>${卡}</details>`;
    }).join('') || '<p>暂无已建建筑。</p>';
    const 工程页数 = Math.max(1, Math.ceil(工程.length / 20)), 工程页 = Math.min(分组页.get('__工程') ?? 0, 工程页数 - 1);
    const 工程翻页 = 工程页数 > 1 ? `<p>第 ${工程页 + 1}/${工程页数} 页，每页最多 20 个工程</p><button type="button" data-building-page="__工程" data-building-offset="-1" ${工程页 <= 0 ? 'disabled' : ''}>上一页</button> <button type="button" data-building-page="__工程" data-building-offset="1" ${工程页 >= 工程页数 - 1 ? 'disabled' : ''}>下一页</button>` : '';
    const 工单 = 工程.slice(工程页 * 20, (工程页 + 1) * 20).map(项 => {
      const 配 = 建筑等级配置(项.蓝图ID, 项.目标等级), 总 = Math.max(1, 项.总人日), 完 = Math.min(总, 项.已完成人日 ?? 0);
      return `<article class="bui-box"><h4>${esc(获取建筑蓝图(项.蓝图ID)?.名称 ?? 项.蓝图ID)} · ${esc(项.类型)} Lv${项.目标等级}</h4><p>${esc(项.状态)} · ${完}/${总} 人日 · ${项.投入人数 ?? 0} 人施工</p><progress max="${总}" value="${完}"></progress><div class="bui-row">${输入(项.ID, '人数', '施工人数', 项.投入人数 ?? 0, 配?.最大施工人数)}${按钮('施工派工', '调整施工人数', 项.ID)}${输入(项.ID, '优先级', '优先级', 项.优先级 ?? 0)}${按钮('调序', '调整顺序', 项.ID)}${按钮(项.状态 === '暂停' ? '复工' : '暂停', 项.状态 === '暂停' ? '复工' : '暂停', 项.ID)}${按钮('取消', '查看取消退款', 项.ID)}</div></article>`;
    }).join('') || '<p>暂无工程。选择蓝图后先查看报价，再确认开工。</p>';
    let 确认 = '';
    if (报价) {
      const 预 = 报价.结果;
      确认 = `<section class="bui-box bui-quote" role="region" aria-label="工程确认"><h4>${esc(报价.操作.类型)}确认</h4><p>${esc(说明)}</p>${预.原因 ? `<p>${esc(预.原因)}</p>` : ''}<p>扣料：${esc(建筑材料文本(预.材料))}</p>${预.退款 ? `<p>退款：${esc(建筑材料文本(预.退款))}</p>` : ''}${预.总人日 ? `<p>${预.总人日} 人日；拟派 ${预.投入人数 ?? 0} 人，施工上限 ${预.最大施工人数 ?? '—'} 人；预计 ${Number.isFinite(预.预计天数) ? 预.预计天数 + ' 天' : '暂无完工日期'}</p>` : ''}${预.劳动力 ? `<p>人口 ${esc(预.劳动力.总人口)}；独立岗位已占 ${esc(预.劳动力.独立岗位人数)} 人；运营已派 ${esc(预.劳动力.运营已派人数)} 人；施工已派 ${esc(预.劳动力.施工已派人数)} 人；施工可用 ${esc(预.劳动力.施工可用人数)} 人。<br>本工程预计实到 ${esc(预.预计实到人数 ?? 0)} 人。所有非空闲独立岗位先占人数，设施运营与施工只能共享剩余人口；缺人时不会凭空施工。</p>` : ''}${(预.事实 ?? 预.说明 ?? []).map?.((文: string) => `<p>${esc(文)}</p>`).join('') ?? ''}<p>确认后由脚本直接执行，不发消息、不请求 AI。预计工期以实际可用人手为准。</p><button type="button" data-building-action="确认" ${!预.可执行 || 忙碌 || !界面?.票据 ? 'disabled' : ''}>确认${esc(报价.操作.类型)}</button> <button type="button" data-building-action="返回" ${忙碌 ? 'disabled' : ''}>返回修改</button></section>`;
    }
    return `<section class="building-ui"><style>.building-ui{font-size:13px;line-height:1.6;overflow-wrap:anywhere}.building-ui .bui-box{border:1px solid #8885;border-radius:10px;padding:12px;margin:10px 0}.building-ui h4{margin:0 0 6px}.building-ui p{margin:5px 0}.building-ui small{font-weight:normal;opacity:.8}.building-ui .bui-row{display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin-top:8px}.building-ui label{display:flex;flex-direction:column;max-width:140px}.building-ui input{width:90px;max-width:100%;padding:6px;box-sizing:border-box}.building-ui select{max-width:100%;padding:6px}.building-ui button{min-height:36px;padding:6px 10px;cursor:pointer}.building-ui button:disabled{opacity:.55;cursor:not-allowed}.building-ui progress{width:100%}.building-ui .bui-quote{border:2px solid #7a9e88}.building-ui summary{cursor:pointer;padding:5px 0}</style><h3>基地建设</h3><p>${esc(说明)}</p><p>资源产量＝基础日产 × 人手比例 × 民心系数；跨日自动结算，竣工次日生效。</p>${只读 ? `<p role="status">${esc(只读)}</p>` : ''}<div role="status" aria-live="polite">${esc(忙碌 ? '正在处理工程操作…' : 提示)}</div>${确认}${今日}${开局区}${迁移区}${Object.keys(系统.待领产出 ?? {}).length ? `<section class="bui-box"><h4>待领取产出</h4><p>${esc(建筑材料文本(Object.values(系统.待领产出)))}</p>${按钮('领取产出', '预览领取全部')}<small>仅领取仓库可容纳的部分，剩余继续保留。</small></section>` : ''}<div class="bui-row" role="group" aria-label="建筑池"><button type="button" data-building-pool="基地" aria-pressed="${池 === '基地'}">基地建筑池</button><button type="button" data-building-pool="特殊" aria-pressed="${池 === '特殊'}">特殊建筑池</button></div>${图鉴}<details open><summary>已建建筑（${实例.length}）</summary>${已建}</details><details open><summary>工程队列（${工程.length}）</summary>${工程翻页}${工单}</details></section>`;
  }

  const 改输入 = (e: Event) => {
    const 元 = e.target as HTMLInputElement;
    if (!元.matches('[data-building-field]')) return;
    const 键 = 元.dataset.buildingKey!, 字段 = 元.dataset.buildingField!;
    草稿.set(键, { ...草稿.get(键), [字段]: 元.value });
    报价 = undefined;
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
    if (!服务 || !界面?.票据 || 忙碌) return;
    let 操作: 建筑界面记录 = { 类型 };
    if (类型 === '确认') {
      if (!报价 || 报价.上下文 !== 上下文 || !报价.结果.可执行) return;
      操作 = 报价.操作;
    } else if (类型 === '建造') 操作 = { 类型, 蓝图ID: ID, 人数: Number(人数值(ID, '人数', 建筑等级配置(ID, 1)?.最大施工人数 ?? 1)), 数量: Number(人数值(ID, '数量', 1)) };
    else if (类型 === '初始化') 操作 = { 类型, 方案: ID };
    else if (['批量派工', '批量施工派工'].includes(类型)) 操作 = { 类型, 蓝图ID: ID, 人数: Number(人数值('批量:' + ID, '人数', 0)) };
    else if (类型 === '领取产出') 操作 = { 类型 };
    else if (['升级', '派工', '修缮'].includes(类型)) 操作 = { 类型, 实例ID: ID, ...(类型 === '派工' ? { 人数: Number(人数值(ID, '人数', 0)) } : {}) };
    else if (['研究', '鉴定', '绑定远端', '解绑远端', '传送'].includes(类型)) {
      const 目标 = 草稿.get(ID)?.目标;
      if (!目标) { 提示 = '请先选择已确认的目标。'; 刷新(); return; }
      操作 = { 类型, 目标 };
    }
    else if (类型 !== '迁移') 操作 = { 类型, 工程ID: ID, ...(类型 === '施工派工' ? { 人数: Number(人数值(ID, '人数', 0)) } : {}), ...(类型 === '调序' ? { 优先级: Number(人数值(ID, '优先级', 0)) } : {}) };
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
  waitGlobalInitialized<建筑界面服务>('星陨之后_建筑').then(已连接 => {
    if (已销毁) return;
    服务 = (globalThis as any).星陨之后_建筑 ?? 已连接;
    刷新();
  }).catch(error => { 提示 = '建筑服务连接失败，请检查结算脚本。'; console.warn('[星陨之后·建筑界面]', error); if (!已销毁) 刷新(); });
  return { 读取, 渲染, 销毁: () => { 已销毁 = true; 请求序号++; 容器.removeEventListener('toggle', 切换展开, true); 容器.removeEventListener('input', 改输入); 容器.removeEventListener('click', 点击); } };
}
