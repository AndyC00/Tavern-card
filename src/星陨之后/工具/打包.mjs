import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { stripTypeScriptTypes } from 'node:module';
import { dirname, extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { crc32 } from 'node:zlib';
import { parse } from 'yaml';
import ts from 'typescript';
import { 图章样式 } from './基地图章.mjs';
import { baseBundle, baseWorkerSource } from './打包基地全景.mjs';
import { createInlineModuleGraph } from './内联模块.mjs';

export const root = resolve(import.meta.dirname, '..');
const output = resolve(root, '导出');
const inlineModules = createInlineModuleGraph({ root });

// 正文渲染会先还原代码块中的 &amp;，再由 DOM 解码一次实体；
// 脚本里的 &#39; 等原文必须保留，否则会变成引号并使整段脚本无法解析。
// 同时保护脚本内部的 $1 等替换文本，避免被酒馆正则当作捕获组。
export function protectInlineScript(source) {
  // Only literals contain text that needs HTML-entity protection. A whole-source
  // replacement mistakes expressions such as `a&&window;` for named entities.
  const parsed = ts.createSourceFile('inline.js', source, ts.ScriptTarget.ESNext, true, ts.ScriptKind.JS);
  const edits = [];
  function visit(node) {
    if (ts.isStringLiteralLike(node) || [ts.SyntaxKind.TemplateHead, ts.SyntaxKind.TemplateMiddle, ts.SyntaxKind.TemplateTail, ts.SyntaxKind.RegularExpressionLiteral].includes(node.kind)) {
      const start = node.getStart(parsed), end = node.end, old = source.slice(start, end);
      const value = old.replace(/(\\*)(&(?=#[0-9]+;|#x[0-9a-f]+;|[a-z][a-z0-9]+;)|\$(?=\d+|<[^>]+>))/gi,
        (_, slashes, character) => (slashes.length % 2 ? slashes.slice(0, -1) : slashes) + (character === '&' ? '\\u0026' : '\\u0024'));
      if (value !== old) edits.push({ start, end, value });
      return;
    }
    ts.forEachChild(node, visit);
  }
  visit(parsed);
  for (const { start, end, value } of edits.sort((a, b) => b.start - a.start)) source = source.slice(0, start) + value + source.slice(end);
  return source.replace(/<\/script/gi, '<\\/script');
}

function load(path, parents = [], raw = false, entry) {
  const local = relative(root, path);
  if (local === '..' || local.startsWith(`..${sep}`) || isAbsolute(local)) {
    throw new Error(`引用超出角色卡目录：${path}`);
  }
  if (parents.includes(path)) {
    throw new Error(`存在循环引用：${[...parents, path].map(file => relative(root, file)).join(' → ')}`);
  }

  const read = file => load(resolve(dirname(path), file), [...parents, path], false, entry);
  const source = readFileSync(path, 'utf8');
  if (raw) return source;
  const extension = extname(path);

  if (extension === '.yaml') {
    function expand(value) {
      if (Array.isArray(value)) return value.map(expand);
      if (value === null || typeof value !== 'object') return value;
      const keys = Object.keys(value);
      if (typeof value.$include === 'string' && keys.every(key => key === '$include' || key === '$override')) {
        const included = read(value.$include);
        return value.$override === undefined ? included : { ...included, ...expand(value.$override) };
      }
      if (keys.length === 1 && typeof value.$text === 'string') {
        return load(resolve(dirname(path), value.$text), [...parents, path], true);
      }
      if (keys.length === 1 && typeof value.$html === 'string') {
        return '```html\n' + read(value.$html) + '\n```';
      }
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, expand(item)]));
    }
    return expand(parse(source));
  }

  if (extension === '.html') {
    return source
      .replace(/<link rel="stylesheet" href="([^"]+)" data-inline>/g, (_, file) => `<style>${read(file)}</style>`)
      .replace(/<script src="([^"]+)" data-inline([^>]*)><\/script>/g, (_, file, attributes) => `<script${attributes}>${protectInlineScript(read(file))}</script>`);
  }

  if (extension === '.js' || extension === '.ts') {
    if (entry === undefined) return inlineModules.withEntry(graph => load(path, parents, false, graph));
    let script = extension === '.ts' ? stripTypeScriptTypes(source) : source;
    if (local === 'schema.ts') {
      // 变量结构在酒馆助手中使用 iframe 已提供的 z。
      script = script.replace(/^import z from ['"]zod['"];?\r?\n/m, '');
    }
    return script
      // The payload lives once in persisted card metadata, not in every message's JS.
      .replace(/^\/\/ @base-panorama\r?$/gm, () => load(resolve(root, '共用/卡内资源.ts'), [...parents, path], false, entry).replace(/^export (?=const |function )/gm, ''))
      .replace("const 建筑预测线程源码 = ''; // @base-worker", () => `const 建筑预测线程源码 = ${JSON.stringify(baseWorkerSource())};`)
      .replace(/^import (\S+) from '(\.[^'\r\n]+)\?raw';\r?\n/gm, (_, name, file) => {
        let content = load(resolve(dirname(path), file), [...parents, path], true);
        if (resolve(dirname(path), file) === resolve(root, '共用/情感剧情资料.json')) {
          const { 审查, ...runtime } = JSON.parse(content);
          content = JSON.stringify(runtime);
        }
        return `const ${name} = ${JSON.stringify(content)};\n`;
      })
      .replace(/^import \{([^}\r\n]+)\} from '(\.[^'\r\n]+)'; \/\/ @inline\r?\n/gm, (_, names, file) => {
        // 旧 include 依赖展开后的隐式共享函数，保留其行为。
        // 新建筑模块是自包含的 ES 模块，隔离重复依赖中的私有 const。
        const moduleSource = load(resolve(dirname(path), file), [...parents, path], true);
        if (!/^\/\/ @inline-module\r?$/m.test(moduleSource)) return read(file).replace(/^export (?=const |function )/gm, '');
        const modulePath = resolve(dirname(path), file);
        if (entry.canShare(modulePath)) return entry.rewriteImport({ path: modulePath, names, parents: [...parents, path],
          load: (dependency, chain) => load(dependency, chain, false, entry) });
        // var 绑定允许同一个 include 作用域重复导入同一公共接口。
        const bindings = names.trim().split(/\s*,\s*/).map(name => name.replace(/\s+as\s+/, ': ')).join(', ');
        const exports = names.trim().split(/\s*,\s*/).map(name => name.split(/\s+as\s+/)[0]).join(', ');
        return `var { ${bindings} } = (() => {\n${read(file).replace(/^export (?=const |function )/gm, '')}\nreturn { ${exports} };\n})();\n`;
      })
      .replace(/^ *\/\/ @include ([^\r\n]+)\r?\n/gm, (_, file) => read(file));
  }

  return source;
}

function embedCard(avatar, card) {
  // PNG 的最后一个块是零长度的 IEND。角色卡文本块插在它前面。
  const end = avatar.length - 12;
  if (avatar.readUInt32BE(end) !== 0 || avatar.toString('ascii', end + 4, end + 8) !== 'IEND') {
    throw new Error('头像 PNG 缺少 IEND');
  }
  const encoded = Buffer.from(JSON.stringify(card), 'utf8').toString('base64');
  const chunkData = Buffer.from(`tEXtchara\0${encoded}`, 'ascii');
  const length = Buffer.alloc(4);
  const checksum = Buffer.alloc(4);
  length.writeUInt32BE(chunkData.length - 4);
  checksum.writeUInt32BE(crc32(chunkData));
  return Buffer.concat([avatar.subarray(0, end), length, chunkData, checksum, avatar.subarray(end)]);
}

export function buildCard() {
  const card = load(resolve(root, 'index.yaml'));
  // 完整阶段资料只在脚本内，世界书导出独立占位开关。
  const emotionalIds = new Set([60, 61, 62, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99]);
  for (const entry of card.data.character_book.entries) if (emotionalIds.has(entry.id)) {
    entry.content = `[XY_EMOTION_${entry.id}]`;
    entry.constant = entry.id !== 60;
    entry.keys = [];
    entry.ignore_budget = true;
    entry.extensions.ignore_budget = true;
  }
  const ages = {};
  const digits = '零一二三四五六七八九';
  for (const entry of card.data.character_book.entries) {
    const name = entry.comment?.match(/^\[人物\]([^·]+)$/)?.[1];
    if (!name) continue;
    const identity = entry.content.match(/^【身份】\r?\n([^\r\n]+)/m)?.[1];
    if (!identity) continue;
    const [subject, description] = identity.split(/[，,]/, 2);
    if (subject.trim() !== name) continue;
    const age = description?.trim().match(/^(\d+|[一二三四五六七八九]?十[一二三四五六七八九]?|[一二三四五六七八九])\s*岁(?=$|[。；;])/u)?.[1];
    if (!age) continue;
    let value = Number(age);
    if (Number.isNaN(value)) {
      const [tens, units] = age.split('十');
      value = units === undefined ? digits.indexOf(tens) : 10 * digits.indexOf(tens || '一') + digits.indexOf(units || '零');
    }
    if (Number.isSafeInteger(value) && value > 0) ages[name] = value;
  }
  card.data.first_mes = card.data.first_mes.replace('/* @人设年龄 */ {}', () => JSON.stringify(ages));
  card.first_mes = card.data.first_mes;
  const rule = card.data.extensions.regex_scripts.find(item => item.id === '8d43f8bc-486d-4644-9dcf-448e5d1954e5');
  const bottom = rule.replaceString.replace(/^```html\r?\n/, '').replace(/\r?\n```$/, '');
  const wallpaper = 'data:image/webp;base64,' + readFileSync(resolve(root, '界面/随身手机/夜景.webp')).toString('base64');
  const stamps = 图章样式;
  const base = baseBundle();
  const baseVersion = createHash('sha256').update(base).digest('hex');
  // Hash the unversioned sources to avoid a circular content hash; embed the resulting
  // identity into all consumers. Script.data already exports with the existing PNG.
  const version = createHash('sha256').update(base).update(bottom).update(wallpaper).update(stamps)
    .update(card.data.extensions.tavern_helper.scripts.map(item => item.content).join('\n')).digest('hex');
  const stamp = text => text.replaceAll('STARFALL_RESOURCE_VERSION', version);
  const owner = card.data.extensions.tavern_helper.scripts.find(item => item.id === '39edec81-94c7-4e46-9b2c-e98ccec7c1b4');
  owner.data.starfall_resources = { version, baseVersion, base, wallpaper, stamps, bottom: stamp(bottom) };
  rule.replaceString = '```html\n' + stamp(load(resolve(root, '界面/底部状态栏/轻入口.html'))) + '\n```';
  for (const script of card.data.extensions.tavern_helper.scripts) script.content = stamp(script.content);
  return card;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const card = buildCard();
  const plugins = load(resolve(root, '插件', 'index.yaml'));
  const files = [
    ['星陨之后.png', embedCard(readFileSync(resolve(root, '头像.png')), card)],
    ...Object.entries(plugins).map(([name, data]) => [`插件/${name}`, JSON.stringify(data, null, 2) + '\n']),
  ];

  for (const [name, data] of files) {
    const path = resolve(output, name);
    if (!path.startsWith(`${output}${sep}`)) throw new Error(`导出位置超出目录：${name}`);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, data);
    console.log(`导出/${name}`);
  }
}
