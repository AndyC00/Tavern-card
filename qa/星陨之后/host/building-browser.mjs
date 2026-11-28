// Real Chromium DOM with the shared UI and pure game calculators.
// The host bridge is a fixture: this is NOT TauriTavern or PNG import acceptance.
import assert from 'node:assert/strict';
import { mkdtempDisposable, readFile, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import ts from 'typescript';
import { launch } from './opening-browser.mjs';

const names = ['库存', '建筑目录', '建筑引擎', '建筑界面'];
const sources = await Promise.all(names.map(name => readFile(new URL(`../../../src/星陨之后/共用/${name}.ts`, import.meta.url), 'utf8')));
const bundle = ts.transpileModule(sources.join('\n').replace(/^import .*$/gm, '').replace(/^export /gm, ''), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;
const bridge = `
let state = 初始化建筑系统({全局:{当前路线:'季伯常'},世界:{天数:0},聚落:{名称:'测试据点',控制者:'浦江议事会',总人口:20,民心:60},物资:{库存:{材料:{名称:'建材',数量:120,单位:'份',归属:'聚落',位置:'仓库'}}}});
let version=0, readonly=false, commits=0;
const service={
查看:()=>({系统:读取建筑系统(state),票据:readonly?undefined:{版本:version},
  工期:预测建筑工期(state),
  只读原因:readonly?'历史楼层只读':'',迁移:{需要迁移:false},收支:预览建筑收支(state,20),
  蓝图状态:Object.fromEntries(建筑蓝图表.map(x=>[x.ID,预览建筑操作(state,{类型:'建造',蓝图ID:x.ID})]))}),
预览:(ticket,action)=>{if(ticket.版本!==version)throw Error('状态已变化');return 预览建筑决策(state,action,20)},
提交:async(ticket,action)=>{if(ticket.版本!==version)throw Error('状态已变化');const r=提交建筑操作(state,action);if(!r.成功)throw Error(r.原因);state=r.新状态;version++;commits++;return r}
};
globalThis.星陨之后_建筑=service;
globalThis.waitGlobalInitialized=async()=>{};
const container=document.getElementById('app');
const ui=创建建筑界面(container,()=>{ui.读取(state,4);container.innerHTML=ui.渲染()});
globalThis.qa={read:()=>({commits,state}),readonly:()=>{readonly=true;version++;ui.读取(state,4);container.innerHTML=ui.渲染()}};
ui.读取(state,4);container.innerHTML=ui.渲染();
`;

await using profile = await mkdtempDisposable(join(tmpdir(), 'starfall-buildings-'));
const browser = launch(process.env.CHROME_BIN ?? 'google-chrome', profile.path);
const evidence = resolve('qa-local', 'building-dom');
await mkdir(evidence, { recursive: true });
const result = { kind: 'Shared building UI Chromium DOM, simulated host, NOT TauriTavern', checks: [] };
try {
  const version = await browser.send('Browser.getVersion'); result.browser = version.product;
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params = {}) => browser.send(method, params, sessionId);
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 900, deviceScaleFactor: 1, mobile: false });
  const evaluate = async expression => {
    const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (response.exceptionDetails) throw Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text);
    return response.result.value;
  };
  await evaluate(`document.body.innerHTML='<main id="app"></main>';true`);
  await evaluate(bundle + '\n' + bridge);
  const position = async selector => evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e||e.disabled)throw Error('Missing/disabled control');e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  const tap = async selector => {
    const pos = await position(selector);
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, ...pos, button: 'left', clickCount: 1 });
  };
  const input = async (selector, value) => {
    await tap(selector);
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, modifiers: 2 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, modifiers: 2 });
    await send('Input.insertText', { text: String(value) });
  };
  assert.match(await evaluate('document.body.textContent'), /当前对象：浦江议事会/);
  assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
  result.checks.push('375px: actual owner and no horizontal overflow');
  const field = key => `[data-building-key="rain"][data-building-field="${key}"]`;
  await input(field('数量'), 2); await input(field('人数'), 6);
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(field('人数'))}).max`), '6');
  await tap('[data-building-action="建造"][data-building-id="rain"]');
  assert.equal(await evaluate('qa.read().state.物资.库存.材料.数量'), 120);
  assert.match(await evaluate('document.querySelector(".bui-quote").textContent'), /120 → 96/);
  result.checks.push('native keyboard input: two units, six pooled workers, quote leaves stock unchanged');
  await tap('[data-building-action="确认"]');
  const saved = await evaluate('qa.read()');
  assert.equal(saved.commits, 1); assert.equal(saved.state.物资.库存.材料.数量, 96);
  assert.equal(Object.keys(saved.state.聚落.建筑系统.工程).length, 2);
  result.checks.push('pointer confirmation: one deduction, two independent work orders');
  await tap('[data-building-pool="特殊"]');
  assert.match(await evaluate('document.querySelector("[data-building-blueprint=teleport]").textContent'), /建筑效果留空/);
  assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
  await evaluate('qa.readonly();true');
  assert.equal(await evaluate('[...document.querySelectorAll("[data-building-action]")].every(e=>e.disabled)'), true);
  result.checks.push('special pool placeholders, narrow layout and historical-floor read-only');
  assert.deepEqual(browser.errors, []);
  const screenshot = await send('Page.captureScreenshot', { format: 'png' });
  await writeFile(join(evidence, 'screenshot.png'), Buffer.from(screenshot.data, 'base64'));
  result.status = 'PASS';
} catch (error) { result.status = 'FAIL'; result.error = error.message; process.exitCode = 1; }
finally { await browser.close(); await writeFile(join(evidence, 'result.json'), JSON.stringify(result, null, 2)); }
console.log(JSON.stringify(result, null, 2));
