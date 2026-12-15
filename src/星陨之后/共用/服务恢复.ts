// @inline-module

/** 每个挂载点只保留一份初始化等待。重试只读取接口，不接收任何写入回调。 */
export function 创建服务恢复(区域: HTMLElement) {
  const 等待中 = new Map<string, Promise<unknown>>();
  const 提示 = new Map<string, HTMLElement>();
  const 定时 = new Map<string, ReturnType<typeof setTimeout>>();
  let 已销毁 = false;
  function 等待<T>(名称: string): Promise<T> {
    if (等待中.has(名称)) return 等待中.get(名称) as Promise<T>;
    const 请求 = new Promise<T>(完成 => {
      let 进行中 = false, 已结束 = false;
      const 行 = 区域.ownerDocument.createElement('div');
      const 文 = 区域.ownerDocument.createElement('span');
      const 重试 = 区域.ownerDocument.createElement('button');
      重试.type = 'button';
      重试.textContent = '重新连接';
      行.append(文, 重试);
      function 结束(服务: T) {
        if (已销毁 || 已结束) return;
        clearTimeout(定时.get(名称));
        已结束 = true;
        定时.delete(名称);
        等待中.delete(名称);
        提示.delete(名称);
        行.remove();
        区域.hidden = !提示.size;
        完成(服务);
      }
      function 显示(原因: string) {
        文.textContent = 名称.replace(/^星陨(之后_)?/, '') + '服务' + 原因;
        提示.set(名称, 行);
        区域.append(行);
        区域.hidden = false;
        重试.disabled = false;
      }
      function 连接() {
        重试.disabled = true;
        文.textContent = '正在检查连接…';
        定时.set(名称, setTimeout(() => 显示('响应较慢'), 5000));
        // 宿主等待无法取消。超时后重新检查已注册接口，避免叠加永久监听。
        if (进行中) {
          const 服务 = (globalThis as any)[名称];
          if (服务) 结束(服务);
          return;
        }
        进行中 = true;
        Promise.resolve().then(() => waitGlobalInitialized<T>(名称)).then(结束, error => {
          if (已销毁 || 已结束) return;
          进行中 = false;
          clearTimeout(定时.get(名称));
          显示('连接失败');
          console.warn('[星陨之后] 服务连接失败', 名称, error);
        });
      }
      重试.onclick = 连接;
      连接();
    });
    等待中.set(名称, 请求);
    return 请求;
  }
  return { 等待, 销毁() {
    已销毁 = true;
    定时.forEach(timer => clearTimeout(timer));
    定时.clear();
    等待中.clear();
    提示.clear();
    区域.replaceChildren();
    区域.hidden = true;
  } };
}
