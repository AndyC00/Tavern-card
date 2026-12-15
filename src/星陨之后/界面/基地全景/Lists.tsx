import React from 'react';
import {
  blueprints,
  blueprint,
  configuration,
  formatResources,
  formatAssignments,
  needsAttention,
  type FacilityRow,
  type ProjectRow,
  type RecordData,
  type Snapshot,
} from './model';
import { art } from './art';

export type Navigation = {
  query: string;
  pool: string;
  type: string;
  status: string;
  page: number;
  scroll: number;
  focus?: string;
};
export const emptyNavigation = (): Navigation => ({
  query: '',
  pool: '全部',
  type: '全部',
  status: '全部',
  page: 0,
  scroll: 0,
});
type Props = {
  snapshot: Snapshot;
  tab: string;
  facilities: FacilityRow[];
  projects: ProjectRow[];
  navigation: Navigation;
  update(value: Partial<Navigation>): void;
  select(id: string): void;
  selectProject(id: string): void;
  begin(action: RecordData): void;
  build(id: string): void;
};

/** A bounded, ordinary document list: no renderer, coordinates or hidden scene. */
export function Lists({
  snapshot,
  tab,
  facilities,
  projects,
  navigation: nav,
  update,
  select,
  selectProject,
  begin,
  build,
}: Props) {
  const readonly = Boolean(snapshot.view.只读原因 || !snapshot.view.票据);
  const filter = (value: Partial<Navigation>) => update({ ...value, page: 0, scroll: 0 });
  const rows = tab === '工程' ? projects : facilities;
  const types = new Set(rows.map(row => row.blueprint));
  const filtered = rows.filter(
    row =>
      `${row.name} ${row.id}`.toLocaleLowerCase().includes(nav.query.trim().toLocaleLowerCase()) &&
      (nav.pool === '全部' || blueprint(row.blueprint)?.池 === nav.pool) &&
      (nav.type === '全部' || row.blueprint === nav.type) &&
      (nav.status === '全部' ||
        (nav.status === '待处理'
          ? needsAttention(row)
          : row.status === nav.status || row.reasons.includes(nav.status))),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 30)),
    page = Math.min(nav.page, pages - 1);
  return (
    <>
      <div className="filters">
        <input
          type="search"
          aria-label={tab === '建造' ? '搜索建筑蓝图' : '搜索设施或工程'}
          placeholder="名称或编号…"
          value={nav.query}
          onChange={e => filter({ query: e.target.value })}
        />
        <select aria-label="筛选建筑池" value={nav.pool} onChange={e => filter({ pool: e.target.value })}>
          <option>全部</option>
          <option>基地</option>
          <option>特殊</option>
        </select>
        {tab !== '建造' && (
          <>
            <select aria-label="筛选蓝图类型" value={nav.type} onChange={e => filter({ type: e.target.value })}>
              <option value="全部">全部类型</option>
              {blueprints
                .filter(b => types.has(b.ID))
                .map(b => (
                  <option key={b.ID} value={b.ID}>
                    {b.名称}
                  </option>
                ))}
            </select>
            <select aria-label="筛选状态" value={nav.status} onChange={e => filter({ status: e.target.value })}>
              <option>全部</option>
              <option>待处理</option>
              {[...new Set([...rows.flatMap(row => [row.status, ...row.reasons]), ...(nav.status === '全部' || nav.status === '待处理' ? [] : [nav.status])])].sort().map(status => (
                <option key={status}>{status}</option>
              ))}
            </select>
          </>
        )}
      </div>
      {tab === '建造' ? (
        <div className="catalog">
          {[...blueprints]
            .sort(
              (a, b) =>
                Number(Boolean(snapshot.view.蓝图状态?.[b.ID]?.可执行)) -
                Number(Boolean(snapshot.view.蓝图状态?.[a.ID]?.可执行)),
            )
            .filter(b => (nav.pool === '全部' || b.池 === nav.pool) && b.名称.includes(nav.query))
            .map(b => {
              const cfg = configuration(b.ID, 1)!,
                available = snapshot.view.蓝图状态?.[b.ID];
              return (
                <button
                  className="blueprint-card"
                  key={b.ID}
                  data-row-id={b.ID}
                  onClick={() => {
                    update({ focus: b.ID });
                    build(b.ID);
                  }}
                >
                  <img className="building-art" src={art(b.ID, 1)} alt="" loading="lazy" />
                  <b>{b.名称}</b>
                  <span>{formatResources(Object.keys(cfg.产出).length ? cfg.产出 : cfg.效果)}</span>
                  <small>
                    {b.锁定原因 ? '尚未开放' : available?.可执行 ? '可以建设' : (available?.原因 ?? '查看条件')}
                  </small>
                </button>
              );
            })}
        </div>
      ) : (
        <>
          <button
            className={`attention ${nav.status === '待处理' ? 'active' : ''}`}
            aria-pressed={nav.status === '待处理'}
            onClick={() => filter({ status: nav.status === '待处理' ? '全部' : '待处理' })}
          >
            待处理 {rows.filter(needsAttention).length}
          </button>
          <p className="muted" role="status">
            {facilities.length} 座设施 · {projects.length} 项工程 · 匹配 {filtered.length} 项 · 第 {page + 1} / {pages}{' '}
            页
          </p>
          {filtered.slice(page * 30, (page + 1) * 30).map(row => (
            <article
              className="management-row"
              key={row.id}
              data-row-id={row.id}
              onClickCapture={() => update({ focus: row.id })}
            >
              <h3>
                {row.name}{' '}
                <small>
                  {row.id} · {row.level} 级
                </small>
              </h3>
              {tab === '设施' ? (
                <>
                  <p>
                    运营 {row.raw.投入人手 ?? 0} / {configuration(row.blueprint, row.level)?.所需人手 ?? 0} 人 ·{' '}
                    {row.status}
                  </p>
                  {'project' in row && row.project && (
                    <p>
                      关联工程：{row.project} · <button onClick={() => selectProject(row.project!)}>查看工程</button>
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p>
                    {row.raw.类型} · {row.status} · 优先级 {row.raw.优先级 ?? 0}
                  </p>
                  <p>
                    {row.raw.已完成人日} / {row.raw.总人日} 人日 · 施工 {row.raw.投入人数 ?? 0} 人 ·{' '}
                    {formatAssignments(row.raw.职业派工)}
                  </p>
                  <p>
                    预计竣工：
                    {snapshot.view.工期?.[row.id]?.预计完工日 != null
                      ? `第 ${snapshot.view.工期[row.id].预计完工日} 天日末，次日生效`
                      : snapshot.view.预测中
                        ? '核算中'
                        : '未定'}
                  </p>
                </>
              )}
              {!!row.reasons.length && <p className="danger-text">{row.reasons.join(' · ')}</p>}
              <div className="row-actions">
                {tab === '工程' ? (
                  <button disabled={readonly} onClick={() => begin({ 类型: '施工派工', 工程ID: row.id })}>
                    调整施工
                  </button>
                ) : row.status === '损坏' ? (
                  <button disabled={readonly} onClick={() => begin({ 类型: '修缮', 实例ID: row.id })}>
                    修缮
                  </button>
                ) : (
                  Boolean(configuration(row.blueprint, row.level)?.所需人手) && (
                    <button disabled={readonly} onClick={() => begin({ 类型: '派工', 实例ID: row.id })}>
                      安排运营
                    </button>
                  )
                )}
                <button onClick={() => (tab === '工程' ? selectProject(row.id) : select(row.id))}>详情</button>
              </div>
            </article>
          ))}
          {!filtered.length && <div className="notice">
            {nav.status !== '全部' && !rows.some(row => nav.status === '待处理' ? needsAttention(row) : row.status === nav.status || row.reasons.includes(nav.status))
              ? `当前已无「${nav.status}」项目。` : '暂无匹配项目。'}
            <button onClick={() => filter(emptyNavigation())}>查看全部{tab}</button>
          </div>}
          <div className="pagination">
            <button disabled={page === 0} onClick={() => update({ page: page - 1, scroll: 0 })}>
              上一页
            </button>
            <button disabled={page >= pages - 1} onClick={() => update({ page: page + 1, scroll: 0 })}>
              下一页
            </button>
          </div>
          <details>
            <summary>同型建筑批量管理</summary>
            <p className="notice">影响该类型全部符合条件对象，不是当前页或搜索结果。</p>
            <label>
              选择批量类型
              <select aria-label="批量蓝图类型" value={nav.type} onChange={e => filter({ type: e.target.value })}>
                <option value="全部">请选择类型</option>
                {blueprints
                  .filter(b => types.has(b.ID))
                  .map(b => (
                    <option value={b.ID} key={b.ID}>
                      {b.名称}
                    </option>
                  ))}
              </select>
            </label>
            {blueprints
              .filter(b => types.has(b.ID) && nav.type === b.ID)
              .map(b => (
                <section key={b.ID}>
                  <h3>{b.名称}</h3>
                  <div className="action-grid">
                    {facilities.some(row => row.blueprint === b.ID && configuration(b.ID, row.level)?.所需人手) && (
                      <button disabled={readonly} onClick={() => begin({ 类型: '批量派工', 蓝图ID: b.ID })}>
                        运营派工
                      </button>
                    )}
                    <button disabled={readonly} onClick={() => begin({ 类型: '批量施工派工', 蓝图ID: b.ID })}>
                      施工派工
                    </button>
                    {!b.唯一 && (
                      <button
                        disabled={readonly}
                        onClick={() => begin({ 类型: '批量升级', 蓝图ID: b.ID, 数量: 1, 优先级: 0 })}
                      >
                        批量升级
                      </button>
                    )}
                  </div>
                </section>
              ))}
          </details>
        </>
      )}
    </>
  );
}
