// @inline-module
import { 基地缩略图 } from './基地布局.ts'; // @inline
/** Keep the ordinary chat/phone entry light. Initialize the game renderer only after the player opens it. */
export function 创建基地摘要(容器: HTMLElement, 刷新: () => void, 加载: (目标窗?: Window) => any) {
  let 已连接 = false,
    已销毁 = false,
    全景: any,
    状态: any = {},
    楼层 = -1,
    视图: any = {};
  const esc = (value: unknown) =>
    String(value ?? '').replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
    );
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
    const 实例 = Object.values<any>(视图.系统?.实例 ?? {}),
      工程 = Object.keys(视图.系统?.工程 ?? {}).length;
    const 异常 = 实例.filter(
      x => x.状态 === '损坏' || ['缺员', '缺耗材'].includes(视图.设施运行预测?.[x.ID]?.状态),
    ).length;
    const 资源 = ['食物', '水'].map(id => 视图.收支?.资源?.find((x: any) => x.资源ID === id));
    const 人力 = 视图.劳动力 ?? {}, 民心 = 视图.收支?.民心预测;
    const 预测 = 民心 ? `<p>跨日民心预测：基础 ${esc(民心.基础变化)} · 经营奖励 +${esc(民心.经营奖励)} · 预计 ${esc(民心.预计民心)}。${esc(Array.isArray(民心.说明) ? 民心.说明.join('；') : 民心.说明)}</p>` : '';
    const 人手 = `<p>总人口 ${esc(人力.总人口 ?? '—')} · 可用 ${esc(人力.可用人数 ?? '—')} · 运营 ${esc(人力.运营已派人数 ?? '—')} · 施工 ${esc(人力.施工已派人数 ?? '—')}</p>`;
    return `<section class="base-summary"><style>.base-summary{color:#343b2d;font:14px/1.5 system-ui,sans-serif;overflow-wrap:anywhere}.base-summary .base-preview{position:relative;background:radial-gradient(ellipse at 40% 30%,#6c7458,#344a3a);border:1px solid #758164;border-radius:12px;padding:20px 18px;color:#ede4c4}.base-summary h3{font:22px SimSun,serif;margin:0 0 7px}.base-summary p{font-size:12px;margin:5px 0}.base-summary .base-stats{display:flex;flex-wrap:wrap;gap:12px;margin:16px 0}.base-summary .base-stats b{display:block;font:20px Georgia,serif}.base-summary button{min-height:44px;border:1px solid #c5b590;border-radius:6px;background:#e9d8b0;color:#354631;padding:9px 15px;font:700 14px system-ui;cursor:pointer}.base-summary button:focus-visible{outline:3px solid #6193a2}.base-summary .base-mini{display:block;width:100%;height:104px;margin:12px 0 0;padding:0;background:#1f332b55;border:1px solid #c5bc8b44;border-radius:7px}.base-mini svg{width:100%;height:100%;pointer-events:none}</style><div class="base-preview"><h3>${esc(状态.聚落?.名称 && 状态.聚落.名称 !== '无' ? 状态.聚落.名称 : '聚落建设')}</h3><p>${实例.length} 座建筑 · ${工程} 项工程 · ${异常} 处待处理</p><div class="base-stats">${资源.map((r, i) => `<span><small>${['食物', '水'][i]}</small><b>${esc(r?.库存 ?? '—')}</b><small>${r ? `${r.净额 > 0 ? '+' : ''}${esc(r.净额)} / 日 · 预测` : '等待记录'}</small></span>`).join('')}<span><small>施工可用</small><b>${esc(视图.劳动力?.施工可用人数 ?? '—')}</b><small>人</small></span></div>${人手}${预测}<button type="button" class="base-mini" data-base-open aria-label="打开基地缩略图">${基地缩略图(视图.系统, 视图.设施运行预测)}</button><button type="button" data-base-open>进入聚落全景 ↗</button><p>${esc(视图.只读原因 || '巡视建筑 · 安排人手 · 规划建设')}</p></div></section>`;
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
        ready: () => waitGlobalInitialized('星陨之后_建筑'),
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
  waitGlobalInitialized('星陨之后_建筑')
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
    读取,
    渲染,
    销毁: () => {
      已销毁 = true;
      容器.removeEventListener('click', 打开);
      全景?.销毁();
    },
  };
}
