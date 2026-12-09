import assert from 'node:assert/strict';
import test from 'node:test';
import { Script, runInNewContext } from 'node:vm';
import { buildCard, protectInlineScript } from './打包.mjs';
import { readPackedBottom, readPackedResources, resourceScriptId } from './读取打包界面.mjs';

// 回放正文代码块边界：Markdown 转义 → 酒馆还原 &amp; → DOM textContent 解码。
// 浏览器端另用真实 DOM 验证相同边界；这里故意保留导致三连引号的反例。
function roundTrip(source) {
  const encoded = source.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/&amp;/g, '&');
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  return encoded.replace(/&(#x[0-9a-f]+|#[0-9]+|amp|lt|gt|quot|apos);/gi, (_, entity) => {
    if (entity[0] !== '#') return named[entity];
    return String.fromCodePoint(entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1)));
  });
}

test('正文双重实体解码曾使建筑转义表变成非法脚本；保护后语法和转义结果都保留', () => {
  const sample = '<img title="甲\'乙">&';
  const source = `
    const escape = s => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    globalThis.result = [escape(${JSON.stringify(sample)}), '&#10;', /&amp;/.test('&amp;')];
  `;
  assert.throws(() => new Script(roundTrip(source)), SyntaxError);
  const before = {}, after = {};
  runInNewContext(source, before);
  runInNewContext(roundTrip(protectInlineScript(source)), after);
  assert.deepEqual(Array.from(after.result), Array.from(before.result));
  assert.equal(after.result[0], '&lt;img title=&quot;甲&#39;乙&quot;&gt;&amp;');
});

test('压缩代码的逻辑与运算符保留，模板和正则中的实体仍安全', () => {
  const source = "const window=7,copy=3;const a=true&&window;const b=true&&copy;globalThis.result=[a,b,`&amp;${a}&#39;`,/\\&amp;/.test('&amp;')];";
  const protectedSource = protectInlineScript(source);
  assert.match(protectedSource, /true&&window;/);
  assert.match(protectedSource, /true&&copy;/);
  const before = {}, after = {};
  runInNewContext(source, before);
  runInNewContext(roundTrip(protectedSource), after);
  assert.deepEqual(Array.from(after.result), Array.from(before.result));
});

test('脚本自己的替换组不被宿主正则消费，text/plain 中的真实捕获组保留', () => {
  const source = "globalThis.result='甲'.replace(/(甲)/, '$1乙');";
  const protectedSource = protectInlineScript(source);
  // 酒馆先处理规则里的捕获组，再把代码交给 iframe。
  const host = protectedSource.replace(/\$(\d+)|\$<([^>]+)>/g, '');
  const context = {};
  runInNewContext(host, context);
  assert.equal(context.result, '甲乙');
  const card = buildCard().data;
  const recall = card.extensions.regex_scripts.find(x => x.scriptName.includes('召回面板')).replaceString;
  assert.match(recall, /<script type="text\/plain" id="rawData">\$1<\/script>/);
});

test('真实打包开局页和全部显示正则的可执行脚本通过正文实体解码后仍可解析', () => {
  const card = buildCard().data;
  const blocks = [card.first_mes, readPackedBottom(card), ...card.extensions.regex_scripts.filter(x => x.markdownOnly).map(x => x.replaceString)];
  let count = 0;
  for (const html of blocks) {
    for (const [, source] of html.matchAll(/<script(?: data-xingyun-startup)?>([\s\S]*?)<\/script>/gi)) {
      new Script(roundTrip(source));
      count++;
    }
  }
  assert.ok(count >= 4, 'Expected greeting, status diagnostic, status UI and recall UI');
});

test('底栏轻入口连接同一正式卡静态档案，禁用脚本和文件夹不改变读取资源', () => {
  const card = buildCard().data;
  const resources = readPackedResources(card);
  const shell = card.extensions.regex_scripts.find(x => x.scriptName.endsWith('底部状态栏')).replaceString;
  for (const marker of ['getScriptTrees', 'getCurrentCharacterId', '__StarfallStatusActive', resourceScriptId, resources.version]) {
    assert.ok(shell.includes(marker), `Missing shell/archive connection: ${marker}`);
  }
  assert.ok(Buffer.byteLength(shell) <= 83001, 'Status shell must be at least 100x smaller than the original replacement');
  assert.ok(!shell.includes('data:image/'), 'The shell must not carry panorama images');
  const owner = card.extensions.tavern_helper.scripts.find(x => x.id === resourceScriptId);
  owner.enabled = false;
  card.extensions.tavern_helper.scripts = [{ type: 'folder', enabled: false, scripts: [owner] }];
  assert.equal(readPackedResources(card), resources, 'Resource access is data-only even inside a disabled folder');
});
