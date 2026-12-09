import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempDisposableSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import { readCardPng, resourceScriptId, sha256, validateArtifact } from './artifact.mjs';
import { variantHashes } from './variants.mjs';

const signature = Buffer.from('89504e470d0a1a0a', 'hex');
const lu = "选('#开局-王').onclick = () => 开局('陆知行');";
const ji = "选('#开局-季伯').onclick = () => 开局('季伯常');";
const html = (title, body, script) => `\`\`\`html\n<!DOCTYPE html>\n<html>\n<head>\n<title>${title}</title>\n</head>\n<body>\n${body}\n<script>${script}</script>\n</body>\n</html>\n\n\`\`\``;
const greeting = html('星陨之后·开局档案', '<button id="开局-王">以 陆知行 开局</button><button id="开局-季伯">以 季伯常 开局</button>', `${lu}\n${ji}`);
const connection = `void ['STARFALL_RESOURCE_VERSION','${resourceScriptId}',getScriptTrees,getCurrentCharacterId,DOMParser,'__StarfallStatusActive'];`;
const status = html('星陨之后·状态栏', '<div id="bar"><div id="head"></div><div id="tabs"></div><div id="panes"></div></div>', connection);
const placeholder = '/<StatusPlaceHolderImpl\\/>/g';
const builtRule = (id, scriptName, findRegex, replaceString, display, placement = [2], minDepth = null) => ({
  id, scriptName, findRegex, replaceString, placement, minDepth, maxDepth: null,
  disabled: false, markdownOnly: display, promptOnly: !display, runOnEdit: true, substituteRegex: 0, trimStrings: [],
});

function fixtureCard() {
  const specs = [
    ['ec84dd27-e89a-4cb0-acab-300a47dcab1b', 'muv', "import 'https://example.test/MagVarUpdate/artifact/bundle.js';"],
    ['c487f853-7c84-4783-ba78-0154924fb2a1', '星陨之后_变量结构', 'export const Schema = {}; registerMvuSchema(Schema);'],
    ['c1dc4069-882e-40f7-8617-58c47f72ed3e', '星陨之后_结算', 'Mvu.events.COMMAND_PARSED; Mvu.events.VARIABLE_UPDATE_ENDED;'],
    [resourceScriptId, '星陨之后·状态栏', "'<StatusPlaceHolderImpl/>'; tavern_events.MESSAGE_RECEIVED;" + connection],
  ];
  const card = {
    name: '星陨之后', first_mes: greeting, spec: 'chara_card_v3', spec_version: '3.0',
    data: {
      name: '星陨之后', first_mes: greeting, character_version: 'v1.3',
      character_book: { entries: [{ comment: '[initvar]初始变量', enabled: false, content: '世界: {}' }] },
      extensions: {
        tavern_helper: { scripts: specs.map(([id, name, content]) => ({ type: 'script', enabled: true, id, name, content })) },
        regex_scripts: [
          builtRule('8d43f8bc-486d-4644-9dcf-448e5d1954e5', '[星陨]底部状态栏', placeholder, status, true),
          builtRule('f52baaae-a4fe-49c2-83e9-471770c51afd', '[星陨]状态栏占位·提示词剔除', placeholder, '', false),
          builtRule('5f1c2b7e-9a41-4d0e-8c3a-7b2e1f0a9d61', '[星陨]开局页·提示词剔除', '/^```html\\n<!DOCTYPE html>\\n[\\s\\S]*?<title>星陨之后·开局档案<\\/title>[\\s\\S]*?<\\/html>\\n\\n```$/gm', '', false),
          builtRule('9950192c-aafa-49dd-b5ff-8533c72618d6', '[星陨]变量块折叠', '/<UpdateVariable>(.*?)<\\/UpdateVariable>/g', '<details>$1</details>', true),
          builtRule('24beb366-b1b5-4201-8230-5dbd0f365d1b', '[星陨]旧变量块剔除', '/<UpdateVariable>.*?<\\/UpdateVariable>/g', '', false, [2], 6),
          builtRule('d6643d1f-f1e2-4e07-8e53-0e46f5a71756', '星陨之后·召回面板（魅魔契约）', '/^(以下是用户本轮输入[\\s\\S]*)$/', '<script type="text/plain" id="rawData">$1</script>', true, [1]),
        ],
      },
    },
  };
  const owner = card.data.extensions.tavern_helper.scripts.find(script => script.id === resourceScriptId);
  owner.data = { starfall_resources: { version: 'STARFALL_RESOURCE_VERSION', baseVersion: sha256('void 0;'), base: 'void 0;', bottom: status.replace(/^```html\n/, '').replace(/\n```$/, '') } };
  owner.export_with = { data: true, button: true };
  stampResources(card);
  return card;
}

function stampResources(card) {
  const scripts = card.data.extensions.tavern_helper.scripts;
  const resources = scripts.find(script => script.id === resourceScriptId).data.starfall_resources;
  const unstamp = text => text.replaceAll(resources.version, 'STARFALL_RESOURCE_VERSION');
  resources.bottom = unstamp(resources.bottom);
  for (const script of scripts) script.content = unstamp(script.content);
  const rule = card.data.extensions.regex_scripts[0];
  rule.replaceString = unstamp(rule.replaceString);
  resources.version = createHash('sha256').update(resources.base).update(resources.bottom).update(scripts.map(script => script.content).join('\n')).digest('hex');
  const stamp = text => text.replaceAll('STARFALL_RESOURCE_VERSION', resources.version);
  resources.bottom = stamp(resources.bottom);
  for (const script of scripts) script.content = stamp(script.content);
  rule.replaceString = stamp(rule.replaceString);
}

function chunk(type, value) {
  const data = Buffer.from(value);
  const buffer = Buffer.alloc(data.length + 12);
  buffer.writeUInt32BE(data.length, 0);
  buffer.write(type, 4, 4, 'ascii');
  data.copy(buffer, 8);
  buffer.writeUInt32BE(crc32(buffer.subarray(4, -4)), buffer.length - 4);
  return buffer;
}

function fixturePng(card = fixtureCard(), makeMetadata = text => [chunk('tEXt', text)]) {
  const header = Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]);
  const image = deflateSync(Buffer.from([0, 0, 0, 0, 255]));
  const text = `chara\0${Buffer.from(JSON.stringify(card)).toString('base64')}`;
  return Buffer.concat([signature, chunk('IHDR', header), chunk('IDAT', image), ...makeMetadata(text), chunk('IEND', '')]);
}

function runCli(entry, ...args) {
  return spawnSync(process.execPath, [fileURLToPath(new URL(entry, import.meta.url)), ...args], { encoding: 'utf8' });
}

function digest(png) {
  return createHash('sha256').update(png).digest('hex');
}

test('reports PNG dimensions, SHA-256, four scripts and six real regex checks', () => {
  const png = fixturePng();
  const result = validateArtifact(png);
  assert.equal(result.sha256, digest(png));
  assert.equal(result.bytes, png.length);
  assert.deepEqual([result.width, result.height], [1, 1]);
  assert.equal(result.scripts.length, 4);
  assert.equal(result.regexes.length, 6);
  assert(result.checks.includes('status-placeholder-display-and-prompt'));
  assert(result.checks.includes('opening-greeting-display-and-prompt'));
  assert(result.checks.includes('card-resource-integrity-and-installation'));
});

test('rejects bad PNG signatures, chunk CRCs, duplicate or missing metadata, bad base64 and trailer bytes', () => {
  const png = fixturePng();
  const damaged = Buffer.from(png);
  damaged[30] ^= 0xff;
  assert.throws(() => validateArtifact(Buffer.from('not a png')), /PNG signature/);
  assert.throws(() => validateArtifact(damaged), /IHDR CRC/);
  assert.throws(() => validateArtifact(png.subarray(0, -2)), /Truncated/);
  assert.throws(() => validateArtifact(Buffer.concat([png, Buffer.from('extra')])), /trailing bytes/);
  assert.throws(() => validateArtifact(fixturePng(fixtureCard(), () => [])), /missing chara/);
  assert.throws(() => validateArtifact(fixturePng(fixtureCard(), text => [chunk('tEXt', text), chunk('tEXt', text)])), /exactly one/);
  assert.throws(() => validateArtifact(fixturePng(fixtureCard(), text => [chunk('tEXt', `${text}?`)])), /base64/);
  assert.throws(() => validateArtifact(fixturePng(fixtureCard(), () => [chunk('tEXt', 'chara\0bm90IGpzb24=')])), /UTF-8 or JSON/);
});

test('rejects disabled scripts and bar rules, dead patterns, and broken opening HTML', () => {
  const card = fixtureCard();
  card.data.extensions.tavern_helper.scripts[0].enabled = false;
  assert.throws(() => validateArtifact(fixturePng(card)), /disabled script: muv/);
  card.data.extensions.tavern_helper.scripts[0].enabled = true;
  const rules = card.data.extensions.regex_scripts;
  rules[0].disabled = true;
  assert.throws(() => validateArtifact(fixturePng(card)), /disabled regex/);
  rules[0].disabled = false;
  rules[0].findRegex = '/does-not-match/g';
  assert.throws(() => validateArtifact(fixturePng(card)), /did not replace the real status placeholder/);
  rules[0].findRegex = placeholder;
  rules[2].findRegex = '/does-not-match/g';
  assert.throws(() => validateArtifact(fixturePng(card)), /did not strip only the complete opening greeting/);
  card.first_mes = card.data.first_mes = greeting.replace(lu, `${lu}\nconst ;`);
  assert.throws(() => validateArtifact(fixturePng(card)), SyntaxError);
});

test('CLIs report hashes and generate only isolated, deterministic control mutations', t => {
  const temp = mkdtempDisposableSync(join(tmpdir(), 'starfall-artifact-'));
  t.after(temp.remove);
  const original = join(temp.path, 'original.png');
  const output = join(temp.path, 'negative controls');
  const baseline = fixturePng();
  const baselineDecoded = readCardPng(baseline);
  writeFileSync(original, baseline);
  const verify = runCli('./artifact.mjs', original);
  assert.equal(verify.status, 0, verify.stderr);
  assert.equal(JSON.parse(verify.stdout).sha256, digest(baseline));

  const hashes = variantHashes(baseline);
  assert.deepEqual(Object.keys(hashes), ['NEG-START', 'NEG-BAR']);
  assert.notEqual(hashes['NEG-START'], hashes['NEG-BAR']);
  assert(!existsSync(output));
  const generation = runCli('./variants.mjs', original, output);
  assert.equal(generation.status, 0, generation.stderr);
  const filenames = ['星陨之后-QA-陆线开局断开.png', '星陨之后-QA-底部状态栏正则停用.png'];
  assert.deepEqual(readdirSync(output).sort(), [...filenames].sort());
  for (const [index, [id, hash]] of Object.entries(hashes).entries()) {
    const file = join(output, filenames[index]);
    const copy = readFileSync(file);
    assert.equal(digest(copy), hash);
    assert(generation.stdout.includes(`${id}\t${hash}\t${file}`));
    assert.notEqual(hash, digest(baseline));
    const decoded = readCardPng(copy);
    assert.deepEqual(copy.subarray(0, decoded.start), baseline.subarray(0, baselineDecoded.start));
    assert.deepEqual(copy.subarray(decoded.end), baseline.subarray(baselineDecoded.end));
    const expected = fixtureCard();
    expected.name = expected.data.name = filenames[index].slice(0, -4);
    if (id === 'NEG-START') {
      expected.first_mes = expected.data.first_mes = greeting.replace(lu, "选('#开局-王').onclick = null;");
    } else {
      expected.data.extensions.regex_scripts[0].disabled = true;
    }
    assert.deepEqual(decoded.card, expected);
  }
  const refuseOutput = runCli('./variants.mjs', original, output);
  assert.equal(refuseOutput.status, 1);
  assert.match(refuseOutput.stderr, /EEXIST/);
  const refuseOriginal = runCli('./variants.mjs', original, original);
  assert.equal(refuseOriginal.status, 1);
  assert.deepEqual(readFileSync(original), baseline);
  assert.equal(digest(readFileSync(join(output, filenames[0]))), hashes['NEG-START']);
  assert.equal(digest(readFileSync(join(output, filenames[1]))), hashes['NEG-BAR']);
  assert.equal(runCli('./artifact.mjs', join(output, filenames[0])).status, 0, 'disconnected button is a live, not static, failure');
  const rejectedBar = runCli('./artifact.mjs', join(output, filenames[1]));
  assert.equal(rejectedBar.status, 1);
  assert.match(rejectedBar.stderr, /disabled regex/);
});

test('static contract allows equivalent opening JS and extra scripts and regexes', () => {
  const card = fixtureCard();
  card.first_mes = card.data.first_mes = greeting.replace(lu, "document.getElementById('开局-王').addEventListener('click', launch);");
  card.data.extensions.tavern_helper.scripts[0].content = 'void 0;';
  card.data.extensions.tavern_helper.scripts.unshift({ id: 'additional', name: 'Additional', content: 'void 0;', enabled: true, type: 'script' });
  card.data.extensions.regex_scripts.push(builtRule('additional', 'Additional', '/foo/g', 'bar', true));
  stampResources(card);
  const png = fixturePng(card);
  assert.equal(validateArtifact(png).name, '星陨之后');
  assert.throws(() => variantHashes(png), /exactly one 陆 start handler/);
});

test('rejects missing, unexported, stale or syntactically broken resource archives and disconnected shells', () => {
  const mutate = change => {
    const card = fixtureCard();
    const owner = card.data.extensions.tavern_helper.scripts.find(script => script.id === resourceScriptId);
    change(card, owner, owner.data.starfall_resources);
    return fixturePng(card);
  };
  assert.throws(() => validateArtifact(mutate((_card, owner) => { delete owner.data.starfall_resources; })), /Missing persisted card resource archive/);
  assert.throws(() => validateArtifact(mutate((_card, owner) => { owner.export_with.data = false; })), /does not export script data/);
  assert.throws(() => validateArtifact(mutate((_card, _owner, resources) => { resources.base += '\nvoid 1;'; })), /base hash mismatch/);
  assert.throws(() => validateArtifact(mutate((_card, _owner, resources) => { resources.bottom += '\n<!-- changed -->'; })), /content version mismatch/);
  assert.throws(() => validateArtifact(mutate(card => { card.data.extensions.regex_scripts[0].replaceString = status; })), /Unstamped resource consumer/);
  assert.throws(() => validateArtifact(mutate(card => {
    card.data.extensions.regex_scripts[0].replaceString = card.data.extensions.regex_scripts[0].replaceString.replace('getScriptTrees', 'notConnected');
  })), /Missing resource connection in status shell/);
  assert.throws(() => validateArtifact(mutate((card, _owner, resources) => {
    resources.bottom = resources.bottom.replace('</script>', 'const ;</script>');
    stampResources(card);
  })), SyntaxError);
});
