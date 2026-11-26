function 底栏字段(容器: Element, 名: string) {
  return 容器.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${名}"]`)?.value.trim() ?? '';
}

function 物资登记行(给出: boolean, 行?: 界面草稿行, 库存键?: string[]) {
  const 字段 = 行?.字段 ?? { 数量: '1' };
  const 输入 = (名: string, 属性 = '') => `<input name="${名}" value="${esc(字段[名] ?? '')}" ${属性}>`;
  const 选项 = (名: string, 表: string[], 默认 = '默认') => `<select name="${名}"><option value="">${默认}</option>${
    字段[名] && !表.includes(字段[名]) ? `<option selected value="${esc(字段[名])}">${esc(字段[名])}（当前不可用）</option>` : ''}${
    表.map(项 => `<option value="${esc(项)}"${字段[名] === 项 ? ' selected' : ''}>${esc(项)}</option>`).join('')}</select>`;
  const 不可用 = 给出 && 字段.键 && 库存键 && !库存键.includes(字段.键);
  return `<div class="combat-form local-item" data-local-item="${esc(行?.编号 ?? '')}">
    <label>${给出 ? '现有库存键' : '库存键（可留空）'} ${输入('键', `list="xingyun-trade-stock" maxlength="100"${不可用 ? ' aria-invalid="true"' : ''}`)}</label>
    ${给出 ? `<small data-stock-unavailable${不可用 ? '' : ' hidden'}>此库存键当前不可用，请核对。</small>` : `<label>名称 ${输入('名称', 'maxlength="100"')}</label>
    <label>分类 ${选项('分类', 库存分类, '选择分类')}</label>
    <label>单位 ${输入('单位', 'maxlength="12"')}</label>
    <label>单件重量（kg） ${输入('重量', 'type="text" inputmode="decimal" placeholder="0.5"')}</label>
    <label>阶位 ${输入('阶位', 'type="text" inputmode="numeric"')}</label>
    <label>品质 ${选项('品质', 库存品质)}</label>
    <label>晶核来源 ${选项('晶核来源', ['非人', '人类已处理', '人类未处理', '特殊', '未知'])}</label>
    <label>功法品级 ${选项('功法品级', ['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS'])}</label>`}
    <label>数量 ${输入('数量', 'type="text" inputmode="numeric"')}</label>
    <button type="button" data-local-item-remove>移除此项</button></div>`;
}

function 物资登记清单(种类: '给出' | '获得', 草稿?: 界面草稿, 库存键?: string[]) {
  return `<div class="local-item-list" data-local-item-list="${种类}"><div class="sub">${种类}</div>
    <div data-local-items>${(草稿?.原值.清单[种类] ?? []).map(行 => 物资登记行(种类 === '给出', 行, 库存键)).join('')}</div><button type="button" data-local-item-add>添加物品</button></div>`;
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

function 草稿复制控件(草稿: 界面草稿) {
  return 旧正文草稿(草稿).map(旧 => `<div class="sub">发现同楼层其他正文/备选草稿（备选 ${旧.票据.页 + 1}：${esc(旧.票据.正文.slice(0, 32))}）。
    <button type="button" data-draft-copy="${esc(旧.编号)}"${草稿.忙碌 ? ' disabled' : ''}>复制到当前表单并核对</button></div>`).join('');
}

function 挂物资登记表单() {
  const 容器们 = [选('#bar') ?? 选('#panes'), 选('#loot')].filter(Boolean);
  const 更新原值 = (event: Event) => {
    const 字段 = event.target as HTMLInputElement | HTMLSelectElement;
    const 表 = 字段.closest<HTMLElement>('[data-ui-draft]');
    const 草稿 = 表 && 找界面草稿(表.dataset.uiDraft ?? '');
    if (!草稿 || 草稿.忙碌 || !字段.name) return;
    草稿.原值.已输入 = true;
    const 行 = 字段.closest<HTMLElement>('[data-local-item]');
    if (行) {
      const 项 = Object.values(草稿.原值.清单).flat().find(项 => 项.编号 === 行.dataset.localItem);
      if (项) 项.字段[字段.name] = 字段.value;
      if (字段.name === '键') {
        const 提示 = 行.querySelector<HTMLElement>('[data-stock-unavailable]');
        if (提示) {
          const 不可用 = Boolean(字段.value && 当前交易 && !当前交易.物品.some(物 => 物.键 === 字段.value));
          字段.setAttribute('aria-invalid', String(不可用)); 提示.hidden = !不可用;
        }
      }
    } else {
      草稿.原值.字段[字段.name] = 字段.value;
      if (字段.name === '来源') {
        const 不可用 = Boolean(字段.value && 当前交易 && !当前交易.对象.includes(字段.value));
        字段.setAttribute('aria-invalid', String(不可用));
        const 提示 = 表.querySelector<HTMLElement>('[data-counterparty-unavailable]');
        if (提示) 提示.hidden = !不可用;
      }
    }
  };
  for (const 容器 of 容器们) {
    容器.addEventListener('input', 更新原值);
    容器.addEventListener('change', 更新原值);
    容器.addEventListener('toggle', (event: Event) => {
      const 表 = event.target as HTMLDetailsElement;
      const 草稿 = 表.dataset?.uiDraft && 找界面草稿(表.dataset.uiDraft);
      if (草稿 && 表.tagName === 'DETAILS') 草稿.原值.展开 = 表.open;
    }, true);
    容器.addEventListener('click', (event: Event) => {
      const 按钮 = (event.target as Element).closest<HTMLButtonElement>('[data-local-item-add], [data-local-item-remove], [data-draft-copy]');
      if (!按钮 || 按钮.matches(':disabled')) return;
      const 表 = 按钮.closest<HTMLElement>('[data-ui-draft]');
      const 草稿 = 表 && 找界面草稿(表.dataset.uiDraft ?? '');
      if (草稿?.忙碌) return;
      if (按钮.dataset.draftCopy) {
        const 来源 = 找界面草稿(按钮.dataset.draftCopy);
        if (!草稿 || !来源 || !复制界面草稿(来源, 草稿, () => window.confirm('当前表单已有输入，确定用旧正文的原始草稿替换？请在复制后核对。'))) return;
        const 内容 = 草稿.类型 === '交易报价' ? 背包报价登记区() : 当前搜刮面板内容();
        if (草稿.类型 === '交易报价') {
          const 临时 = document.createElement('div'); 临时.innerHTML = 内容;
          const 新表 = 临时.querySelector('[data-trade-form]');
          if (新表 && 表) 表.replaceWith(新表);
        } else {
          if (表) 表.dataset.uiShape = '';
          更新界面草稿容器(选('#loot'), 内容);
        }
        return;
      }
      const 清单 = 按钮.closest<HTMLElement>('[data-local-item-list]');
      const 种类 = 清单?.dataset.localItemList ?? '';
      if (按钮.hasAttribute('data-local-item-remove')) {
        const 行 = 按钮.closest<HTMLElement>('[data-local-item]');
        if (草稿) 草稿.原值.清单[种类] = (草稿.原值.清单[种类] ?? []).filter(项 => 项.编号 !== 行?.dataset.localItem);
        行?.remove();
      } else {
        const 行 = 草稿 ? 新界面草稿行(草稿, 种类) : undefined;
        清单?.querySelector('[data-local-items]')?.insertAdjacentHTML('beforeend', 物资登记行(种类 === '给出', 行, 当前交易?.物品.map(物 => 物.键)));
      }
      // DOM 与模型已同步；下次服务刷新时可按稳定行号复用表单。
      if (表 && 草稿) 表.dataset.uiShape = '';
    });
  }
}
