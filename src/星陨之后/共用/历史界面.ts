export function 挂历史界面(初始化: () => void) {
  if ((window as any).__StarfallStatusActive === true || typeof getCurrentMessageId !== 'function' || typeof getLastMessageId !== 'function' || window.parent === window) {
    初始化();
    return;
  }
  const 编号 = getCurrentMessageId();
  if (编号 <= 0 || getLastMessageId() - 编号 < 5) {
    初始化();
    return;
  }
  const 文档 = window.parent.document, 楼 = window.frameElement?.closest<HTMLElement>('.mes[mesid]');
  if (楼?.dataset.xingyunHistory === 'open') {
    初始化();
    return;
  }
  const 展开 = (event: Event) => {
    if ((event as CustomEvent<number>).detail !== 编号) return;
    文档.removeEventListener('xingyun_history_open', 展开);
    初始化();
  };
  文档.addEventListener('xingyun_history_open', 展开);
  window.addEventListener('pagehide', () => 文档.removeEventListener('xingyun_history_open', 展开), { once: true });
}
