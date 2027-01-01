import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { App, type Bridge } from './App';
import { publicContext, type BaseService, type RecordData, type Snapshot } from './model';
import { 基地列表摘要, 档案主题 } from '../../共用/基地列表';
import type { 数值编辑服务 } from '../../共用/数值编辑字段';
import type { OccupationSession } from './Occupation';
import styles from './style.css';
import homeStyles from './home.css';
import listStyles from './lists.css';
import mobileStyles from './mobile.css';
type Options = {
  getService(): BaseService | undefined;
  ready(): Promise<unknown>;
  context?(): string;
  connected?: boolean;
  getOccupationService?(): 数值编辑服务;
  occupationReady?(): Promise<unknown>;
};
function createBridge(container: HTMLElement, refresh: () => void, options: Options) {
  let snapshot: Snapshot = { state: {}, view: {}, identity: '', revision: '' };
  let ready = Boolean(options.connected),
    disposed = false,
    root: Root | undefined,
    panel: HTMLElement | undefined;
  let lastState: RecordData = {},
    lastFloor = -1,
    lastSignature = '',
    commitLock = false;
  let opener: HTMLElement | null = null;
  let observer: MutationObserver,
    top = 0;
  function attach() {
    if (!panel || panel.isConnected) return;
    const summary = container.querySelector<HTMLElement>('.base-summary');
    if (!summary) {
      close(false);
      return;
    }
    const slot = summary.closest<HTMLElement>('[data-base-phone]') ?? summary;
    const resume = container.querySelector<HTMLElement>('[data-continue-draft]');
    if (resume) resume.hidden = true;
    slot.hidden = true;
    slot.after(panel);
  }
  let remembered: ReturnType<Bridge['restore']>;
  let occupationReady = false;
  let occupation:
    | { session: OccupationSession; service: 数值编辑服务; baseService: BaseService | undefined; floor: number }
    | undefined;
  options
    .occupationReady?.()
    .then(() => {
      if (!disposed) occupationReady = true;
    })
    .catch(error => console.warn('[星陨之后·职业配置]', error));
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
        close(false);
        remembered = undefined;
        occupation = undefined;
      }
      snapshot = { state, view, identity, revision, service };
      publish();
    }
    return [view, identity, revision];
  }
  function close(redraw = true) {
    if (!panel) return;
    const oldRoot = root,
      oldPanel = panel;
    root = undefined;
    panel = undefined;
    observer.disconnect();
    const slot = oldPanel.previousElementSibling as HTMLElement;
    if (slot) slot.hidden = false;
    oldRoot?.unmount();
    oldPanel.remove();
    if (slot && !disposed && redraw) refresh();
    container.scrollTop = top;
    const buttons = Array.from(container.querySelectorAll<HTMLElement>('[data-base-open]'));
    const previous = buttons.find(
      b =>
        b.dataset.baseOpen === opener?.dataset.baseOpen &&
        b.dataset.phoneKey === opener?.dataset.phoneKey &&
        b.dataset.resource === opener?.dataset.resource,
    );
    (previous ?? container.querySelector<HTMLElement>('[data-base-resume]'))?.focus({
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
    openOccupation() {
      if (!occupationReady || !options.getOccupationService) throw Error('职业编辑服务正在连接，请稍后重试。');
      if (disposed || snapshot.view.只读原因 || !snapshot.view.票据) throw Error('当前记录不能编辑职业。');
      const service = options.getOccupationService();
      const form = service.打开({ 组: '分工', 键: [] }, lastFloor);
      const session = { form, identity: snapshot.identity, revision: snapshot.revision };
      occupation = { session, service, baseService: snapshot.service, floor: lastFloor };
      return session;
    },
    saveOccupation(session, input) {
      if (
        disposed ||
        !occupation ||
        occupation.session !== session ||
        session.identity !== snapshot.identity ||
        session.revision !== snapshot.revision ||
        occupation.floor !== lastFloor ||
        occupation.service !== options.getOccupationService?.() ||
        occupation.baseService !== options.getService() ||
        snapshot.view.只读原因 ||
        !snapshot.view.票据
      )
        throw Error('职业编辑状态已变化，请返回后重新打开。');
      occupation.service.保存(session.form.会话, input);
      occupation = undefined;
      refresh();
    },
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
    if (disposed || panel || (event && !(event.target as Element).closest('[data-base-open]'))) return;
    const document = container.ownerDocument;
    top = container.scrollTop;
    opener =
      (event?.target as Element | undefined)?.closest<HTMLElement>('[data-base-open]') ??
      container.querySelector('[data-base-resume]');
    const target = (event?.target as Element | undefined)?.closest<HTMLElement>('[data-base-open]');
    const tab = target?.dataset.baseOpen;
    const phone = Boolean(target?.closest('[data-base-phone]'));
    const shortcut = target?.dataset.baseSuggest
      ? { 类型: '派工', 实例ID: target.dataset.baseSuggest }
      : target?.dataset.baseProject
        ? { 类型: '施工派工', 工程ID: target.dataset.baseProject }
        : undefined;
    if (target?.dataset.continueDraft && remembered) remembered = { ...remembered, editing: true };
    const reason = target?.dataset.baseReason ?? (target?.dataset.baseAttention === 'true' ? '待处理' : '');
    if (tab && !(target?.dataset.continueDraft && remembered?.draft)) {
      remembered = {
        ...remembered,
        tab,
        selected: undefined,
        project: undefined,
        editing: false,
        navigation: reason
          ? {
              ...remembered?.navigation,
              [tab]: { query: '', pool: '全部', type: '全部', status: reason, page: 0, scroll: 0 },
            }
          : remembered?.navigation,
      };
    }
    panel = document.createElement('section');
    panel.dataset.starfallBase = '';
    panel.setAttribute('aria-label', '基地手册');
    panel.style.cssText = 'width:100%;height:' + (phone ? '100%' : 'clamp(500px, 85cqi, 640px)');
    observer = new MutationObserver(attach);
    observer.observe(container, { childList: true });
    attach();
    container.scrollTop = 0;
    const shell = document.createElement('div');
    shell.style.cssText = 'width:100%;height:100%;';
    panel.append(shell);
    const shadow = shell.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = styles + mobileStyles + homeStyles + listStyles + `.base-app { ${档案主题} }`;
    shadow.append(style);
    const mount = document.createElement('div');
    mount.style.cssText = 'width:100%;height:100%;';
    shadow.append(mount);
    panel.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close();
      }
    });
    panel.tabIndex = -1;
    panel.focus({ preventScroll: true });
    root = createRoot(mount);
    root.render(
      <App
        bridge={bridge}
        phone={phone}
        shortcut={shortcut}
        resource={target?.dataset.resource}
        warehouse={target?.hasAttribute('data-warehouse')}
      />,
    );
    console.info('[星陨之后·基地全景] 已打开', snapshot.state.聚落?.名称);
  }
  function render() {
    const resume =
      remembered?.draft && !panel
        ? '<button type="button" style="min-height:44px;width:100%" data-base-open="设施" data-continue-draft="true">继续未提交的工作单 ›</button>'
        : '';
    return resume + 基地列表摘要(snapshot.state, snapshot.view);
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
    活动: () => Boolean(panel),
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
