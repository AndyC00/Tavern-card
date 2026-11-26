import { createHash } from 'node:crypto';
import { constants, copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { watch } from 'chokidar';
import { buildCard, root } from '../打包.mjs';

const appRoot = join(process.env.APPDATA, 'com.tauritavern.client');
const dataRoot = join(appRoot, 'data');
const userData = join(dataRoot, 'default-user');
const target = join(userData, 'extensions', 'xingyun-live');
const backup = join(root, '导出', 'TauriTavern备份');

if (existsSync(join(appRoot, 'tauritavern-runtime.json'))) {
  const config = JSON.parse(readFileSync(join(appRoot, 'tauritavern-runtime.json'), 'utf8'));
  if (config.data_root) throw new Error('TauriTavern 的数据目录已迁移，请更新监听脚本中的 dataRoot。');
}

const cardName = '星陨之后.png';
const bookName = '-星陨之后';
const originals = [join(userData, 'characters', cardName), join(userData, 'worlds', `${bookName}.json`)];
if (!originals.every(existsSync)) throw new Error('TauriTavern 中缺少星陨之后角色卡或它的世界书。');

function backupOriginals() {
  mkdirSync(backup, { recursive: true });
  for (const [index, name] of [cardName, `${bookName}.json`].entries()) {
    try {
      copyFileSync(originals[index], join(backup, name), constants.COPYFILE_EXCL);
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
}

function publishFile(name, data) {
  const file = join(target, name);
  const temp = `${file}.${process.pid}.tmp`;
  writeFileSync(temp, data);
  renameSync(temp, file);
}

function hash(data) {
  return createHash('sha256').update(data).digest('hex');
}

let lastRevision;
function publish() {
  const { data } = buildCard();
  const { character_book: worldbook, ...character } = data;
  const avatar = readFileSync(join(root, '头像.png'));
  const revisions = {
    character: hash(JSON.stringify(character)),
    worldbook: hash(JSON.stringify(worldbook)),
    avatar: hash(avatar),
  };
  const revision = hash(JSON.stringify(revisions));
  if (revision === lastRevision) return;

  publishFile('avatar.png', avatar);
  publishFile('snapshot.json', JSON.stringify({ revision, character, worldbook }));
  publishFile('revision.json', JSON.stringify({ revision, ...revisions }));
  lastRevision = revision;
  console.info(`[星陨之后] 已发布 ${revision.slice(0, 8)}`);
}

backupOriginals();
mkdirSync(target, { recursive: true });
for (const file of ['index.js', 'manifest.json']) {
  publishFile(file, readFileSync(join(import.meta.dirname, file)));
}
publish();

if (!process.argv.includes('--once')) {
  const sourceDirs = ['世界书', '共用', '正则', '界面', '第一条消息', '脚本'];
  const files = ['index.yaml', 'schema.ts', '头像.png', ...sourceDirs].map(path => join(root, path));
  let debounce;
  watch(files, { ignoreInitial: true, awaitWriteFinish: { stabilityThreshold: 250, pollInterval: 80 } }).on(
    'all',
    () => {
      clearTimeout(debounce);
      debounce = setTimeout(() => {
        try {
          publish();
        } catch (error) {
          console.error('[星陨之后] 发布失败，保存修正后将自动重试', error);
        }
      }, 250);
    },
  );
  console.info('[星陨之后] 正在监听角色卡源码');
}
