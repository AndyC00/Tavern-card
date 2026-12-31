let 物品服务: any;
let 当前物品界面: any;
let 物品处理中 = false;
let 物品提示 = '';

function 读物品界面(s: any, 楼层: number) {
  物品服务 = (globalThis as any).星陨之后_物品 ?? 物品服务;
  当前物品界面 = 物品服务?.查看(s, 楼层);
}

function 物品操作按钮(键: string, 物: any) {
  const 界面 = 当前物品界面;
  if (!界面) return '';
  const 锁定 = 排队鉴定所(界面.状态, 键);
  if (锁定) return '<span class="sub">等待鉴定</span>';
  const 禁 = 界面.禁用 || 物品处理中 ? 'disabled' : '';
  if (['工具', '其他'].includes(物.分类) && 界面.在基地) return `<button type="button" data-item-action="分解" data-item-key="${esc(键)}" ${禁}>分解 · ${建材数量文本(分解建材数量(物品重量克(物.重量) / 1000))}建材</button>`;
  if (['丹药', '药剂'].includes(物.分类)) return `<button type="button" data-item-action="使用" data-item-key="${esc(键)}" ${禁}>${['聚气丹', '破境丹'].includes(物.名称) ? '前往修炼' : '使用'}</button>`;
  return '';
}

function 挂物品操作(渲染: () => void, 就绪: () => void = 渲染, 等待: any = globalThis.waitGlobalInitialized) {
  等待('星陨之后_物品').then(() => { 物品服务 = (globalThis as any).星陨之后_物品; 就绪(); });
  选('#panes').addEventListener('click', async event => {
    const 按钮 = (event.target as Element).closest<HTMLElement>('[data-item-action]');
    if (!按钮 || 物品处理中 || !当前物品界面?.票据) return;
    const 键 = 按钮.dataset.itemKey!, 界面 = 当前物品界面, 物 = 界面.状态.物资.库存[键];
    try {
      物品处理中 = true;
      if (按钮.dataset.itemAction === '分解') 物品提示 = 物品服务.分解(界面.票据, 键, JSON.stringify(物));
      else await 打开用药(界面, 键, 物, 渲染);
    } catch (error) { 物品提示 = (error as Error).message; }
    finally { 物品处理中 = false; 渲染(); }
  });
}

async function 打开用药(界面: any, 键: string, 物: any, 渲染: () => void) {
  if (['聚气丹', '破境丹'].includes(物.名称)) {
    当前页 = '修炼';
    return;
  }
  const 弹窗 = document.createElement('dialog');
  弹窗.style.cssText = 'max-width:92%;width:420px;box-sizing:border-box;border-radius:12px;padding:18px;';
  弹窗.innerHTML = `<h3>${esc(物.名称)}</h3><label>使用对象 <select data-medicine-person>${界面.人员.map((名: string) => `<option value="${esc(名)}">${esc(名)}</option>`).join('')}</select></label>
    <p><label>药效说明<textarea data-medicine-description rows="3" style="width:100%;box-sizing:border-box">${esc(物.说明 || '')}</textarea></label></p>
    <p data-medicine-preview></p><button data-medicine-inspect>查看药效</button> <button data-medicine-confirm disabled>确认使用</button> <button data-medicine-cancel>取消</button>`;
  document.body.append(弹窗);
  let 预览: any;
  const 人 = 弹窗.querySelector<HTMLSelectElement>('[data-medicine-person]')!;
  const 说明 = 弹窗.querySelector<HTMLTextAreaElement>('[data-medicine-description]')!;
  const 确认 = 弹窗.querySelector<HTMLButtonElement>('[data-medicine-confirm]')!;
  const 文 = 弹窗.querySelector<HTMLElement>('[data-medicine-preview]')!;
  const 关闭 = () => { 弹窗.close(); 弹窗.remove(); };
  弹窗.addEventListener('cancel', 关闭);
  弹窗.querySelector('[data-medicine-cancel]')!.addEventListener('click', 关闭);
  const 检查 = () => {
    try {
      预览 = 物品服务.用药预览(界面.票据, 键, 人.value, 说明.value);
      文.textContent = 预览.效果 + '\n' + 预览.变化.join('，');
      确认.textContent = 预览.永久 ? '确认永久变化并使用' : '确认使用';
      确认.disabled = false;
    } catch (error) { 文.textContent = (error as Error).message; 确认.disabled = true; }
  };
  弹窗.querySelector('[data-medicine-inspect]')!.addEventListener('click', 检查);
  人.addEventListener('change', 检查);
  说明.addEventListener('input', () => { 确认.disabled = true; });
  确认.addEventListener('click', async () => {
    if (物品处理中) return;
    if (预览.永久 && !window.confirm('本次用药包含永久变化。\n' + 预览.变化.join('\n') + '\n确认使用？')) return;
    物品处理中 = true; 确认.disabled = true;
    try { 物品提示 = await 物品服务.使用药物(界面.票据, 键, 人.value, 说明.value, 预览.确认); 关闭(); }
    catch (error) { 文.textContent = (error as Error).message; }
    finally { 物品处理中 = false; 渲染(); }
  });
  检查();
  弹窗.showModal();
}
