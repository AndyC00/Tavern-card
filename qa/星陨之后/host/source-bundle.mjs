// Run real local TypeScript modules in browser fixtures, preserving imports and aliases.
// This does not build or write production artifacts.
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const directory = new URL('../../../src/星陨之后/', import.meta.url);

export async function sourceBundle(entries, transform = source => source) {
  const modules = new Map();
  async function visit(url) {
    const id = url.href;
    if (modules.has(id)) return;
    const source = transform(await readFile(url, 'utf8'), url);
    modules.set(id, undefined);
    const dependencies = {};
    for (const item of ts.preProcessFile(source).importedFiles) {
      if (!item.fileName.startsWith('.')) throw Error(`QA bundle requires a local import: ${item.fileName}`);
      const dependency = new URL(item.fileName, url);
      dependencies[item.fileName] = dependency.href;
      await visit(dependency);
    }
    const code = ts.transpileModule(source, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    }).outputText;
    modules.set(id, { code, dependencies });
  }
  const roots = entries.map(entry => new URL(entry, directory));
  for (const root of roots) await visit(root);
  return `(() => {
    const factories = {${[...modules].map(([id, { code, dependencies }]) => `${JSON.stringify(id)}: (module, exports, load) => {
      const require = name => load(${JSON.stringify(dependencies)}[name]);
      ${code}
    }`).join(',\n')}};
    const cache = {};
    const load = id => {
      if (!factories[id]) throw Error('Unknown QA source module: ' + id);
      if (!cache[id]) { cache[id] = { exports: {} }; factories[id](cache[id], cache[id].exports, load); }
      return cache[id].exports;
    };
    ${roots.map(root => `Object.assign(globalThis, load(${JSON.stringify(root.href)}));`).join('\n')}
  })();`;
}
