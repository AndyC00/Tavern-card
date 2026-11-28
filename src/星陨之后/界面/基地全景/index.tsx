import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { App, type Bridge } from './App';
import { publicContext, sceneItems, needsAttention, type BaseService, type RecordData, type Snapshot } from './model';
import styles from './style.css';
import { 基地缩略图 } from '../../共用/基地布局';

const escape = (s: unknown) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
type Options = {
  getService(): BaseService | undefined;
  ready(): Promise<unknown>;
  context?(): string;
  connected?: boolean;
};
function createBridge(container: HTMLElement, refresh: () => void, options: Options) {
  let snapshot: Snapshot = { state: {}, view: {}, identity: '', revision: '' };
  let ready = Boolean(options.connected),
    disposed = false,
    root: Root | undefined,
    dialog: HTMLDialogElement | undefined;
  let lastState: RecordData = {},
    lastFloor = -1,
    lastSignature = '',
    commitLock = false;
  let opener: HTMLElement | null = null;
  let releaseViewport: (() => void) | undefined;
  let remembered: ReturnType<Bridge['restore']>;
  const subscribers = new Set<() => void>();
  const publish = () => subscribers.forEach(fn => fn());
  function read(state: RecordData, floor: number) {
    if (disposed) return [];
    lastState = state;
    lastFloor = floor;
    const service = ready ? options.getService() : undefined;
    let view: RecordData;
    try {
      view = service?.查看(state, floor) ?? { 只读原因: '正在连接建筑服务…' };
    } catch (error) {
      console.warn('[星陨之后·基地全景] 读取失败', error);
      view = { 只读原因: '建筑服务暂时不可用，请稍后重试。' };
    }
    state = view.状态 ?? state;
    const identity = JSON.stringify([options.context?.() ?? '', publicContext(view.上下文 ?? view.票据, state, floor)]);
    const revision = JSON.stringify(view.票据 ?? [floor, state]);
    const signature = JSON.stringify([identity, view, state]);
    if (signature !== lastSignature || service !== snapshot.service) {
      lastSignature = signature;
      if (snapshot.identity && identity !== snapshot.identity) {
        close();
        remembered = undefined;
      }
      snapshot = { state, view, identity, revision, service };
      publish();
    }
    return [view, identity, revision];
  }
  function close() {
    if (!dialog) return;
    const oldRoot = root,
      oldDialog = dialog;
    root = undefined;
    dialog = undefined;
    releaseViewport?.();
    releaseViewport = undefined;
    oldDialog.close();
    oldRoot?.unmount();
    oldDialog.remove();
    (opener?.isConnected ? opener : container.querySelector<HTMLElement>('[data-base-open]'))?.focus({
      preventScroll: true,
    });
    opener = null;
  }
  const bridge: Bridge = {
    snapshot: () => snapshot,
    subscribe: fn => {
      subscribers.add(fn);
      return () => {
        subscribers.delete(fn);
      };
    },
    close,
    remember: value => {
      remembered = value;
    },
    restore: () => remembered,
    async preview(action) {
      const service = options.getService();
      if (!ready || !service || service !== snapshot.service || !snapshot.view.票据)
        throw Error('建筑状态已变化，请等待刷新后重试。');
      return await service.预览(snapshot.view.票据, action);
    },
    async commit(ticket, action, revision) {
      const service = options.getService();
      if (commitLock || disposed || !service || service !== snapshot.service || revision !== snapshot.revision)
        throw Error('状态已变化，请重新核对报价。');
      commitLock = true;
      const originalIdentity = snapshot.identity;
      try {
        const result = await service.提交(ticket, action);
        if (typeof result !== 'string' && result.成功 === false) throw Error(result.原因 || '操作未完成。');
        if (!disposed && originalIdentity === snapshot.identity) {
          read(typeof result === 'object' && result.新状态 ? result.新状态 : lastState, lastFloor);
          refresh();
        }
        return typeof result === 'string' ? { 事实: [result] } : result;
      } finally {
        commitLock = false;
      }
    },
  };
  function open(event?: Event) {
    if (disposed || dialog || (event && !(event.target as Element).closest('[data-base-open]'))) return;
    const ownDocument = container.ownerDocument;
    let document = ownDocument;
    try {
      document = ownDocument.defaultView?.parent.document ?? ownDocument;
    } catch {
      /* iframe boundary: remain in own document */
    }
    opener =
      (event?.target as Element | undefined)?.closest<HTMLElement>('[data-base-open]') ??
      container.querySelector('[data-base-open]');
    dialog = document.createElement('dialog');
    dialog.dataset.starfallBase = '';
    dialog.setAttribute('aria-label', '聚落建设全景');
    dialog.style.cssText =
      'position:fixed;inset:0;margin:0;padding:0;width:100%;height:100%;max-width:none;max-height:none;border:0;background:#eee5d1;overflow:hidden;';
    const viewport = document.defaultView?.visualViewport;
    if (viewport) {
      const resize = () => {
        if (dialog) {
          dialog.style.height = `${viewport.height}px`;
          dialog.style.top = `${viewport.offsetTop}px`;
        }
      };
      viewport.addEventListener('resize', resize);
      viewport.addEventListener('scroll', resize);
      resize();
      releaseViewport = () => {
        viewport.removeEventListener('resize', resize);
        viewport.removeEventListener('scroll', resize);
      };
    }
    const shell = document.createElement('div');
    shell.style.cssText = 'width:100%;height:100%;';
    dialog.append(shell);
    const shadow = shell.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = styles;
    shadow.append(style);
    const mount = document.createElement('div');
    mount.style.cssText = 'width:100%;height:100%;';
    shadow.append(mount);
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      close();
    });
    document.body.append(dialog);
    dialog.showModal();
    root = createRoot(mount);
    root.render(<App bridge={bridge} />);
    console.info('[星陨之后·基地全景] 已打开', snapshot.state.聚落?.名称);
  }
  function render() {
    const { state, view } = snapshot,
      items = sceneItems(snapshot);
    const resources = ['食物', '水'].map(id => view.收支?.资源?.find((x: RecordData) => x.资源ID === id));
    return `<section class="base-summary"><style>.base-summary{color:#343b2d;font:14px/1.5 system-ui,sans-serif;overflow-wrap:anywhere}.base-summary .base-preview{position:relative;background:radial-gradient(ellipse at 40% 30%,#6c7458,#344a3a);border:1px solid #758164;border-radius:12px;padding:20px 18px;color:#ede4c4;overflow:hidden}.base-summary .base-preview:after{content:'⌂';position:absolute;right:25px;top:6px;color:#d4cf9b22;font-size:110px;pointer-events:none}.base-summary h3{font:22px SimSun,serif;margin:0 0 7px}.base-summary p{font-size:12px;margin:5px 0}.base-summary .base-stats{display:flex;flex-wrap:wrap;gap:12px;margin:16px 0}.base-summary .base-stats b{display:block;font:20px Georgia,serif}.base-summary button{min-height:44px;border:1px solid #c5b590;border-radius:6px;background:#e9d8b0;color:#354631;padding:9px 15px;font:700 14px system-ui;cursor:pointer}.base-summary button:focus-visible{outline:3px solid #6193a2}.base-summary .base-note{color:#ddd4b6;font-size:11px}.base-summary .base-mini{display:block;width:100%;height:104px;margin:12px 0 0;padding:0;background:#1f332b55;border:1px solid #c5bc8b44;border-radius:7px}.base-mini svg{width:100%;height:100%;pointer-events:none}</style><div class="base-preview"><h3>${escape(state.聚落?.名称 && state.聚落.名称 !== '无' ? state.聚落.名称 : '聚落建设')}</h3><p>${items.length} 座建筑 · ${Object.keys(view.系统?.工程 ?? {}).length} 项工程 · ${items.filter(needsAttention).length} 处待处理</p><div class="base-stats">${resources.map((row, i) => `<span><small>${['食物', '水'][i]}</small><b>${escape(row?.库存 ?? '—')}</b><small>${row ? `${row.净额 > 0 ? '+' : ''}${escape(row.净额)} / 日 · 预测` : '等待记录'}</small></span>`).join('')}<span><small>施工可用</small><b>${escape(view.劳动力?.施工可用人数 ?? '—')}</b><small>人</small></span></div><button type="button" class="base-mini" data-base-open aria-label="打开基地缩略图">${基地缩略图(view.系统, view.设施运行预测)}</button><button type="button" data-base-open>进入聚落全景 ↗</button><p class="base-note">${escape(view.只读原因 || '巡视建筑 · 安排人手 · 规划建设')}</p></div></section>`;
  }
  container.addEventListener('click', open);
  options
    .ready()
    .then(() => {
      if (!disposed) {
        ready = true;
        read(lastState, lastFloor);
        refresh();
      }
    })
    .catch(error => {
      console.warn('[星陨之后·基地全景] 连接失败', error);
    });
  return {
    读取: read,
    渲染: render,
    打开: open,
    关闭: close,
    销毁: () => {
      if (disposed) return;
      disposed = true;
      close();
      subscribers.clear();
      container.removeEventListener('click', open);
    },
  };
}
(globalThis as any).__StarfallBasePanorama = { createBridge };
