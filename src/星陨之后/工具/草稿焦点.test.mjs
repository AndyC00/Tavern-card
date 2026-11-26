/* eslint-disable import-x/no-nodejs-modules -- Node-only test harness, not browser card code. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const helper = stripTypeScriptTypes(readFileSync(new URL('../共用/界面草稿.ts', import.meta.url), 'utf8')).replace(/^export /gm, '');

// Minimal DOM protocol fixture: tests node reuse, stable row addressing and focus events,
// not browser layout. Player acceptance remains a separate host-browser check.
function 焦点环境() {
  const 监听 = new Map();
  const doc = { body: { closest: () => null }, activeElement: null,
    addEventListener(名, fn) { const 回调 = 监听.get(名) ?? new Set(); 回调.add(fn); 监听.set(名, 回调); },
    removeEventListener(名, fn) { 监听.get(名)?.delete(fn); },
    emit(名, target) { [...(监听.get(名) ?? [])].forEach(fn => fn({ target })); },
    createElement() {
      const content = { 表: [...将来], querySelectorAll() { return this.表; } };
      for (const 表 of content.表) 表.replaceWith = 旧 => { content.表[content.表.indexOf(表)] = 旧; };
      return { content, set innerHTML(_) {} };
    },
  };
  let 将来 = [];
  const 容器 = { ownerDocument: doc, 表: [], contains: 表 => 容器.表.includes(表), querySelectorAll: () => 容器.表,
    replaceChildren(content) {
      const 替换焦点 = 容器.表.some(表 => 表.字段.includes(doc.activeElement));
      容器.表.forEach(表 => 表.字段.forEach(字段 => { 字段.isConnected = false; }));
      容器.表 = content.表;
      容器.表.forEach(表 => 表.字段.forEach(字段 => { 字段.isConnected = true; }));
      if (替换焦点) doc.activeElement = doc.body;
    } };
  const 新表 = (形状, 禁用 = false, 名称 = '数量') => {
    const 表 = { dataset: { uiDraft: 'draft-1', uiShape: 形状 }, 字段: [], 行: [] };
    const 行 = { dataset: { localItem: 'row-1' }, querySelectorAll: () => 表.字段 };
    const 字段 = { value: '1e', selectionStart: 2, selectionEnd: 4, selectionDirection: 'backward', isConnected: false,
      getAttribute: 名 => 名 === 'name' ? 名称 : null,
      closest: 选择 => 选择 === '[data-ui-draft]' ? 表 : 行,
      matches: () => 禁用,
      focus() { doc.activeElement = 字段; doc.emit('focusin', 字段); },
      setSelectionRange(起, 终, 方向) { this.selectionStart = 起; this.selectionEnd = 终; this.selectionDirection = 方向; },
    };
    表.字段 = [字段]; 表.行 = [行];
    表.querySelectorAll = 选择 => 选择 === '[data-local-item]' ? 表.行 : 表.字段;
    return 表;
  };
  const 初 = 新表('original'); 容器.表 = [初]; 初.字段[0].isConnected = true; doc.activeElement = 初.字段[0];
  const ctx = { window: { parent: {} }, document: doc };
  runInNewContext(`${helper}\nglobalThis.api = {记界面草稿焦点, 更新界面草稿容器};`, ctx);
  return { doc, 容器, 初, 新表, api: ctx.api, 更新(表) { 将来 = [表]; ctx.api.更新界面草稿容器(容器, 'mock markup'); } };
}

test('形状未变复用原表与输入节点，保持焦点及选区，不重建用户正在输入的行', () => {
  const 环 = 焦点环境(), 原字段 = 环.初.字段[0];
  环.更新(环.新表('original'));
  assert.equal(环.容器.表[0], 环.初); assert.equal(环.doc.activeElement, 原字段);
  assert.deepEqual([原字段.selectionStart, 原字段.selectionEnd, 原字段.selectionDirection], [2, 4, 'backward']);
});

test('同 shape 的跨 iframe/复制原值变化仍替换可见字段，实时输入已同步则复用', () => {
  const 环 = 焦点环境(), 原 = 环.初, 同步 = 环.新表('original');
  原.字段[0].value = '2e'; 同步.字段[0].value = '2e';
  环.更新(同步); assert.equal(环.容器.表[0], 原); assert.equal(环.doc.activeElement, 原.字段[0]);
  const 复制后 = 环.新表('original'); 复制后.字段[0].value = '-';
  环.更新(复制后);
  assert.equal(环.容器.表[0], 复制后); assert.equal(环.doc.activeElement.value, '-');
  assert.deepEqual([复制后.字段[0].selectionStart, 复制后.字段[0].selectionEnd], [2, 4]);
});

test('同 shape 的展开状态由其他 iframe 改变时不复用陈旧 details', () => {
  const 环 = 焦点环境(), 新 = 环.新表('original');
  环.初.tagName = 新.tagName = 'DETAILS'; 环.初.open = false; 新.open = true;
  环.更新(新); assert.equal(环.容器.表[0], 新); assert.equal(环.容器.表[0].open, true);
});

test('必须替换时按草稿/稳定行号/字段恢复焦点和选区', () => {
  const 环 = 焦点环境(), 新 = 环.新表('inventory changed');
  新.字段[0].selectionStart = 0; 新.字段[0].selectionEnd = 0;
  环.更新(新);
  assert.equal(环.doc.activeElement, 新.字段[0]);
  assert.deepEqual([新.字段[0].selectionStart, 新.字段[0].selectionEnd, 新.字段[0].selectionDirection], [2, 4, 'backward']);
});

test('请求禁用后保留焦点地址，完成恢复；期间玩家点击别处则不抢焦点', () => {
  for (const 移动 of [false, true]) {
    const 环 = 焦点环境(), 恢复 = 环.api.记界面草稿焦点(环.容器);
    环.更新(环.新表('busy', true)); assert.equal(环.doc.activeElement, 环.doc.body);
    const 外部 = { closest: () => null };
    if (移动) { 环.doc.emit('pointerdown', 外部); 环.doc.activeElement = 外部; 环.doc.emit('focusin', 外部); }
    const 新 = 环.新表('ready');
    // Final render has no focused form to capture; late request owns the old bookmark.
    环.更新(新);
    恢复();
    assert.equal(环.doc.activeElement, 移动 ? 外部 : 新.字段[0]);
  }
});

test('无 name 的提交按钮也有稳定位置地址；上下文变了不恢复到其他草稿', () => {
  const 环 = 焦点环境(), 原 = 环.新表('button', false, null);
  环.容器.表 = [原]; 原.字段[0].isConnected = true; 环.doc.activeElement = 原.字段[0];
  const 新 = 环.新表('button changed', false, null); 环.更新(新);
  assert.equal(环.doc.activeElement, 新.字段[0]);
  const 恢复 = 环.api.记界面草稿焦点(环.容器), 别 = 环.新表('other'); 别.dataset.uiDraft = 'draft-2';
  环.更新(别); 恢复(); assert.equal(环.doc.activeElement, 环.doc.body);
});
