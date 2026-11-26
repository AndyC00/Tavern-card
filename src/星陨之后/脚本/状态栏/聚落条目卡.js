  const 聚落条目卡 = (组, 条目 = {}, 可编辑) => {
    const 单 = Object.entries(条目).filter(([, 项]) => 项?.标题 && 项.正文);
    const 新增 = 可编辑 ? `<button class="settlement-entry-add" type="button"${数值编辑属性(true, 组)} data-xy-stat-single aria-label="新增${组}">新增</button>` : '';
    return `<section class="card settlement-entries" aria-label="${组}">
      <div class="h-title settlement-entries-heading"><span>${组}</span>${新增}</div>
      ${单.length ? 单.map(([键, 项]) => `<article class="settlement-entry"${数值编辑属性(可编辑, 组, 键)}>
        <h4>${esc(项.标题)}</h4><div class="t-sm">${esc(项.正文)}</div>
      </article>`).join('') : '<div class="t-soft">暂无条目</div>'}
    </section>`;
  };
