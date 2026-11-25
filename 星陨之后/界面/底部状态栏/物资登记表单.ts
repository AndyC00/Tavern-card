function 底栏字段(容器: Element, 名: string) {
  return 容器.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${名}"]`)?.value.trim() ?? '';
}

function 物资登记行(给出: boolean) {
  const 选项 = (表: string[]) => 表.map(项 => `<option>${esc(项)}</option>`).join('');
  return `<div class="combat-form local-item" data-local-item>
    <label>${给出 ? '现有库存键' : '库存键（可留空）'} <input name="键" list="xingyun-trade-stock" maxlength="100"></label>
    ${给出 ? '' : `<label>名称 <input name="名称" maxlength="100"></label>
    <label>分类 <select name="分类"><option value="">选择分类</option>${选项(库存分类)}</select></label>
    <label>单位 <input name="单位" maxlength="12"></label>
    <label>单件重量（kg） <input name="重量" type="number" min="0.001" step="0.001" placeholder="0.5"></label>
    <label>阶位 <input name="阶位" type="number" min="0" max="11" step="1"></label>
    <label>品质 <select name="品质"><option value="">默认</option>${选项(库存品质)}</select></label>
    <label>晶核来源 <select name="晶核来源"><option value="">默认</option>${选项(['非人', '人类已处理', '人类未处理', '特殊', '未知'])}</select></label>
    <label>功法品级 <select name="功法品级"><option value="">默认</option>${选项(['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS'])}</select></label>`}
    <label>数量 <input name="数量" type="number" min="1" step="1" value="1"></label>
    <button type="button" data-local-item-remove>移除此项</button></div>`;
}

function 物资登记清单(种类: '给出' | '获得') {
  return `<div class="local-item-list" data-local-item-list="${种类}"><div class="sub">${种类}</div>
    <div data-local-items></div><button type="button" data-local-item-add>添加物品</button></div>`;
}

function 读取物资登记(表: Element, 种类: '给出' | '获得') {
  return Array.from(表.querySelectorAll(`[data-local-item-list="${种类}"] [data-local-item]`), 行 => {
    const 阶位 = 底栏字段(行, '阶位');
    const 重量 = 底栏字段(行, '重量');
    return { 键: 底栏字段(行, '键'), 名称: 底栏字段(行, '名称') || undefined, 分类: 底栏字段(行, '分类') || undefined,
      数量: Number(底栏字段(行, '数量')), 单位: 底栏字段(行, '单位') || undefined, 阶位: 阶位 === '' ? undefined : Number(阶位),
      重量: 重量 === '' ? undefined : Number(重量),
      品质: 底栏字段(行, '品质') || undefined, 晶核来源: 底栏字段(行, '晶核来源') || undefined, 功法品级: 底栏字段(行, '功法品级') || undefined };
  });
}

function 挂物资登记表单() {
  选('#panes').addEventListener('click', (event: Event) => {
    const 按钮 = (event.target as Element).closest<HTMLButtonElement>('[data-local-item-add], [data-local-item-remove]');
    if (!按钮 || 按钮.disabled) return;
    if (按钮.hasAttribute('data-local-item-remove')) 按钮.closest('[data-local-item]')?.remove();
    else {
      const 清单 = 按钮.closest<HTMLElement>('[data-local-item-list]');
      清单?.querySelector('[data-local-items]')?.insertAdjacentHTML('beforeend', 物资登记行(清单.dataset.localItemList === '给出'));
    }
  });
}
