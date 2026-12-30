import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, win32 } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const text = z.string().trim().min(1);
const gate = z.enum(['local', 'browser', 'host']);
const feature = z.strictObject({
  id: text,
  name: text,
  description: text,
  status: z.enum(['not_started', 'in_progress', 'awaiting_manual', 'blocked', 'done']),
  scope: z.array(text).min(1),
  dependencies: z.array(text),
  acceptance: z.array(text).min(1),
  required_gates: z.array(gate).min(1),
  evidence: z.array(
    z.strictObject({
      gate,
      command: text,
      result: z.enum(['PASS', 'FAIL', 'NOT_RUN']),
      record: text,
    }),
  ),
  next_step: text,
});
const tracker = z.strictObject({
  version: z.literal(1),
  project: z.literal('星陨之后'),
  features: z.array(feature).min(1),
});

const latestEvidence = item => new Map(item.evidence.map(entry => [entry.gate, entry]));

export function currentTasks(features) {
  return features
    .filter(item => item.status === 'in_progress')
    .map(item => ({ ...item, evidence: [...latestEvidence(item).values()] }));
}

// Pure validation is exported so tests can submit broken states without editing the real tracker.
export function validateTracker(input) {
  const { features } = tracker.parse(input);
  const byId = new Map(features.map(item => [item.id, item]));
  assert.equal(byId.size, features.length, '任务 ID 必须唯一');
  assert(currentTasks(features).length <= 1, '最多一个 in_progress 任务');

  for (const item of features) {
    assert.equal(new Set(item.dependencies).size, item.dependencies.length, `${item.id}: 重复依赖`);
    assert.equal(new Set(item.required_gates).size, item.required_gates.length, `${item.id}: 重复门槛`);
    for (const { record } of item.evidence) {
      assert(
        !['progress.md', 'session-handoff.md'].includes(win32.normalize(record).toLowerCase()),
        `${item.id}: 长期证据请写入对应的 QA 文档并更新 record，不能引用 ${record}`,
      );
    }
    for (const dependency of item.dependencies) {
      assert(byId.has(dependency), `${item.id}: 未知依赖 ${dependency}`);
      assert.notEqual(dependency, item.id, `${item.id}: 不可自依赖`);
    }
    if (['in_progress', 'done'].includes(item.status)) {
      assert(
        item.dependencies.every(id => byId.get(id).status === 'done'),
        `${item.id}: 依赖未完成`,
      );
    }
    if (item.status === 'done') {
      const latest = latestEvidence(item);
      assert(
        item.required_gates.every(name => latest.has(name) && latest.get(name).result === 'PASS'),
        `${item.id}: 完成项缺少门槛 PASS`,
      );
    }
  }

  const visiting = new Set();
  const visited = new Set();
  const visit = id => {
    assert(!visiting.has(id), `循环依赖: ${id}`);
    if (visited.has(id)) return;
    visiting.add(id);
    byId.get(id).dependencies.forEach(visit);
    visiting.delete(id);
    visited.add(id);
  };
  features.forEach(item => visit(item.id));
  return features;
}

export function validatePaths(root, paths) {
  for (const path of paths) {
    assert(
      !isAbsolute(path) && !/^[A-Za-z]:/.test(path) && !path.split(/[\\/]/).includes('..'),
      `路径必须在仓库内: ${path}`,
    );
    assert(existsSync(resolve(root, path)), `路径不存在: ${path}`);
  }
}

export function validateDocLinks(root, files) {
  for (const file of files) {
    const body = readFileSync(resolve(root, file), 'utf8');
    for (const [, raw] of body.matchAll(/\[[^\]\n]*\]\(([^)\n]+)\)/g)) {
      const target = raw.replace(/^<|>$/g, '').split('#')[0];
      if (!target || /^[a-z][a-z\d+.-]*:/i.test(target)) continue;
      const path = relative(root, resolve(root, dirname(file), decodeURIComponent(target)));
      validatePaths(root, [path]);
    }
  }
}

function readSnapshot(root, file, limit, headings, task) {
  const body = readFileSync(resolve(root, file), 'utf8').replace(/\r\n?/g, '\n').replace(/\n$/, '');
  assert(body.trim(), `${file} 不能为空`);
  const lines = body.split('\n');
  assert(lines.length <= limit, `${file} 最多 ${limit} 行，当前 ${lines.length} 行。覆盖旧内容，详细记录移到 QA。`);
  const field = name => {
    const entries = lines.filter(line => line.startsWith(name + '：'));
    assert.equal(entries.length, 1, `${file} 缺少或重复字段 ${name}`);
    return entries[0].slice(name.length + 1).trim();
  };
  const date = field('更新日期');
  assert(z.iso.date().safeParse(date).success, `${file} 更新日期应为有效的 YYYY-MM-DD`);
  assert.equal(field('接续任务'), task, `${file} 接续任务应为 ${task}，请核对 pnpm harness:current`);

  const sections = new Map();
  for (const block of body.split(/^## /m).slice(1)) {
    const [title, ...content] = block.split('\n');
    const name = title.split(' / ')[0].trim();
    assert(!sections.has(name), `${file} 重复章节 ${name}，请原位更新`);
    sections.set(name, content.join('\n').trim());
  }
  for (const name of headings) assert(sections.get(name), `${file} 缺少 ${name} 或内容为空`);
  const next = headings.at(-1);
  const steps = sections
    .get(next)
    .split('\n')
    .filter(line => line.trim());
  assert(
    steps.length <= 3 && steps.every(line => /^(?:\d+\.|-)\s+\S/.test(line)),
    `${file} ${next} 只写 1～3 项列表，每项一行`,
  );
  return date;
}

export function validateSession(root, features) {
  const [active] = currentTasks(features);
  const task = active ? active.id : '无';
  const progress = readSnapshot(root, 'PROGRESS.md', 60, ['当前状态', '阻塞事项', '验证证据', '下一步'], task);
  const handoff = readSnapshot(root, 'session-handoff.md', 40, ['当前目标', '涉及文件', '阻塞', '下次会话'], task);
  assert.equal(handoff, progress, '更新日期不一致，请同步覆盖进度和交接');
}

export function validateDecisions(body) {
  const ids = new Set();
  for (const [, id] of body.matchAll(/^-\s+(?:\*\*)?(D-\d+)\b/gm)) {
    assert(!ids.has(id), `DECISIONS.md 重复决策编号 ${id}，请为新决策分配独立编号`);
    ids.add(id);
  }
  assert(ids.size, 'DECISIONS.md 缺少决策编号');
}

const readTracker = root => validateTracker(JSON.parse(readFileSync(resolve(root, 'feature_list.json'), 'utf8')));

export function checkHarness(root) {
  const files = readdirSync(root);
  assert(files.includes('PROGRESS.md') && !files.includes('progress.md'), '只使用大写 PROGRESS.md');
  validatePaths(root, [
    'AGENTS.md',
    'DECISIONS.md',
    'feature_list.json',
    'init.sh',
    'Makefile',
    'docs/harness.md',
    'docs/tavern-development.md',
    'src/星陨之后/AGENTS.md',
    'qa/星陨之后/AGENTS.md',
  ]);
  const features = readTracker(root);
  validateSession(root, features);
  validateDecisions(readFileSync(resolve(root, 'DECISIONS.md'), 'utf8'));
  validatePaths(
    root,
    features.flatMap(item => [...item.scope, ...item.evidence.map(entry => entry.record)]),
  );
  const qa = 'qa/星陨之后';
  validateDocLinks(root, [
    'AGENTS.md',
    'DECISIONS.md',
    'docs/harness.md',
    'PROGRESS.md',
    'session-handoff.md',
    'README.md',
    'src/星陨之后/README.md',
    'src/星陨之后/AGENTS.md',
    'docs/建筑图标选稿/README.md',
    ...readdirSync(resolve(root, qa), { recursive: true })
      .filter(file => file.endsWith('.md') && !file.split(/[\\/]/).includes('node_modules'))
      .map(file => `${qa}/${file}`),
  ]);
  return features;
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const root = resolve(import.meta.dirname, '..');
    if (process.argv[2] === '--current') {
      const [active] = currentTasks(readTracker(root));
      console.log(active ? JSON.stringify(active, null, 2) : '无 in_progress 任务。');
    } else {
      const features = checkHarness(root);
      console.log(
        `Harness PASS: ${features.length} tasks; dependencies, scope paths and completion evidence are consistent.`,
      );
      console.log('Evidence records are declarations; real host acceptance must still be observed and reviewed.');
    }
  } catch (error) {
    console.error(error instanceof z.ZodError ? z.prettifyError(error) : error.message);
    process.exitCode = 1;
  }
}
