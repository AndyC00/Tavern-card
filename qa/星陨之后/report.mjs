import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validateArtifact } from './artifact.mjs';
import { variantHashes } from './variants.mjs';

const defaultPng = fileURLToPath(new URL('../../src/星陨之后/导出/星陨之后.png', import.meta.url));
export const cases = {
  'OPEN-01': '首次使用：不看攻略，能发现并完成陆知行开局',
  'OPEN-02': '表单联动、两个受限日期与可用的另一条路线',
  'OPEN-03': '保存、修改、读取；提交和连点不重复建楼',
  'OPEN-04': '中断第一幕、重试和重开聊天，不重复建楼',
  'BAG-01': '消耗一份，重开后数量保持',
  'PHONE-01': '打开手机、修改派工、重开核对',
  'COMBAT-01': '一个回合只扣费一次，重新打开不重算',
  'BLD-01': '首次发现、双池图鉴与无据点只读',
  'BLD-02': '开局方案预览、确认及防重复初始化',
  'BLD-03': '材料原子扣除与人日施工',
  'BLD-04': '派工竞争、转派、批量升级与退款',
  'BLD-05': '生产与升级生效、日账及攻城截断',
  'BLD-06': '研究、科技与有效前置',
  'BLD-07': '已开放特殊能力与鉴定传送空效果锁定',
  'BLD-08': '按单位共享仓容、溢出与领取防重',
  'BLD-09': '双路线、四种拥有者及历史提案对象',
  'BLD-10': '模型越权、公共库存保护与正常剧情',
  'BLD-11': '分支、重开、过期报价、繁忙与窄屏',
  'BLD-12': '旧档迁移、冻结及完整回退备份',
  'NEG-START': '仅故障样本：点击陆线没有开局消息',
  'NEG-BAR': '仅故障样本：有第一幕但无可用底栏',
};
const metadata = ['测试员', '测试日期', 'TauriTavern 版本', '酒馆助手版本', 'MVU 版本或构件标识'];
const fields = ['正式卡 SHA-256', 'NEG-START SHA-256', 'NEG-BAR SHA-256'];
const ids = Object.keys(cases);
const isNegative = id => id.startsWith('NEG-');
const nonempty = value => Boolean(value?.trim()) && !/^(?:—|-|待填|待填写|未知|未运行|n\/a|unknown|not run|todo)$/i.test(value.trim());

export function fingerprints(bytes) {
  const { sha256 } = validateArtifact(bytes);
  const variants = variantHashes(bytes);
  return [sha256, variants['NEG-START'], variants['NEG-BAR']];
}

export function template(hashes) {
  return ['# 星陨之后 · TauriTavern 玩家验收记录', '', '只在专用测试档中操作。参考《玩家验收》。填写每项的实际所见；别把预期复制成观察结果。',
    '正式卡：PASS / FAIL / BLOCKED / NOT RUN。故障样本：只有观察到指定故障才填 DETECTED。没有客户端、没有执行、跳过，都不能签发。失败时附截图或录像路径及最后成功的一步；勿记录密钥或私人聊天。', '',
    '目标: TauriTavern', ...metadata.map(label => `${label}: `), ...fields.map((label, i) => `${label}: ${hashes[i]}`), '',
    '| 用例 | 检查内容 | 结果 | 实际所见 / 证据（单行，不含竖线） |', '| --- | --- | --- | --- |',
    ...ids.map(id => `| ${id} | ${cases[id]} | NOT RUN | |`), ''].join('\n');
}

export function review(text, hashes) {
  const issues = [];
  const lines = text.split(/\r?\n/);
  function field(label) {
    const matches = lines.map(line => line.trim()).filter(line => line.startsWith(`${label}:`));
    if (matches.length !== 1) { issues.push(`需要唯一字段：${label}`); return ''; }
    return matches[0].slice(label.length + 1).trim();
  }
  if (field('目标') !== 'TauriTavern') issues.push('目标不是 TauriTavern');
  for (const key of metadata) {
    const value = field(key);
    if (!nonempty(value)) issues.push(`缺少：${key}`);
    else if (key === '测试日期' && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value)) issues.push('测试日期须为有效的 YYYY-MM-DD');
  }
  fields.forEach((label, i) => { if (field(label) !== hashes[i]) issues.push(`构件不匹配：${label}`); });
  const rows = lines.filter(line => line.trim().startsWith('|')).map(line => line.trim().split('|').slice(1, -1).map(x => x.trim()));
  for (const id of ids) {
    const matching = rows.filter(row => row[0] === id);
    if (matching.length !== 1 || matching[0].length !== 4) { issues.push(`${id}: 用例缺失、重复或格式错误`); continue; }
    const [, description, status, observation] = matching[0];
    if (description !== cases[id]) issues.push(`${id}: 检查内容不符`);
    if (status !== (isNegative(id) ? 'DETECTED' : 'PASS')) issues.push(`${id}: ${status || 'NOT RUN'}`);
    if (!nonempty(observation)) issues.push(`${id}: 缺少实际观察`);
  }
  return issues;
}

function main([mode, reportPath, png = defaultPng, ...extra]) {
  if (!['new', 'check'].includes(mode) || extra.length || !reportPath) {
    console.error('TauriTavern acceptance: NOT RUN. Usage: node report.mjs new|check <report.md> [candidate.png]'); return 2;
  }
  if (mode === 'check') {
    let report;
    try { report = readFileSync(reportPath, 'utf8'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; console.error('TauriTavern acceptance: NOT RUN — no tester report.'); return 2; }
    const issues = review(report, fingerprints(readFileSync(png)));
    if (issues.length) { console.error('TauriTavern acceptance: BLOCKED (not signed off)\n' + issues.join('\n')); return 1; }
    console.log('TauriTavern player sign-off: PASS (recorded tester evidence for this PNG; not a new host run).');
  } else {
    writeFileSync(reportPath, template(fingerprints(readFileSync(png))), { flag: 'wx' });
    console.log(`Created ${reportPath}; no player scenarios have been run.`);
  }
  return 0;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (error) { console.error(`QA: ${error.message}`); process.exitCode = 1; }
}
