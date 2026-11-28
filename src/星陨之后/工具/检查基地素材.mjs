import { readFile, stat, mkdir, writeFile } from 'node:fs/promises';
import { resolve, relative, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { 建筑蓝图表, 建筑等级配置 } from '../共用/建筑目录.ts';

const directory = resolve(import.meta.dirname, '../界面/基地全景');
const style =
  '写实手绘废土游戏建筑插画；旧木、帆布、锈铁与低饱和卡其色，温暖灯光。三分之四等距俯视，完整建筑居中，四周留白，透明背景，无文字、无水印、无边框、无人。';

export async function inspectBaseAssets() {
  const manifest = JSON.parse(await readFile(resolve(directory, 'assets.json'), 'utf8'));
  const expected = 建筑蓝图表.flatMap(blueprint =>
    Array.from({ length: blueprint.最大等级 }, (_, index) => {
      const level = index + 1,
        config = 建筑等级配置(blueprint.ID, level);
      return {
        key: `${blueprint.ID}:${level}`,
        blueprint: blueprint.ID,
        name: blueprint.名称,
        level,
        prompt: `${style}独立绘制「${blueprint.名称}」第 ${level}/${blueprint.最大等级} 级建筑。每级应有清晰的结构与设施差异，升级通过扩建、增加工位或设备体现，不能只换颜色。用途：${JSON.stringify({ 产出: config.产出, 能力: config.效果 })}。`,
      };
    }),
  );
  const expectedKeys = new Set(expected.map(item => item.key)),
    paths = new Set(),
    hashes = new Map(),
    errors = [];
  for (const [key, path] of Object.entries(manifest)) {
    if (!expectedKeys.has(key)) errors.push(`未知素材键：${key}`);
    if (paths.has(path)) errors.push(`等级插画重复引用：${key} / ${path}`);
    paths.add(path);
    const local = relative(directory, resolve(directory, String(path)));
    if (isAbsolute(local) || local.startsWith('..')) {
      errors.push(`素材不在项目内：${key}`);
      continue;
    }
    try {
      const info = await stat(resolve(directory, path));
      if (!info.isFile() || info.size === 0) errors.push(`素材为空：${key}`);
      else {
        const digest = createHash('sha256').update(await readFile(resolve(directory, path))).digest('hex');
        if (hashes.has(digest)) errors.push(`等级插画内容重复：${key} / ${hashes.get(digest)}`);
        hashes.set(digest, key);
      }
    } catch {
      errors.push(`素材文件缺失：${key}`);
    }
  }
  const missing = expected.filter(item => !manifest[item.key]);
  return {
    status: !missing.length && !errors.length ? 'PASS' : 'INCOMPLETE',
    required: expected.length,
    supplied: expected.length - missing.length,
    missing,
    errors,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const report = await inspectBaseAssets();
  const out = resolve(import.meta.dirname, '../../../qa-local/base-panorama');
  await mkdir(out, { recursive: true });
  await writeFile(resolve(out, 'assets.json'), JSON.stringify(report, null, 2));
  console.log(
    `基地插画：${report.supplied}/${report.required}；缺失 ${report.missing.length}；错误 ${report.errors.length}`,
  );
  if (report.errors.length) console.error(report.errors.join('\n'));
  if (report.status !== 'PASS') process.exitCode = 1;
}
