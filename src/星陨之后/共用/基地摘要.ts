// @inline-module
import { 基地列表摘要 } from './基地列表.ts'; // @inline
/** Keep the ordinary chat/phone entry light. Initialize the game renderer only after the player opens it. */
export function 创建基地摘要(容器: HTMLElement, 刷新: () => void, 加载: (目标窗?: Window) => any, 等待 = globalThis.waitGlobalInitialized) {
  let 已连接 = false,
    已销毁 = false,
    全景: any,
    状态: any = {},
    楼层 = -1,
    视图: any = {};
  function 读取(s: any, floor: number) {
    状态 = s;
    楼层 = floor;
    if (全景) return 全景.读取(s, floor);
    if (已连接) {
      try {
        视图 = (globalThis as any).星陨之后_建筑?.查看(s, floor) ?? { 只读原因: '正在连接建筑服务…' };
      } catch (error) {
        console.warn('[星陨之后·基地摘要] 读取失败', error);
        视图 = { 只读原因: '建筑服务暂时不可用，请稍后重试。' };
      }
    }
    return [视图, 楼层];
  }
  function 渲染() {
    if (全景) return 全景.渲染();
    return 基地列表摘要(状态, 视图);
  }
  function 打开(event: Event) {
    if (已销毁 || 全景 || !(event.target as Element).closest('[data-base-open]')) return;
    try {
      let 目标窗 = 容器.ownerDocument.defaultView!;
      try {
        if (目标窗.parent.document) 目标窗 = 目标窗.parent;
      } catch {
        /* retain same-origin document */
      }
      const 运行时 = 加载(目标窗);
      全景 = 运行时.createBridge(容器, 刷新, {
        connected: 已连接,
        getService: () => (globalThis as any).星陨之后_建筑,
        ready: () => 等待('星陨之后_建筑'),
        getOccupationService: () => (globalThis as any).星陨数值编辑,
        occupationReady: () => 等待('星陨数值编辑'),
        context: () => SillyTavern.getCurrentChatId(),
      });
      全景.读取(状态, 楼层);
      全景.打开(event);
    } catch (error) {
      console.error('[星陨之后·基地全景] 打开失败', error);
      视图 = { ...视图, 只读原因: '全景未能启动，请重试。' };
      全景 = undefined;
      刷新();
    }
  }
  容器.addEventListener('click', 打开);
  等待('星陨之后_建筑')
    .then(() => {
      if (!已销毁) {
        已连接 = true;
        读取(状态, 楼层);
        刷新();
      }
    })
    .catch(error => {
      console.warn('[星陨之后·基地摘要] 连接失败', error);
    });
  return {
    活动: () => 全景?.活动(),
    读取,
    渲染,
    销毁: () => {
      已销毁 = true;
      容器.removeEventListener('click', 打开);
      全景?.销毁();
    },
  };
}
