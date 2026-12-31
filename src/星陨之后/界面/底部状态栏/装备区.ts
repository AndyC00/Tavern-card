type 装备区服务 = { 查看: typeof 查看装备; 预览: typeof 预览装备; 执行: typeof 执行装备 };
let 装备服务: 装备区服务 | undefined;
let 当前装备界面: ReturnType<typeof 查看装备> | undefined;
let 装备人物键 = '';
let 维修物品键 = '';
let 装备提交中 = false;
let 装备提示 = '';
let 维修草稿: {
  票据: 装备票据;
  操作: Extract<装备操作, { 类型: '维修' }>;
  预览: Extract<ReturnType<typeof 预览装备>, { 类型: '维修' }>;
} | undefined;

function 读装备界面(s: 战斗资料, 楼层 = 本楼()) {
  try {
    const 最新服务 = (globalThis as typeof globalThis & { 星陨之后_装备?: 装备区服务 }).星陨之后_装备 ?? 装备服务;
    if (最新服务 !== 装备服务) {
      装备服务 = 最新服务;
      维修草稿 = undefined;
      装备提示 = '装备服务已更新，请重新预览。';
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
  const { 人员, 人物, 槽位, 选项, 维修选项, 负重, 在基地, 禁用 } = 界面;
  const 禁用属性 = 禁用 || 装备提交中 ? 'disabled' : '';
  const 物品标签 = (物: { 名称: string; 品质?: string; 阶位: number; 耐久: number; 数量: number; 空间加成?: number }) =>
    [物.名称, 物.品质 && 物.品质 !== '无' ? 物.品质 : '', 物.阶位 && `${物.阶位} 阶`,
      物.空间加成 ? `负重 +${千克文本(物.空间加成)}` : 物.耐久 ? `耐久 ${物.耐久}/100` : '损坏', 物.数量 > 1 && `×${物.数量}`].filter(Boolean).join(' · ');
  const 可修理 = 维修选项.filter(物 => 物.分类 !== '空间物品' && 物.耐久 < 100);
  if (!可修理.some(物 => 物.键 === 维修物品键)) 维修物品键 = 可修理[0]?.键 ?? '';
  const 草稿 = 维修草稿?.操作.人物 === 人物 && 维修草稿.操作.物品 === 维修物品键 ? 维修草稿 : undefined;
  const 预览 = 草稿?.预览;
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
    ${在基地 && 可修理.length ? `<div class="equipment-repair">
      <label class="equipment-control">维修 <select data-equipment-field="维修物品" ${禁用属性}>
        ${可修理.map(物 => `<option value="${esc(物.键)}" ${维修物品键 === 物.键 ? 'selected' : ''}>${esc(物品标签(物))}</option>`).join('')}
      </select></label>
      <button type="button" data-equipment-action="预览" ${禁用属性}>预览扣料</button>
      ${预览 ? `<label class="equipment-control">材料份数 <select data-equipment-field="份数" ${禁用属性}>
        ${Array.from({ length: 预览.最大份数 }, (_, i) => `<option value="${i + 1}" ${i + 1 === 预览.份数 ? 'selected' : ''}>${i + 1}</option>`).join('')}
      </select></label>
      <div class="sub">耐久 ${预览.耐久前} → ${预览.耐久后}，每份恢复 ${预览.每份} 点</div>
      <ul>${预览.扣料.map(材料 => `<li>${esc(材料.名称)} · ${材料.阶} 阶 · ${材料.数量}${esc(材料.单位)}</li>`).join('')}</ul>
      <button type="button" data-equipment-action="维修" ${禁用属性}>确认维修</button>` : ''}
    </div>` : ''}
    <div class="sub" role="status">${esc(装备提示 || 禁用 || (!在基地 && 可修理.length ? '回到基地后可用公共仓库材料维修。' : ''))}</div>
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
  const 清除预览 = () => { 维修草稿 = undefined; 装备提示 = ''; };
  const 预览维修 = (份数?: number) => {
    const 界面 = 当前装备界面;
    const 票据 = 界面?.票据;
    if (!票据 || !装备服务 || !维修物品键) return;
    清除预览();
    const 操作 = { 类型: '维修' as const, 人物: 界面.人物, 物品: 维修物品键, 份数 };
    try {
      const 预览 = 装备服务.预览(票据, 操作);
      if (预览.类型 === '维修') 维修草稿 = { 票据, 操作, 预览 };
    } catch (error) {
      装备提示 = String((error as { message?: string })?.message || '无法预览维修。');
    }
    刷新();
  };
  const 执行 = async (票据: 装备票据, 操作: 装备操作, 确认?: string) => {
    if (!装备服务 || 装备提交中) return;
    装备提交中 = true;
    清除预览();
    刷新();
    try {
      const 预 = 装备服务.预览(票据, 操作);
      if (预.类型 === '换装' && 预.前负重.上限 !== 预.后负重.上限 &&
        !window.confirm('负重上限 ' + 千克文本(预.前负重.上限) + ' → ' + 千克文本(预.后负重.上限) + '\n换装后负重 ' + 千克文本(预.后负重.当前) + '，剩余 ' + 千克文本(预.后负重.剩余) + '\n确认换装？')) return;
      const 结果 = await 装备服务.执行(票据, 操作, 确认 ?? 预.确认);
      装备提示 = 结果.类型 === '维修' ? `${结果.名称}的耐久已从 ${结果.耐久前} 修到 ${结果.耐久后}。`
        : 操作.物品 === '无' ? `已卸下${结果.名称}，装备已返回主角背包。` : `${操作.人物}已装备${结果.名称}。`;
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
        维修物品键 = '';
        清除预览();
        刷新();
        break;
      case '维修物品':
        维修物品键 = 控件.value;
        清除预览();
        刷新();
        break;
      case '份数':
        预览维修(Number(控件.value));
        break;
      case '槽位':
        if (当前装备界面?.票据) void 执行(当前装备界面.票据, {
          类型: '换装', 人物: 当前装备界面.人物, 槽位: 控件.dataset.slot as 装备槽, 物品: 控件.value,
        });
        break;
    }
  });
  容器.addEventListener('click', (e: Event) => {
    const 按钮 = (e.target as Element).closest<HTMLButtonElement>('[data-equipment-action]');
    if (!按钮 || 按钮.disabled) return;
    if (按钮.dataset.equipmentAction === '预览') 预览维修();
    if (按钮.dataset.equipmentAction === '维修' && 维修草稿) {
      void 执行(维修草稿.票据, 维修草稿.操作, 维修草稿.预览.确认);
    }
  });
}
