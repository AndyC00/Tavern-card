import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import test from 'node:test';
import { validatePaths, validateSession, validateTracker } from './check-harness.mjs';

const task = (id, overrides = {}) => ({
  id,
  name: id,
  description: '可核对的任务',
  status: 'not_started',
  scope: ['AGENTS.md'],
  dependencies: [],
  acceptance: ['行为满足要求'],
  required_gates: ['local'],
  evidence: [],
  next_step: '执行验证',
  ...overrides,
});
const state = features => ({ version: 1, project: '星陨之后', features });
const passed = gate => ({ gate, command: 'recorded command', result: 'PASS', record: 'PROGRESS.md' });

test('合法交接可包含完成项、单个进行项与等待真实验收项', () => {
  const features = validateTracker(
    state([
      task('A', { status: 'done', evidence: [passed('local')] }),
      task('B', { status: 'in_progress', dependencies: ['A'] }),
      task('C', { status: 'awaiting_manual', required_gates: ['host'] }),
    ]),
  );
  assert.equal(features.length, 3);
});

test('拒绝缺少完成条件或非法状态的任务', () => {
  assert.throws(() => validateTracker(state([task('A', { acceptance: [] })])));
  assert.throws(() => validateTracker(state([task('A', { status: 'probably-done' })])));
});

test('拒绝重复 ID、未知依赖、自依赖与循环依赖', () => {
  assert.throws(() => validateTracker(state([task('A'), task('A')])), /ID 必须唯一/);
  assert.throws(() => validateTracker(state([task('A', { dependencies: ['missing'] })])), /未知依赖/);
  assert.throws(() => validateTracker(state([task('A', { dependencies: ['A'] })])), /不可自依赖/);
  assert.throws(
    () => validateTracker(state([task('A', { dependencies: ['B'] }), task('B', { dependencies: ['A'] })])),
    /循环依赖/,
  );
});

test('拒绝多个进行项及提前启动或完成依赖未满足的任务', () => {
  assert.throws(
    () => validateTracker(state([task('A', { status: 'in_progress' }), task('B', { status: 'in_progress' })])),
    /最多一个/,
  );
  for (const status of ['in_progress', 'done']) {
    assert.throws(
      () =>
        validateTracker(state([task('A'), task('B', { status, dependencies: ['A'], evidence: [passed('local')] })])),
      /依赖未完成/,
    );
  }
});

test('本地或隔离浏览器通过不能关闭要求真实宿主验收的任务', () => {
  assert.throws(
    () =>
      validateTracker(
        state([
          task('UI', {
            status: 'done',
            required_gates: ['local', 'browser', 'host'],
            evidence: [passed('local'), passed('browser'), { ...passed('host'), result: 'NOT_RUN' }],
          }),
        ]),
      ),
    /缺少门槛 PASS/,
  );
});

test('失败或未执行结果不能复用先前 PASS，补充新 PASS 后才可完成', () => {
  for (const result of ['FAIL', 'NOT_RUN']) {
    const evidence = [passed('local'), { ...passed('local'), result }];
    assert.throws(() => validateTracker(state([task('A', { status: 'done', evidence })])), /缺少门槛 PASS/);
    assert.doesNotThrow(() =>
      validateTracker(state([task('A', { status: 'done', evidence: [...evidence, passed('local')] })])),
    );
  }
});

function temporaryRoot(t) {
  const root = mkdtempSync(join(tmpdir(), 'tavern-harness-'));
  t.after(() => {
    assert.equal(dirname(root), tmpdir());
    assert(basename(root).startsWith('tavern-harness-'));
    rmSync(root, { recursive: true, force: true });
  });
  return root;
}

test('路径必须存在于仓库内，缺失证据文件或越界路径均失败', t => {
  const root = temporaryRoot(t);
  writeFileSync(join(root, 'record.md'), 'observed result');
  assert.doesNotThrow(() => validatePaths(root, ['record.md']));
  assert.throws(() => validatePaths(root, ['missing.md']), /路径不存在/);
  for (const path of ['../outside.md', 'Z:outside.md', join(root, 'record.md')]) {
    assert.throws(() => validatePaths(root, [path]), /路径必须在仓库内/);
  }
});

test('进度和交接均拒绝空文件或纯空白', t => {
  const root = temporaryRoot(t);
  const files = ['PROGRESS.md', 'session-handoff.md'];
  for (const file of files) writeFileSync(join(root, file), '等待真实宿主验收');
  assert.doesNotThrow(() => validateSession(root));
  for (const file of files) {
    const path = join(root, file);
    for (const content of ['', '  \n\t']) {
      writeFileSync(path, content);
      assert.throws(() => validateSession(root), { message: `${file} 不能为空` });
    }
    writeFileSync(path, '等待真实宿主验收');
  }
});
