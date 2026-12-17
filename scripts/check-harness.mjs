import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const text = z.string().trim().min(1);
const gate = z.enum(['local', 'browser', 'host', 'release']);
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

// Pure validation is exported so tests can submit broken states without editing the real tracker.
export function validateTracker(input) {
  const { features } = tracker.parse(input);
  const byId = new Map(features.map(item => [item.id, item]));
  assert.equal(byId.size, features.length, '任务 ID 必须唯一');
  assert(features.filter(item => item.status === 'in_progress').length <= 1, '最多一个 in_progress 任务');

  for (const item of features) {
    assert.equal(new Set(item.dependencies).size, item.dependencies.length, `${item.id}: 重复依赖`);
    assert.equal(new Set(item.required_gates).size, item.required_gates.length, `${item.id}: 重复门槛`);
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
      const latest = new Map(item.evidence.map(entry => [entry.gate, entry.result]));
      assert(
        item.required_gates.every(name => latest.get(name) === 'PASS'),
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

export function validateSession(root) {
  for (const file of ['PROGRESS.md', 'session-handoff.md']) {
    assert(readFileSync(resolve(root, file), 'utf8').trim(), `${file} 不能为空`);
  }
}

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
  validateSession(root);
  const features = validateTracker(JSON.parse(readFileSync(resolve(root, 'feature_list.json'), 'utf8')));
  validatePaths(
    root,
    features.flatMap(item => [...item.scope, ...item.evidence.map(entry => entry.record)]),
  );
  return features;
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const features = checkHarness(resolve(import.meta.dirname, '..'));
    console.log(
      `Harness PASS: ${features.length} tasks; dependencies, scope paths and completion evidence are consistent.`,
    );
    console.log('Evidence records are declarations; real host acceptance must still be observed and reviewed.');
  } catch (error) {
    console.error(error instanceof z.ZodError ? z.prettifyError(error) : error.message);
    process.exitCode = 1;
  }
}
