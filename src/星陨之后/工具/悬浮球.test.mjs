/* eslint-disable import-x/no-nodejs-modules -- Node.js 回归测试，不打包为浏览器脚本。 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const source = readFileSync(new URL('../脚本/状态栏/悬浮球.js', import.meta.url), 'utf8');
function harness(render = () => {}) {
  const events = {}, classes = new Set(), refresh = [];
  const ball = { style: {}, classList: { toggle() {}, remove() {} }, setPointerCapture() {}, addEventListener: (name, fn) => { events[name] = fn; } };
  const phone = { style: {}, getAnimations: () => [], classList: { contains: name => classes.has(name), toggle: (name, on) => on ? classes.add(name) : classes.delete(name) }, getBoundingClientRect: () => ({ width: 360, height: 700 }) };
  const ctx = {
    宿窗: { innerWidth: 1000, innerHeight: 900, addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout }, 球: ball, 机: phone,
    存: { 取: () => null, 放() {} }, 手机交互状态: { 收起() {} }, 装入手机装饰() {}, 渲染: render,
    设置自动刷新: open => refresh.push(open),
    选: () => ({ addEventListener() {} }),
  };
  runInNewContext(source, ctx);
  return {
    position: () => ({ ...ball.style }), open: () => classes.has('on'), refresh,
    emit: (name, extra = {}) => events[name]({ pointerId: 1, isPrimary: true, button: 0, buttons: 1, clientX: 950, clientY: 500, detail: 1, stopPropagation() {}, ...extra }),
  };
}

test('打开时渲染抛错也先结束拖动，后续指针移动不挪位', () => {
  const h = harness(() => { throw TypeError('getContext unavailable'); }), before = h.position();
  h.emit('pointerdown');
  assert.throws(() => h.emit('pointerup', { buttons: 0 }), /getContext/);
  h.emit('pointermove', { clientX: 700, clientY: 300 });
  assert.deepEqual(h.position(), before);
});

test('点击仅开关，手动拖动仍可移动且抬起不打开手机', () => {
  const h = harness(), before = h.position();
  h.emit('pointerdown'); h.emit('pointerup', { buttons: 0 });
  h.emit('click');
  assert.equal(h.open(), true); assert.deepEqual(h.position(), before);
  h.emit('pointerdown'); h.emit('pointerup', { buttons: 0 });
  h.emit('click');
  assert.equal(h.open(), false);
  assert.deepEqual(h.refresh, [true, false], '自动刷新随打开启动、关闭停止');
  h.emit('pointerdown'); h.emit('pointermove', { clientX: 850 }); h.emit('pointerup', { buttons: 0 });
  h.emit('click');
  assert.notDeepEqual(h.position(), before); assert.equal(h.open(), false);
  assert.deepEqual(h.refresh, [true, false], '拖动不启动自动刷新');
});

test('手势取消、丢失捕获或按钮已松开后不继续拖动', () => {
  for (const event of ['pointercancel', 'lostpointercapture', 'released']) {
    const h = harness(), before = h.position(); h.emit('pointerdown');
    if (event === 'released') h.emit('pointermove', { buttons: 0 }); else h.emit(event);
    h.emit('pointermove', { clientX: 700 }); h.emit('pointerup', { buttons: 0 });
    assert.deepEqual(h.position(), before, event); assert.equal(h.open(), false, event);
  }
});

test('其他手指和右键不能接管当前拖动或打开手机', () => {
  const h = harness(), before = h.position();
  h.emit('pointerdown'); h.emit('pointerdown', { pointerId: 2, isPrimary: false });
  h.emit('pointermove', { pointerId: 2, isPrimary: false, clientX: 700 });
  h.emit('pointerup', { pointerId: 2, buttons: 0 });
  assert.deepEqual(h.position(), before); assert.equal(h.open(), false);
  h.emit('pointercancel'); h.emit('pointerdown', { button: 2 }); h.emit('pointerup', { button: 2, buttons: 0 });
  assert.equal(h.open(), false);
});
