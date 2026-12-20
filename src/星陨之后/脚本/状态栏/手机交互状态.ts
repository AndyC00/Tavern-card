// 仅保存当前聊天的界面位置；不写入 MVU、聊天变量或浏览器存储。
export function 创建手机交互状态(根: ShadowRoot, 宿主: HTMLElement) {
  const 文档 = 宿主.ownerDocument;
  const 页 = new Map<string, { top: number; left: number; details: Map<string, boolean> }>();
  let 已渲染: string | undefined, 代 = 0, 键盘导航 = false, 已销毁 = false;
  let 文件中 = false, 正重绘 = false, 键盘操作 = false, 导航中 = false, 已收起 = false;
  let 待布局: { top: number; applied: number } | undefined;
  const 监听 = new AbortController();
  const 选项 = { signal: 监听.signal, capture: true };
  const 列表 = () => 根.querySelector<HTMLElement>('#body')!;
  const 头像条 = () => 根.querySelector<HTMLElement>('#contact-strip')!;
  const 标题 = () => 根.querySelector<HTMLElement>('#apptitle')!;
  const 控件 = 'button, summary, [tabindex], [data-xy-stat], [data-outfit-part]';
  // 所有键来自实体和操作，不依赖可变文案或列表序号；同一编辑目标的不同入口有静态操作标记。
  const 键 = (元素: HTMLElement | null): string | undefined => {
    if (!元素) return;
    const d = 元素.dataset;
    if (d.phoneKey) return d.phoneKey;
    if (元素.id) return `id:${元素.id}`;
    if (d.facilityStaff !== undefined) return JSON.stringify(['staff', d.facilityStaff, d.staffDelta]);
    if (d.av !== undefined) return `avatar-edit:${d.av}`;
    if (d.avview !== undefined) return `avatar-view:${d.avview}`;
    if (d.g !== undefined) return JSON.stringify(['gallery', d.g, ['g-add', 'g-nav', 'g-avatar', 'g-first', 'g-del', 'g-img'].find(c => 元素.classList.contains(c)), d.d]);
    if (d.outfitPart !== undefined) return JSON.stringify(['outfit', d.outfitPerson, d.outfitPart]);
    if (d.xyStat !== undefined) return JSON.stringify(['stat', d.xyStat, 元素.closest<HTMLElement>('[data-phone-action]')?.dataset.phoneAction]);
    if (d.npcDelete !== undefined) return `delete:${d.npcDelete}`;
    if (d.back !== undefined) return 'contacts-back';
    if (d.n !== undefined) return `person:${d.n}`;
    if (元素.tagName === 'SUMMARY') return 键(元素.parentElement);
  };
  const 可用 = (元素: HTMLElement) => !元素.matches(':disabled, [aria-disabled="true"]')
    && !元素.closest('[hidden], dialog:not([open]), details:not([open]) > :not(summary)');
  const 取控件 = () => [...根.querySelectorAll<HTMLElement>(控件)].filter(el => !el.closest('dialog'));
  const 取焦点 = (元素 = 根.activeElement as HTMLElement | null) => {
    const 主键 = 键(元素);
    if (!元素 || !主键 || 元素.closest('dialog')) return;
    const 全 = 取控件(), i = 全.indexOf(元素);
    const 附近 = i < 0 ? [] : 全.flatMap((_, 距离) => 距离 ? [全[i + 距离], 全[i - 距离]] : [])
      .filter(Boolean).map(键).filter(Boolean) as string[];
    return { 主键, 附近, 元素, 页面: 已渲染, 代 };
  };
  type 焦点 = ReturnType<typeof 取焦点>;
  const 可还焦点 = () => !已销毁 && !已收起 && !文件中 && 宿主.isConnected
    && !根.querySelector('dialog[open]') && !文档.querySelector('dialog[open]')
    && (文档.activeElement === 宿主 || 文档.activeElement === 文档.body)
    && 文档.hasFocus();
  const 还焦点 = (焦点: 焦点, 导航 = false) => {
    if (!可还焦点()) return;
    if (焦点 && (焦点.页面 !== 已渲染 || 焦点.代 !== 代)) return;
    const 活动 = 根.activeElement;
    if (!导航 && 活动 && 活动 !== 焦点?.元素 && !活动.closest('dialog:not([open])')) return;
    const 全 = 取控件().filter(可用);
    const 目标 = 导航 ? 列表().querySelector<HTMLElement>('[data-back]') ?? 标题()
      : 焦点 && [焦点.主键, ...焦点.附近].map(k => 全.find(el => 键(el) === k)).find(Boolean);
    (目标 || 标题()).focus({ preventScroll: true });
  };
  const 记住 = () => {
    if (已渲染 === undefined) return;
    页.set(已渲染, {
      top: 待布局 && 列表().scrollTop === 待布局.applied ? 待布局.top : 列表().scrollTop,
      left: 头像条().scrollLeft,
      details: new Map([...列表().querySelectorAll<HTMLDetailsElement>('details')].flatMap(el => {
        const k = 键(el); return k ? [[k, el.open] as const] : [];
      })),
    });
  };
  const 票 = () => ({ 代, 页面: 已渲染 });
  const 有效 = (票据: ReturnType<typeof 票>) => !已销毁 && !已收起 && 宿主.isConnected && 票据.代 === 代 && 票据.页面 === 已渲染;
  const 重绘 = (页面: string, 更新: () => void) => {
    const 焦点 = 取焦点();
    const 同页 = 页面 === 已渲染;
    if (!已收起) 记住();
    已收起 = false;
    待布局 = undefined;
    if (!同页) 代++;
    const 目的 = 页.get(页面);
    已渲染 = 页面;
    正重绘 = true;
    try { 更新(); } finally { 正重绘 = false; }
    for (const el of 列表().querySelectorAll<HTMLDetailsElement>('details')) {
      const k = 键(el); if (k && 目的?.details.has(k)) el.open = 目的.details.get(k)!;
    }
    const top = 目的?.top ?? 0;
    列表().scrollTop = top;
    if (列表().scrollTop !== top) 待布局 = { top, applied: 列表().scrollTop };
    头像条().scrollLeft = 目的?.left ?? 0;
    if (键盘导航 || (!同页 && !导航中 && 焦点)) 还焦点(undefined, true);
    else if (同页 && 焦点 && (!焦点.元素.isConnected || !可用(焦点.元素))) 还焦点(焦点);
    键盘导航 = false;
    导航中 = false;
  };
  // 图片解码后再尝试尚未达到的位置；用户一旦主动操作就不再追赶旧滚动位置。
  根.addEventListener('load', event => {
    if (!待布局 || 已收起 || 已销毁 || !(event.target as HTMLElement)?.closest('.gal') || !列表().contains(event.target as Node)) return;
    if (列表().scrollTop !== 待布局.applied) { 待布局 = undefined; return; }
    列表().scrollTop = 待布局.top;
    待布局.applied = 列表().scrollTop;
    if (待布局.applied === 待布局.top) 待布局 = undefined;
  }, 选项);
  for (const 事件 of ['pointerdown', 'wheel', 'touchstart', 'keydown']) 根.addEventListener(事件, () => { 待布局 = undefined; }, 选项);
  根.addEventListener('pointerdown', () => { 键盘操作 = false; }, 选项);
  根.addEventListener('keydown', () => { 键盘操作 = true; }, 选项);
  // 捕获触发控件，供原生 dialog 的返回元素在底层重建后重新定位。
  let 触发: 焦点;
  const 返回 = new WeakMap<HTMLDialogElement, 焦点>();
  for (const 事件 of ['click', 'dblclick', 'keydown']) 根.addEventListener(事件, event => {
    const el = (event.target as HTMLElement)?.closest<HTMLElement>(控件);
    if (el && !el.closest('dialog')) 触发 = 取焦点(el);
  }, 选项);
  根.addEventListener('focusin', event => {
    const 对话框 = (event.target as HTMLElement)?.closest<HTMLDialogElement>('dialog');
    if (对话框 && !返回.has(对话框)) 返回.set(对话框, 触发);
  }, 选项);
  根.addEventListener('close', event => {
    const 对话框 = event.target as HTMLDialogElement, 目标 = 返回.get(对话框);
    返回.delete(对话框);
    queueMicrotask(() => {
      if (目标 && (!目标.元素.isConnected || !可用(目标.元素))) 还焦点(目标);
    });
  }, 选项);
  return {
    重绘, 记住, 票, 有效, 键盘操作: () => 键盘操作,
    局部重绘(更新: () => void) { if (正重绘 || 已渲染 === undefined) 更新(); else 重绘(已渲染, 更新); },
    导航(键盘: boolean) { 导航中 = true; 键盘导航 = 键盘; },
    收起() { 记住(); 已收起 = true; 代++; },
    选文件(输入: HTMLInputElement, 触发元素: HTMLElement) {
      const 目标 = 取焦点(触发元素), 时票 = 票();
      文件中 = true;
      const 完成 = () => {
        输入.removeEventListener('change', 完成); 输入.removeEventListener('cancel', 完成);
        文件中 = false;
        queueMicrotask(() => { if (有效(时票) && 目标 && !目标.元素.isConnected) 还焦点(目标); });
      };
      输入.addEventListener('change', 完成, { once: true });
      输入.addEventListener('cancel', 完成, { once: true });
      输入.click();
    },
    清空() { 页.clear(); 已渲染 = undefined; 键盘导航 = false; 导航中 = false; 待布局 = undefined; 触发 = undefined; 代++; },
    销毁() { this.清空(); 已销毁 = true; 监听.abort(); },
  };
}
