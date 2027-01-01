// Local DOM integration, NOT TauriTavern sign-off: run the emitted greeting in a real
// Chromium iframe. Only the external chat/MVU bridge is simulated. No card internals.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { mkdtempDisposable } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { defaultPngPath, readCardPng } from '../artifact.mjs';

// Use a private Chrome DevTools pipe, never a personal debugging session or TCP port.
export function launch(chrome, profile) {
  const proc = spawn(chrome, ['--headless', '--disable-dev-shm-usage', '--disable-gpu', '--disable-background-networking', '--disable-extensions', '--no-first-run', ...(process.env.STARFALL_CHROME_NO_SANDBOX === '1' ? ['--no-sandbox'] : []), '--user-data-dir=' + profile, '--remote-debugging-pipe', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'], env: { ...process.env, HOME: profile, XDG_CONFIG_HOME: profile, XDG_CACHE_HOME: profile } });
  let id = 0, buffer = '', stderr = '';
  const pending = new Map(), errors = [];
  proc.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-2000); });
  const finished = new Promise(resolve => { proc.once('close', resolve); });
  const rejectAll = error => { for (const { reject } of pending.values()) reject(error); pending.clear(); };
  proc.on('error', rejectAll);
  proc.on('close', () => rejectAll(Error('Chrome exited. Set CHROME_BIN to an installed Chromium executable. ' + stderr)));
  proc.stdio[3].on('error', rejectAll);
  proc.stdio[4].setEncoding('utf8').on('data', chunk => {
    buffer += chunk;
    for (let index; (index = buffer.indexOf('\0')) >= 0;) {
      const packet = JSON.parse(buffer.slice(0, index)); buffer = buffer.slice(index + 1);
      if (packet.method === 'Runtime.exceptionThrown') { const ex = packet.params.exceptionDetails; errors.push(ex.exception?.description ?? ex.text); }
      const result = pending.get(packet.id);
      if (result) { pending.delete(packet.id); if (packet.error) result.reject(Error(packet.error.message)); else result.resolve(packet.result); }
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const n = ++id;
    const timer = setTimeout(() => { pending.delete(n); reject(Error('Chrome timeout: ' + method)); }, 7000);
    const done = fn => value => { clearTimeout(timer); fn(value); };
    pending.set(n, { resolve: done(resolve), reject: done(reject) });
    proc.stdio[3].write(JSON.stringify({ id: n, method, params, sessionId }) + '\0');
  });
  return { send, errors, close: async () => { proc.kill(); await finished; } };
}

// The boundary plays back one deterministic reply; the form, styles, event listeners,
// browser input validity, and generated opening user message all come from the PNG.
function installBridge() {
  const messages = [{ role: 'assistant', message: '开局页', message_id: 0, data: {} }], chat = {}, global = {}, listeners = new Map();
  const variables = ({ type, message_id }) => type === 'chat' ? chat : type === 'global' ? global : messages[message_id]?.data ?? {};
  const emit = (name, id) => listeners.get(name)?.forEach(fn => fn(id));
  Object.assign(window, {
    SillyTavern: { getCurrentChatId: () => 'isolated-dom-fixture' }, tavern_events: { CHAT_CHANGED: 'chat', MESSAGE_RECEIVED: 'reply' },
    eventOn(name, fn) { if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name).add(fn); return { stop: () => listeners.get(name).delete(fn) }; },
    getLastMessageId: () => messages.length - 1, getChatMessages: id => structuredClone(messages.slice(id, id + 1)), getVariables: opt => structuredClone(variables(opt)),
    updateVariablesWith: (fn, opt) => { const old = variables(opt), data = fn(structuredClone(old)); for (const key of Object.keys(old)) delete old[key]; return Object.assign(old, data); },
    createChatMessages: async rows => { for (const row of rows) { messages.push({ ...row, message_id: messages.length }); const text = parent.document.createElement('p'); text.className = 'user'; text.textContent = row.message; parent.document.querySelector('aside').append(text); } },
    waitGlobalInitialized: async () => {}, Mvu: { getMvuData: variables, replaceMvuData: async (data, { message_id }) => { messages[message_id].data = structuredClone(data); }, isDuringExtraAnalysis: () => false },
    triggerSlash: async command => { if (command !== '/trigger await=true') throw Error('Unexpected fixture slash command: ' + command); const message = '测试第一幕：清晨的钟声响了。'; messages.push({ role: 'assistant', message, data: {}, message_id: messages.length }); const text = parent.document.createElement('p'); text.className = 'reply'; text.textContent = message; parent.document.querySelector('aside').append(text); emit('reply', 2); },
  });
}

async function main() {
  const path = process.argv[2] ?? defaultPngPath;
  const greeting = readCardPng(await readFile(path)).card.data.first_mes;
  const match = /^```html\r?\n([\s\S]+)\r?\n```\s*$/.exec(greeting);
  assert.ok(match, 'Expected packed HTML greeting');
  const lodash = await readFile(createRequire(import.meta.url).resolve('lodash/lodash.js'));
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const ready = url.searchParams.get('ready') === '1';
    const files = {
      '/': ['text/html', `<style>body{margin:0}iframe{height:90vh;width:100%;border:0;display:block}</style><iframe src="/greeting?ready=${Number(ready)}"></iframe><aside></aside>`],
      '/greeting': ['text/html', match[1].replace('<head>', `<head><script src="/lodash.js"></script>${ready ? '<script src="/bridge.js"></script>' : ''}`)],
      '/lodash.js': ['text/javascript', lodash], '/bridge.js': ['text/javascript', `(${installBridge.toString()})();`],
    };
    const entry = files[url.pathname]; res.writeHead(entry ? 200 : 404, { 'Content-Type': (entry?.[0] ?? 'text/plain') + '; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(entry?.[1] ?? 'Not found');
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  await using profile = await mkdtempDisposable(join(tmpdir(), 'starfall-greeting-'));
  const browser = launch(process.env.CHROME_BIN ?? 'google-chrome', profile.path);
  const failures = [];
  try {
    const version = await browser.send('Browser.getVersion');
    console.log('Packed greeting DOM check, not TauriTavern:', version.product);
    for (const ready of [true, false]) {
      const { browserContextId } = await browser.send('Target.createBrowserContext');
      const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank', browserContextId });
      const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
      const send = (method, params) => browser.send(method, params, sessionId);
      const startErrors = browser.errors.length;
      try {
        await send('Runtime.enable');
        const evaluate = async expr => {
          const { result, exceptionDetails } = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
          if (exceptionDetails) throw Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
          return result.value;
        };
        const form = expression => evaluate(`(()=>{const f=document.querySelector('iframe'),d=f?.contentDocument;return (${expression})})()`);
        const until = async (fn, label, ms = 3000) => { const end = Date.now() + ms; do { if (await fn()) return; await wait(40); } while (Date.now() < end); throw Error(label); };
        const click = async selector => {
          const pos = await form(`(()=>{const el=d.querySelector(${JSON.stringify(selector)}); if(!el || el.disabled || !el.getClientRects().length) return null;el.scrollIntoView({block:'center',behavior:'instant'});const r=el.getBoundingClientRect(),o=f.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2; if(!el.contains(d.elementFromPoint(x,y))) return null; return {x:x+o.x,y:y+o.y};})()`);
          assert.ok(pos, `Can't click ${selector}: absent, hidden, disabled or obscured`);
          for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, ...pos, button: 'left', clickCount: 1 });
        };
        await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/?ready=${Number(ready)}` });
        await until(() => form(`d?.readyState==='complete' && !!d.querySelector('#加同行者')`), 'No opening form rendered');
        assert.deepEqual(browser.errors.slice(startErrors), [], 'Uncaught during initialization');
        assert.ok(await form(`d.getElementById('开局-王').getClientRects().length`), '陆 start is hidden in the default dossier');
        assert.equal(await form(`d.getElementById('开局预览-王').textContent`), '以陆知行开局 · 同行：无人');
        assert.equal(await form(`d.getElementById('开局预览-季伯').textContent`), '以季伯常开局 · 同行：无人');
        assert.match(await form(`d.getElementById('开局原因-季伯').textContent`), /灾变前一天.*还没到魔都/);
        if (ready) {
          await form(`(()=>{d.querySelector('#改名-陆-姓').value='季'; d.querySelector('#改名-陆-名').value='伯常'; return true})()`);
          await click('#开局-王');
          assert.equal(await form('d.activeElement.id'), '改名-陆-名');
          assert.match(await form('d.querySelector(".field-error").textContent'), /不能同名/);
          await form(`(()=>{d.querySelector('#改名-陆-姓').value=''; const el=d.activeElement; el.value=''; el.dispatchEvent(new Event('input',{bubbles:true})); return true})()`);
          assert.equal(await form('d.querySelectorAll("[aria-invalid=true]").length'), 0);
          assert.equal(await evaluate('document.querySelectorAll("aside p").length'), 0);
        }
        assert.match(await form(`d.getElementById('聚落建筑').closest('label').textContent`), /基地开局描述/);
        await click('.time[data-k="三个月"]');
        await until(() => form(`d.getElementById('开局摘要').textContent.includes('灾变后三个月')`), 'Date click did not update the summary');
        assert.equal(await form(`d.getElementById('开局原因-季伯').hidden`), true, 'Timeline reason did not clear for an enabled route');
        assert.doesNotMatch(await form(`d.getElementById('开局摘要').textContent`), /同行：/, 'Shared summary must not imply one selected protagonist');
        // Change the real platform select with trusted pointer + keyboard input; never assign .value.
        const choose = async (key, code) => {
          await click('#聚落规模');
          for (const [k, n] of [[key, code], ['Enter', 13]]) {
            for (const type of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: n, nativeVirtualKeyCode: n });
          }
        };
        await choose('End', 35);
        await until(() => form(`d.getElementById('聚落规模').value==='庇护所' && !d.getElementById('聚落名称').disabled`), 'Dropdown selection did not enable settlement fields');
        await choose('Home', 36);
        await until(() => form(`d.getElementById('聚落规模').value==='无' && d.getElementById('聚落名称').disabled`), 'Returning to 无 did not disable settlement fields');
        if (ready) {
          await choose('ArrowDown', 40);
          await until(() => form(`!d.getElementById('聚落建筑').disabled`), 'Base description stays disabled');
          await click('#聚落建筑');
          await send('Input.insertText', { text: '工业园改建，建材丰富但缺粮' });
        }
        await click('#加同行者');
        assert.equal(await form(`d.querySelectorAll('#同行者列表 .ally').length`), 1, 'Companion was not added');
        await form(`(() => {
          for (const [键, 值] of Object.entries({姓名:'林悦',心爱之人:'陈默',心爱之人爱意:'72',心上人:'陈默 52 恋人 未公开'})) {
            const el = d.querySelector('.a-' + 键);
            el.value = 值;
            el.dispatchEvent(new d.defaultView.Event('input', { bubbles:true }));
          }
        })()`);
        if (ready) {
          await form("new Promise(resolve => { f.onload = () => resolve(true); f.contentWindow.location.reload(); })");
          assert.equal(await form("d.querySelector('.a-心爱之人爱意').value"), '72');
          assert.equal(await form("d.querySelector('.a-心爱之人').value"), '陈默');
        }
        await click('.tab[data-tab="ono"]');
        assert.ok(await form(`d.getElementById('page-ono').getClientRects().length`), '季 dossier is not visible after click');
        await click('.tab[data-tab="wang"]');
        assert.ok(await form(`d.getElementById('page-wang').getClientRects().length`), '陆 dossier is not visible after returning');
        // Inject only the public host boundary AFTER interacting in the unavailable state.
        if (!ready) {
          await click('#开局-王');
          await until(() => form(`d.getElementById('提示').textContent.includes('酒馆助手')`), 'Missing host did not give actionable feedback');
          assert.equal(await evaluate(`document.querySelectorAll('aside p').length`), 0);
          await form(`new Promise((ok,fail)=>{const tag=d.createElement('script');tag.src='/bridge.js';tag.onload=()=>ok(true);tag.onerror=fail;d.head.append(tag)})`);
        }
        await until(() => form(`!d.getElementById('开局-王').disabled`), 'Start remains disabled after host arrival', 8000);
        await click('#开局-王');
        await until(() => evaluate(`document.querySelectorAll('aside .reply').length===1`), `No first scene after click (${await form(`d.getElementById('提示').textContent`)})`, 8000);
        assert.equal(await evaluate(`document.querySelectorAll('aside .user').length`), 1);
        assert.match(await evaluate(`document.querySelector('aside .user').textContent`), /【开局】陆知行路线｜灾变后三个月/);
        if (ready) {
          assert.match(await evaluate(`document.querySelector('aside .user').textContent`), /基地开局描述：工业园改建，建材丰富但缺粮/);
          assert.match(await evaluate(`document.querySelector('aside .user').textContent`), /基地开局反馈/);
        }
        const 情 = await form(`d.defaultView.getVariables({type:'message',message_id:1}).stat_data.人物.林悦.情感`);
        assert.equal(情.爱意, undefined);
        assert.deepEqual(情.心上人.陈默, { 爱意: 72, 关系: '恋人', 公开: false });
        assert.match(await form(`d.getElementById('开局进度').textContent`), /第一幕已写入/);
        for (const key of ['王', '季伯']) {
          assert.match(await form(`d.getElementById('开局原因-${key}').textContent`), /设定已保存.*重试第一幕/);
          assert.doesNotMatch(await form(`d.getElementById('开局原因-${key}').textContent`), /还没到魔都/);
        }
        assert.deepEqual(browser.errors.slice(startErrors), [], 'Uncaught form errors during player actions');
        console.log('PASS', ready ? 'ready bridge' : 'bridge absent at load, supplied late', '— form, date, companion, dossier tabs and default-panel submission');
      } catch (error) {
        failures.push(`${ready ? 'ready' : 'late'} bridge: ${error.message}; uncaught: ${browser.errors.slice(startErrors).join('; ') || '(none)'}`);
        console.error(failures.at(-1));
      }
      finally { try { await browser.send('Target.closeTarget', { targetId }); } catch (error) { failures.push(`target cleanup: ${error.message}`); } }
    }
  } finally { await browser.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  if (failures.length) throw Error(failures.join('\n'));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { await main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
