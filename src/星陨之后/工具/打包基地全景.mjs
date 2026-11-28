import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, readdirSync, renameSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import webpack from 'webpack';
import { stripTypeScriptTypes } from 'node:module';

const project = resolve(import.meta.dirname, '../../..');
const source = resolve(import.meta.dirname, '../界面/基地全景');
const cache = resolve(project, 'qa-local/base-bundle');
const output = resolve(cache, 'base.js');
export function baseWorkerSource() {
  return (
    ['库存.ts', '建筑目录.ts', '建筑引擎.ts']
      .map(name =>
        stripTypeScriptTypes(
          readFileSync(resolve(import.meta.dirname, '../共用', name), 'utf8')
            .replace(/^import .*$/gm, '')
            .replace(/^export /gm, ''),
        ),
      )
      .join('\n') +
    `\nself.onmessage = event => { const { id, state, action, population } = event.data; try { const result = action.类型 === '__总览预测' ? { 收支: 预览建筑收支(state, population), 工期: 预测建筑工期(state) } : 预览建筑决策(state, action, population); self.postMessage({ id, result }); } catch (error) { self.postMessage({ id, error: error.message }); } };`
  );
}
function fingerprint() {
  const hash = createHash('sha256');
  const visit = dir => {
    for (const name of readdirSync(dir).sort()) {
      const file = join(dir, name);
      if (statSync(file).isDirectory()) visit(file);
      else hash.update(name).update(readFileSync(file));
    }
  };
  visit(source);
  for (const name of ['建筑目录.ts', '建筑引擎.ts', '库存.ts', '基地布局.ts'])
    hash.update(readFileSync(resolve(import.meta.dirname, '../共用', name)));
  hash.update(readFileSync(fileURLToPath(import.meta.url)));
  return hash.digest('hex');
}
export function baseBundle() {
  const key = fingerprint();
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
    writeFileSync(resolve(cache, 'key'), fingerprint());
    console.log('基地全景已打包：' + statSync(output).size + ' bytes');
  });
}
