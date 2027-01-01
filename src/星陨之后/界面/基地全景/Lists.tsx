import React from 'react';
import {
  blueprints,
  blueprint,
  configuration,
  formatMaterials,
  formatResources,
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
  filtersOpen?: boolean;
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
  suggest(action: RecordData): void;
  begin(action: RecordData): void;
  build(id: string): void;
};

function matchesStatus(row: FacilityRow | ProjectRow, status: string) {
  return (
    status === '全部' ||
    (status === '待处理' ? needsAttention(row) : row.status === status || row.reasons.includes(status))
  );
}

function facilityOutput({ 产出 = {} }: RecordData = {}) {
  return Object.keys(产出).length > 0 ? `预计日产 ${formatResources(产出)}` : '';
}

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
  suggest,
  build,
}: Props) {
  const readonly = Boolean(snapshot.view.只读原因 || !snapshot.view.票据);
  const { filtersOpen = false } = nav;
  const { 设施运行预测 = {} } = snapshot.view;
  const filter = (value: Partial<Navigation>) => update({ page: 0, scroll: 0, focus: undefined, ...value });
  const query = nav.query.trim().toLocaleLowerCase();
  const rows = tab === '工程' ? projects : facilities;
  const types = new Set(rows.map(row => row.blueprint));
  const choices = blueprints.filter(b => types.has(b.ID));
  const statuses = new Set(rows.flatMap(row => [row.status, ...row.reasons]));
  if (nav.status !== '全部' && nav.status !== '待处理') statuses.add(nav.status);
  const statusOf = (r: FacilityRow | ProjectRow) => (r.status === '暂停' ? '暂停' : (r.reasons[0] ?? r.status));
  const filtered = rows.filter(
    row =>
      `${row.name} ${row.id}`.toLocaleLowerCase().includes(query) &&
      (nav.pool === '全部' || blueprint(row.blueprint)?.池 === nav.pool) &&
      (nav.type === '全部' || row.blueprint === nav.type) &&
      matchesStatus(row, nav.status),
  );
  const order = ['缺员', '缺耗材', '损坏', '无人施工', '暂停', '次日生效'];
  const rank = (x: string) => (order.includes(x) ? order.indexOf(x) : order.length);
  filtered.sort((a, b) => rank(statusOf(a)) - rank(statusOf(b)) || statusOf(a).localeCompare(statusOf(b)));
  const pages = Math.max(1, Math.ceil(filtered.length / 30)),
    page = Math.min(nav.page, pages - 1);
  const groups = ['可以建造', '缺少物资', '缺少前置', '已建或在建', '尚未开放', '查看条件'];
  const category = (id: string) => {
    const value = snapshot.view.蓝图状态?.[id];
    return value?.可执行 ? groups[0] : (value?.受限类别 ?? groups[5]);
  };
  const catalog =
    tab === '建造'
      ? blueprints
          .filter(
            b => (nav.pool === '全部' || b.池 === nav.pool) && `${b.名称} ${b.ID}`.toLocaleLowerCase().includes(query),
          )
          .sort((a, b) => groups.indexOf(category(a.ID)) - groups.indexOf(category(b.ID)))
      : [];
  const sections = tab === '建造' ? catalog.map(b => category(b.ID)) : filtered.map(statusOf);
  const sectionNames = [...new Set(sections)];
  const jump = React.useRef('');
  const list = React.useRef<HTMLDivElement>(null);
  const locate = () => {
    const target = Array.from(list.current!.querySelectorAll<HTMLElement>('[data-group]')).find(
      el => el.dataset.group === jump.current,
    );
    if (target) {
      target.focus({ preventScroll: true });
      list.current!.parentElement!.scrollTop +=
        target.getBoundingClientRect().top - list.current!.parentElement!.getBoundingClientRect().top;
      jump.current = '';
    }
  };
  React.useLayoutEffect(() => {
    if (jump.current) {
      const frame = requestAnimationFrame(locate);
      return () => cancelAnimationFrame(frame);
    }
  }, [page]);
  const heading = (i: number) =>
    (tab !== '建造' && i % 30 === 0) || sections[i] !== sections[i - 1] ? (
      <h3 className="book-group" tabIndex={-1} data-group={sections[i]}>
        <span aria-hidden="true">{String(sectionNames.indexOf(sections[i]) + 1).padStart(2, '0')}</span> {sections[i]}
      </h3>
    ) : null;
  const activeFilters = [nav.pool, nav.type, nav.status].filter(value => value !== '全部' && value !== '待处理');
  return (
    <div className="management-list" ref={list}>
      <div className="filters">
        <input
          type="search"
          aria-label={tab === '建造' ? '搜索建筑蓝图' : '搜索设施或工程'}
          placeholder="名称或编号"
          value={nav.query}
          onChange={e => filter({ query: e.target.value })}
        />
        {tab !== '建造' && (
          <button
            className={`attention ${nav.status === '待处理' ? 'active' : ''}`}
            aria-pressed={nav.status === '待处理'}
            onClick={() => filter({ status: nav.status === '待处理' ? '全部' : '待处理' })}
          >
            待处理 {rows.filter(needsAttention).length}
          </button>
        )}
        <button
          className="filter-toggle"
          aria-expanded={filtersOpen}
          onClick={() => update({ filtersOpen: !filtersOpen })}
        >
          筛选
        </button>
      </div>
      {filtersOpen ? (
        <div className="list-selects">
          <select aria-label="筛选建筑池" value={nav.pool} onChange={e => filter({ pool: e.target.value })}>
            <option value="全部">全部分区</option>
            <option>基地</option>
            <option>特殊</option>
          </select>
          {tab !== '建造' && (
            <>
              <select aria-label="筛选蓝图类型" value={nav.type} onChange={e => filter({ type: e.target.value })}>
                <option value="全部">全部类型</option>
                {choices.map(b => (
                  <option key={b.ID} value={b.ID}>
                    {b.名称}
                  </option>
                ))}
              </select>
              <select aria-label="筛选状态" value={nav.status} onChange={e => filter({ status: e.target.value })}>
                <option value="全部">全部状态</option>
                <option>待处理</option>
                {[...statuses].sort().map(status => (
                  <option key={status}>{status}</option>
                ))}
              </select>
            </>
          )}
        </div>
      ) : (
        activeFilters.length > 0 && (
          <div className="list-chips">
            {nav.pool !== '全部' && <button onClick={() => filter({ pool: '全部' })}>{nav.pool} ×</button>}
            {nav.type !== '全部' && (
              <button onClick={() => filter({ type: '全部' })}>{blueprint(nav.type).名称} ×</button>
            )}
            {nav.status !== '全部' && nav.status !== '待处理' && (
              <button onClick={() => filter({ status: '全部' })}>{nav.status} ×</button>
            )}
          </div>
        )
      )}
      <div className="book-jump">
        {sectionNames.map(name => (
          <button
            key={name}
            onClick={() => {
              jump.current = name;
              const p = tab === '建造' ? 0 : Math.floor(sections.indexOf(name) / 30);
              if (page === p) locate();
              else filter({ page: p });
            }}
          >
            {name} {sections.filter(x => x === name).length}
          </button>
        ))}
      </div>
      {tab === '建造' ? (
        <div className="catalog">
          {catalog.length === 0 && (
            <div className="notice">
              暂无匹配蓝图。<button onClick={() => filter(emptyNavigation())}>查看全部蓝图</button>
            </div>
          )}
          {catalog.map((b, i) => {
            const cfg = configuration(b.ID, 1)!,
              available = snapshot.view.蓝图状态?.[b.ID];
            return (
              <React.Fragment key={b.ID}>
                {heading(i)}
                <button
                  className="blueprint-card"
                  key={b.ID}
                  data-row-id={b.ID}
                  onClick={() => {
                    update({ focus: b.ID });
                    if (category(b.ID) === '已建或在建') {
                      const owned = facilities.find(x => x.blueprint === b.ID);
                      if (owned) select(owned.id);
                      else selectProject(projects.find(x => x.blueprint === b.ID)!.id);
                    } else build(b.ID);
                  }}
                >
                  <img className="building-art" src={art(b.ID, 1)} alt="" loading="lazy" />
                  <b>{b.名称}</b>
                  <span className="blueprint-cost">
                    {formatMaterials(cfg.材料)} · {cfg.总人日} 人日
                  </span>
                  <span>
                    {Object.keys(cfg.产出).length
                      ? `满员日产 ${formatResources(cfg.产出)}`
                      : `能力 ${formatResources(cfg.效果)}`}
                  </span>
                  <small className={available?.可执行 ? 'build-ready' : 'build-locked'} data-reason={category(b.ID)}>
                    {b.锁定原因
                      ? '尚未开放'
                      : available?.可执行
                        ? '建造 ›'
                        : category(b.ID) === '缺少物资'
                          ? available.原因
                              .split(/(\d+(?:\.\d+)?)/)
                              .map((text: string, i: number) => (i % 2 ? <strong key={i}>{text}</strong> : text))
                          : (available?.原因 ?? '查看条件')}
                  </small>
                </button>
              </React.Fragment>
            );
          })}
        </div>
      ) : (
        <>
          <details className="list-batch">
            <summary>
              <span>同型建筑批量管理</span>
              <small>
                {filtered.length === rows.length ? `全部 ${rows.length}` : `匹配 ${filtered.length} / ${rows.length}`}
              </small>
            </summary>
            <p className="notice">影响该类型全部符合条件对象，不是当前页或搜索结果。</p>
            <label>
              选择批量类型
              <select aria-label="批量蓝图类型" value={nav.type} onChange={e => filter({ type: e.target.value })}>
                <option value="全部">请选择类型</option>
                {choices.map(b => (
                  <option value={b.ID} key={b.ID}>
                    {b.名称}
                  </option>
                ))}
              </select>
            </label>
            {choices
              .filter(b => nav.type === b.ID)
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
          {filtered.slice(page * 30, (page + 1) * 30).map((row, i) => {
            const { 所需人手 = 0, 效果 = {} } = configuration(row.blueprint, row.level) ?? {};
            const state = statusOf(row);
            return (
              <React.Fragment key={row.id}>
                {heading(page * 30 + i)}
                <article
                  className="management-row"
                  key={row.id}
                  data-row-id={row.id}
                  onClickCapture={() => update({ focus: row.id })}
                >
                  <img className="building-art" src={art(row.blueprint, row.level)} alt="" loading="lazy" />
                  <div className="row-info">
                    <h3>
                      {row.name} <small>{row.level} 级</small>
                    </h3>
                    <p className="row-state">
                      {row.id} · <span className={needsAttention(row) ? 'danger-text' : ''}>{state}</span>
                    </p>
                    {tab === '设施' ? (
                      <p>{所需人手 ? `运营 ${row.raw.投入人手 ?? 0}/${所需人手} 人` : formatResources(效果)}</p>
                    ) : (
                      <p>
                        {row.raw.类型} · {row.raw.已完成人日} / {row.raw.总人日} 人日 · 已派 {row.raw.投入人数 ?? 0} 人
                      </p>
                    )}
                    {tab === '设施' && row.status === '运行' && <p>{facilityOutput(设施运行预测[row.id])}</p>}
                  </div>
                  <div className="row-actions">
                    {tab === '工程' ? (
                      <>
                        {state === '暂停' && (
                          <button disabled={readonly} onClick={() => begin({ 类型: '复工', 工程ID: row.id })}>
                            复工
                          </button>
                        )}
                        <button
                          disabled={readonly}
                          aria-label={state === '无人施工' ? '预览施工派工' : undefined}
                          onClick={() => (state === '无人施工' ? suggest : begin)({ 类型: '施工派工', 工程ID: row.id })}
                        >
                          {state === '无人施工' ? '预览派工' : '调整施工'}
                        </button>
                      </>
                    ) : row.status === '损坏' && !('project' in row && row.project) ? (
                      <button disabled={readonly} onClick={() => begin({ 类型: '修缮', 实例ID: row.id })}>
                        修缮
                      </button>
                    ) : (
                      Boolean(所需人手) && (
                        <button
                          disabled={readonly}
                          aria-label={state === '缺员' ? '预览运营派工' : undefined}
                          onClick={() => (state === '缺员' ? suggest : begin)({ 类型: '派工', 实例ID: row.id })}
                        >
                          {state === '缺员' ? '预览派工' : '安排运营'}
                        </button>
                      )
                    )}
                    <button
                      className="row-detail"
                      aria-label="详情"
                      onClick={() => (tab === '工程' ? selectProject(row.id) : select(row.id))}
                    />
                  </div>
                  {tab === '工程' && 'instance' in row && (
                    <div className="row-progress">
                      <span>{Math.floor(row.progress * 100)}%</span>
                      <progress aria-label={`${row.name}施工进度`} value={row.progress} max="1" />
                      <p>
                        预计竣工：
                        {snapshot.view.工期?.[row.id]?.预计完工日 != null
                          ? `第 ${snapshot.view.工期[row.id].预计完工日} 天日末，次日生效`
                          : snapshot.view.预测中
                            ? '核算中'
                            : '未定'}
                      </p>
                    </div>
                  )}
                  {'project' in row && row.project && (
                    <button className="row-project" onClick={() => selectProject(row.project!)}>
                      关联工程：{row.project} · 查看工程
                    </button>
                  )}
                </article>
              </React.Fragment>
            );
          })}
          {!filtered.length && (
            <div className="notice">
              {nav.status !== '全部' && !rows.some(row => matchesStatus(row, nav.status))
                ? `当前已无「${nav.status}」项目。`
                : '暂无匹配项目。'}
              <button onClick={() => filter(emptyNavigation())}>查看全部{tab}</button>
            </div>
          )}
          <p className="muted" role="status">
            {facilities.length} 座设施 · {projects.length} 项工程 · 匹配 {filtered.length} 项 · 第 {page + 1} / {pages}{' '}
            页
          </p>
          {pages > 1 && (
            <div className="pagination">
              <button disabled={page === 0} onClick={() => filter({ page: page - 1 })}>
                上一页
              </button>
              <button disabled={page >= pages - 1} onClick={() => filter({ page: page + 1 })}>
                下一页
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
