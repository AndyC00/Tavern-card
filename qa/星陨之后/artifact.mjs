import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Script } from 'node:vm';
import { crc32 } from 'node:zlib';

export const defaultPngPath = fileURLToPath(new URL('../../src/星陨之后/导出/星陨之后.png', import.meta.url));
export const bottomRegexId = '8d43f8bc-486d-4644-9dcf-448e5d1954e5';
export const resourceScriptId = '39edec81-94c7-4e46-9b2c-e98ccec7c1b4';

const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex');
const assistant = 2;
const user = 1;
const placeholder = '<StatusPlaceHolderImpl/>';
const expectedScripts = [
  ['ec84dd27-e89a-4cb0-acab-300a47dcab1b', 'muv'],
  ['c487f853-7c84-4783-ba78-0154924fb2a1', '星陨之后_变量结构'],
  ['c1dc4069-882e-40f7-8617-58c47f72ed3e', '星陨之后_结算'],
  ['39edec81-94c7-4e46-9b2c-e98ccec7c1b4', '星陨之后·状态栏'],
];
const expectedRegexes = [
  [bottomRegexId, '[星陨]底部状态栏', assistant, 'display'],
  ['f52baaae-a4fe-49c2-83e9-471770c51afd', '[星陨]状态栏占位·提示词剔除', assistant, 'prompt'],
  ['5f1c2b7e-9a41-4d0e-8c3a-7b2e1f0a9d61', '[星陨]开局页·提示词剔除', assistant, 'prompt'],
  ['9950192c-aafa-49dd-b5ff-8533c72618d6', '[星陨]变量块折叠', assistant, 'display'],
  ['24beb366-b1b5-4201-8230-5dbd0f365d1b', '[星陨]旧变量块剔除', assistant, 'prompt', 6],
  ['d6643d1f-f1e2-4e07-8e53-0e46f5a71756', '星陨之后·召回面板（魅魔契约）', user, 'display'],
];

function requireCheck(condition, message) {
  if (!condition) throw new Error(message);
}

export function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

// Decode the packaged format directly; neither the card source nor its packer is loaded.
export function readCardPng(png) {
  requireCheck(Buffer.isBuffer(png) && png.subarray(0, 8).equals(pngSignature), 'Invalid PNG signature');
  let width, height, chara;
  let sawImage = false;
  for (let start = 8; start < png.length;) {
    requireCheck(png.length - start >= 12, `Truncated PNG chunk header at byte ${start}`);
    const length = png.readUInt32BE(start);
    const type = png.toString('latin1', start + 4, start + 8);
    requireCheck(/^[A-Za-z]{4}$/.test(type), `Invalid PNG chunk type at byte ${start}`);
    requireCheck(length <= 0x7fffffff && length <= png.length - start - 12, `Truncated or invalid ${type} chunk at byte ${start}`);
    const data = png.subarray(start + 8, start + 8 + length);
    const end = start + 12 + length;
    requireCheck(crc32(png.subarray(start + 4, end - 4)) === png.readUInt32BE(end - 4), `Invalid ${type} CRC at byte ${start}`);

    if (start === 8 || type === 'IHDR') {
      requireCheck(start === 8 && type === 'IHDR' && length === 13, 'PNG needs exactly one leading IHDR');
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      requireCheck(width > 0 && height > 0, 'Invalid PNG dimensions');
    }
    if (type === 'IDAT') sawImage = true;
    if (['tEXt', 'iTXt', 'zTXt'].includes(type)) {
      const nullAt = data.indexOf(0);
      requireCheck(nullAt > 0 && nullAt <= 79, `Invalid ${type} keyword at byte ${start}`);
      const key = data.toString('latin1', 0, nullAt);
      requireCheck(key !== 'ccv3', 'Unexpected ccv3 metadata; the QA card uses a single chara chunk');
      if (key === 'chara') {
        requireCheck(type === 'tEXt' && !chara, 'Expected exactly one uncompressed chara tEXt chunk');
        const encoded = data.toString('latin1', nullAt + 1);
        const bytes = Buffer.from(encoded, 'base64');
        requireCheck(bytes.length > 0 && bytes.toString('base64') === encoded, 'Invalid chara base64');
        let card;
        try {
          card = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
        } catch (cause) {
          throw new Error('Invalid UTF-8 or JSON in chara metadata', { cause });
        }
        requireCheck(card && typeof card === 'object' && !Array.isArray(card), 'chara metadata is not a card object');
        chara = { card, start, end };
      }
    }
    if (type === 'IEND') {
      requireCheck(length === 0 && end === png.length, 'Invalid IEND or trailing bytes');
      requireCheck(sawImage, 'PNG is missing IDAT');
      requireCheck(chara, 'PNG is missing chara metadata');
      return { ...chara, width, height };
    }
    start = end;
  }
  throw new Error('PNG is missing IEND');
}

function compileRegex(rule) {
  const parts = /^\/(.+)\/([a-z]*)$/s.exec(rule.findRegex);
  requireCheck(parts, `Expected a slash-delimited findRegex: ${rule.scriptName}`);
  try {
    return new RegExp(parts[1], parts[2]);
  } catch (cause) {
    throw new Error(`Invalid findRegex: ${rule.scriptName}`, { cause });
  }
}

// Exercise card-local patterns with JavaScript replacement. This is not a host test.
function applyRegexes(rules, text, { placement = assistant, destination, depth = 0 }) {
  return rules.reduce((output, rule) => {
    if (rule.disabled || !rule.placement.includes(placement) ||
        !(destination === 'display' ? rule.markdownOnly : rule.promptOnly) ||
        (rule.minDepth !== null && depth < rule.minDepth) ||
        (rule.maxDepth !== null && depth > rule.maxDepth)) return output;
    return output.replace(compileRegex(rule), rule.replaceString);
  }, text);
}

function validateHtmlBlock(block, title, markers) {
  requireCheck(/^```html\r?\n[ \t]*<!DOCTYPE html>/i.test(block) && /<\/html>[\s\r\n]+```$/.test(block), `${title}: missing complete fenced HTML`);
  requireCheck(block.includes(`<title>${title}</title>`) && markers.every(marker => block.includes(marker)), `${title}: expected DOM markers are missing`);
  requireCheck(!/\bdata-inline\b|^\s*\/\/ @include /m.test(block), `${title}: unresolved source include`);
  const scripts = [...block.matchAll(/<script(?: data-xingyun-startup)?>([\s\S]*?)<\/script>/gi)];
  requireCheck(scripts.length > 0 && scripts.every(([, source]) => source.trim()), `${title}: missing inline script`);
  for (const [, source] of scripts) new Script(source, { filename: title });
}

function validateResources(scripts, shell) {
  const owner = scripts.find(script => script.id === resourceScriptId);
  const resources = owner.data?.starfall_resources;
  requireCheck(resources && typeof resources === 'object' && !Array.isArray(resources), 'Missing persisted card resource archive');
  requireCheck(owner.export_with?.data === true, 'Resource owner does not export script data');
  for (const key of ['version', 'baseVersion']) {
    requireCheck(typeof resources[key] === 'string' && /^[a-f0-9]{64}$/.test(resources[key]), `Invalid resource ${key}`);
  }
  for (const key of ['base', 'bottom', 'wallpaper', 'stamps']) {
    requireCheck(typeof resources[key] === 'string' && resources[key].trim(), `Missing resource ${key}`);
  }
  requireCheck(sha256(resources.base) === resources.baseVersion, 'Resource base hash mismatch');
  const unstamp = text => text.replaceAll(resources.version, 'STARFALL_RESOURCE_VERSION');
  const version = createHash('sha256').update(resources.base).update(unstamp(resources.bottom)).update(resources.wallpaper).update(resources.stamps)
    .update(scripts.map(script => unstamp(script.content)).join('\n')).digest('hex');
  requireCheck(version === resources.version, 'Resource content version mismatch');
  requireCheck(!/STARFALL_RESOURCE_VERSION/.test(shell + resources.bottom + owner.content), 'Unstamped resource consumer');
  for (const [name, source] of [['status shell', shell], ['phone', owner.content]]) {
    requireCheck(source.includes(resources.version) && source.includes(resourceScriptId) && source.includes('getScriptTrees') && source.includes('getCurrentCharacterId'), `Missing resource connection in ${name}`);
  }
  requireCheck(shell.includes('__StarfallStatusActive') && shell.includes('DOMParser'), 'Status shell does not install the archived UI in its original realm');
  requireCheck(Buffer.byteLength(shell) <= 83001 && !shell.includes('data:image/'), 'Status shell repeats heavyweight resource payload');
  // The shared bottom retains its own survey-art CSS image. Only its executable
  // scripts must stop carrying the panorama archive; do not remove real UI art.
  const bottomScripts = [...resources.bottom.matchAll(/<script(?: data-xingyun-startup)?>([\s\S]*?)<\/script>/gi)];
  requireCheck(bottomScripts.every(([, source]) => !source.includes('data:image/')) && !owner.content.includes('data:image/'), 'Visual payload duplicated outside the resource archive');
  validateHtmlBlock('```html\n' + resources.bottom + '\n```', '星陨之后·状态栏', ['id="bar"', 'id="head"', 'id="tabs"', 'id="panes"']);
  new Script(resources.base, { filename: 'card-resource-base' });
  new Script(owner.content, { filename: 'card-phone' });
  return { version: resources.version, baseVersion: resources.baseVersion };
}

/** Check the card's static import contract without runtime or filesystem access. */
export function validateArtifact(pngBuffer) {
  const { card, width, height } = readCardPng(pngBuffer);
  const { data } = card;
  requireCheck(card.spec === 'chara_card_v3' && card.spec_version === '3.0', 'Expected a character card v3 (3.0)');
  requireCheck(typeof card.name === 'string' && card.name.trim() && data?.name === card.name && typeof data.character_version === 'string' && data.character_version.trim(), 'Missing or inconsistent card name or version');
  const greeting = data.first_mes;
  requireCheck(typeof greeting === 'string' && card.first_mes === greeting, 'Top-level and v3 greetings are missing or differ');
  validateHtmlBlock(greeting, '星陨之后·开局档案', []);
  for (const [id, label] of [['开局-王', '陆知行'], ['开局-季伯', '季伯常']]) {
    const button = new RegExp(`<button\\b[^>]*\\bid=["']${id}["'][^>]*>([\\s\\S]*?)<\\/button>`, 'i').exec(greeting);
    requireCheck(button && new RegExp(`以\\s*${label}\\s*开局`).test(button[1]), `Missing opening button or label: ${label}`);
  }

  const packedScripts = data.extensions?.tavern_helper?.scripts;
  requireCheck(Array.isArray(packedScripts), 'Missing embedded Tavern Helper scripts');
  const scripts = expectedScripts.map(([id, name]) => {
    const [script, duplicate] = packedScripts.filter(entry => entry?.id === id);
    requireCheck(script && !duplicate && script.type === 'script' && script.enabled === true, `Missing, duplicate or disabled script: ${name}`);
    requireCheck(typeof script.content === 'string' && script.content.trim() && !/^\s*\/\/ @include /m.test(script.content), `Empty or unexpanded script: ${name}`);
    return script;
  });

  const packedRules = data.extensions.regex_scripts;
  requireCheck(Array.isArray(packedRules), 'Missing embedded regex rules');
  const knownRuleIds = new Set(expectedRegexes.map(([id]) => id));
  const rules = packedRules.filter(rule => knownRuleIds.has(rule?.id));
  expectedRegexes.forEach(([id, name, placement, destination, minDepth = null]) => {
    const [rule, duplicate] = rules.filter(entry => entry.id === id);
    requireCheck(rule && !duplicate && rule.disabled === false, `Missing, duplicate or disabled regex: ${name}`);
    requireCheck(Array.isArray(rule.placement) && rule.placement.length === 1 && rule.placement[0] === placement && rule.markdownOnly === (destination === 'display') && rule.promptOnly === (destination === 'prompt') && rule.runOnEdit === true && rule.minDepth === minDepth && rule.maxDepth === null, `Unexpected regex placement, mode or depth: ${name}`);
    requireCheck(rule.substituteRegex === 0 && Array.isArray(rule.trimStrings) && rule.trimStrings.length === 0 && typeof rule.replaceString === 'string', `Unsupported regex options: ${name}`);
    compileRegex(rule);
  });

  const entries = data.character_book?.entries;
  requireCheck(Array.isArray(entries) && entries.some(entry => entry?.comment === '[initvar]初始变量' && entry.enabled === false && typeof entry.content === 'string' && entry.content.trim()), 'Missing embedded MVU initialization entry');

  const story = '这里是底栏验证正文。';
  const reply = `${story}\n\n${placeholder}`;
  const rendered = applyRegexes(rules, reply, { destination: 'display' });
  requireCheck(rendered.startsWith(`${story}\n\n`) && !rendered.includes(placeholder), 'Display regex did not replace the real status placeholder without changing its surrounding prose');
  const bottom = rendered.slice(story.length + 2);
  validateHtmlBlock(bottom, '星陨之后·状态栏', ['id="bar"', 'id="head"', 'id="tabs"', 'id="panes"']);
  const resources = validateResources(packedScripts, bottom);
  requireCheck(applyRegexes(rules, reply, { destination: 'prompt' }) === `${story}\n\n`, 'Prompt regex did not strip only the status placeholder');
  requireCheck(applyRegexes(rules, greeting, { destination: 'display' }) === greeting, 'Display regex changed the opening greeting');
  requireCheck(applyRegexes(rules, `开局前\n${greeting}\n开局后`, { destination: 'prompt' }) === '开局前\n\n开局后', 'Prompt regex did not strip only the complete opening greeting');

  const patch = '<UpdateVariable>保留本轮更新</UpdateVariable>';
  const collapsed = applyRegexes(rules, patch, { destination: 'display' });
  requireCheck(collapsed.includes('<details>') && collapsed.includes('保留本轮更新') && !collapsed.includes('<UpdateVariable>'), 'Display regex did not fold the variable block');
  requireCheck(applyRegexes(rules, patch, { destination: 'prompt', depth: 5 }) === patch && applyRegexes(rules, patch, { destination: 'prompt', depth: 6 }) === '', 'Old variable-block removal did not respect its depth');
  const recall = '以下是用户本轮输入\n本轮行动';
  const recallDisplay = applyRegexes(rules, recall, { placement: user, destination: 'display' });
  requireCheck(recallDisplay.includes('id="rawData"') && recallDisplay.includes(recall), 'Recall regex did not retain the matching user message');

  return {
    sha256: sha256(pngBuffer),
    bytes: pngBuffer.length,
    width,
    height,
    name: card.name,
    version: data.character_version,
    resources,
    scripts: scripts.map(({ id, name }) => ({ id, name })),
    regexes: rules.map(({ id, scriptName }) => ({ id, name: scriptName })),
    checks: ['png-chara-integrity', 'opening-html-and-controls', 'status-placeholder-display-and-prompt', 'card-resource-integrity-and-installation', 'opening-greeting-display-and-prompt', 'variable-block-depth-and-display', 'recall-user-display'],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length > 3) throw new Error('Usage: node qa/星陨之后/artifact.mjs [png-path]');
    const path = process.argv[2] ?? defaultPngPath;
    console.log(JSON.stringify({ path, ...validateArtifact(readFileSync(path)) }, null, 2));
  } catch (error) {
    console.error(`Artifact validation failed: ${error.message}`);
    process.exitCode = 1;
  }
}
