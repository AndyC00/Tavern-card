import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Scene, art, type Camera } from './Scene';
import {
  blueprints,
  blueprint,
  configuration,
  formatMaterials,
  formatResources,
  needsAttention,
  materialStock,
  sceneItems,
  allowedWorkers,
  availableWorkers,
  assignmentTotal,
  constructionAction,
  existingAssignments,
  formatAssignments,
  mergeAssignments,
  migrationAssignments,
  migrationWorkerSnapshot,
  migrationNeeded,
  workerKeys,
  workerActions,
  withAssignments,
  validateAction,
  type RecordData,
  type Snapshot,
} from './model';

export type Bridge = {
  snapshot(): Snapshot;
  subscribe(fn: () => void): () => void;
  preview(action: RecordData): Promise<RecordData>;
  commit(ticket: RecordData, action: RecordData, revision: string): Promise<RecordData>;
  close(): void;
  remember(value: { camera: Camera; selected?: string; tab: string }): void;
  restore(): { camera: Camera; selected?: string; tab: string } | undefined;
};
const signed = (n: number) => `${n > 0 ? '+' : ''}${n}`;
function RecordPages({
  rows,
  label,
  children,
  size = 20,
}: {
  rows: RecordData[];
  label: string;
  children(row: RecordData): React.ReactNode;
  size?: number;
}) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(rows.length / size)),
    current = Math.min(page, pages - 1);
  return (
    <section aria-label={label}>
      <p className="muted">
        {label} · {rows.length} 条{pages > 1 ? ` · 第 ${current + 1} / ${pages} 页` : ''}
      </p>
      {rows.slice(current * size, (current + 1) * size).map((row, index) => (
        <React.Fragment key={row.ID ?? current * size + index}>{children(row)}</React.Fragment>
      ))}
      {pages > 1 && (
        <div className="pagination">
          <button aria-label={`${label}上一页`} disabled={current === 0} onClick={() => setPage(current - 1)}>
            上一页
          </button>
          <button aria-label={`${label}下一页`} disabled={current === pages - 1} onClick={() => setPage(current + 1)}>
            下一页
          </button>
        </div>
      )}
    </section>
  );
}
function Picture({ id, level = 1 }: { id: string; level?: number }) {
  const url = art(id, level);
  return url ? (
    <img className="building-art" src={url} alt="" />
  ) : (
    <div className="art-missing" aria-label="插画暂不可用">
      {blueprint(id)?.名称?.slice(0, 1) ?? '筑'}
    </div>
  );
}
function NumberField({
  label,
  value,
  max,
  onChange,
  min = 0,
}: {
  label: string;
  value: number | string;
  max?: number;
  min?: number;
  onChange(value: number | string): void;
}) {
  return (
    <label className="number-field">
      <span>{label}</span>
      <span className="stepper">
        <button
          type="button"
          aria-label={`减少${label}`}
          disabled={Number(value) <= min}
          onClick={() => onChange(Math.max(min, Number(value || 0) - 1))}
        >
          −
        </button>
        <input
          aria-label={label}
          inputMode="numeric"
          type="number"
          step="1"
          min={min}
          max={max}
          value={value}
          onChange={event => onChange(event.target.value === '' ? '' : Number(event.target.value))}
        />
        <button
          type="button"
          aria-label={`增加${label}`}
          disabled={max !== undefined && Number(value) >= max}
          onClick={() => onChange(Math.min(max ?? Number.MAX_SAFE_INTEGER, Number(value || 0) + 1))}
        >
          ＋
        </button>
      </span>
    </label>
  );
}
function ResourceRows({ rows }: { rows: RecordData[] }) {
  return (
    <div className="resource-rows">
      {rows.map((row, i) => (
        <div key={row.资源ID ?? i}>
          <b>{row.名称 ?? row.资源ID}</b>
          <span>
            {row.库存 !== undefined && `库存 ${row.库存} · `}
            {signed(row.净额 ?? 0)} {row.单位 ?? '份'}/日
          </span>
        </div>
      ))}
    </div>
  );
}
function MoraleForecast({ value }: { value?: RecordData }) {
  if (!value) return null;
  return (
    <section className="morale-forecast" aria-label="民心预测">
      <h3>下次跨日民心预测</h3>
      <p>基础变化 {signed(value.基础变化 ?? 0)} · 经营奖励 {signed(value.经营奖励 ?? 0)} · 预计民心 {value.预计民心}</p>
      <p className="muted">{Array.isArray(value.说明) ? value.说明.join('；') : value.说明}</p>
    </section>
  );
}
function WorkerFields({ snapshot, value, onChange, keys = workerKeys, existing = {}, transfer = {}, capacity, label = '职业派工' }: {
  snapshot: Snapshot;
  value: RecordData;
  onChange(value: RecordData): void;
  keys?: readonly string[];
  existing?: RecordData;
  transfer?: RecordData;
  capacity?: RecordData;
  label?: string;
}) {
  const available = capacity ?? availableWorkers(snapshot, existing, transfer);
  return (
    <section className="worker-fields" aria-label={label}>
      <h3>{label} · 合计 {assignmentTotal(value) || 0} 人</h3>
      <p className="muted">这里只安排职业来源，不修改职业总人数；职业人口请在手动编辑中配置。女仆、妓女、陪酒女仅限女性。</p>
      {keys.map(key => {
        const pool = snapshot.view.劳动力?.职业?.[key] ?? {};
        const free = Number(available[key] ?? 0), count = Number(value[key] ?? 0);
        return (
          <div className="worker-row" key={key}>
            <NumberField label={`${key}${['女仆', '妓女', '陪酒女'].includes(key) ? '（女性限定）' : ''}`} value={value[key] ?? 0} max={free}
              onChange={count => onChange({ ...value, [key]: count })} />
            <small>总量 {pool.总量 ?? 0} · 运营 {pool.运营占用 ?? 0} · 施工 {pool.施工占用 ?? 0} · 本次可派 {free}
              {Number(existing[key]) > 0 ? `（含本目标原派 ${existing[key]}）` : ''}</small>
            {count > free && <p className="danger-text" role="alert">{key}不足 {count - free} 人：已被其他运营或施工占用，或职业人口不足。请调整职业来源。</p>}
          </div>
        );
      })}
      {!keys.length && <p className="muted">此设施无需运营派工。</p>}
    </section>
  );
}
function LaborSummary({ value }: { value?: RecordData }) {
  if (!value) return null;
  return <section aria-label="职业人手去向">
    <p>总人口 {value.总人口 ?? 0} · 可用人数 {value.可用人数 ?? 0} · 运营 {value.运营已派人数 ?? 0} · 施工 {value.施工已派人数 ?? 0} · 施工可用 {value.施工可用人数 ?? 0}</p>
    <div className="labor-summary">{workerKeys.map(key => <p key={key}><b>{key}</b><span>总量 {value.职业?.[key]?.总量 ?? 0} · 运营 {value.职业?.[key]?.运营占用 ?? 0} · 施工 {value.职业?.[key]?.施工占用 ?? 0} · 可派 {value.职业?.[key]?.可派 ?? 0}</span></p>)}</div>
  </section>;
}
function Quote({ value, action }: { value: RecordData; action: RecordData }) {
  return (
    <div className="quote">
      {value.原因 && (
        <p className="notice danger" role="alert">
          {value.原因}
        </p>
      )}
      {value.项目 && (
        <section>
          <h3>确认后登记</h3>
          {value.项目.map((item: RecordData) => (
            <p key={item.蓝图ID}>
              {item.名称} · {item.等级} 级 × {item.数量}
            </p>
          ))}
          <p className="muted">
            运营需求 {value.人手} 人 / 据点人口 {value.人口} 人
          </p>
          <ResourceRows rows={value.收支?.资源 ?? []} />
        </section>
      )}
      {(value.材料?.length > 0 || value.退款?.length > 0) && (
        <div className="quote-facts">
          <span>{value.退款 ? '退回物资' : '本次花费'}</span>
          <b>{formatMaterials(value.退款 ?? value.材料)}</b>
        </div>
      )}
      {value.投入人数 !== undefined && (
        <div className="quote-facts">
          <span>{['派工', '批量派工'].includes(action.类型) ? '运营人手' : '施工人手'}</span>
          <b>
            {value.投入人数} 人{value.预计实到人数 !== undefined ? ` · 预计实到 ${value.预计实到人数}` : ''}
          </b>
        </div>
      )}
      {action.职业派工 && <p>本次职业来源：{formatAssignments(action.职业派工)}</p>}
      {action.转派 && <p>从{blueprint(action.转派.蓝图ID)?.名称}转出：{formatAssignments(action.转派.职业派工)}</p>}
      <MoraleForecast value={value.收支?.民心预测 ?? value.民心预测} />
      {value.即时收支变化?.map((row: RecordData) => (
        <div className="quote-facts" key={row.资源ID}>
          <span>{row.名称 ?? row.资源ID} 日净额</span>
          <b>
            {signed(row.操作前)} → {signed(row.操作后)} {row.单位}
            <small>按操作后的派工与供给预测</small>
          </b>
        </div>
      ))}
      {value.总人日 > 0 && (
        <div className="quote-facts">
          <span>预计竣工</span>
          <b>
            {value.预计完工日 != null ? `第 ${value.预计完工日} 天日末` : '未定'}
            <small>竣工次日生效 · 共 {value.总人日} 人日</small>
          </b>
        </div>
      )}
      {value.投入人数 === 0 && value.总人日 > 0 && <p className="notice">尚未安排施工人员，工程不会自行推进。</p>}
      {value.库存变化?.map((row: RecordData, i: number) => (
        <div className="quote-facts" key={i}>
          <span>{row.名称}</span>
          <b>
            {row.扣前} → {row.扣后} {row.单位}
          </b>
        </div>
      ))}
      {value.生产损失?.map((row: RecordData, i: number) => (
        <p className="notice danger" key={i}>
          产出影响：{row.资源ID} 日产减少 {row.数量} {row.单位}
        </p>
      ))}
      {Object.values(value.缺口 ?? {}).some(x => Number(x) > 0) && (
        <p className="notice danger">竣工前预计缺口：{formatResources(value.缺口)}</p>
      )}
      {value.完工后收支 && (
        <details>
          <summary>查看操作后的预计收支</summary>
          <ResourceRows rows={value.完工后收支} />
          <p className="muted">新增设施尚未派运营人员。预测受人口、民心、供给和未来事件影响。</p>
        </details>
      )}
      {value.满员运营假设 && (
        <details>
          <summary>如果完工后安排满员运营</summary>
          <p>需要 {value.满员运营假设.所需人手} 人；本次不会自动派工。</p>
          <ResourceRows rows={value.满员运营假设.资源} />
        </details>
      )}
      {value.目标?.length > 0 && (
        <details>
          <summary>本次影响 {value.目标.length} 座</summary>
          {value.目标.map((x: RecordData) => (
            <p key={x.实例ID}>
              {x.名称} · {x.原等级} → {x.目标等级} 级
            </p>
          ))}
        </details>
      )}
      {value.迁移 && (
        <details open>
          <summary>核对迁移内容</summary>
          {value.迁移.职业改名?.map((item: RecordData, index: number) => <p key={`rename:${index}`}>职业改名：{item.旧名} → {item.新名} · {item.人数} 人（不增加人口）</p>)}
          <h3>设施 · {value.迁移.建筑?.length ?? 0} 座</h3>
          {value.迁移.建筑?.map((item: RecordData) => (
            <p key={item.ID ?? `${item.表}:${item.键}`}>
              {item.名称} · {item.等级 ?? '未知'} 级 · {item.蓝图ID ? '登记为独立建筑' : '保留旧资料，暂停运营'}
              {item.职业派工 && ` · ${formatAssignments(item.职业派工)}`}
            </p>
          ))}
          <h3>工程 · {value.迁移.工程?.length ?? 0} 项</h3>
          {value.迁移.工程?.map((item: RecordData) => (
            <p key={item.ID ?? item.键}>
              {item.名称 ?? item.ID ?? item.键} ·{' '}
              {item.ID ? `保留付款和进度 · ${formatAssignments(item.职业派工)}` : item.映射 ? `继续施工 · ${item.映射.已完成人日}/${item.映射.总人日} 人日` : '保留付款记录，冻结待核对'}
            </p>
          ))}
          {value.迁移.警告?.map((warning: string, index: number) => (
            <p className="notice" key={index}>
              {warning}
            </p>
          ))}
          {value.迁移.派工缺口?.map((item: RecordData, index: number) => <p className="notice danger" key={`gap:${index}`}>{item.类型} {item.ID} {item.职业 ?? ''}：需求 {item.需求} · 可派 {item.可派} · 缺口 {item.缺口}。{item.原因}</p>)}
        </details>
      )}
      <details>
        <summary>本次操作说明</summary>
        {(Array.isArray(value.事实 ?? value.说明) ? (value.事实 ?? value.说明) : [value.事实 ?? value.说明])
          .filter(Boolean)
          .map((text: string, i: number) => (
            <p key={i}>{text}</p>
          ))}
        {value.预测说明 && <p>{value.预测说明}</p>}
      </details>
    </div>
  );
}

export function App({ bridge }: { bridge: Bridge }) {
  const snapshot = useSyncExternalStore(bridge.subscribe, bridge.snapshot),
    { state, view } = snapshot;
  const items = useMemo(() => sceneItems(snapshot), [snapshot]);
  const system = view.系统 ?? {},
    projects = Object.values<RecordData>(system.工程 ?? {});
  const [tab, setTab] = useState(bridge.restore()?.tab ?? '全景'),
    [selected, setSelected] = useState<string | undefined>(bridge.restore()?.selected);
  const [camera, setCamera] = useState<Camera>(bridge.restore()?.camera ?? { x: 0, y: 0, zoom: 0.9 });
  const [attention, setAttention] = useState(false),
    [query, setQuery] = useState(''),
    [pool, setPool] = useState('全部');
  const [page, setPage] = useState(0),
    [action, setAction] = useState<RecordData>();
  const [quote, setQuote] = useState<{ result: RecordData; ticket: RecordData; revision: string; actionKey: string }>();
  const [loading, setLoading] = useState(false),
    [committing, setCommitting] = useState(false),
    [notice, setNotice] = useState('');
  const [retry, setRetry] = useState(0);
  const request = useRef(0),
    commitLock = useRef(false);
  const identity = useRef(snapshot.identity);
  const current = items.find(x => x.id === selected),
    actionKey = JSON.stringify(action);
  const readonly = view.只读原因 || (!view.票据 ? '当前记录仅供查看。' : '');
  const currentBlueprint = blueprint(action?.蓝图ID ?? current?.blueprint);
  useEffect(() => {
    if (identity.current === snapshot.identity) return;
    identity.current = snapshot.identity;
    setSelected(undefined);
    setAction(undefined);
    setQuote(undefined);
    setCamera({ x: 0, y: 0, zoom: 0.9 });
    setTab('全景');
  }, [snapshot.identity]);
  useEffect(() => {
    bridge.remember({ camera, selected, tab });
  }, [camera, selected, tab]);
  useEffect(() => {
    const id = ++request.current;
    setQuote(undefined);
    setLoading(false);
    if (!action || readonly || (migrationNeeded(view) && action.类型 !== '迁移')) return;
    const validation = validateAction(action);
    if (validation) return;
    setLoading(true);
    const timer = setTimeout(() => {
      bridge
        .preview(action)
        .then(result => {
          if (id === request.current) setQuote({ result, ticket: view.票据, revision: snapshot.revision, actionKey });
        })
        .catch(error => {
          if (id === request.current) setNotice(error.message || '暂时无法计算，请稍后再试。');
        })
        .finally(() => {
          if (id === request.current) setLoading(false);
        });
    }, 280);
    return () => {
      clearTimeout(timer);
      request.current++;
    };
  }, [actionKey, snapshot.revision, snapshot.service, readonly, retry]);
  useEffect(() => {
    if (selected && !items.some(x => x.id === selected)) {
      setSelected(undefined);
      setAction(undefined);
    }
  }, [items, selected]);
  const openTab = (value: string) => {
    setTab(value);
    setAction(undefined);
    setSelected(undefined);
    setQuery('');
    setPage(0);
    setNotice('');
  };
  const select = (id: string) => {
    setSelected(id);
    setAction(undefined);
    setTab('建筑');
    setNotice('');
  };
  const locate = (id: string) => {
    const item = items.find(x => x.id === id);
    if (item) {
      setCamera({ x: -item.x, y: -item.y, zoom: 1 });
      select(id);
    }
  };
  const begin = (value: RecordData) => {
    if (workerActions.includes(value.类型)) {
      const existing = existingAssignments(snapshot, value);
      value = withAssignments(value, value.职业派工 ?? (
        ['派工', '施工派工', '批量派工', '批量施工派工'].includes(value.类型)
          ? existing : {}
      ));
    }
    setAction(value);
    setQuote(undefined);
    setNotice('');
  };
  const field = (key: string, value: any) => setAction(old => (old ? { ...old, [key]: value } : old));
  const beginBuild = (id: string) => {
    setSelected(undefined);
    begin({ 类型: '建造', 蓝图ID: id, 数量: 1, 优先级: 0 });
  };
  async function commit() {
    if (
      commitLock.current ||
      !quote?.result.可执行 ||
      quote.actionKey !== actionKey ||
      quote.revision !== snapshot.revision ||
      loading ||
      readonly
    )
      return;
    commitLock.current = true;
    setCommitting(true);
    setNotice('');
    try {
      const result = await bridge.commit(quote.ticket, action!, quote.revision);
      setAction(undefined);
      setQuote(undefined);
      setNotice((Array.isArray(result.事实) ? result.事实.join('；') : result.事实) || '操作已完成。');
    } catch (error: any) {
      setNotice(error.message || '操作未完成，请重新核对。');
      setQuote(undefined);
    } finally {
      commitLock.current = false;
      setCommitting(false);
    }
  }
  const filtered = (tab === '工程' ? projects : items).filter((item: any) => {
    const id = item.blueprint ?? item.蓝图ID,
      name = item.name ?? blueprint(id)?.名称 ?? id;
    return (
      `${name} ${item.id ?? item.ID}`.includes(query) &&
      (pool === '全部' || blueprint(id)?.池 === pool) &&
      (!attention || tab === '工程' || needsAttention(item))
    );
  });
  const pages = Math.max(1, Math.ceil(filtered.length / 30));
  const resource = (id: string) =>
    id === '建材'
      ? { 库存: materialStock(state), 净额: view.收支?.资源?.find((row: RecordData) => row.资源ID === id)?.净额 }
      : view.收支?.资源?.find((row: RecordData) => row.资源ID === id);
  const actionTarget = action?.实例ID ? system.实例?.[action.实例ID] : undefined;
  const actionProject = action?.工程ID ? system.工程?.[action.工程ID] : undefined;
  const actionBlueprint = blueprint(action?.蓝图ID ?? actionTarget?.蓝图ID ?? actionProject?.蓝图ID);
  const selectedConfig = current && configuration(current.blueprint, current.level);
  const relevantProject = current?.project && system.工程?.[current.project];
  const closePanel = () => {
    setAction(undefined);
    setSelected(undefined);
    setTab('全景');
  };
  const blocks = migrationNeeded(view) || view.开局?.可初始化;
  const actionExisting = action ? existingAssignments(snapshot, action) : {};
  const migrationInfo = view.迁移 ?? quote?.result.迁移 ?? {};
  const migrationDraft = action?.迁移派工 ?? migrationAssignments(migrationInfo);
  const migrationSnapshot = migrationWorkerSnapshot(snapshot, view.迁移 ?? migrationInfo, migrationDraft);
  const transferSource = action?.转派 ? mergeAssignments(items.filter(x => x.blueprint === action.转派.蓝图ID && x.raw.状态 === '完好').map(x => x.raw)) : {};
  return (
    <main className="base-app">
      <header className="base-header">
        <button className="back" onClick={bridge.close} aria-label="返回原页面">
          ‹ 返回
        </button>
        <div>
          <span className="eyebrow">星陨之后 / 聚落建设</span>
          <h1>{state.聚落?.名称 && state.聚落.名称 !== '无' ? state.聚落.名称 : '尚无据点'}</h1>
        </div>
        <span className="day">第 {state.世界?.天数 ?? 0} 天</span>
      </header>
      <div className="resources">
        {['食物', '水', '建材'].map(id => {
          const row = resource(id);
          return (
            <button key={id} onClick={() => openTab('账目')}>
              <span>{id}</span>
              <b>{row?.库存 ?? '—'}</b>
              <small className={row?.净额 < 0 ? 'negative' : ''}>
                {row?.净额 !== undefined ? `${signed(row.净额)} / 日 · 预测` : view.预测中 ? '正在核算…' : '查看库存'}
              </small>
            </button>
          );
        })}
        <button onClick={() => openTab('设施')}>
          <span>施工可用</span>
          <b>
            {view.劳动力?.施工可用人数 ?? '—'}
            <small> 人</small>
          </b>
          <small>查看派工</small>
        </button>
      </div>
      {readonly && (
        <div className="status-bar" role="status">
          {readonly}
        </div>
      )}
      {(view.预测中 || view.预测错误) && (
        <div className="status-bar" role="status">
          {view.预测中 ? '正在更新收支与工程日期…' : view.预测错误}
        </div>
      )}
      <div className="workspace">
        <Scene
          items={items}
          selected={selected}
          onSelect={select}
          camera={camera}
          onCamera={setCamera}
          attention={attention}
        />
        <button
          className={`attention ${attention ? 'active' : ''}`}
          aria-pressed={attention}
          onClick={() => {
            setAttention(!attention);
            setPage(0);
          }}
        >
          ◈ 待处理 {items.filter(needsAttention).length}
          <span> · 工程 {projects.length}</span>
        </button>
        {(tab !== '全景' || action || blocks) && (
          <section className="panel" aria-label="基地操作面板">
            <div className="panel-heading">
              <h2>
                {action
                  ? `${action.类型} · ${actionBlueprint?.名称 ?? (action.类型 === '初始化' ? (action.方案 === '基础' ? '基础存量' : '空白起步') : '')}`
                  : current
                    ? current.name
                    : blocks
                      ? '开始经营据点'
                      : tab}
              </h2>
              <button onClick={closePanel} disabled={committing} aria-label="收起操作面板">
                ⌄
              </button>
            </div>
            <div className="panel-content">
              {notice && (
                <p role="status" className="notice">
                  {notice}
                </p>
              )}
              {blocks && !action && (
                <div className="opening">
                  <p>先确认据点资料，再开始建设。</p>
                  {migrationNeeded(view) ? (
                    <button className="primary" disabled={!!readonly} onClick={() => begin({ 类型: '迁移' })}>
                      核对旧据点迁移
                    </button>
                  ) : (
                    <>
                      <p className="muted">基础存量按已确认人口配置设施；空白起步仅保留工事。两者都不补充库存。</p>
                      <button
                        className="primary"
                        disabled={!!readonly}
                        onClick={() => begin({ 类型: '初始化', 方案: '基础' })}
                      >
                        基础存量
                      </button>
                      <button disabled={!!readonly} onClick={() => begin({ 类型: '初始化', 方案: '空白' })}>
                        空白起步
                      </button>
                    </>
                  )}
                </div>
              )}
              {action ? (
                <>
                  {actionBlueprint &&
                    (actionTarget && action.类型 === '升级' ? (
                      <div className="upgrade-comparison" aria-label="升级前后对照">
                        {[actionTarget.等级, actionTarget.等级 + 1].map(level => (
                          <div key={level}>
                            <Picture id={actionBlueprint.ID} level={level} />
                            <b>
                              {level} 级 · {level === actionTarget.等级 ? '当前' : '升级后'}
                            </b>
                            <small>日产 {formatResources(configuration(actionBlueprint.ID, level)?.产出)}</small>
                            <small>能力 {formatResources(configuration(actionBlueprint.ID, level)?.效果)}</small>
                            <small>满员 {configuration(actionBlueprint.ID, level)?.所需人手} 人</small>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="action-hero">
                        <Picture id={actionBlueprint.ID} level={actionTarget?.等级 ?? actionProject?.目标等级 ?? 1} />
                        <div>
                          <b>{actionBlueprint.名称}</b>
                          <p>确认前可自由调整</p>
                        </div>
                      </div>
                    ))}
                  {['建造', '批量升级'].includes(action.类型) && !actionBlueprint?.唯一 && (
                    <NumberField
                      label="数量"
                      min={1}
                      value={action.数量}
                      onChange={value => {
                        setAction({
                          ...action,
                          数量: value,
                        });
                      }}
                    />
                  )}
                  {workerActions.includes(action.类型) && (
                    <WorkerFields snapshot={snapshot} value={action.职业派工 ?? {}} existing={actionExisting} transfer={action.转派?.职业派工}
                      keys={allowedWorkers(actionBlueprint?.ID, constructionAction(action.类型))}
                      label={constructionAction(action.类型) ? '施工职业来源' : '运营职业来源'}
                      onChange={value => setAction(withAssignments(action, value))} />
                  )}
                  {action.类型 === '迁移' && <section aria-label="编辑迁移职业来源">
                    <p className="notice">已有建筑系统低于版本 2 也需核对。以下是建议派工，可在确认前逐职业修改；不直接修改职业人口。修改后会重新报价并校验总占用。</p>
                    {migrationInfo.职业改名?.map((item: RecordData, index: number) => <p key={index}>{item.旧名} → {item.新名} · {item.人数} 人</p>)}
                    {(['实例', '工程'] as const).map(kind => Object.entries<RecordData>(migrationDraft[kind] ?? {}).map(([id, assignment]) => {
                      const row = (kind === '实例' ? migrationInfo.建筑 : migrationInfo.工程)?.find((x: RecordData) => (x.ID ?? x.实例ID ?? x.映射?.ID ?? x.键) === id);
                      const target = system[kind]?.[id], bid = row?.蓝图ID ?? row?.映射?.蓝图ID ?? target?.蓝图ID;
                      if (kind === '实例' && bid && !configuration(bid, row?.等级 ?? target?.等级 ?? 1)?.所需人手) return null;
                      return <details key={`${kind}:${id}`}><summary>{kind === '实例' ? '运营' : '施工'} · {row?.名称 ?? target?.名称 ?? blueprint(bid)?.名称 ?? id} · {formatAssignments(assignment)}</summary>
                        <WorkerFields snapshot={migrationSnapshot} value={assignment} keys={kind === '工程' ? workerKeys : allowedWorkers(bid)}
                           existing={assignment} label={`${id}迁移职业派工`}
                          onChange={value => field('迁移派工', { ...migrationDraft, [kind]: { ...migrationDraft[kind], [id]: value } })} />
                      </details>;
                    }))}
                  </section>}
                  {['建造', '升级', '修缮', '施工派工', '批量升级', '调序'].includes(action.类型) && (
                    <details>
                      <summary>高级设置{action.转派 ? ' · 已设置转派' : ''}</summary>
                      {['建造', '批量升级', '调序'].includes(action.类型) && (
                        <NumberField
                          label="工程优先级"
                          value={action.优先级 ?? 0}
                          onChange={value => field('优先级', value)}
                        />
                      )}
                      {action.类型 !== '调序' && (
                        <>
                          <label>
                            转派来源
                            <select
                              value={action.转派?.蓝图ID ?? ''}
                              onChange={event =>
                                  field('转派', event.target.value ? { 蓝图ID: event.target.value, 职业派工: {}, 人数: 0 } : undefined)
                              }
                            >
                              <option value="">只使用各职业当前可派人员</option>
                              {[
                                ...new Set(
                                  items.filter(x => x.raw.投入人手 > 0 && x.raw.状态 === '完好').map(x => x.blueprint),
                                ),
                              ].map(id => (
                                <option key={id} value={id}>
                                  {blueprint(id)?.名称}
                                </option>
                              ))}
                            </select>
                          </label>
                          {action.转派 && (
                            <WorkerFields snapshot={snapshot} value={action.转派.职业派工} keys={workerKeys.filter(key => Number(transferSource[key]) > 0)}
                              capacity={transferSource} label="逐职业转出运营人数"
                              onChange={value => field('转派', withAssignments(action.转派, value))} />
                          )}
                          <p className="muted">转派人数包含在相同职业的施工人数中，不会改变职业总人口；来源不足时整笔操作不保存，减少的产出会列在确认信息中。</p>
                        </>
                      )}
                    </details>
                  )}
                  {action.类型.includes('批量') && (
                    <p className="muted">同型建筑跨等级处理，各职业填写同型建筑合计人数；后端按稳定 ID 顺序分配，不是每座的人数。</p>
                  )}
                  {validateAction(action) && (
                    <p role="alert" className="notice danger">
                      {validateAction(action)}
                    </p>
                  )}
                  <div aria-live="polite" aria-busy={loading}>
                    {loading ? (
                      <p className="loading">正在核算花费、工期与收支…</p>
                    ) : (
                      quote && <Quote value={quote.result} action={action} />
                    )}
                  </div>
                  {!loading && !quote && !readonly && !validateAction(action) && notice && (
                    <button
                      onClick={() => {
                        setNotice('');
                        setRetry(retry + 1);
                      }}
                    >
                      重新核算
                    </button>
                  )}
                  {state.全局?.当前路线 === '季伯常' && (
                    <p className="muted">
                      向
                      {state.聚落?.控制者 && !['无', '未知', '待定'].includes(state.聚落.控制者)
                        ? state.聚落.控制者
                        : '据点拥有者'}
                      推动建设
                    </p>
                  )}
                </>
              ) : (
                !blocks && (
                  <>
                    {tab === '建造' && (
                      <>
                        <div className="filters">
                          <input
                            type="search"
                            aria-label="搜索建筑蓝图"
                            placeholder="寻找建筑…"
                            value={query}
                            onChange={e => setQuery(e.target.value)}
                          />
                          <select aria-label="建筑池" value={pool} onChange={e => setPool(e.target.value)}>
                            <option>全部</option>
                            <option>基地</option>
                            <option>特殊</option>
                          </select>
                        </div>
                        <div className="catalog">
                          {blueprints
                            .filter(b => (pool === '全部' || b.池 === pool) && b.名称.includes(query))
                            .map(b => {
                              const available = view.蓝图状态?.[b.ID],
                                cfg = configuration(b.ID, 1)!;
                              return (
                                <button className="blueprint-card" key={b.ID} onClick={() => beginBuild(b.ID)}>
                                  <Picture id={b.ID} />
                                  <b>{b.名称}</b>
                                  <span>{formatResources(Object.keys(cfg.产出).length ? cfg.产出 : cfg.效果)}</span>
                                  <small>
                                    {b.锁定原因
                                      ? '尚未开放'
                                      : available?.可执行
                                        ? '可以建设'
                                        : (available?.原因 ?? '查看条件')}
                                  </small>
                                </button>
                              );
                            })}
                        </div>
                      </>
                    )}
                    {tab === '建筑' && current && (
                      <>
                        <div className="building-heading">
                          <Picture id={current.blueprint} level={current.level} />
                          <div>
                            <span className="badge">
                              {current.level} 级 · {current.status}
                            </span>
                            <p>基础日产 {formatResources(selectedConfig?.产出)}</p>
                            <p>能力 {formatResources(selectedConfig?.效果)}</p>
                             <p>
                               运营 {current.raw.投入人手 ?? 0} / {selectedConfig?.所需人手 ?? 0} 人
                             </p>
                             <p className="muted">{formatAssignments(current.raw.职业派工)}</p>
                          </div>
                        </div>
                        {relevantProject ? (
                          <>
                            <progress value={current.progress} max="1" />
                            <p>
                              {relevantProject.已完成人日} / {relevantProject.总人日} 人日 · {relevantProject.投入人数}{' '}
                              人施工
                            </p>
                            <p>
                              预计竣工：
                              {view.工期?.[relevantProject.ID]?.预计完工日
                                ? `第 ${view.工期[relevantProject.ID].预计完工日} 天日末`
                                : '未定'}
                            </p>
                            <div className="action-grid">
                              <button
                                disabled={!!readonly}
                                onClick={() =>
                                  begin({
                                    类型: '施工派工',
                                    工程ID: relevantProject.ID,
                                    人数: relevantProject.投入人数,
                                  })
                                }
                              >
                                调整施工
                              </button>
                              <button
                                disabled={!!readonly}
                                onClick={() =>
                                  begin({
                                    类型: relevantProject.状态 === '暂停' ? '复工' : '暂停',
                                    工程ID: relevantProject.ID,
                                  })
                                }
                              >
                                {relevantProject.状态 === '暂停' ? '复工' : '暂停'}
                              </button>
                              <button
                                disabled={!!readonly}
                                onClick={() =>
                                  begin({ 类型: '调序', 工程ID: relevantProject.ID, 优先级: relevantProject.优先级 })
                                }
                              >
                                优先级
                              </button>
                              <button
                                className="danger-text"
                                disabled={!!readonly}
                                onClick={() => begin({ 类型: '取消', 工程ID: relevantProject.ID })}
                              >
                                取消与退款
                              </button>
                            </div>
                          </>
                        ) : (
                          <div className="action-grid">
                            {!!selectedConfig?.所需人手 && <button
                              disabled={!!readonly}
                              onClick={() =>
                                begin({ 类型: '派工', 实例ID: current.id, 人数: current.raw.投入人手 ?? 0 })
                              }
                            >
                              安排人手
                            </button>}
                            <button
                              disabled={!!readonly || current.level >= blueprint(current.blueprint).最大等级}
                              onClick={() => begin({ 类型: '升级', 实例ID: current.id })}
                            >
                              {current.level >= blueprint(current.blueprint).最大等级 ? '已满级' : '升级'}
                            </button>
                            <button disabled={!!readonly} onClick={() => begin({ 类型: '修缮', 实例ID: current.id })}>
                              修缮
                            </button>
                            <button onClick={() => beginBuild(current.blueprint)}>再建一座</button>
                          </div>
                        )}
                        {current.blueprint === 'research' && (
                          <section>
                            <h3>研究 · {view.能力?.研究点 ?? 0} 点</h3>
                            {view.能力?.研究选项?.map((r: RecordData) => (
                              <button
                                className="list-row"
                                key={r.技术}
                                disabled={!!readonly || !!r.原因}
                                onClick={() => begin({ 类型: '研究', 目标: r.技术 })}
                              >
                                <b>{r.技术}</b>
                                <span>{r.原因 || `${r.成本} 研究点`}</span>
                              </button>
                            ))}
                          </section>
                        )}
                        {current.blueprint === 'signal' && (
                          <section>
                            <h3>远端联系</h3>
                            {[...new Set<string>([...(view.能力?.绑定 ?? []), ...(view.能力?.远端候选 ?? [])])].map(
                              target => (
                                <button
                                  className="list-row"
                                  key={target}
                                  disabled={!!readonly}
                                  onClick={() =>
                                    begin({
                                      类型: view.能力.绑定?.includes(target) ? '解绑远端' : '绑定远端',
                                      目标: target,
                                    })
                                  }
                                >
                                  {target}
                                  <span>{view.能力.绑定?.includes(target) ? '解绑' : '绑定'}</span>
                                </button>
                              ),
                            )}
                          </section>
                        )}
                        {current.blueprint === 'forecast' && (
                          <section>
                            <h3>威胁预警</h3>
                            {Array.isArray(view.能力?.预警) && view.能力.预警.length > 0 ? (
                              view.能力.预警.map((event: RecordData, index: number) => (
                                <p className="notice danger" key={index}>
                                  <b>{event.类型}</b> · 第 {event.天数} 天 ·{' '}
                                  {event.剩余天数 === 0 ? '今日到来' : `还有 ${event.剩余天数} 天`}
                                </p>
                              ))
                            ) : (
                              <p className="muted">
                                {typeof view.能力?.预警 === 'string' ? view.能力.预警 : '当前测候窗口内暂无已知威胁。'}
                              </p>
                            )}
                          </section>
                        )}
                        <details>
                          <summary>运行与等级资料</summary>
                          <p>运营耗材 {formatResources(selectedConfig?.日耗)}</p>
                          <p>耐久 {current.raw.耐久 ?? 100}%</p>
                          {Array.from({ length: blueprint(current.blueprint)?.最大等级 ?? 1 }, (_, i) => {
                            const cfg = configuration(current.blueprint, i + 1)!;
                            return (
                              <p key={i}>
                                {i + 1} 级 · {formatMaterials(cfg.材料)} · 基础日产 {formatResources(cfg.产出)} · 能力{' '}
                                {formatResources(cfg.效果)}
                              </p>
                            );
                          })}
                        </details>
                      </>
                    )}
                    {['设施', '工程'].includes(tab) && (
                      <>
                        <div className="filters">
                          <input
                            type="search"
                            aria-label="搜索设施或工程"
                            placeholder="名称或编号…"
                            value={query}
                            onChange={e => {
                              setQuery(e.target.value);
                              setPage(0);
                            }}
                          />
                          <select
                            aria-label="筛选建筑池"
                            value={pool}
                            onChange={e => {
                              setPool(e.target.value);
                              setPage(0);
                            }}
                          >
                            <option>全部</option>
                            <option>基地</option>
                            <option>特殊</option>
                          </select>
                        </div>
                        <p className="muted">
                          {filtered.length} 项 · 第 {Math.min(page, pages - 1) + 1} / {pages} 页
                        </p>
                        {filtered
                          .slice(Math.min(page, pages - 1) * 30, (Math.min(page, pages - 1) + 1) * 30)
                          .map((item: any) => (
                            <button
                              className="list-row"
                              key={item.id ?? item.ID}
                              onClick={() => locate(item.id ?? item.实例ID)}
                            >
                              <span>
                                <b>{item.name ?? blueprint(item.蓝图ID)?.名称}</b>
                                <small>{item.id ?? item.ID}</small>
                              </span>
                              <span>
                                {item.status ?? item.状态}
                                <small>
                                  {item.level ? `${item.level} 级` : `${item.已完成人日}/${item.总人日} 人日`}
                                </small>
                              </span>
                            </button>
                          ))}
                        {!filtered.length && <p className="muted">暂无匹配项目。</p>}
                        <div className="pagination">
                          <button disabled={page <= 0} onClick={() => setPage(page - 1)}>
                            上一页
                          </button>
                          <button disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>
                            下一页
                          </button>
                        </div>
                        <details>
                          <summary>同型建筑批量管理</summary>
                          {blueprints
                            .filter(b => items.some(x => x.blueprint === b.ID))
                            .map(b => (
                              <section key={b.ID}>
                                <h3>{b.名称}</h3>
                                <div className="action-grid">
                                  {items.some(x => x.blueprint === b.ID && configuration(b.ID, x.level)?.所需人手) && <button
                                    disabled={!!readonly}
                                    onClick={() =>
                                      begin({
                                        类型: '批量派工',
                                        蓝图ID: b.ID,
                                        人数: items
                                          .filter(x => x.blueprint === b.ID)
                                          .reduce((n, x) => n + (x.raw.投入人手 ?? 0), 0),
                                      })
                                    }
                                  >
                                    运营派工
                                  </button>}
                                  <button
                                    disabled={!!readonly}
                                    onClick={() =>
                                      begin({
                                        类型: '批量施工派工',
                                        蓝图ID: b.ID,
                                        人数: projects
                                          .filter(x => x.蓝图ID === b.ID)
                                          .reduce((n, x) => n + x.投入人数, 0),
                                      })
                                    }
                                  >
                                    施工派工
                                  </button>
                                  {!b.唯一 && (
                                    <button
                                      disabled={!!readonly}
                                      onClick={() =>
                                        begin({
                                          类型: '批量升级',
                                          蓝图ID: b.ID,
                                          数量: 1,
                                          优先级: 0,
                                        })
                                      }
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
                    {tab === '账目' && (
                      <>
                        <h3>下一次跨日预测</h3>
                        <p className="notice">
                          {!view.收支
                            ? view.预测错误 || '正在核算食水，请稍候…'
                            : view.收支.可撑天数 == null
                              ? '当前配置下，食水预测无净消耗。'
                              : `食水约可撑 ${view.收支.可撑天数} 天。`}
                        </p>
                         <ResourceRows rows={view.收支?.资源 ?? []} />
                         <MoraleForecast value={view.收支?.民心预测} />
                        <p className="muted">{view.收支?.说明}</p>
                        <details>
                          <summary>资源生产与消耗明细</summary>
                          {view.收支?.资源?.map((r: RecordData) => (
                            <p key={r.资源ID}>
                              {r.名称}：基础产出 {r.基础产出} → 实产 {r.产出}；运营 −{r.运行耗材}，居民 −{r.居民消耗}
                              ；入库 {r.入库}，待领 {r.待领}
                            </p>
                          ))}
                        </details>
                        <h3>人手与仓储</h3>
                         <LaborSummary value={view.劳动力} />
                        {Object.entries(view.仓储?.容量 ?? {}).map(([unit, capacity]) => (
                          <p key={unit}>
                            {unit}：{view.仓储?.已用?.[unit] ?? 0} / {String(capacity)}
                          </p>
                        ))}
                        {Object.keys(system.待领产出 ?? {}).length > 0 && (
                          <>
                            <h3>待领取产出</h3>
                            <p>{formatMaterials(Object.values(system.待领产出))}</p>
                            <button disabled={!!readonly} onClick={() => begin({ 类型: '领取产出' })}>
                              核对领取
                            </button>
                          </>
                        )}
                        <details>
                          <summary>已结算账目</summary>
                          <RecordPages
                            rows={Object.values<RecordData>(system.日账 ?? {}).sort((a, b) => b.天数 - a.天数)}
                            label="日账"
                            size={7}
                          >
                            {day => (
                              <section key={day.天数}>
                                <h3>第 {day.天数} 天</h3>
                                <ResourceRows rows={Object.values(day.资源 ?? {})} />
                                <details>
                                  <summary>岗位与施工明细</summary>
                                  <RecordPages rows={day.运营 ?? []} label={`第${day.天数}天运营`}>
                                    {x => (
                                      <p>
                                        {x.名称} · {x.人手} 人 · {x.状态} · {formatResources(x.产出)}
                                      </p>
                                    )}
                                  </RecordPages>
                                  <RecordPages rows={day.工程 ?? []} label={`第${day.天数}天施工`}>
                                    {x => (
                                      <p>
                                        {x.工程ID} · 实到 {x.实到人数} · {x.已完成人日}/{x.总人日} 人日
                                      </p>
                                    )}
                                  </RecordPages>
                                </details>
                              </section>
                            )}
                          </RecordPages>
                        </details>
                        <details>
                          <summary>历史工程与操作回执</summary>
                          <RecordPages rows={[...(system.历史工程 ?? [])].reverse()} label="历史工程">
                            {x => (
                              <p>
                                第 {x.竣工日} 天 · {blueprint(x.蓝图ID)?.名称} · {x.类型} ·{' '}
                                {x.提交路线 === '季伯常' ? `提案对象：${x.提案对象 || '据点拥有者'}` : '签发工程单'} ·
                                第 {x.生效日} 天生效
                              </p>
                            )}
                          </RecordPages>
                          <RecordPages rows={[...(system.操作记录 ?? [])].reverse()} label="操作回执">
                            {x => (
                              <p>
                                第 {x.天数} 天 · {x.对象} · {x.事实?.join('；')}
                              </p>
                            )}
                          </RecordPages>
                        </details>
                        <details>
                          <summary>保留的旧资料与冻结工程</summary>
                          <pre>
                            {JSON.stringify({ 旧设施: system.旧设施 ?? {}, 冻结工程: system.旧工程 ?? {} }, null, 2)}
                          </pre>
                        </details>
                      </>
                    )}
                  </>
                )
              )}
              {action?.类型 === '建造' && currentBlueprint && (
                <details>
                  <summary>建设前置与逐级资料</summary>
                  <p>{currentBlueprint.锁定原因}</p>
                  <p>
                    {currentBlueprint.技术 && `技术：${currentBlueprint.技术}`}
                    {currentBlueprint.环境 && ` · 环境：${currentBlueprint.环境}`}
                    {currentBlueprint.最早天数 && ` · 第 ${currentBlueprint.最早天数} 天起`}
                  </p>
                  {[...currentBlueprint.前置, ...(currentBlueprint.任选前置 ?? [])].map(
                    ([id, level]: [string, number]) => (
                      <button key={id} onClick={() => beginBuild(id)}>
                        查看 {blueprint(id)?.名称} {level} 级
                      </button>
                    ),
                  )}
                  {currentBlueprint.任选前置?.length > 0 && <p className="muted">任选前置满足其中一项即可。</p>}
                  {Array.from({ length: currentBlueprint.最大等级 }, (_, i) => {
                    const cfg = configuration(currentBlueprint.ID, i + 1)!;
                    return (
                      <p key={i}>
                        {i + 1} 级 · {formatMaterials(cfg.材料)} · {cfg.总人日} 人日 · 满员 {cfg.所需人手} 人 · 产出{' '}
                        {formatResources(cfg.产出)} · 能力 {formatResources(cfg.效果)}
                      </p>
                    );
                  })}
                </details>
              )}
            </div>
            {action && (
              <footer className="confirmation">
                <button disabled={committing} onClick={() => setAction(undefined)}>
                  返回
                </button>
                <button
                  className="primary"
                  data-base-confirm
                  disabled={
                    !!readonly ||
                    committing ||
                    loading ||
                    !!validateAction(action) ||
                    !quote?.result.可执行 ||
                    quote.revision !== snapshot.revision ||
                    quote.actionKey !== actionKey
                  }
                  onClick={commit}
                >
                  {committing ? '正在保存…' : `确认${action.类型}`}
                </button>
              </footer>
            )}
          </section>
        )}
      </div>
      {notice && tab === '全景' && (
        <p role="status" className="toast">
          {notice}
        </p>
      )}
      <nav className="base-nav" aria-label="基地功能">
        {['建造', '设施', '工程', '账目'].map(value => (
          <button
            key={value}
            aria-label={value}
            aria-current={tab === value ? 'page' : undefined}
            onClick={() => openTab(value)}
          >
            <span aria-hidden="true">{{ 建造: '＋', 设施: '⌂', 工程: '◷', 账目: '≡' }[value]}</span>
            {value}
            {value === '工程' && projects.length > 0 && <small>{projects.length}</small>}
          </button>
        ))}
      </nav>
    </main>
  );
}
