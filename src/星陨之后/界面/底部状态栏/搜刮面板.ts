type 搜刮界面服务 = { 查看: typeof 查看搜刮; 执行: typeof 执行搜刮; 补单: typeof 补搜刮清单; 修改分类: typeof 修改搜刮分类;
  登记晶核: typeof 登记搜刮晶核; 分类: typeof 执行搜刮分类; 确认地点: typeof 确认剧情地点 };
let 搜刮服务: 搜刮界面服务 | undefined;
let 当前搜刮: ReturnType<typeof 查看搜刮> | undefined;
let 搜刮提交中 = '';
let 搜刮提示 = '';
let 上次搜刮界面 = '';
let 搜刮晶核编辑: { 来源: string; 物品: string; 票据: string } | undefined;

const 可登记晶核来源 = ['非人', '人类已处理', '人类未处理', '特殊'];

function 搜刮晶核票据键(票据: { 聊天: string; 楼层: number; 页: number; 正文: string }) {
  return JSON.stringify([票据.聊天, 票据.楼层, 票据.页, 票据.正文]);
}

function 查找搜刮物品(来源: string, 编号: string) {
  return 当前搜刮?.点.find(项 => 项.编号 === 来源)?.物品.find(物 => 物.编号 === 编号);
}

function 是申报晶核物品(物: 搜刮物品) {
  return 物.分类状态 === '待选' && 物.申报分类 === '晶核';
}

function 是待补晶核物品(物: 搜刮物品) {
  return 是申报晶核物品(物) && Boolean(搜刮晶核缺项(物));
}

function 是当前晶核编辑(来源: string, 物: 搜刮物品) {
  const 票据 = 当前搜刮?.票据;
  return Boolean(票据 && 搜刮晶核编辑?.票据 === 搜刮晶核票据键(票据) &&
    搜刮晶核编辑.来源 === 来源 && 搜刮晶核编辑.物品 === 物.编号);
}

function 搜刮晶核草稿(来源: string, 物: 搜刮物品) {
  const 票据 = 当前搜刮?.票据;
  if (!票据) return undefined;
  const 初值: Record<string, string> = {};
  if (Number.isInteger(物.阶位) && 物.阶位! >= 1 && 物.阶位! <= 11) 初值.阶位 = String(物.阶位);
  if (可登记晶核来源.includes(物.晶核来源 ?? '')) 初值.晶核来源 = 物.晶核来源!;
  return 取界面草稿(票据, '晶核资料', JSON.stringify([来源, 物.编号]), 初值);
}

function 打开搜刮晶核编辑(来源: string, 编号: string) {
  const 搜刮 = 当前搜刮, 物 = 查找搜刮物品(来源, 编号);
  if (!搜刮?.票据 || !物 || 物.地面属性 || 物.分类状态 !== '待选' && 物.分类 !== '其他') return false;
  搜刮晶核编辑 = { 来源, 物品: 编号, 票据: 搜刮晶核票据键(搜刮.票据) };
  return true;
}

function 搜刮操作草稿() {
  return 当前搜刮?.票据 ? 取界面草稿(当前搜刮.票据, '搜刮操作') : undefined;
}

function 地点确认草稿(编号: string) {
  return 当前搜刮?.票据 ? 取界面草稿(当前搜刮.票据, '地点确认', 编号) : undefined;
}

function 渲染搜刮面板(s: BattleMvuData['stat_data'] | undefined, 楼层: number) {
  const 面板 = 选('#loot');
  const 服务 = (globalThis as typeof globalThis & { 星陨之后_搜刮?: 搜刮界面服务 }).星陨之后_搜刮 ?? 搜刮服务;
  当前搜刮 = s && 楼层 >= 0 ? 服务?.查看(s, 楼层) : undefined;
  if (搜刮晶核编辑 && (!当前搜刮?.票据 || 搜刮晶核编辑.票据 !== 搜刮晶核票据键(当前搜刮.票据) ||
      !查找搜刮物品(搜刮晶核编辑.来源, 搜刮晶核编辑.物品))) 搜刮晶核编辑 = undefined;
  const 操作 = 搜刮操作草稿();
  搜刮提示 = 操作?.提示 ?? '';
  搜刮提交中 = 操作?.忙碌 || (当前搜刮?.待确认 ?? []).map(项 => 地点确认草稿(项.编号)?.忙碌).find(Boolean) || '';
  const 面板内容 = 当前搜刮面板内容();
  if (面板内容 === 上次搜刮界面) return;
  上次搜刮界面 = 面板内容;
  面板.hidden = !面板内容;
  更新界面草稿容器(面板, 面板内容);
}

// 图形仅来自固定路径，未知分类沿用通用包裹。
const 搜刮图形: Record<string, string> = {
  材料: 'M3 9l6-4 12 3-6 4z M3 9v5l12 4 6-4V8 M15 12v6',
  食物: 'M4 12c-4-6 3-10 8-8 5-2 12 2 8 8l-1 7H5z M8 9l2-3 M13 10l2-3',
  饮水: 'M12 3C10 7 5 11 5 15a7 7 0 0 0 14 0c0-4-5-8-7-12z M8 15a4 4 0 0 0 4 4',
  药品: 'M3 8h18v12H3z M8 8V5h8v3 M12 11v6 M9 14h6',
  丹药: 'M4 15a4 4 0 1 0 8 0 4 4 0 1 0-8 0z M12 13a5 5 0 1 0-3-5 M15 6h1',
  药剂: 'M9 3h6 M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3 M8 14h8',
  晶核: 'M12 2l8 7-2 9-6 4-7-6-1-7z M4 9l8 3 8-3 M12 12v10 M12 2v10',
  武器: 'M8 15L17 4l4-1-1 5L10 17 M5 13l7 7 M8 16l-5 5',
  防具: 'M12 3l8 3v6c0 4-4 7-8 10-4-3-8-6-8-10V6z M12 7v10',
  饰品: 'M7 5l5 8 5-8 M12 12l4 4-4 5-4-5z',
  工具: 'M14 4a6 6 0 0 0-6 8l-5 5a2.5 2.5 0 0 0 4 4l6-7a6 6 0 0 0 7-7l-4 4-4-3z',
  空间物品: 'M5 7l7-4 7 4v10l-7 4-7-4z M5 7l7 4 7-4 M12 11v10 M9 6l6 3',
  功法秘籍: 'M5 4h15v15H7a2 2 0 0 0 0 3h13 M5 4v17 M9 4v15 M12 8h5 M12 11h4',
  遗物: 'M12 3a8 8 0 1 1-1 0 M12 7l3 5-3 5-3-5z M12 1v3',
  其他: 'M3 8l9-4 9 4v10l-9 4-9-4z M3 8l9 4 9-4 M12 12v10 M8 6l9 4',
};

function 搜刮图标(分类 = '其他') {
  const 路径 = Object.hasOwn(搜刮图形, 分类) ? 搜刮图形[分类] : 搜刮图形.其他;
  return `<svg class="loot-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${路径}"/></svg>`;
}

function 搜刮晶核缺项(物: 搜刮物品) {
  const 缺项: string[] = [];
  if (!Number.isInteger(物.阶位) || 物.阶位! < 1 || 物.阶位! > 11) 缺项.push('阶位');
  if (!可登记晶核来源.includes(物.晶核来源 ?? '')) 缺项.push('来源');
  return 缺项.join('和');
}

function 搜刮分类控件(来源: string, 物: 搜刮物品, 禁用: string) {
  if (物.分类状态 !== '待选' && 物.分类 !== '其他') return `<small>${esc(物.分类 || '')}</small>`;
  const 编辑中 = 是当前晶核编辑(来源, 物);
  const 待补晶核 = 是申报晶核物品(物);
  const 缺项 = 搜刮晶核缺项(物);
  const 选项 = 库存分类.filter(分类 => 分类 !== '其他' && (物.数量 === 1 || !['武器', '防具', '饰品'].includes(分类)) &&
    !(分类 === '晶核' && 物.地面属性));
  const 当前 = 编辑中 ? '晶核' : 物.分类状态 === '待选' ? '' : '其他';
  return `<select data-loot-category data-loot-origin="${esc(来源)}" data-loot-entry="${esc(物.编号)}"
    aria-label="更改${esc(物.名称 || 物.键)}的分类"${禁用}>${
      物.分类状态 === '待选' ? `<option value="" disabled${当前 === '' ? ' selected' : ''}>选择分类</option>` : ''}${
      编辑中 ? '<option value="晶核" selected>晶核</option>' : ''}<option value="其他"${当前 === '其他' ? ' selected' : ''}>其他</option>${
      选项.filter(分类 => !(编辑中 && 分类 === '晶核')).map(分类 =>
        `<option value="${esc(分类)}">${esc(分类)}</option>`).join('')}</select>${
      待补晶核 ? `<small>${缺项 ? `晶核资料待补全：缺少${缺项}` : '晶核资料已完整，请核对并保存'}。 <button type="button" data-loot-crystal-edit
        data-loot-origin="${esc(来源)}" data-loot-entry="${esc(物.编号)}"${禁用}>填写晶核资料</button></small>` : ''}`;
}

function 搜刮晶核表单(来源: string, 物: 搜刮物品, 禁用: string) {
  if (!是当前晶核编辑(来源, 物)) return '';
  const 草稿 = 搜刮晶核草稿(来源, 物);
  if (!草稿) return '';
  const 字段 = 草稿.原值.字段, 锁定 = 禁用 ? ' disabled' : '';
  const 名称 = esc(物.名称 || 物.键);
  const 形状 = JSON.stringify([来源, 物.编号, 禁用]);
  return `<form class="loot-crystal" data-loot-crystal="${esc(来源)}" data-loot-crystal-item="${esc(物.编号)}"
    data-ui-draft="${esc(草稿.编号)}" data-ui-shape="${esc(形状)}" aria-label="填写${名称}的晶核资料">
    <label>阶位 <input name="阶位" type="number" inputmode="numeric" min="1" max="11" step="1" required
      aria-label="${名称}的晶核阶位" value="${esc(字段.阶位 ?? '')}"${锁定}></label>
    <label>晶核来源 <select name="晶核来源" required aria-label="${名称}的晶核来源"${锁定}>
      <option value="" disabled${!字段.晶核来源 ? ' selected' : ''}>选择来源</option>${
        可登记晶核来源.map(项 => `<option value="${esc(项)}"${字段.晶核来源 === 项 ? ' selected' : ''}>${esc(项)}</option>`).join('')}
    </select></label>
    <button type="submit"${锁定}>保存晶核资料</button>
    <button type="button" data-loot-crystal-cancel data-loot-origin="${esc(来源)}" data-loot-entry="${esc(物.编号)}"${锁定}>取消</button>
  </form>`;
}

function 当前搜刮面板内容() {
  const 搜刮 = 当前搜刮;
  const 待确认 = 搜刮?.待确认 ?? [];
  if (!搜刮?.票据 || !搜刮.点.length && !待确认.length && !搜刮.结果?.提示.length && !搜刮提示) return '';
  const 待选数 = 搜刮.点.reduce((和, 源) => 和 + 源.物品.filter(物 => 物.分类状态 === '待选' && !是待补晶核物品(物)).length, 0);
  const 可领取 = 搜刮.点.some(源 => 源.物品.some(物 => 物.分类状态 !== '待选'));
  const 禁用 = 搜刮.禁用 || 搜刮提交中 ? ' disabled' : '';
  const 地点 = 待确认.map(项 => {
    const 草稿 = 地点确认草稿(项.编号);
    if (!草稿) return '';
    const 旧稿 = 草稿复制控件(草稿);
    const 形状 = JSON.stringify([项, 禁用, 草稿.忙碌, 草稿.提示, 旧稿]);
    return `<form class="loot-source loot-location" data-location-confirm="${esc(项.编号)}" data-ui-draft="${esc(草稿.编号)}" data-ui-shape="${esc(形状)}">
      <header class="loot-source-head"><h3>${esc(项.名称)} · 地点待确认</h3></header>
      <p>${esc(项.原文)}</p>
      <div class="loot-actions"><input name="地点" aria-label="${esc(项.名称)}的完整地名" maxlength="100" required placeholder="填写完整地名" value="${esc(草稿.原值.字段.地点 ?? '')}"${禁用}>
      <button type="submit"${禁用}>确认地点</button></div>
      ${项.候选.length ? `<div class="loot-actions" aria-label="地点候选">${项.候选.map(名 =>
        `<button type="submit" formnovalidate data-location-option="${esc(名)}"${禁用}>${esc(名)}</button>`).join('')}</div>` : ''}
      <div class="sub" role="status">${esc(草稿.忙碌 || 草稿.提示)}</div>${旧稿}
    </form>`;
  }).join('');
  const 来源 = 搜刮.点.map(源 => `
    <section class="loot-source"><header class="loot-source-head"><h3>${源.编号 === 搜刮.本战 ? '本战战利品 · ' : ''}${esc(源.名称)}</h3>${源.风险 ? `<span class="loot-risk">风险 · ${esc(源.风险)}</span>` : ''}</header>
    ${源.物品.map(物 => `<div class="loot-item">
      ${搜刮图标(物.分类)}
      <div class="loot-name"><b>${esc(物.名称 || 物.键)}</b>${搜刮分类控件(源.编号, 物, 搜刮.分类中 && 物.分类状态 === '待选' ? ' disabled' : 禁用)}${搜刮晶核表单(源.编号, 物, 禁用)}</div>
      <div class="loot-stats"><span>单件 ${千克文本(物品重量克(物.重量))}</span><span>剩 ${物.数量 - 物.已取}${esc(物.单位 || '件')}</span></div>
      <button type="button" data-loot-source="${esc(源.编号)}" data-loot-item="${esc(物.编号)}"
        aria-label="收取一件${esc(物.名称 || 物.键)}"${物.分类状态 === '待选' ? ' disabled' : 禁用}>+1</button></div>`).join('')}</section>`).join('');
  return `${待确认.length ? 地点 : ''}${搜刮.点.length || 搜刮.结果 ? `<header class="loot-heading"><h2>搜刮</h2><div class="loot-load"><span>剩余负重</span> <b>${千克文本(搜刮.负重.剩余)}</b></div></header>` : ''}${来源}
    <div class="loot-actions">${搜刮.点.length ? `<button type="button" data-loot-all${!可领取 ? ' disabled' : 禁用}>一键收取</button><small>优先收取较轻的物品，装不下和待选分类的留在原处。</small>` : ''}
    ${待选数 ? `<button type="button" data-loot-classify${搜刮.分类中 ? ' disabled' : 禁用}>重试分类（${待选数}）</button><small>${搜刮.分类中 ? '正在分类…' : '请手选分类或点击重试。'}</small>` : ''}
    ${搜刮.结果?.补单 ? `<button type="button" data-loot-recover${禁用}>补清单</button><small>点击后调用模型核对本轮正文，物品仍需手动领取。</small>${搜刮提示 ? `<button type="button" data-loot-compatible${禁用}>兼容补单</button>` : ''}` : ''}
    <span class="loot-receipt" role="status">${[...(搜刮.结果?.提示 ?? []), 搜刮提交中 || 搜刮提示].filter(Boolean).map(esc).join('<br>')}</span></div>`;
}

function 挂搜刮面板(渲染: () => void, 就绪: () => void = 渲染, 等待 = globalThis.waitGlobalInitialized) {
  if (typeof waitGlobalInitialized === 'function') 等待<搜刮界面服务>('星陨之后_搜刮').then(服务 => {
    搜刮服务 = 服务;
    就绪();
  }).catch(error => console.warn('[星陨之后·搜刮] 服务连接失败', error));
  选('#loot').addEventListener('submit', async (e: Event) => {
    const 搜刮 = 当前搜刮;
    const 服务 = (globalThis as typeof globalThis & { 星陨之后_搜刮?: 搜刮界面服务 }).星陨之后_搜刮 ?? 搜刮服务;
    const 晶核表单 = (e.target as Element).closest<HTMLFormElement>('[data-loot-crystal]');
    if (晶核表单?.dataset.lootCrystal) {
      e.preventDefault();
      const { lootCrystal, lootCrystalItem } = 晶核表单.dataset;
      const 物品 = lootCrystal && lootCrystalItem ? 查找搜刮物品(lootCrystal, lootCrystalItem) : undefined;
      const 操作草稿 = 搜刮操作草稿();
      const 晶核草稿 = 物品 && lootCrystal ? 搜刮晶核草稿(lootCrystal, 物品) : undefined;
      if (!lootCrystal || !lootCrystalItem || !搜刮?.票据 || 搜刮.禁用 || 搜刮提交中 || !服务 || !物品 || !操作草稿 || !晶核草稿) return;
      const 提交数据 = new FormData(晶核表单);
      const 阶位 = String(提交数据.get('阶位') ?? '').trim(), 晶核来源 = String(提交数据.get('晶核来源') ?? '').trim();
      晶核草稿.原值.字段.阶位 = 阶位;
      晶核草稿.原值.字段.晶核来源 = 晶核来源;
      const 请求 = 开始界面草稿请求(操作草稿, '正在登记晶核资料…');
      if (请求 === undefined) return;
      const 恢复焦点 = 记界面草稿焦点(选('#loot'));
      搜刮提交中 = 操作草稿.忙碌;
      渲染();
      try {
        await 服务.登记晶核(搜刮.票据, 搜刮.指纹, { 来源: lootCrystal, 物品: lootCrystalItem },
          { 阶位: Number(阶位), 晶核来源 });
        完成界面草稿请求(操作草稿, 请求, '已登记晶核资料，可领取。');
        if (搜刮晶核编辑?.票据 === 搜刮晶核票据键(搜刮.票据) && 搜刮晶核编辑.来源 === lootCrystal &&
            搜刮晶核编辑.物品 === lootCrystalItem) 搜刮晶核编辑 = undefined;
      } catch (error) {
        完成界面草稿请求(操作草稿, 请求, (error as Error)?.message || '晶核资料登记失败。');
      } finally { 渲染(); 恢复焦点(); }
      return;
    }
    const 表单 = (e.target as Element).closest<HTMLFormElement>('[data-location-confirm]');
    if (!表单) return;
    e.preventDefault();
    const 编号 = 表单.dataset.locationConfirm;
    if (!编号 || !搜刮?.票据 || 搜刮.禁用 || !服务 || 搜刮提交中) return;
    const 候选 = ((e as SubmitEvent).submitter as HTMLElement | null)?.dataset.locationOption;
    const 地点 = 候选 || String(new FormData(表单).get('地点') ?? '');
    const 草稿 = 地点确认草稿(编号);
    if (!草稿) return;
    草稿.原值.字段.地点 = 地点;
    const 请求 = 开始界面草稿请求(草稿, '正在确认地点…');
    if (请求 === undefined) return;
    const 恢复焦点 = 记界面草稿焦点(选('#loot'));
    搜刮提交中 = 草稿.忙碌;
    渲染();
    try {
      await 服务.确认地点(搜刮.票据, 搜刮.地点指纹, 编号, 地点);
      完成界面草稿请求(草稿, 请求, '', true);
    } catch (error) {
      完成界面草稿请求(草稿, 请求, (error as Error)?.message || '地点确认失败。');
    } finally { 渲染(); 恢复焦点(); }
  });
  选('#loot').addEventListener('change', async (e: Event) => {
    const 选择框 = (e.target as Element).closest<HTMLSelectElement>('[data-loot-category]');
    const 搜刮 = 当前搜刮;
    const 服务 = (globalThis as typeof globalThis & { 星陨之后_搜刮?: 搜刮界面服务 }).星陨之后_搜刮 ?? 搜刮服务;
    if (!选择框 || 选择框.disabled || !搜刮?.票据 || !服务 || 搜刮提交中) return;
    const { lootOrigin, lootEntry } = 选择框.dataset;
    if (!lootOrigin || !lootEntry || !选择框.value) return;
    const 分类 = 选择框.value;
    if (分类 === '晶核') {
      if (打开搜刮晶核编辑(lootOrigin, lootEntry)) 渲染();
      return;
    }
    搜刮晶核编辑 = undefined;
    const 草稿 = 搜刮操作草稿();
    if (!草稿) return;
    const 请求 = 开始界面草稿请求(草稿, '正在更改分类…');
    if (请求 === undefined) return;
    搜刮提交中 = 草稿.忙碌;
    渲染();
    try {
      await 服务.修改分类(搜刮.票据, 搜刮.指纹, { 来源: lootOrigin, 物品: lootEntry }, 分类);
      完成界面草稿请求(草稿, 请求, '');
    } catch (error) {
      完成界面草稿请求(草稿, 请求, (error as Error)?.message || '分类更改失败。');
    } finally { 渲染(); }
  });
  选('#loot').addEventListener('click', (e: Event) => {
    const 按钮 = (e.target as Element).closest<HTMLButtonElement>('[data-loot-crystal-edit], [data-loot-crystal-cancel]');
    if (!按钮 || 按钮.disabled || !当前搜刮?.票据 || 当前搜刮.禁用 || 搜刮提交中) return;
    const { lootOrigin, lootEntry } = 按钮.dataset;
    if (!lootOrigin || !lootEntry) return;
    if (按钮.hasAttribute('data-loot-crystal-cancel')) {
      if (搜刮晶核编辑?.票据 === 搜刮晶核票据键(当前搜刮.票据) && 搜刮晶核编辑.来源 === lootOrigin &&
          搜刮晶核编辑.物品 === lootEntry) 搜刮晶核编辑 = undefined;
      渲染();
      return;
    }
    if (打开搜刮晶核编辑(lootOrigin, lootEntry)) 渲染();
  });
  选('#loot').addEventListener('click', async (e: Event) => {
    const 按钮 = (e.target as Element).closest<HTMLButtonElement>('[data-loot-source], [data-loot-all], [data-loot-recover], [data-loot-compatible], [data-loot-classify]');
    const 搜刮 = 当前搜刮;
    const 服务 = (globalThis as typeof globalThis & { 星陨之后_搜刮?: 搜刮界面服务 }).星陨之后_搜刮 ?? 搜刮服务;
    if (!按钮 || 按钮.disabled || !搜刮?.票据 || !服务 || 搜刮提交中) return;
    搜刮晶核编辑 = undefined;
    const { lootSource, lootItem } = 按钮.dataset;
    const 选择 = lootSource && lootItem ? { 来源: lootSource, 物品: lootItem } : undefined;
    const 补单 = Object.hasOwn(按钮.dataset, 'lootRecover') || Object.hasOwn(按钮.dataset, 'lootCompatible');
    const 分类 = Object.hasOwn(按钮.dataset, 'lootClassify');
    const 草稿 = 搜刮操作草稿();
    if (!草稿) return;
    const 请求 = 开始界面草稿请求(草稿, 分类 ? '正在分类…' : 补单 ? '正在补清单…' : '收取中…');
    if (请求 === undefined) return;
    搜刮提交中 = 草稿.忙碌;
    渲染();
    try {
      if (分类) {
        await 服务.分类(搜刮.票据);
        完成界面草稿请求(草稿, 请求, '分类结束，未完成的可手选或重试。');
      } else if (补单) {
        await 服务.补单(搜刮.票据, 搜刮.指纹, Object.hasOwn(按钮.dataset, 'lootCompatible'));
        完成界面草稿请求(草稿, 请求, '');
      } else {
        const { 获得, 未收完, 待选 } = await 服务.执行(搜刮.票据, 搜刮.指纹, 选择);
        let 提示 = '已收取 ' + 获得.map(物 => `${物.名称} ×${物.数量}${物.单位}`).join('、');
        if (待选) 提示 += `，另有 ${待选} 项等待分类`;
        if (未收完 && !选择) 提示 += '，放不下的物品留在原处。';
        完成界面草稿请求(草稿, 请求, 提示);
      }
    } catch (error) {
      完成界面草稿请求(草稿, 请求, (error as Error)?.message || '搜刮操作失败。');
    } finally { 渲染(); }
  });
}
