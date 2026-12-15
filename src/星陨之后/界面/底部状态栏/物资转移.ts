type 物资转移界面服务 = { 查看: typeof 查看物资转移; 转移一份: typeof 执行物资转移 };
let 当前转移: ReturnType<typeof 查看物资转移> | undefined;
let 转移提示 = '';

function 读转移服务() {
  const 服务 = (globalThis as typeof globalThis & { 星陨之后_物资转移?: 物资转移界面服务 }).星陨之后_物资转移;
  return typeof 服务?.转移一份 === 'function' ? 服务 : undefined;
}

function 读物资转移(s: BattleMvuData['stat_data'], 楼层: number) {
  const 新 = 读转移服务()?.查看(s, 楼层);
  const 原票 = 当前转移?.票据, 新票 = 新?.票据;
  if (原票 && (!新票 || 原票.聊天 !== 新票.聊天 || 原票.楼层 !== 新票.楼层 || 原票.页 !== 新票.页 ||
    原票.正文 !== 新票.正文 || 当前转移?.地点 !== 新?.地点)) 转移提示 = '';
  当前转移 = 新;
  return [当前转移, 转移提示];
}

function 物资转移按钮(键: string, 名称: string, 栏位: '入库' | '取出') {
  const 项 = 当前转移?.项目?.[键];
  const 方向 = 栏位 === '入库' && 项?.方向 === '放下' ? '放下' : 栏位;
  const 单位 = 项?.签名?.属性?.单位 || '';
  const 数量 = `1${单位}`;
  const 操作 = 方向 === '放下' ? `放下${数量}${名称}到地面` : 方向 === '入库' ? `存入${数量}${名称}到仓库` : `取出${数量}${名称}到背包`;
  const 禁用 = !当前转移 ? '物资转移服务正在加载。' : 当前转移.禁用 ||
    (项?.方向 === 方向 ? 项.禁用 : '当前无法转移这项物资。');
  return `<button type="button" class="item-transfer-plus" data-xingyun-transfer="${方向}" data-item-key="${esc(键)}" aria-label="${esc(操作 + (禁用 ? `；${禁用}` : ''))}" title="${esc(禁用 || 操作)}"${禁用 ? ` disabled aria-disabled="true" data-transfer-reason="${esc(禁用)}"` : ''}>${方向} ${esc(数量)}</button>${禁用 ? `<span class="item-transfer-reason">${esc(禁用)}</span>` : ''}`;
}

function 物资转移状态() {
  return `<div class="sub item-transfer-status" role="status" tabindex="-1">${esc(转移提示 || 当前转移?.禁用 || '')}</div>`;
}

function 挂物资转移(渲染: () => void, 就绪: () => void = 渲染, 等待 = globalThis.waitGlobalInitialized) {
  if (typeof waitGlobalInitialized === 'function') 等待('星陨之后_物资转移').then(就绪)
    .catch(error => console.warn('[星陨之后·物资转移] 服务连接失败', error));
  选('#panes').addEventListener('click', (e: Event) => {
    const 按钮 = (e.target as Element).closest<HTMLButtonElement>('[data-xingyun-transfer]');
    const 方向 = 按钮?.dataset.xingyunTransfer, 键 = 按钮?.dataset.itemKey;
    const 票据 = 当前转移?.票据;
    if (!按钮 || 按钮.disabled || !键 || (方向 !== '入库' && 方向 !== '取出' && 方向 !== '放下')) return;
    const 项 = 当前转移?.项目?.[键];
    const 转移服务 = 读转移服务();
    if (!票据 || !转移服务 || 项?.方向 !== 方向 || !项.签名) {
      转移提示 = 当前转移?.禁用 || 项?.禁用 || 按钮.dataset.transferReason ||
        (转移服务 ? '当前无法转移这项物资。' : '物资转移服务尚未就绪。');
      渲染();
      return;
    }
    const 保留焦点 = document.activeElement === 按钮;
    try {
      const { 名称, 单位 } = 转移服务.转移一份(票据, 键, 方向, 项.签名, 当前转移?.地点);
      const 结果 = 方向 === '放下' ? '已留在这里' : 方向 === '入库' ? '已存入仓库' : '已取到背包';
      转移提示 = `${结果} ${名称} ×1${单位}。`;
    } catch (error) {
      转移提示 = error instanceof Error ? error.message : String((error as { message?: string })?.message || '物资转移失败。');
    } finally {
      渲染();
      if (保留焦点) {
        const 可继续 = Array.from(选('#panes').querySelectorAll<HTMLButtonElement>('[data-xingyun-transfer]')).find(候选 =>
          候选.dataset.itemKey === 键 && 候选.dataset.xingyunTransfer === 方向 && 候选.getAttribute('aria-disabled') !== 'true');
        (可继续 ?? 选('.item-transfer-status'))?.focus({ preventScroll: true });
      }
    }
  });
}
