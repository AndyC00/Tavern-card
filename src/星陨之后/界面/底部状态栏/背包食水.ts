type 背包食水界面服务 = { 查看: typeof 查看背包食水; 使用一份: typeof 消耗背包食水 };
let 已连接食水服务: 背包食水界面服务 | undefined;
let 当前食水: ReturnType<typeof 查看背包食水>;
let 吃喝对象: string | undefined;
const 消耗提示 = { 食水: '', 药品: '' };

function 读食水服务() {
  const 服务 = (globalThis as typeof globalThis & { 星陨之后_背包食水?: 背包食水界面服务 }).星陨之后_背包食水 ?? 已连接食水服务;
  return typeof 服务?.使用一份 === 'function' ? 服务 : undefined;
}

function 读背包食水(s: BattleMvuData['stat_data'], 楼层: number) {
  当前食水 = 读食水服务()?.查看(s, 楼层, 吃喝对象);
  吃喝对象 = 当前食水?.目标;
  return 当前食水;
}

function 背包食水区(s: BattleMvuData['stat_data']) {
  const 可用 = new Map((当前食水?.选项 ?? []).map(物 => [物.键, 物]));
  const 选项 = 背包物品(s).flatMap(([键, 物]) => {
    const 分类 = 资源归类(物);
    if (分类 !== '食物' && 分类 !== '水') return [];
    return [可用.get(键) ?? { 键, 名称: 物.名称 || 键, 数量: num(物.数量), 单位: 物.单位 || '份',
      字段: 分类 === '食物' ? '饱食度' : '水分', 来源: 物.位置 || '随身', 可恢复: 0 }];
  });
  const 已展示 = new Set(选项.map(物 => 物.键));
  for (const 物 of 可用.values()) if (!已展示.has(物.键)) 选项.push(物);
  if (!当前食水 && !选项.length) return '';
  const 人 = s.人物?.[s.全局?.当前路线];
  const 饱食度 = 当前食水?.饱食度 ?? num(人?.生存?.饱食度, 100);
  const 水分 = 当前食水?.水分 ?? num(人?.生存?.水分, 100);
  const 禁用 = 当前食水?.禁用 ?? '食水服务正在加载。';
  const 人员 = 当前食水?.人员 ?? [];
  const 选择 = 人员.length ? `<label>给谁吃喝 <select data-xingyun-food-target>${人员.map(名 =>
    `<option value="${esc(名)}" ${名 === 当前食水?.目标 ? 'selected' : ''}>${esc(名)}</option>`).join('')}</select></label>` : '';
  const 行 = 选项.map(物 => {
    const 原因 = 禁用 || (物.可恢复 > 0 ? '' : 可用.has(物.键) ? `${物.字段}已满。` : '当前无法取用。');
    return `<div class="item item-transfer"><span class="n">${esc(物.名称)}</span><span class="q">${esc(物.来源)}</span>
      <span class="c">×${物.数量}${esc(物.单位)}</span><button type="button" data-xingyun-food="${esc(物.键)}"${原因 ? ` disabled title="${esc(原因)}"` : ''}>${物.字段 === '饱食度' ? '食用' : '饮用'} 1${esc(物.单位)}</button>${物.来源 === '基地仓库' ? '' : 物资转移按钮(物.键, 物.名称, '入库')}</div>`;
  });
  return `<div class="sec"><div class="sec-h">食物与饮水</div><div class="row">${选择}<span>饱食度 ${饱食度}/100</span><span>水分 ${水分}/100</span></div>
    <div class="list">${行.join('')}</div>
    <div class="sub" role="status">${esc(禁用 || 消耗提示.食水 || (!可用.size ? '当前没有可用的食物或饮水。' : ''))}</div></div>`;
}

function 背包药品区(s: BattleMvuData['stat_data']) {
  const 可用 = new Map((当前食水?.药品 ?? []).map(物 => [物.键, 物]));
  const 药品 = 背包物品(s).filter(([, 物]) => 资源归类(物) === '药品' && num(物.数量) > 0);
  if (!s.开局?.已完成 && !药品.length) return '';
  const 池 = s.人物?.[s.全局?.当前路线]?.能力池;
  const 禁用 = 当前食水?.禁用 ?? '药品服务正在加载。';
  const 限制 = 禁用 || 当前食水?.药品限制;
  const 行 = 药品.map(([键, 物]) => {
    const 恢复 = 可用.get(键)?.可恢复 ?? 0;
    const 来源 = 物.归属 === '队伍' ? '队伍随身' : 物.位置 || '随身';
    const 按钮 = `<span class="q">${esc(来源)}</span><button type="button" data-xingyun-medicine="${esc(键)}" ${限制 || 恢复 <= 0 ? 'disabled' : ''}>使用 1${esc(物.单位 || '份')}${恢复 > 0 ? '（+' + 恢复 + ' 生命）' : ''}</button>`;
    return 背包物品行(键, 物, 按钮);
  });
  const 提示 = 行.length ? 限制 || (药品.some(([键]) => 可用.has(键)) ? '' : '当前无法取用这些药品。') : '当前没有药品。';
  return `<div class="sec" data-medicine-area tabindex="-1"><div class="sec-h">药品</div><div class="row"><span>生命 ${num(池?.生命)}/${num(池?.生命上限)}</span></div>
    <div class="list">${行.join('')}</div><div class="sub" role="status">${esc(消耗提示.药品 || 提示)}</div></div>`;
}

function 挂背包食水(渲染: () => void, 就绪: () => void = 渲染, 等待 = globalThis.waitGlobalInitialized) {
  if (typeof waitGlobalInitialized === 'function') 等待<背包食水界面服务>('星陨之后_背包食水').then(服务 => {
    已连接食水服务 = 服务;
    就绪();
  }).catch(error => console.warn('[星陨之后·背包] 食水服务连接失败', error));
  const 页 = 选('#panes');
  let 本批点击已处理 = false;
  页.addEventListener('change', (e: Event) => {
    const 选择器 = (e.target as Element).closest<HTMLSelectElement>('select[data-xingyun-food-target]');
    if (!选择器) return;
    吃喝对象 = 选择器.value;
    消耗提示.食水 = '';
    渲染();
  });
  页.addEventListener('click', (e: Event) => {
    const 按钮 = (e.target as Element).closest<HTMLButtonElement>('[data-xingyun-food], [data-xingyun-medicine]');
    const 票据 = 当前食水?.票据;
    const 服务 = 读食水服务();
    if (!按钮 || 按钮.disabled || !票据 || !服务 || 本批点击已处理) return;
    const 药品键 = 按钮.dataset.xingyunMedicine;
    const 类别 = 药品键 === undefined ? '食水' : '药品';
    const 键 = 药品键 ?? 按钮.dataset.xingyunFood;
    if (!键) return;
    本批点击已处理 = true;
    // 同一批重复事件只处理一次。按钮重绘只取决于最新库存和恢复量。
    void Promise.resolve().then(() => { 本批点击已处理 = false; });
    const 目标 = 类别 === '食水' ? 当前食水?.目标 : undefined;
    const 保留焦点 = document.activeElement === 按钮;
    try {
      const 结果 = 服务.使用一份(票据, 键, 类别, 目标);
      消耗提示[类别] = `${目标 ? `已给${目标}使用` : '已使用'}${结果.名称}，${结果.字段} +${结果.恢复}。`;
    } catch (error) {
      消耗提示[类别] = error instanceof Error ? error.message : String((error as { message?: string })?.message || '消耗失败。');
    } finally {
      渲染();
      if (保留焦点) {
        const 属性 = 类别 === '食水' ? 'xingyunFood' : 'xingyunMedicine';
        const 选择器 = 类别 === '食水' ? '[data-xingyun-food]' : '[data-xingyun-medicine]';
        Array.from(页.querySelectorAll<HTMLButtonElement>(选择器)).find(候选 =>
          候选.dataset[属性] === 键 && !候选.disabled)?.focus({ preventScroll: true });
      }
    }
  });
}
