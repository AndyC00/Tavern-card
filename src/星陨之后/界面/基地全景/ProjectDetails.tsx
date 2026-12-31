import React from 'react';
import { blueprint, formatAssignments, type RecordData, type Snapshot } from './model';

export function ProjectDetails({
  project,
  snapshot,
  begin,
}: {
  project: RecordData;
  snapshot: Snapshot;
  begin(action: RecordData): void;
}) {
  const readonly = Boolean(snapshot.view.只读原因 || !snapshot.view.票据);
  const status =
    project.状态 === '暂停'
      ? '暂停'
      : !project.投入人数 || snapshot.view.工期?.[project.ID]?.首日人数 === 0
        ? '无人施工'
        : project.状态;
  return (
    <section aria-label="工程详情">
      <h3>
        {blueprint(project.蓝图ID)?.名称} · {project.ID}
      </h3>
      <p>
        {project.类型} · {status} · 优先级 {project.优先级 ?? 0}
      </p>
      <progress value={project.已完成人日} max={Math.max(1, project.总人日)} />
      <p>
        {project.已完成人日} / {project.总人日} 人日 · {project.投入人数} 人施工
      </p>
      <p>{formatAssignments(project.职业派工)}</p>
      {!project.投入人数 && <p className="notice">无人施工，工程不会自行推进。</p>}
      <p>
        预计竣工：
        {snapshot.view.工期?.[project.ID]?.预计完工日 != null
          ? `第 ${snapshot.view.工期[project.ID].预计完工日} 天日末`
          : snapshot.view.预测中
            ? '核算中'
            : '未定'}{' '}
        · 竣工次日生效
      </p>
      <div className="action-grid">
        <button disabled={readonly} onClick={() => begin({ 类型: '施工派工', 工程ID: project.ID })}>
          调整施工
        </button>
        <button
          disabled={readonly}
          onClick={() => begin({ 类型: project.状态 === '暂停' ? '复工' : '暂停', 工程ID: project.ID })}
        >
          {project.状态 === '暂停' ? '复工' : '暂停'}
        </button>
        <button disabled={readonly} onClick={() => begin({ 类型: '调序', 工程ID: project.ID, 优先级: project.优先级 })}>
          优先级
        </button>
        <button className="danger-text" disabled={readonly} onClick={() => begin({ 类型: '取消', 工程ID: project.ID })}>
          取消与退款
        </button>
      </div>
    </section>
  );
}
