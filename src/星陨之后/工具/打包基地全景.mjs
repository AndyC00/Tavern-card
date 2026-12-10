import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, readdirSync, renameSync } from 'node:fs';
import { resolve, join, dirname, relative, extname } from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import webpack from 'webpack';
import ts from 'typescript';

const project = resolve(import.meta.dirname, '../../..');
const source = resolve(import.meta.dirname, '../界面/基地全景');
const cache = resolve(project, 'qa-local/base-bundle');
const output = resolve(cache, 'base.js');
function workerModules() {
  const modules = new Map();
  const visit = file => {
    if (modules.has(file)) return;
    const text = readFileSync(file, 'utf8');
    const node = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true);
    const links = {};
    modules.set(file, { text, links });
    for (const statement of node.statements) {
      if (!ts.isImportDeclaration(statement) || statement.importClause?.isTypeOnly) continue;
      const specifier = statement.moduleSpecifier.text;
      if (!specifier.startsWith('.')) throw Error(`建筑预测线程不支持外部依赖：${specifier}`);
      const target = resolve(dirname(file), specifier);
      links[specifier] = relative(project, target).replaceAll('\\', '/');
      visit(target);
    }
  };
  visit(resolve(import.meta.dirname, '../共用/建筑引擎.ts'));
  return modules;
}
export function baseWorkerSource() {
  const modules = workerModules();
  // 保留模块闭包和import别名；不能删掉import后把所有私有名称拼进同一作用域。
  const definitions = [...modules].map(([file, { text, links }]) => {
    const id = relative(project, file).replaceAll('\\', '/');
    const code = ts.transpileModule(text, { compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
    } }).outputText;
    return `${JSON.stringify(id)}: [${JSON.stringify(links)}, function(module, exports, require) {\n${code}\n}]`;
  });
  return `const modules = {${definitions.join(',\n')}}; const cache = {};
    function load(id) { if (cache[id]) return cache[id].exports; const [links, run] = modules[id];
      const module = cache[id] = { exports: {} }; run(module, module.exports, name => load(links[name])); return module.exports; }
    const { 预览建筑收支, 预测建筑工期, 预览建筑决策 } = load('src/星陨之后/共用/建筑引擎.ts');` +
    `\nself.onmessage = event => { const { id, state, action, population } = event.data; try { const result = action.类型 === '__总览预测' ? { 收支: 预览建筑收支(state, population), 工期: 预测建筑工期(state) } : 预览建筑决策(state, action, population); self.postMessage({ id, result }); } catch (error) { self.postMessage({ id, error: error.message }); } };`
  ;
}

// Renderer-only dependencies must invalidate its cache without entering the prediction worker.
export function baseRendererModules({
  entry = resolve(source, 'index.tsx'),
  readSource = file => readFileSync(file, 'utf8'),
  fileExists = existsSync,
} = {}) {
  const modules = new Map();
  const visit = file => {
    if (modules.has(file)) return;
    const text = readSource(file);
    modules.set(file, text);
    if (!['.ts', '.tsx', '.js', '.mjs'].includes(extname(file))) return;
    const node = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true);
    const dependency = specifier => {
      if (!specifier.startsWith('.')) return;
      const target = resolve(dirname(file), specifier);
      const resolved = [target, ...['.tsx', '.ts', '.js'].map(extension => target + extension)]
        .find(candidate => fileExists(candidate));
      if (!resolved) throw Error(`基地界面依赖不存在：${file} → ${specifier}`);
      visit(resolved);
    };
    const imports = child => {
      if (ts.isImportDeclaration(child) && !child.importClause?.isTypeOnly ||
        ts.isExportDeclaration(child) && !child.isTypeOnly && child.moduleSpecifier) {
        dependency(child.moduleSpecifier.text);
      } else if (ts.isCallExpression(child) && child.expression.kind === ts.SyntaxKind.ImportKeyword &&
        ts.isStringLiteral(child.arguments[0])) dependency(child.arguments[0].text);
      ts.forEachChild(child, imports);
    };
    imports(node);
  };
  visit(resolve(entry));
  return modules;
}

export function baseBundleFingerprint({ readFile = readFileSync } = {}) {
  const hash = createHash('sha256');
  const visit = dir => {
    for (const name of readdirSync(dir).sort()) {
      const file = join(dir, name);
      if (statSync(file).isDirectory()) visit(file);
      else hash.update(name).update(readFile(file));
    }
  };
  visit(source);
  for (const [file, { text }] of [...workerModules()].sort(([a], [b]) => a.localeCompare(b)))
    hash.update(relative(project, file)).update(text);
  for (const [file, text] of [...baseRendererModules({ readSource: file => String(readFile(file)) })]
    .sort(([a], [b]) => a.localeCompare(b))) hash.update(relative(project, file)).update(text);
  hash.update(readFile(fileURLToPath(import.meta.url)));
  return hash.digest('hex');
}
export function baseBundle() {
  const key = baseBundleFingerprint();
  if (
    !existsSync(output) ||
    !existsSync(resolve(cache, 'key')) ||
    readFileSync(resolve(cache, 'key'), 'utf8') !== key
  ) {
    const result = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], {
      cwd: project,
      encoding: 'utf8',
      windowsHide: true,
      maxBuffer: 8 * 1024 * 1024,
    });
    if (result.status !== 0) throw Error('基地全景打包失败：' + result.stdout + result.stderr);
  }
  return readFileSync(output, 'utf8');
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  mkdirSync(cache, { recursive: true });
  const compiler = webpack({
    mode: 'production',
    context: project,
    entry: resolve(source, 'index.tsx'),
    target: ['web', 'es2022'],
    output: { path: cache, filename: `base-${process.pid}.js`, iife: true, publicPath: '' },
    devtool: false,
    resolve: { extensions: ['.tsx', '.ts', '.js'], extensionAlias: { '.ts': ['.ts'] } },
    module: {
      rules: [
        { test: /\.m?js$/, resolve: { fullySpecified: false } },
        {
          test: /\.tsx?$/,
          exclude: /node_modules/,
          use: {
            loader: 'ts-loader',
            options: {
              transpileOnly: true,
              compilerOptions: { module: 'ESNext', target: 'ES2022', jsx: 'react-jsx', sourceMap: false },
            },
          },
        },
        { test: /\.css$/, type: 'asset/source' },
        { test: /\.(png|webp)$/, type: 'asset/inline' },
      ],
    },
    optimization: { splitChunks: false, runtimeChunk: false },
    performance: { hints: false },
    plugins: [
      new webpack.optimize.LimitChunkCountPlugin({ maxChunks: 1 }),
      new webpack.DefinePlugin({
        __BASE_ASSETS__: JSON.stringify(
          Object.fromEntries(
            Object.entries(JSON.parse(readFileSync(resolve(source, 'assets.json'), 'utf8'))).map(([key, path]) => [
              key,
              'data:image/' +
                (String(path).endsWith('.webp') ? 'webp' : 'png') +
                ';base64,' +
                readFileSync(resolve(source, String(path))).toString('base64'),
            ]),
          ),
        ),
      }),
    ],
  });
  compiler.run((error, stats) => {
    compiler.close(() => {});
    if (error || stats.hasErrors()) {
      console.error(error ?? stats.toString({ all: false, errors: true }));
      process.exitCode = 1;
      return;
    }
    renameSync(resolve(cache, `base-${process.pid}.js`), output);
    writeFileSync(resolve(cache, 'key'), baseBundleFingerprint());
    console.log('基地全景已打包：' + statSync(output).size + ' bytes');
  });
}
