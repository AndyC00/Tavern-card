// 独立于主脚本安装，主脚本解析失败时也能报告具体位置。
(() => {
  const 报错 = event => {
    const 标题 = document.getElementById('head');
    if (!标题 || !标题.textContent.includes('读取中')) return;
    const 行号 = event.lineno || 0, 列号 = event.colno || 0;
    const 内容 = window.frameElement?.srcdoc || document.documentElement.outerHTML;
    const 行 = 内容.split('\n')[Math.max(0, 行号 - 1)] || '';
    const 片段 = 行.slice(Math.max(0, 列号 - 100), 列号 + 100);
    const 信息 = `状态栏启动失败：${event.message || '未知脚本错误'}（行 ${行号}，列 ${列号}）`;
    标题.textContent = 信息;
    const 说明 = document.createElement('pre');
    说明.style.whiteSpace = 'pre-wrap';
    说明.textContent = 片段;
    document.getElementById('panes')?.append(说明);
    console.error('[星陨之后·底栏启动]', 信息, JSON.stringify(片段));
  };
  window.addEventListener('error', 报错);
  window.addEventListener('pagehide', () => window.removeEventListener('error', 报错), { once: true });
})();
