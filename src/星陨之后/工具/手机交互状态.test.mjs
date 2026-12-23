/* eslint-disable import-x/no-nodejs-modules -- Node.js 回归测试，不打包为浏览器脚本。 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { runInNewContext } from 'node:vm';
import { NPC身份版本, NPC图片存储键 } from '../共用/NPC清理.ts';

const 图片身份依赖 = { NPC身份版本, NPC图片存储键, 读: () => ({}), SillyTavern: { getCurrentChatId: () => 'fixture' } };

const 目录 = new URL('../脚本/状态栏/', import.meta.url);
const 源码 = 名 => readFileSync(new URL(名, 目录), 'utf8');
const 本地图资源 = { 获取人物图片: () => [], 读取图片目录: () => Promise.resolve() };
const ctx = { AbortController, queueMicrotask };
runInNewContext(stripTypeScriptTypes(源码('手机交互状态.ts')).replace(/^export /gm, '') + '\nglobalThis.创建 = 创建手机交互状态;', ctx);

// 小型 DOM 合约夹具：模拟替换节点导致焦点丢失、滚动被内容高度截断。
// 不冒充浏览器验收；原生 dialog/file picker 与 Tauri 的实际表现仍需玩家验收。
function 界面() {
  const 文档 = { body: {}, activeElement: null, focused: true, externalDialog: false,
    hasFocus() { return this.focused; }, querySelector() { return this.externalDialog ? {} : null; } };
  const 宿主 = { ownerDocument: 文档, isConnected: true };
  class 元素 {
    constructor(tag = 'div', attrs = {}) {
      this.tagName = tag.toUpperCase(); this.id = attrs.id || ''; this.dataset = attrs.data || {};
      this.classes = new Set(attrs.classes || []); this.classList = { contains: c => this.classes.has(c) };
      this.children = []; this.parentElement = null; this.listeners = new Map();
      this.disabled = false; this.hidden = false; this.open = false; this.tabindex = attrs.tabindex;
      this._top = 0; this.scrollLeft = 0; this.maxScroll = Infinity; this.focusCalls = [];
    }
    get isConnected() { return this === 根 ? 宿主.isConnected : Boolean(this.parentElement?.isConnected); }
    get scrollTop() { return this._top; }
    set scrollTop(v) { this._top = Math.max(0, Math.min(v, this.maxScroll)); }
    matches(selector) {
      return selector.split(', ').some(s => {
        if (s === ':disabled') return this.disabled;
        if (s === '[aria-disabled="true"]') return this.ariaDisabled === 'true';
        if (s === '[hidden]') return this.hidden;
        if (s === 'dialog:not([open])') return this.tagName === 'DIALOG' && !this.open;
        if (s === 'dialog[open]') return this.tagName === 'DIALOG' && this.open;
        if (s === 'details:not([open]) > :not(summary)') return this.tagName !== 'SUMMARY' && this.parentElement?.tagName === 'DETAILS' && !this.parentElement.open;
        if (s.startsWith('#')) return this.id === s.slice(1);
        if (s.startsWith('.')) return this.classes.has(s.slice(1));
        if (s === '[tabindex]') return this.tabindex !== undefined;
        if (s.startsWith('[data-')) {
          const key = s.slice(6, -1).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
          return this.dataset[key] !== undefined;
        }
        return this.tagName === s.toUpperCase();
      });
    }
    closest(s) { return this.matches(s) ? this : this.parentElement?.closest(s) || null; }
    querySelectorAll(s) { return this.children.flatMap(child => [child, ...child.querySelectorAll('*')]).filter(child => s === '*' || child.matches(s)); }
    querySelector(s) { return this.querySelectorAll(s)[0] || null; }
    contains(el) { return el === this || this.children.some(child => child.contains(el)); }
    replace(...children) {
      if (this.contains(根.activeElement) && 根.activeElement !== this) { 根.activeElement = null; 文档.activeElement = 文档.body; }
      this.children.forEach(el => { el.parentElement = null; });
      this.children = children;
      children.forEach(el => { el.parentElement = this; });
      this.scrollTop = 0;
    }
    focus(options) { this.focusCalls.push(options); 根.activeElement = this; 文档.activeElement = 宿主; 根.emit('focusin', this); }
    addEventListener(type, fn, options = {}) {
      const list = this.listeners.get(type) || []; list.push({ fn, options }); this.listeners.set(type, list);
    }
    removeEventListener(type, fn) { this.listeners.set(type, (this.listeners.get(type) || []).filter(x => x.fn !== fn)); }
    emit(type, target = this) {
      for (const item of [...this.listeners.get(type) || []]) {
        if (item.options.signal?.aborted) continue;
        if (item.options.once) this.removeEventListener(type, item.fn);
        item.fn({ target, type });
      }
    }
    click() { this.emit('click'); }
  }
  const el = (tag, attrs) => new 元素(tag, attrs);
  const 根 = el('shadow'); 根.activeElement = null;
  const body = el('div', { id: 'body' }), strip = el('div', { id: 'contact-strip' });
  const title = el('h2', { id: 'apptitle', tabindex: -1 });
  根.replace(title, strip, body);
  文档.activeElement = 文档.body;
  const 状态 = ctx.创建(根, 宿主);
  return { 根, 宿主, 文档, body, strip, title, 状态, el,
    paint(page, nodes = [], chips = []) { 状态.重绘(page, () => { body.replace(...nodes); strip.replace(...chips); }); },
    dialog(trigger) {
      根.emit('click', trigger);
      const dialog = el('dialog'), input = el('input'); dialog.replace(input);
      dialog.parentElement = 根; 根.children.push(dialog); dialog.open = true; input.focus();
      return { dialog, input, close() { dialog.open = false; 根.activeElement = null; 文档.activeElement = 文档.body; 根.emit('close', dialog); } };
    },
  };
}

const 按钮 = (ui, key, extra = {}) => ui.el('button', { data: { phoneKey: key, ...extra } });
const 仓库 = ui => { const d = ui.el('details', { data: { phoneKey: 'warehouse-details' } }); d.replace(ui.el('summary')); return d; };
const 微任务 = () => new Promise(resolve => queueMicrotask(resolve));

test('MVU/强制同页重绘保留正文、展开项、头像条滚动和实体控件焦点', () => {
  const ui = 界面(), d = 仓库(ui), b = 按钮(ui, 'entity:"甲"/action:add');
  ui.paint('基地', [d, b], [按钮(ui, 'contact:甲')]);
  d.open = true; ui.body.scrollTop = 670; ui.strip.scrollLeft = 115; b.focus();
  const next = 按钮(ui, 'entity:"甲"/action:add'), nextDetails = 仓库(ui);
  ui.paint('基地', [按钮(ui, 'new-before'), nextDetails, next], [按钮(ui, 'contact:甲')]);
  assert.equal(ui.body.scrollTop, 670); assert.equal(ui.strip.scrollLeft, 115);
  assert.equal(nextDetails.open, true); assert.equal(ui.根.activeElement, next);
  assert.equal(next.focusCalls[0].preventScroll, true);
});

test('切页按已渲染页面记忆位置：新页顶端、返回目的页位置，人物各自独立', () => {
  const ui = 界面(); ui.paint('家人:甲'); ui.body.scrollTop = 500; ui.strip.scrollLeft = 91;
  ui.状态.导航(false); ui.paint('NPC'); assert.equal(ui.body.scrollTop, 0);
  ui.body.scrollTop = 240; ui.状态.导航(false); ui.paint('NPC:乙'); assert.equal(ui.body.scrollTop, 0);
  ui.body.scrollTop = 730; ui.状态.导航(false); ui.paint('NPC'); assert.equal(ui.body.scrollTop, 240);
  ui.状态.导航(false); ui.paint('家人:甲'); assert.equal(ui.body.scrollTop, 500); assert.equal(ui.strip.scrollLeft, 91);
  ui.状态.导航(false); ui.paint('NPC:乙'); assert.equal(ui.body.scrollTop, 730);
});

test('键盘主动导航聚焦返回/标题；指针主动导航不强制跳焦点', () => {
  const ui = 界面(); ui.paint('NPC');
  ui.状态.导航(false); ui.paint('基地'); assert.equal(ui.根.activeElement, null);
  ui.状态.导航(true); ui.paint('NPC:甲', [ui.el('button', { data: { back: '1' } })]);
  assert.equal(ui.根.activeElement, ui.body.children[0]);
  ui.状态.导航(true); ui.paint('NPC'); assert.equal(ui.根.activeElement, ui.title);
});

test('消失/禁用控件按相邻可用实体回退，全部不可用则标题', () => {
  const ui = 界面(), minus = 按钮(ui, 'staff:甲:-1'), plus = 按钮(ui, 'staff:甲:1');
  ui.paint('基地', [minus, plus]); plus.focus();
  const disabled = 按钮(ui, 'staff:甲:1'); disabled.disabled = true;
  const nextMinus = 按钮(ui, 'staff:甲:-1'); ui.paint('基地', [nextMinus, disabled]);
  assert.equal(ui.根.activeElement, nextMinus);
  ui.paint('基地'); assert.equal(ui.根.activeElement, ui.title);
});

test('人物消失导致自动页面回退时提供安全焦点，不把旧页面位置归给新页面', () => {
  const ui = 界面(), b = 按钮(ui, 'person-delete'); ui.paint('NPC:甲', [b]); ui.body.scrollTop = 460; b.focus();
  ui.paint('NPC'); assert.equal(ui.body.scrollTop, 0); assert.equal(ui.根.activeElement, ui.title);
});

test('相册局部重绘保留正文位置/展开项/同一操作焦点，删除文案变化不改键', () => {
  const ui = 界面(), b = ui.el('button', { classes: ['g-del'], data: { g: '甲' } }), d = 仓库(ui);
  ui.paint('甲', [d, b]); d.open = true; ui.body.scrollTop = 820; b.focus();
  const next = ui.el('button', { classes: ['g-del', 'warn'], data: { g: '甲' } });
  ui.状态.局部重绘(() => ui.body.replace(d, next));
  assert.equal(ui.body.scrollTop, 820); assert.equal(d.open, true); assert.equal(ui.根.activeElement, next);
});

test('重建底层界面时不抢对话框焦点；关闭后按原实体键恢复返回目标', async () => {
  const ui = 界面(), b = 按钮(ui, 'outfit:甲:上衣'); ui.paint('甲', [b]); b.focus();
  const dialog = ui.dialog(b), next = 按钮(ui, 'outfit:甲:上衣'); ui.paint('甲', [next]);
  assert.equal(ui.根.activeElement, dialog.input);
  dialog.close(); await 微任务(); assert.equal(ui.根.activeElement, next);
});

test('对话框返回目标失效时安全回退，但不覆盖新的对话框/宿主输入/手机内主动焦点', async () => {
  for (const 阻止 of ['host-input', 'host-dialog', 'phone-dialog', 'phone-input', 'background-window', 'none']) {
    const ui = 界面(), b = 按钮(ui, 'old'), near = 按钮(ui, 'near'); ui.paint('甲', [b, near]); b.focus();
    const dialog = ui.dialog(b), next = 按钮(ui, 'near'); ui.paint('甲', [next]); dialog.close();
    if (阻止 === 'host-input') ui.文档.activeElement = {};
    if (阻止 === 'host-dialog') ui.文档.externalDialog = true;
    if (阻止 === 'phone-dialog') ui.dialog(next);
    if (阻止 === 'phone-input') ui.title.focus();
    if (阻止 === 'background-window') ui.文档.focused = false;
    await 微任务();
    assert.equal(next.focusCalls.length, 阻止 === 'none' ? 1 : 0, 阻止);
  }
});

test('原生文件选择期间不抢焦点；取消后仅恢复被重建的原操作', async () => {
  const ui = 界面(), b = 按钮(ui, 'avatar:甲'); ui.paint('甲', [b]); b.focus();
  const file = ui.el('input'); ui.状态.选文件(file, b);
  const next = 按钮(ui, 'avatar:甲'); ui.paint('甲', [next]); assert.equal(ui.根.activeElement, null);
  file.emit('cancel'); await 微任务(); assert.equal(ui.根.activeElement, next);
});

test('收起/重开保存同聊天位置；聊天切换/销毁清空缓存并废弃旧异步票据', async () => {
  const ui = 界面(), b = 按钮(ui, 'avatar:甲'); ui.paint('甲', [b]); ui.body.scrollTop = 640; ui.strip.scrollLeft = 76;
  const old = ui.状态.票(); ui.状态.收起(); assert.equal(ui.状态.有效(old), false);
  ui.body.scrollTop = 0; ui.strip.scrollLeft = 0; ui.paint('甲', [按钮(ui, 'avatar:甲')]);
  assert.equal(ui.body.scrollTop, 640); assert.equal(ui.strip.scrollLeft, 76);
  const chat = ui.状态.票(); ui.状态.清空(); ui.paint('甲');
  assert.equal(ui.body.scrollTop, 0); assert.equal(ui.strip.scrollLeft, 0); assert.equal(ui.状态.有效(chat), false);
  const live = ui.状态.票(); ui.状态.销毁(); assert.equal(ui.状态.有效(live), false);
});

test('旧导航/聊天的 dialog 和文件返回回调不影响新页面，包括切走再返回同名页面', async () => {
  const ui = 界面(), b = 按钮(ui, 'avatar:甲'); ui.paint('甲', [b]); b.focus();
  const dialog = ui.dialog(b), old = ui.状态.票(); ui.状态.导航(false); ui.paint('乙');
  ui.状态.导航(false); const next = 按钮(ui, 'avatar:甲'); ui.paint('甲', [next]); dialog.close();
  await 微任务(); assert.equal(next.focusCalls.length, 0); assert.equal(ui.状态.有效(old), false);
  next.focus(); const file = ui.el('input'); ui.状态.选文件(file, next); ui.状态.清空(); ui.paint('甲', [按钮(ui, 'avatar:甲')]);
  file.emit('change'); await 微任务(); assert.equal(ui.根.activeElement, null);
});

test('图片尚未解码时保留待恢复位置，载入后补齐；用户操作和旧节点载入不追赶旧位置', () => {
  const ui = 界面(); ui.paint('甲'); ui.body.scrollTop = 900;
  const gal = ui.el('div', { classes: ['gal'] }), img = ui.el('img'); gal.replace(img);
  ui.body.maxScroll = 300; ui.paint('甲', [gal]); assert.equal(ui.body.scrollTop, 300);
  ui.body.maxScroll = 1200; ui.根.emit('load', img); assert.equal(ui.body.scrollTop, 900);
  ui.body.maxScroll = 200; ui.paint('甲', [gal]); ui.根.emit('wheel', ui.body);
  ui.body.maxScroll = 1200; ui.根.emit('load', img); assert.equal(ui.body.scrollTop, 200);
  ui.状态.导航(false); ui.paint('乙'); ui.根.emit('load', img); assert.equal(ui.body.scrollTop, 0);
});

test('头像条、设施、外貌/数值编辑目标使用实体/操作键而非展示文案或索引', () => {
  const 数据 = [{ n: '甲' }, { facilityStaff: '水井', staffDelta: '1' }, { av: '["头像","甲"]' },
    { avview: '["头像","甲"]' }, { outfitPerson: '甲', outfitPart: '上衣' }, { xyStat: '%E4%BA%BA%E7%89%A9' }];
  for (const data of 数据) {
    const ui = 界面(), b = ui.el('button', { data }); ui.paint('甲', [b]); b.focus();
    const next = ui.el('button', { data }); ui.paint('甲', [按钮(ui, 'inserted'), next]);
    assert.equal(ui.根.activeElement, next, JSON.stringify(data));
  }
});

test('同一数值编辑目标的不同入口按静态操作标记精确恢复，重排后不跳到另一个入口', () => {
  const ui = 界面(), a = ui.el('button', { data: { xyStat: 'same-entity/group', phoneAction: 'status' } });
  const parent = ui.el('p', { data: { phoneAction: 'identity' } }), b = ui.el('button', { data: { xyStat: 'same-entity/group' } });
  parent.replace(b); ui.paint('甲', [a, parent]); b.focus();
  const nextB = ui.el('button', { data: { xyStat: 'same-entity/group' } }), nextParent = ui.el('p', { data: { phoneAction: 'identity' } });
  nextParent.replace(nextB);
  ui.paint('甲', [ui.el('button', { data: { xyStat: 'same-entity/group', phoneAction: 'status' } }), nextParent]);
  assert.equal(ui.根.activeElement, nextB);
});

test('真实相册/头像回调接线：迟到读写不重绘旧导航，当前操作仍能正常刷新', async () => {
  const ui = 界面(), pending = []; let draws = 0, avatarDraws = 0;
  const makeGallery = () => {
    const gal = ui.el('div', { classes: ['gal'], data: { gal: '甲' } }), content = ui.el('div', { classes: ['g-body'] });
    Object.defineProperty(content, 'innerHTML', { set() { draws++; } }); gal.replace(content); return gal;
  };
  const query = ui.根.querySelector.bind(ui.根);
  ui.根.querySelector = selector => selector === '.gal[data-gal]' ? query('.gal')
    : selector.startsWith('.gal[data-gal=') ? query('.gal')?.querySelector('.g-body') : query(selector);
  // 只替换 IndexedDB 传输层；执行原始相册/头像加载、编辑、渲染代码。
  const source = 源码('相册与存储.js').replace(/ {2}const 图库操作 = async [\s\S]*?(?= {2}const 图片链接)/, '  const 图库操作 = __io;\n');
  const sandbox = { ...图片身份依赖, 根: ui.根, 宿主: ui.宿主, 手机交互状态: ui.状态, console, CSS: { escape: s => s },
    存: { 取: () => '' }, 宿窗: { toastr: {}, URL: {} }, esc: s => s, 人物图片: 本地图资源,
    渲染: () => { avatarDraws++; }, __io: () => new Promise(resolve => pending.push(resolve)) };
  runInNewContext(source + '\nglobalThis.api = { 挂相册, 挂头像, 编辑相册, 相册 };', sandbox);
  ui.paint('甲', [makeGallery()]); sandbox.api.挂相册(); assert.equal(pending.length, 1);
  ui.状态.导航(false); ui.paint('乙'); ui.状态.导航(false); ui.paint('甲', [makeGallery()]);
  pending.shift()(['data:image/png;base64,test']); await new Promise(resolve => setImmediate(resolve));
  assert.equal(draws, 0, '旧导航的相册读取回调不得重绘同名新页面');
  sandbox.api.挂相册(); assert.equal(draws, 1, '当前页可从已经读取的缓存正常绘制');
  const edit = sandbox.api.编辑相册('甲', list => { list.push('second'); return 1; });
  await 微任务(); assert.equal(pending.length, 1);
  ui.状态.导航(false); ui.paint('乙'); pending.shift()(); await edit;
  assert.equal(draws, 1, '旧导航写入可以完成，但不绘制新页面');
  ui.paint('甲', [ui.el('span', { data: { avatar: '["头像","甲"]' } })]);
  const avatar = sandbox.api.挂头像(); assert.equal(pending.length, 1);
  ui.状态.清空(); ui.paint('甲'); pending.shift()('data:image/png;base64,test'); await avatar;
  assert.equal(avatarDraws, 0, '旧聊天头像完成回调不得强制重绘');
  ui.paint('甲', [ui.el('span', { data: { avatar: '["头像","乙"]' } })]);
  const currentAvatar = sandbox.api.挂头像(); pending.shift()('data:image/png;base64,test'); await currentAvatar;
  assert.equal(avatarDraws, 1, '当前聊天头像完成仍触发保留状态的重绘');
});

test('跨页共享未完成头像读取：只让最新当前页订阅更新可见键，保持新页焦点和位置', async () => {
  for (const 仍可见 of [false, true]) {
    const ui = 界面(), pending = [], key = '["头像","共享家人"]'; let draws = 0, next;
    const avatar = () => ui.el('span', { data: { avatar: key } });
    const source = 源码('相册与存储.js').replace(/ {2}const 图库操作 = async [\s\S]*?(?= {2}const 图片链接)/, '  const 图库操作 = __io;\n');
    const sandbox = { ...图片身份依赖, 根: ui.根, 宿主: ui.宿主, 手机交互状态: ui.状态, console,
      存: { 取: () => '' }, 宿窗: { URL: {} }, __io: () => new Promise(resolve => pending.push(resolve)),
      渲染: () => {
        assert.equal(ui.状态.票().页面, '乙', '不得用旧页面的导航/位置重绘');
        assert.equal(sandbox.api.自定义头像(key), 'data:image/png;base64,shared');
        draws++; next = 按钮(ui, '乙:当前操作');
        ui.paint('乙', [next], [avatar()]);
      } };
    runInNewContext(source + '\nglobalThis.api = { 挂头像, 自定义头像 };', sandbox);
    ui.paint('甲', [], [avatar()]); const old = sandbox.api.挂头像();
    const current = 按钮(ui, '乙:当前操作'); ui.状态.导航(false);
    ui.paint('乙', [current], 仍可见 ? [avatar()] : []);
    ui.body.scrollTop = 380; ui.strip.scrollLeft = 74; current.focus();
    const b1 = sandbox.api.挂头像(), b2 = sandbox.api.挂头像();
    assert.equal(pending.length, 1, '多个页面/重复刷新必须复用一次未完成的存储读取');
    pending.shift()('data:image/png;base64,shared'); await Promise.all([old, b1, b2]);
    assert.equal(draws, 仍可见 ? 1 : 0, '不可见旧头像不重绘；仍可见共享头像只由最新订阅重绘一次');
    assert.equal(ui.状态.票().页面, '乙'); assert.equal(ui.body.scrollTop, 380); assert.equal(ui.strip.scrollLeft, 74);
    assert.equal(ui.根.activeElement, 仍可见 ? next : current, '保留乙页面自己的当前操作焦点');
    await sandbox.api.挂头像(); assert.equal(draws, 仍可见 ? 1 : 0, '已缓存的键不重复刷新');
  }
});

test('目录刚返回但尚未重画时，本地编辑目标不受远程列表插入影响', async () => {
  const ui = 界面(); let html = '', 远程 = [], 保存;
  const content = { set innerHTML(value) { html = value; } };
  ui.根.querySelector = selector => selector.includes('.g-body') ? content : null;
  const source = 源码('相册与存储.js').replace(/ {2}const 图库操作 = async [\s\S]*?(?= {2}const 图片链接)/, '  const 图库操作 = __io;\n');
  const sandbox = { ...图片身份依赖, 根: ui.根, 宿主: ui.宿主, 手机交互状态: { 票: () => 1, 有效: () => true, 局部重绘: fn => fn() },
    console, CSS: { escape: s => s }, esc: s => s, 宿窗: { URL: {}, toastr: {} },
    人物图片: { 获取人物图片: () => 远程, 已加载: () => true },
    __io: async (_, fn) => fn({ get: () => ['local-a', 'local-b'], put: 列 => { 保存 = 列; } }) };
  runInNewContext(source + '\nglobalThis.api = { 读相册, 画相册, 当前相册图, 编辑相册, 相册 };', sandbox);
  await sandbox.api.读相册('甲'); sandbox.api.画相册('甲');
  assert.equal(sandbox.api.当前相册图('甲').图片, 'local-a');
  远程 = [{ 来源: 'github', 链接: 'remote', 路径: '甲/图.png' }];
  assert.equal(sandbox.api.当前相册图('甲').图片, 'local-a', '点击读取已绘制图片而非新列表里的远程首图');
  const 图 = sandbox.api.当前相册图('甲');
  await sandbox.api.编辑相册('甲', 列 => { 列.splice(图.本地序号, 1); return 0; });
  assert.deepEqual([...保存], ['local-b']);
  assert.match(html, /2 \/ 2/);
  assert.equal(sandbox.api.当前相册图('甲').图片, 'local-b');
});

test('集成接线只保留内存状态，统一导航/局部重绘/聊天与卸载清理并守卫异步图片', () => {
  const render = 源码('渲染.js'), events = 源码('手机交互.js'), gallery = 源码('相册与存储.js'), entry = 源码('index.js');
  assert.match(render, /手机交互状态\.重绘\(当前/);
  assert.doesNotMatch(render + events, /scrollTop = 0/);
  assert.match(events, /换图票 = 手机交互状态\.票\(\); 手机交互状态\.选文件\(选图, 改\)/);
  assert.match(events, /加图票 = 手机交互状态\.票\(\); 手机交互状态\.选文件\(选相册, t\)/);
  assert.match(events, /手机交互状态\.有效\(时票\)/);
  assert.match(gallery, /画相册\(名, 时票\)/); assert.match(gallery, /手机交互状态\.局部重绘/);
  assert.match(entry, /CHAT_CHANGED[\s\S]*手机交互状态\.清空/); assert.match(entry, /手机交互状态\.销毁\(\)/);
  assert.match(源码('悬浮球.js'), /if \(!开\) 手机交互状态\.收起\(\)/);
  assert.doesNotMatch(源码('手机交互状态.ts'), /localStorage|replaceVariables|sessionStorage/);
});
