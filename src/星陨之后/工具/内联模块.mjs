import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import ts from 'typescript';

// 只共享已审查的、自包含模块的程序文本，不共享任何一次导入的返回值。
// UI、宿主资源与旧 @include 不能仅因文本相同而加入此清单。
export const auditedInlineModules = [
  '共用/职业.ts',
  '共用/职业迁移.ts',
  '共用/建筑目录.ts',
  '共用/建筑派工.ts',
  '共用/建筑引擎.ts',
  '共用/建筑开局.ts',
  '共用/建筑能力.ts',
  '共用/基地列表.ts',
  '共用/阶位成长.ts',
];

const builtins = new Set([
  'Array', 'BigInt', 'Boolean', 'Error', 'Infinity', 'JSON', 'Map', 'Math',
  'NaN', 'Number', 'Object', 'RegExp', 'Set', 'String', 'undefined',
]);
const marker = /^\/\/ @inline-module\r?$/m;

function referenceIdentifier(node) {
  const parent = node.parent;
  return !(ts.isPropertyAccessExpression(parent) && parent.name === node
    || ts.isPropertyAssignment(parent) && parent.name === node
    || ts.isBindingElement(parent) && parent.propertyName === node
    || ts.isMethodDeclaration(parent) && parent.name === node
    || ts.isLabeledStatement(parent) && parent.label === node
    || (ts.isBreakStatement(parent) || ts.isContinueStatement(parent)) && parent.label === node);
}

function exportedNames(source, path) {
  const parsed = ts.createSourceFile(path, source, ts.ScriptTarget.ESNext, true);
  const names = [];
  for (const statement of parsed.statements) {
    if (!(statement.modifiers ?? []).some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword)) continue;
    if ((statement.modifiers ?? []).some(modifier => [ts.SyntaxKind.DefaultKeyword, ts.SyntaxKind.AsyncKeyword].includes(modifier.kind))) {
      throw Error(`内联工厂不支持此导出：${path}`);
    }
    if (ts.isFunctionDeclaration(statement)) names.push(statement.name.text);
    else if (ts.isVariableStatement(statement) && (statement.declarationList.flags & ts.NodeFlags.Const)) {
      for (const declaration of statement.declarationList.declarations) {
        if (!ts.isIdentifier(declaration.name)) throw Error(`内联工厂不支持解构导出：${path}`);
        names.push(declaration.name.text);
      }
    } else throw Error(`内联工厂不支持此导出：${path}`);
  }
  return names;
}

// @inline-module 只承诺隔离旧 const，不承诺没有隐式闭包依赖。
// 展开后再次检查自由标识符；以后白名单模块引入宿主/scope依赖时必须拒绝提升。
function assertSelfContained(source, path, factories) {
  // TypeScript 将传给 CompilerHost 的虚拟文件名统一为正斜杠。
  const fileName = `${path.split(sep).join('/')}.factory.js`;
  const parsed = ts.createSourceFile(fileName, source, ts.ScriptTarget.ESNext, true, ts.ScriptKind.JS);
  const host = {
    getSourceFile: name => name === fileName ? parsed : undefined,
    getDefaultLibFileName: () => '', writeFile() {}, getCurrentDirectory: () => '/',
    getDirectories: () => [], fileExists: name => name === fileName,
    readFile: () => source, getCanonicalFileName: name => name,
    useCaseSensitiveFileNames: () => true, getNewLine: () => '\n',
  };
  const program = ts.createProgram([fileName], { allowJs: true, noLib: true, noResolve: true }, host);
  const checker = program.getTypeChecker();
  const free = new Set();
  function visit(node) {
    if (node.kind === ts.SyntaxKind.ThisKeyword || ts.isMetaProperty(node)) {
      throw Error(`内联工厂依赖调用上下文：${path}`);
    }
    if (ts.isIdentifier(node) && referenceIdentifier(node)) {
      const name = node.text;
      if (['arguments', 'eval', 'Function'].includes(name)) throw Error(`内联工厂依赖调用上下文：${path} (${name})`);
      // globalThis 是 TypeScript 即使 noLib 也提供的内建符号，不应放行宿主共享状态。
      const symbol = ts.isShorthandPropertyAssignment(node.parent)
        ? checker.getShorthandAssignmentValueSymbol(node.parent) : checker.getSymbolAtLocation(node);
      if (name === 'globalThis' || !builtins.has(name) && !factories.has(name) && symbol === undefined) free.add(name);
    }
    ts.forEachChild(node, visit);
  }
  visit(parsed);
  if (free.size) throw Error(`内联工厂存在隐式作用域依赖：${path} (${[...free].join(', ')})`);
}

function assertEntryScopes(source, factories) {
  if (!factories.size) return;
  const fileName = 'inline-entry.js';
  const parsed = ts.createSourceFile(fileName, source, ts.ScriptTarget.ESNext, true, ts.ScriptKind.JS);
  const host = {
    getSourceFile: name => name === fileName ? parsed : undefined,
    getDefaultLibFileName: () => '', writeFile() {}, getCurrentDirectory: () => '/',
    getDirectories: () => [], fileExists: name => name === fileName,
    readFile: () => source, getCanonicalFileName: name => name,
    useCaseSensitiveFileNames: () => true, getNewLine: () => '\n',
  };
  const checker = ts.createProgram([fileName], { allowJs: true, noLib: true, noResolve: true }, host).getTypeChecker();
  const scope = node => new Map(checker.getSymbolsInScope(node, ts.SymbolFlags.Value).map(symbol => [symbol.name, symbol]));
  const rootScope = scope(parsed);
  const strict = statements => {
    for (const statement of statements) {
      if (!ts.isExpressionStatement(statement) || !ts.isStringLiteral(statement.expression)) break;
      if (statement.expression.text === 'use strict') return true;
    }
    return false;
  };
  const rootStrict = strict(parsed.statements);
  function visit(node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && factories.has(node.expression.text)) {
      const callScope = scope(node);
      for (const name of builtins) if (callScope.get(name) !== rootScope.get(name)) {
        throw Error(`内联工厂调用处遮蔽标准内建：${name}`);
      }
      if (!rootStrict) for (let parent = node.parent; parent !== parsed; parent = parent.parent) {
        if (ts.isBlock(parent) && ts.isFunctionLike(parent.parent) && strict(parent.statements)) {
          throw Error('内联工厂调用处有独立严格模式作用域');
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(parsed);
}

/**
 * 每个完整可执行入口调用一次 withEntry；递归 load 和旧 @include 只透传 entry。
 * load(path, parents) 必须返回已展开、已去除 TS 类型的模块正文，不能自行追加 prelude。
 * 工厂声明追加在入口末尾并提升，因此不提前执行初始化，也不破坏入口指令序言。
 */
export function createInlineModuleGraph({ root, pureModules = auditedInlineModules, readSource = path => readFileSync(path, 'utf8') }) {
  root = resolve(root);
  const allowed = new Set(pureModules.map(path => resolve(root, path)));
  function localPath(path) {
    const local = relative(root, path);
    if (local === '..' || local.startsWith(`..${sep}`) || isAbsolute(local)) throw Error(`引用超出角色卡目录：${path}`);
    return local.split(sep).join('/');
  }
  return {
    withEntry(expand) {
      const modules = new Map();
      const entry = {
        canShare(path) {
          path = resolve(path);
          localPath(path);
          return allowed.has(path) && marker.test(readSource(path));
        },
        rewriteImport({ path, names, parents = [], load }) {
          path = resolve(path);
          const local = localPath(path);
          if (!entry.canShare(path)) throw Error(`模块未列入内联工厂白名单：${local}`);
          const imports = names.trim().split(/\s*,\s*/).map(name => name.split(/\s+as\s+/));
          let module;
          if (modules.has(path)) {
            module = modules.get(path);
            if (module.state === 'expanding') throw Error(`存在循环引用：${[...parents, path].map(localPath).join(' → ')}`);
          } else {
            if (parents.includes(path)) throw Error(`存在循环引用：${[...parents, path].map(localPath).join(' → ')}`);
            const source = readSource(path);
            const symbol = `__xingyun_inline_${createHash('sha256').update(local).update('\0').update(source).digest('hex').slice(0, 20)}`;
            module = { symbol, exports: exportedNames(source, path), state: 'expanding' };
            modules.set(path, module);
            const body = load(path, parents).replace(/^export (?=const |function )/gm, '');
            assertSelfContained(body, path, new Set([...modules.values()].map(item => item.symbol)));
            module.declaration = `function ${symbol}() {\n${body}\nreturn { ${module.exports.join(', ')} };\n}\n`;
            module.state = 'ready';
          }
          for (const [name] of imports) if (!module.exports.includes(name)) throw Error(`内联工厂没有导出：${local} (${name})`);
          const bindings = imports.map(([name, alias = name]) => name === alias ? name : `${name}: ${alias}`).join(', ');
          return `var { ${bindings} } = ${module.symbol}();\n`;
        },
        renderPrelude() {
          return [...modules.values()].map(module => module.declaration).join('\n');
        },
      };
      const source = expand(entry);
      const result = `${source}\n${entry.renderPrelude()}`;
      assertEntryScopes(result, new Set([...modules.values()].map(module => module.symbol)));
      return result;
    },
  };
}
