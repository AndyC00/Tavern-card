type 装备区服务 = { 查看: typeof 查看装备; 预览: typeof 预览装备; 执行: typeof 执行装备 };
let 装备服务: 装备区服务 | undefined;
let 当前装备界面: ReturnType<typeof 查看装备> | undefined;
let 装备人物键 = '';
let 装备提交中 = false;
let 装备提示 = '';

function 读装备界面(s: 战斗资料, 楼层 = 本楼()) {
  try {
    const 最新服务 = (globalThis as typeof globalThis & { 星陨之后_装备?: 装备区服务 }).星陨之后_装备 ?? 装备服务;
    if (最新服务 !== 装备服务) {
      装备服务 = 最新服务;
      装备提示 = '装备服务已更新。';
    }
    当前装备界面 = 装备服务?.查看(s, 楼层, 装备人物键);
  } catch (error) {
    当前装备界面 = undefined;
    console.warn('[星陨之后·装备] 读取装备失败', error);
  }
  return 当前装备界面;
}

function 装备区(人: 战斗资料, 库存: Record<string, 装备库存项>, 展开 = 'open') {
  const 界面 = 当前装备界面;
  if (!界面) {
    const 原槽 = ['武器', '防具', '饰品1', '饰品2'].map(槽 => {
      const 键 = 人.装备?.[槽];
      const 物 = 键 && Object.hasOwn(库存, 键) ? 库存[键] : undefined;
      return `<span>${槽}：${物 ? esc(物.名称 || 键) : '—'}</span>`;
    }).join('');
    return `<div class="sec"><details data-module="装备" ${展开}><summary class="sec-h">装备</summary><div class="row">${原槽}</div></details></div>`;
  }
  const { 人员, 人物, 槽位, 选项, 有损耗, 负重, 禁用 } = 界面;
  const 禁用属性 = 禁用 || 装备提交中 ? 'disabled' : '';
  const 物品标签 = (物: { 名称: string; 品质?: string; 阶位: number; 耐久: number; 数量: number; 空间加成?: number }) =>
    [物.名称, 物.品质 && 物.品质 !== '无' ? 物.品质 : '', 物.阶位 && `${物.阶位} 阶`,
      物.空间加成 ? `负重 +${千克文本(物.空间加成)}` : 物.耐久 ? `耐久 ${物.耐久}/100` : '损坏', 物.数量 > 1 && `×${物.数量}`].filter(Boolean).join(' · ');
  return `<div class="sec xingyun-equipment">
    <details data-module="装备" ${展开}><summary class="sec-h">装备</summary>
    <label class="equipment-control">角色 <select data-equipment-field="人物" ${装备提交中 || 人员.length < 2 ? 'disabled' : ''}>
      ${(人员.length ? 人员 : [人物]).map(名 => `<option value="${esc(名)}" ${名 === 人物 ? 'selected' : ''}>${esc(名)}</option>`).join('')}
    </select></label>
    <div class="sub">从主角背包取用装备，卸下后返回主角背包。主角负重 ${千克文本(负重.当前)} / ${千克文本(负重.上限)}</div>
    ${人员.length === 1 ? '<div class="sub">当前没有可换装的在场队友。</div>' : ''}
    <div class="equipment-slots">${槽位.map(({ 槽位: 槽, 分类, 已装 }) => {
      const 候选 = 选项.filter(物 => (物.分类 === 分类 || 分类 === '饰品' && 物.分类 === '空间物品') && !槽位.some(项 => 项.槽位 !== 槽 && 项.已装?.键 === 物.键));
      return `<label class="equipment-control">${槽} <select data-equipment-field="槽位" data-slot="${esc(槽)}" ${禁用属性}>
        <option value="无">${已装 ? '卸下' : '空置'}</option>
        ${已装 ? `<option value="${esc(已装.键)}" selected>${esc(物品标签(已装))}</option>` : ''}
        ${候选.map(物 => `<option value="${esc(物.键)}" ${已装?.键 === 物.键 ? 'selected' : ''}>${esc(物品标签(物))}</option>`).join('')}
      </select></label>`;
    }).join('')}</div>
    ${有损耗 ? '<div class="sub">前往手机 → 基地 → 专项功能 → 耐久修复</div>' : ''}
    <div class="sub" role="status">${esc(装备提示 || 禁用)}</div>
  </details></div>`;
}

function 挂装备区(渲染: () => void, 就绪: () => void = 渲染, 等待 = globalThis.waitGlobalInitialized) {
  if (typeof waitGlobalInitialized === 'function') {
    等待('星陨之后_装备').then(() => {
      装备服务 = (globalThis as typeof globalThis & { 星陨之后_装备?: 装备区服务 }).星陨之后_装备;
      就绪();
    }).catch(error => console.warn('[星陨之后·装备] 服务连接失败', error));
  }
  const 容器 = 选('#panes');
  const 刷新 = () => { 上次 = ''; 渲染(); };
  const 执行 = async (票据: 装备票据, 操作: 装备操作) => {
    if (!装备服务 || 装备提交中) return;
    装备提交中 = true;
    装备提示 = '';
    刷新();
    try {
      const 预 = 装备服务.预览(票据, 操作);
      if (预.类型 === '换装' && 预.前负重.上限 !== 预.后负重.上限 &&
        !window.confirm('负重上限 ' + 千克文本(预.前负重.上限) + ' → ' + 千克文本(预.后负重.上限) + '\n换装后负重 ' + 千克文本(预.后负重.当前) + '，剩余 ' + 千克文本(预.后负重.剩余) + '\n确认换装？')) return;
      const 结果 = await 装备服务.执行(票据, 操作, 预.确认);
      装备提示 = 操作.物品 === '无' ? `已卸下${结果.名称}，装备已返回主角背包。` : `${操作.人物}已装备${结果.名称}。`;
    } catch (error) {
      装备提示 = String((error as { message?: string })?.message || '装备操作失败。');
    } finally {
      装备提交中 = false;
      刷新();
    }
  };
  容器.addEventListener('change', (e: Event) => {
    const 控件 = e.target as HTMLSelectElement;
    switch (控件.dataset?.equipmentField) {
      case '人物':
        装备人物键 = 控件.value;
        装备提示 = '';
        刷新();
        break;
      case '槽位':
        if (当前装备界面?.票据) void 执行(当前装备界面.票据, {
          类型: '换装', 人物: 当前装备界面.人物, 槽位: 控件.dataset.slot as 装备槽, 物品: 控件.value,
        });
        break;
    }
  });
}
