import { 读取卡内资源 } from '../../共用/卡内资源.ts'; // @inline
import { 挂历史界面 } from '../../共用/历史界面.ts'; // @inline

$(() => {
  let 阶段 = '等待', 已离开 = false;
  const 装入 = () => {
    if (已离开 || 阶段 === '完成' || 阶段 === '装入') return;
    阶段 = '装入';
    try {
      const { bottom } = 读取卡内资源();
      const 模板 = new DOMParser().parseFromString(bottom, 'text/html');
      const 脚本 = [...模板.querySelectorAll('script')].map(项 => {
        const 节点 = document.createElement('script');
        for (const 属性 of 项.attributes) 节点.setAttribute(属性.name, 属性.value);
        节点.textContent = 项.textContent;
        项.remove();
        return 节点;
      });
      // Scripts do not execute through innerHTML. Install CSS/DOM first, then scripts in order
      // in THIS message iframe, preserving Tavern Helper's floor and event realm.
      document.head.replaceChildren(...模板.head.childNodes);
      document.body.replaceChildren(...模板.body.childNodes);
      (window as any).__StarfallStatusActive = true;
      for (const 项 of 脚本) document.body.append(项);
      阶段 = '完成';
    } catch (error) {
      阶段 = '失败';
      console.error('[星陨之后·资源入口] 加载失败', error);
      const 提示 = document.getElementById('head')!;
      提示.textContent = `状态栏加载失败：${String(error)} `;
      const 重试 = document.createElement('button');
      重试.type = 'button';
      重试.textContent = '重试';
      重试.addEventListener('click', 装入, { once: true });
      提示.append(重试);
    }
  };
  window.addEventListener('pagehide', () => { 已离开 = true; }, { once: true });
  挂历史界面(装入);
});
