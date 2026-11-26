import { createHash } from 'node:crypto';
import {
  constants,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, posix, relative, resolve, sep, win32 } from 'node:path';
import { pathToFileURL } from 'node:url';
import { watch } from 'chokidar';
import { buildCard, root } from '../打包.mjs';

export function resolveDataRoot({ env = process.env, platform = process.platform, home = homedir(), readRuntime } = {}) {
  const path = platform === 'win32' ? win32 : posix;
  function absolute(value, label) {
    if (
      typeof value !== 'string' ||
      !value.trim() ||
      value.includes('\0') ||
      !path.isAbsolute(value) ||
      (platform === 'win32' && path.parse(value).root === '\\')
    ) {
      throw new Error(`${label} 必须是非空的绝对路径。`);
    }
    const normalized = path.normalize(value);
    if (normalized === path.parse(normalized).root) throw new Error(`${label} 不能是文件系统根目录。`);
    return normalized;
  }

  // The override is the data directory containing default-user, not the executable directory.
  if (env.TAURITAVERN_DATA_ROOT !== undefined) return absolute(env.TAURITAVERN_DATA_ROOT, 'TAURITAVERN_DATA_ROOT');

  let appData;
  if (platform === 'win32') appData = env.APPDATA ?? path.join(home, 'AppData', 'Roaming');
  else if (platform === 'linux') appData = env.XDG_DATA_HOME ?? path.join(home, '.local', 'share');
  else if (platform === 'darwin') appData = path.join(home, 'Library', 'Application Support');
  else throw new Error('此平台请显式设置 TAURITAVERN_DATA_ROOT。');
  const appRoot = path.join(absolute(appData, 'TauriTavern 应用数据目录'), 'com.tauritavern.client');
  const runtimeFile = path.join(appRoot, 'tauritavern-runtime.json');
  const loadRuntime = readRuntime ?? (file => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined));
  let config;
  try {
    config = loadRuntime(runtimeFile);
  } catch (error) {
    throw new Error(`无法读取 TauriTavern 运行配置：${runtimeFile}。请检查配置或显式设置 TAURITAVERN_DATA_ROOT。`, { cause: error });
  }
  if (config?.data_root) {
    throw new Error('TauriTavern 的数据目录已迁移，请将 TAURITAVERN_DATA_ROOT 设为实际数据目录（包含 default-user）。');
  }
  return path.join(appRoot, 'data');
}

function isWithin(parent, child) {
  const local = relative(parent, child);
  return local !== '..' && !local.startsWith(`..${sep}`) && !isAbsolute(local);
}

export function validateDataRoot(dataRoot) {
  dataRoot = resolveDataRoot({ env: { TAURITAVERN_DATA_ROOT: dataRoot } });
  const userData = join(dataRoot, 'default-user');
  const originals = [join(userData, 'characters', '星陨之后.png'), join(userData, 'worlds', '-星陨之后.json')];
  if (!originals.every(file => existsSync(file) && statSync(file).isFile())) {
    throw new Error(`TauriTavern 中缺少星陨之后角色卡或它的世界书：${userData}。请先导入并绑定世界书；TAURITAVERN_DATA_ROOT 应指向包含 default-user 的数据目录，而非程序目录。`);
  }
  const target = join(userData, 'extensions', 'xingyun-live');
  let existing = target;
  while (!existsSync(existing)) existing = dirname(existing);
  if (!statSync(existing).isDirectory() || !isWithin(realpathSync(userData), realpathSync(existing))) {
    throw new Error(`本地同步扩展目录必须位于用户数据目录内，不能通过符号链接指向外部：${target}`);
  }
  return { userData, originals, target };
}

export function isIgnoredSource(sourceRoot, file) {
  const local = relative(sourceRoot, file);
  return !isWithin(sourceRoot, file) || local === '导出' || local.startsWith(`导出${sep}`);
}

function hash(data) {
  return createHash('sha256').update(data).digest('hex');
}

export function startSync({ dataRoot = resolveDataRoot(), sourceRoot = root, build = buildCard, once = false } = {}) {
  // Validate the selected profile before creating backups or writing to it.
  const { originals, target } = validateDataRoot(dataRoot);
  const backup = join(sourceRoot, '导出', 'TauriTavern备份');
  mkdirSync(backup, { recursive: true });
  for (const [index, name] of ['星陨之后.png', '-星陨之后.json'].entries()) {
    try {
      copyFileSync(originals[index], join(backup, name), constants.COPYFILE_EXCL);
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
  mkdirSync(target, { recursive: true });
  function publishFile(name, data) {
    const file = join(target, name);
    const temp = `${file}.${process.pid}.tmp`;
    writeFileSync(temp, data);
    renameSync(temp, file);
  }

  let lastRevision;
  const lastAssets = new Map();
  function publish() {
    const { data } = build();
    const { character_book: worldbook, ...character } = data;
    const avatar = readFileSync(join(sourceRoot, '头像.png'));
    const revisions = {
      character: hash(JSON.stringify(character)),
      worldbook: hash(JSON.stringify(worldbook)),
      avatar: hash(avatar),
    };
    const revision = hash(JSON.stringify(revisions));
    // Extension sources are watched too; update them even if the card itself did not change.
    for (const name of ['index.js', 'manifest.json']) {
      const asset = readFileSync(join(import.meta.dirname, name));
      const digest = hash(asset);
      if (lastAssets.get(name) !== digest) {
        publishFile(name, asset);
        lastAssets.set(name, digest);
      }
    }
    if (revision === lastRevision) return;
    publishFile('avatar.png', avatar);
    publishFile('snapshot.json', JSON.stringify({ revision, character, worldbook }));
    publishFile('revision.json', JSON.stringify({ revision, ...revisions }));
    lastRevision = revision;
    console.info(`[星陨之后] 已发布 ${revision.slice(0, 8)}`);
  }

  publish();
  console.info(`[星陨之后] 数据目录：${dataRoot}`);
  if (once) return;
  let debounce;
  const watcher = watch(sourceRoot, {
    ignoreInitial: true,
    followSymlinks: false,
    ignored: file => isIgnoredSource(sourceRoot, file),
    awaitWriteFinish: { stabilityThreshold: 250, pollInterval: 80 },
  }).on('all', () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      try {
        publish();
      } catch (error) {
        console.error('[星陨之后] 发布失败，保存修正后将自动重试', error);
      }
    }, 250);
  });
  watcher.on('error', error => console.error('[星陨之后] 文件监听失败', error));
  console.info('[星陨之后] 正在监听角色卡全部源码（不含导出目录）');
  return watcher;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  startSync({ once: process.argv.includes('--once') });
}
