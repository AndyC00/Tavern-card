import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import test from 'node:test';
import {
  currentTasks,
  validateDecisions,
  validateDocLinks,
  validatePaths,
  validateSession,
  validateTracker,
} from './check-harness.mjs';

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
const passed = gate => ({ gate, command: 'recorded command', result: 'PASS', record: 'qa/record.md' });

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

const header = '# 会话\n\n更新日期：2026-12-20\n接续任务：A\n';
const progress =
  header + '\n## 当前状态 / Current State\n计算完成\n## 阻塞事项\n无\n## 验证证据\n本地通过\n## 下一步\n1. 验证入口\n';
const handoff = header + '\n## 当前目标\n恢复开局\n## 涉及文件\n开局页\n## 阻塞\n无\n## 下次会话\n1. 核对提交\n';
const active = [task('A', { status: 'in_progress' })];

function sessionRoot(t) {
  const root = temporaryRoot(t);
  writeFileSync(join(root, 'PROGRESS.md'), progress);
  writeFileSync(join(root, 'session-handoff.md'), handoff);
  return root;
}

test('进度和交接均拒绝空文件或纯空白', t => {
  const root = sessionRoot(t);
  assert.doesNotThrow(() => validateSession(root, active));
  for (const [file, original] of [
    ['PROGRESS.md', progress],
    ['session-handoff.md', handoff],
  ]) {
    const path = join(root, file);
    for (const content of ['', '  \n\t']) {
      writeFileSync(path, content);
      assert.throws(() => validateSession(root, active), { message: `${file} 不能为空` });
    }
    writeFileSync(path, original);
  }
});

test('进度与交接分别允许 60 和 40 行，兼容 CRLF、末尾换行和长中文行，不限字节', t => {
  const root = sessionRoot(t);
  for (const [file, original, limit] of [
    ['PROGRESS.md', progress, 60],
    ['session-handoff.md', handoff, 40],
  ]) {
    const path = join(root, file);
    const extra = limit - original.trimEnd().split('\n').length;
    const full = original.replace('# 会话', '# ' + '长'.repeat(3000) + '\n'.repeat(extra)).replaceAll('\n', '\r\n');
    writeFileSync(path, full);
    assert.doesNotThrow(() => validateSession(root, active));
    writeFileSync(path, full + '\r\n');
    assert.throws(() => validateSession(root, active), new RegExp(`最多 ${limit} 行`));
    writeFileSync(path, original.trimEnd());
    assert.doesNotThrow(() => validateSession(root, active));
  }
});

test('日期须有效且同步，接续任务必须与任务表一致，没有进行项时可交接', t => {
  const root = sessionRoot(t);
  const path = join(root, 'session-handoff.md');
  for (const date of ['2026-02-29', '2026-12-19']) {
    writeFileSync(path, handoff.replace('2026-12-20', date));
    assert.throws(() => validateSession(root, active), /日期/);
  }
  writeFileSync(path, handoff.replace('任务：A', '任务：B'));
  assert.throws(() => validateSession(root, active), /接续任务/);
  writeFileSync(path, handoff.replace('任务：A', '任务：无'));
  writeFileSync(join(root, 'PROGRESS.md'), progress.replace('任务：A', '任务：无'));
  assert.throws(() => validateSession(root, active), /接续任务/);
  assert.doesNotThrow(() => validateSession(root, [task('A', { status: 'awaiting_manual' })]));
});

test('拒绝重复追加、缺失内容及超过三项的下一步', t => {
  const root = sessionRoot(t);
  for (const content of [
    progress + progress,
    progress + '\n## 验证证据 / Verification Evidence\n旧会话',
    progress.replace('本地通过', ''),
    progress.replace('## 验证证据', '## 旧记录'),
    progress.replace('1. 验证入口', ''),
    progress + '2. B\n3. C\n4. D',
  ]) {
    writeFileSync(join(root, 'PROGRESS.md'), content);
    assert.throws(() => validateSession(root, active), /重复|验证证据|下一步/);
  }
  writeFileSync(join(root, 'PROGRESS.md'), progress + '2. B\n3. C');
  assert.doesNotThrow(() => validateSession(root, active));
  writeFileSync(join(root, 'session-handoff.md'), handoff + handoff);
  assert.throws(() => validateSession(root, active), /重复/);
});

test('允许正文交叉引用，拒绝重复决策编号', () => {
  const decisions = '- **D-021 · 2026-12-20** 已确认\n- **D-022 · 2026-12-20** 参见 D-021';
  assert.doesNotThrow(() => validateDecisions(decisions));
  assert.throws(() => validateDecisions(decisions.replace('D-022', 'D-021')), /重复.*D-021/);
});

test('长期证据不能再引用会被覆盖的进度与交接', () => {
  for (const record of ['PROGRESS.md', './progress.md', '.\\SESSION-HANDOFF.md', 'session-handoff.md']) {
    const evidence = [{ ...passed('local'), record }];
    assert.throws(() => validateTracker(state([task('A', { evidence })])), /长期证据/);
  }
});

test('按需查询只返回进行项及每个门槛的最新证据，空闲时不代选任务', () => {
  const latest = { ...passed('local'), result: 'FAIL' };
  const current = task('B', { status: 'in_progress', evidence: [passed('local'), latest] });
  const waiting = task('A', { status: 'awaiting_manual' });
  assert.deepEqual(currentTasks([waiting, current]), [{ ...current, evidence: [latest] }]);
  assert.deepEqual(currentTasks([waiting]), []);
});

test('文档迁移后拒绝失效链接，允许中文、空格、锚点与外部链接', t => {
  const root = temporaryRoot(t);
  writeFileSync(join(root, '目标 文档.md'), '# 当前行为');
  const entry = join(root, 'README.md');
  writeFileSync(entry, '[中文](<目标%20文档.md#当前行为>) [页内](#记录) [参考](https://example.com)');
  assert.doesNotThrow(() => validateDocLinks(root, ['README.md']));
  writeFileSync(entry, '[旧文档](已删除.md)');
  assert.throws(() => validateDocLinks(root, ['README.md']), /路径不存在.*已删除/);
  writeFileSync(entry, '[越界](../outside.md)');
  assert.throws(() => validateDocLinks(root, ['README.md']), /路径必须在仓库内/);
});
