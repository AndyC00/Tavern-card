import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { 导出觉醒技能参数表 } from '../共用/觉醒技能表.ts';

const 表 = 导出觉醒技能参数表();
const 目录 = resolve(dirname(fileURLToPath(import.meta.url)), '../../../qa/星陨之后');
await mkdir(目录, { recursive: true });
await writeFile(resolve(目录, '觉醒技能参数表.json'), JSON.stringify(表) + '\n');

const 节点 = [1, 4, 8, 11];
const 百分 = n => `${(n * 100).toFixed(1)}%`;
const 摘要 = ({ 已解锁, 参数: p }) => {
  if (!已解锁) return '—';
  const 项 = [`体${p.体力}灵${p.灵气}`];
  if (p.指定伤害) 项.push(`伤${百分(p.指定伤害)}`);
  if (p.指定防护) 项.push(`护${百分(p.指定防护)}`);
  if (p.指定命中) 项.push(`命中${p.指定命中 > 0 ? '+' : ''}${p.指定命中}`);
  if (p.治疗) 项.push(`治${百分(p.治疗)}`);
  if (p.破甲) 项.push(`破甲${百分(p.破甲)}`);
  if (p.吸血) 项.push(`吸血${百分(p.吸血)}`);
  if (p.自损) 项.push(`自损${百分(p.自损)}`);
  if (p.返还灵气) 项.push(`返灵${百分(p.返还灵气)}`);
  if (p.返还体力) 项.push(`返体${百分(p.返还体力)}`);
  if (p.回复体力) 项.push(`回体${百分(p.回复体力)}`);
  if (p.回复灵气) 项.push(`回灵${百分(p.回复灵气)}`);
  if (p.附加) 项.push(`${p.附加}${p.附加层}层`);
  return 项.join(' ');
};
const 行 = 表.条目.map(项 => `| ${项.编号} | ${项.名称} | ${项.系}/${项.类型} | ${项.解锁} | ${项.特性.replaceAll('|', '\u005c|')} | ${节点.map(阶 => 摘要(项.阶位[阶 - 1])).join(' | ')} |`);
const 文档 = [
  '# 觉醒技能参数表', '',
  '> 由 `node src/星陨之后/工具/导出觉醒技能参数表.mjs` 从正式目录与战斗报价自动生成；不要手改。完整十一阶数据见同目录的 JSON，本表只预览 1/4/8/11 阶。', '',
  '费用为“体/灵”体力与灵气绝对值；伤/护/治为当前单位对应能力上限的比例；未解锁用 —。普通系效果和消耗最多按十阶计算，欲系可成长到十一阶。数据是当前阶位报价，不是熟练度或副异能折价后的最终值。', '',
  '| 编号 | 名称 | 系/类型 | 解锁阶 | 机制 | 1阶 | 4阶 | 8阶 | 11阶 |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  ...行, '',
].join('\n');
await writeFile(resolve(目录, '觉醒技能参数表.md'), 文档);
process.stdout.write(`已导出 ${表.条目.length} 条技能、每项 11 档：觉醒技能参数表.json / .md\n`);
