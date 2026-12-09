// @inline-module
/** 只合并后台通知；用户交互必须同步重绘，供 details、busy 和焦点恢复继续使用。 */
export function 创建界面刷新调度(刷新: () => void) {
  let 已销毁 = false, 待刷新 = false, 定时 = 0;
  const 延时任务 = new Set<number>();
  function 取消批次() {
    if (!待刷新) return;
    clearTimeout(定时);
    待刷新 = false;
  }
  function 立即() {
    if (已销毁) return;
    取消批次();
    刷新();
  }
  function 请求() {
    if (已销毁 || 待刷新) return;
    待刷新 = true;
    // 不用 RAF：后台页仍按原有事件/轮询工作，不等待可见帧。
    定时 = setTimeout(() => {
      待刷新 = false;
      if (!已销毁) 刷新();
    }, 0);
  }
  function 延后(毫秒: number) {
    if (已销毁) return;
    const 任务 = setTimeout(() => { 延时任务.delete(任务); 请求(); }, 毫秒);
    延时任务.add(任务);
  }
  function 销毁() {
    已销毁 = true;
    取消批次();
    延时任务.forEach(任务 => clearTimeout(任务));
    延时任务.clear();
  }
  return { 立即, 请求, 延后, 销毁 };
}
