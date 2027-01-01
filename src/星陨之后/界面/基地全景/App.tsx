import { 聚落库存 } from '../../共用/库存';
import { 建材数量文本 } from '../../共用/物品规则';
import { Repair } from './Repair';
import { Relics } from './Relics';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { art } from './art';
import { Lists, emptyNavigation, type Navigation } from './Lists';
import { 基地功能 } from '../../共用/基地列表';
import { DailyBalance, QuickImpact, StaffingReceipt, type Outcome } from './Decision';
import { ProjectDetails } from './ProjectDetails';
import { Occupation, type OccupationSession } from './Occupation';
import {
  blueprint,
  configuration,
  formatMaterials,
  formatResources,
  facilityRows,
  projectRows,
  suggestedAssignments,
  staffingPlan,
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

type Draft = { action: RecordData; selected?: string; project?: string };
export type Memory = {
  selected?: string;
  project?: string;
  tab: string;
  navigation?: Record<string, Navigation>;
  draft?: Draft;
  parent?: Draft;
  editing?: boolean;
};
export type Bridge = {
  snapshot(): Snapshot;
  subscribe(fn: () => void): () => void;
  preview(action: RecordData): Promise<RecordData>;
  commit(ticket: RecordData, action: RecordData, revision: string): Promise<RecordData>;
  close(): void;
  remember(value: Memory): void;
  restore(): Memory | undefined;
  openOccupation(): OccupationSession;
  saveOccupation(session: OccupationSession, input: Record<string, string>): void;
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
function StorageWarning({ view }: { view: RecordData }) {
  const storage = view.仓储;
  const lines: string[] = [];
  for (const [unit, capacity] of Object.entries<number>(storage?.容量 ?? {})) {
    const used = storage.已用[unit] ?? 0;
    if (used < capacity) continue;
    const pending = storage.待领.filter((item: RecordData) => item.单位 === unit);
    lines.push(
      `公共仓已满（${used} / ${capacity} ${unit}），当前待领 ${pending.length ? formatMaterials(pending) : `0 ${unit}`}`,
    );
  }
  const overflow = (view.收支?.资源 ?? [])
    .filter((row: RecordData) => row.待领 > 0)
    .map((row: RecordData) => ({ ...row, 数量: row.待领 }));
  if (overflow.length) lines.push(`预计下次跨日仓容不足，${formatMaterials(overflow)} 无法入库，将转为待领。`);
  return (
    lines.length > 0 && (
      <div className="notice danger" role="status" aria-label="仓容提醒">
        {lines.map(line => (
          <div key={line}>{line}</div>
        ))}
      </div>
    )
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
      <p>
        基础变化 {signed(value.基础变化 ?? 0)} · 经营奖励 {signed(value.经营奖励 ?? 0)} · 预计民心 {value.预计民心}
      </p>
      <p className="muted">{Array.isArray(value.说明) ? value.说明.join('；') : value.说明}</p>
    </section>
  );
}
type WorkerFieldsProps = {
  snapshot: Snapshot;
  value: RecordData;
  onChange(value: RecordData): void;
  keys?: readonly string[];
  existing?: RecordData;
  transfer?: RecordData;
  capacity?: RecordData;
  label?: string;
};
function FocusedWorkerFields(props: WorkerFieldsProps) {
  const root = useRef<HTMLElement>(null);
  const focused = useRef('');
  useLayoutEffect(() => {
    if (!focused.current) return;
    const section = root.current!;
    const active = (section.getRootNode() as Document | ShadowRoot).activeElement;
    section.querySelectorAll<HTMLElement>('[data-worker-key]').forEach(row => {
      if (row.dataset.workerKey !== focused.current) return;
      row.querySelectorAll<HTMLInputElement>('input').forEach(input => {
        if (input === active) return;
        // Regrouping can replace this one input; ordinary quote updates must not steal focus.
        section.querySelectorAll<HTMLDetailsElement>('details').forEach(details => {
          if (details.contains(input)) details.open = true;
        });
        input.focus({ preventScroll: true });
        input.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      });
    });
  });
  return (
    <WorkerFields
      {...props}
      rootRef={root}
      onWorkerFocus={key => {
        focused.current = key;
      }}
      onWorkerBlur={() => {
        focused.current = '';
      }}
    />
  );
}
function WorkerFields({
  snapshot,
  value,
  onChange,
  keys = workerKeys,
  existing = {},
  transfer = {},
  capacity,
  label = '职业派工',
  rootRef,
  onWorkerFocus = () => undefined,
  onWorkerBlur = () => undefined,
}: WorkerFieldsProps & {
  rootRef?: React.Ref<HTMLElement>;
  onWorkerFocus?(key: string): void;
  onWorkerBlur?(): void;
}) {
  const available = capacity ?? availableWorkers(snapshot, existing, transfer);
  const visible = (key: string) =>
    Number(available[key]) > 0 ||
    value[key] === '' ||
    (Object.hasOwn(value, key) && Number(value[key]) !== 0) ||
    Number(existing[key]) > 0;
  const row = (key: string) => {
    const pool = snapshot.view.劳动力?.职业?.[key] ?? {};
    const free = Number(available[key] ?? 0),
      count = Number(value[key] ?? 0);
    return (
      <div
        className="worker-row"
        key={key}
        data-worker-key={key}
        onFocusCapture={() => onWorkerFocus(key)}
        onBlurCapture={onWorkerBlur}
      >
        <NumberField
          label={`${key}${['女仆', '妓女', '陪酒女'].includes(key) ? '（女性限定）' : ''}`}
          value={value[key] ?? 0}
          max={free}
          onChange={count => onChange({ ...value, [key]: count })}
        />
        <small>
          总量 {pool.总量 ?? 0} · 运营 {pool.运营占用 ?? 0} · 施工 {pool.施工占用 ?? 0} · 本次可派 {free}
          {Number(existing[key]) > 0 ? `（含本目标原派 ${existing[key]}）` : ''}
        </small>
        {count > free && (
          <p className="danger-text" role="alert">
            {key}不足 {count - free} 人：已被其他运营或施工占用，或职业人口不足。请调整职业来源。
          </p>
        )}
      </div>
    );
  };
  return (
    <section className="worker-fields" aria-label={label} ref={rootRef}>
      <h3>
        {label} · 合计 {assignmentTotal(value) || 0} 人
      </h3>
      <p className="muted">只安排来源，不改变职业人口；女仆、妓女、陪酒女仅限女性。</p>
      {keys.filter(visible).map(row)}
      {keys.some(key => !visible(key)) && (
        <details>
          <summary>其他职业（当前无可派）</summary>
          {keys.filter(key => !visible(key)).map(row)}
        </details>
      )}
      {!keys.length && <p className="muted">此设施无需运营派工。</p>}
    </section>
  );
}
function LaborSummary({ value, all = true }: { value?: RecordData; all?: boolean }) {
  if (!value) return null;
  return (
    <section aria-label="职业人手去向">
      <div className="labor-overview">
        <span>
          总人口 <b>{value.总人口 ?? 0}</b>
        </span>
        <span>
          可用人数 <b>{value.可用人数 ?? 0}</b>
        </span>
        <span>
          运营 <b>{value.运营已派人数 ?? 0}</b>
        </span>
        <span>
          施工 <b>{value.施工已派人数 ?? 0}</b>
        </span>
        <span>
          施工可用 <b>{value.施工可用人数 ?? 0}</b>
        </span>
      </div>
      <table className="archive-grid">
        <thead>
          <tr>
            <th>职业</th>
            <th>总量</th>
            <th>运营</th>
            <th>施工</th>
            <th>可派</th>
          </tr>
        </thead>
        <tbody>
          {workerKeys
            .filter(key => all || value.职业?.[key]?.总量)
            .map(key => {
              const job = value.职业?.[key];
              return (
                <tr key={key}>
                  <th scope="row">{key}</th>
                  <td>{job?.总量 ?? 0}</td>
                  <td>{job?.运营占用 ?? 0}</td>
                  <td>{job?.施工占用 ?? 0}</td>
                  <td>{job?.可派 ?? 0}</td>
                </tr>
              );
            })}
        </tbody>
      </table>
    </section>
  );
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
      {action.转派 && (
        <p>
          从{blueprint(action.转派.蓝图ID)?.名称}转出：{formatAssignments(action.转派.职业派工)}
        </p>
      )}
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
      {action.类型 === '建造' && (
        <p className="notice">竣工次日生效；新增设施的运营人手需要另行安排，不会沿用施工派工。</p>
      )}
      {action.类型 === '取消' && (
        <p className="notice danger">
          仅按未完成人日比例向下取整退款，不保证全额；仓容不足的退款转入待领，不算可用库存。
        </p>
      )}
      {value.拆除明细 && (
        <section className="notice danger">
          <h3>拆除影响</h3>
          <p>
            {value.拆除明细.名称} Lv.{value.拆除明细.等级} · 耐久 {value.拆除明细.耐久}%
          </p>
          <p>
            目标：{action.实例ID} · 累计造价：{formatMaterials(value.拆除明细.累计造价)}
          </p>
          <p>建筑返还：{formatMaterials(value.拆除明细.建筑返还) || '无'}</p>
          <p>工程退款：{formatMaterials(value.拆除明细.工程退款) || '无'}</p>
          {value.拆除明细.关联工程.map((工: RecordData) => (
            <p key={工.ID}>
              自动取消 {工.ID} · {工.类型} · {工.已完成人日}/{工.总人日} 人日
            </p>
          ))}
          <p>
            释放运营 {value.拆除明细.释放运营人数} 人、施工 {value.拆除明细.释放施工人数} 人。
          </p>
          {!!value.拆除明细.鉴定排队数量 && (
            <p>取消全部 {value.拆除明细.鉴定排队数量} 件遗物的鉴定排队，解除锁定，遗物留在公共仓库。</p>
          )}
          {Object.entries(value.拆除明细.拆除后仓储.容量).map(([单位, 容量]) => (
            <p key={单位}>
              仓容（{单位}）：{value.拆除明细.拆除前仓储.容量[单位]} → {String(容量)}；含退款库存{' '}
              {value.拆除明细.拆除后仓储.已用[单位] ?? 0}
            </p>
          ))}
          {!!value.拆除明细.受影响蓝图.length && (
            <p>后续建造或升级前置受限：{value.拆除明细.受影响蓝图.join('、')}。已建和在建照常。</p>
          )}
          <p>确认后立即拆除，停止该建筑的后续产出与能力。重新建造需要材料和施工人日。</p>
        </section>
      )}
      {action.类型.includes('批量') && (
        <p className="notice danger">
          影响同型全部符合条件对象，不是当前页或搜索结果。运营/施工按稳定 ID
          分配合计职业人数，后续对象可能归零；批量升级按等级再 ID 选取。
        </p>
      )}
      {value.生产损失?.map((row: RecordData, i: number) => (
        <p className="notice danger" key={i}>
          产出影响：{row.资源ID} 日产减少 {row.数量} {row.单位}
        </p>
      ))}
      {Object.values(value.缺口 ?? {}).some(x => Number(x) > 0) && (
        <p className="notice danger">竣工前预计缺口：{formatResources(value.缺口)}</p>
      )}
      {!!value.库存变化?.length && (
        <details>
          <summary>完整库存变化</summary>
          <RecordPages rows={value.库存变化} label="库存变化">
            {row => (
              <p>
                {row.名称}：{row.扣前} → {row.扣后} {row.单位}
              </p>
            )}
          </RecordPages>
        </details>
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
          <RecordPages rows={value.目标} label="批量目标明细">
            {(x: RecordData) => (
              <p key={x.实例ID}>
                {x.名称} · {x.原等级} → {x.目标等级} 级
              </p>
            )}
          </RecordPages>
        </details>
      )}
      {value.迁移 && (
        <details open>
          <summary>核对迁移内容</summary>
          {value.迁移.职业改名?.map((item: RecordData, index: number) => (
            <p key={`rename:${index}`}>
              职业改名：{item.旧名} → {item.新名} · {item.人数} 人（不增加人口）
            </p>
          ))}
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
              {item.ID
                ? `保留付款和进度 · ${formatAssignments(item.职业派工)}`
                : item.映射
                  ? `继续施工 · ${item.映射.已完成人日}/${item.映射.总人日} 人日`
                  : '保留付款记录，冻结待核对'}
            </p>
          ))}
          {value.迁移.警告?.map((warning: string, index: number) => (
            <p className="notice" key={index}>
              {warning}
            </p>
          ))}
          {value.迁移.派工缺口?.map((item: RecordData, index: number) => (
            <p className="notice danger" key={`gap:${index}`}>
              {item.类型} {item.ID} {item.职业 ?? ''}：需求 {item.需求} · 可派 {item.可派} · 缺口 {item.缺口}。
              {item.原因}
            </p>
          ))}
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

function suggestion(snapshot: Snapshot, value: RecordData): Draft {
  const plan = staffingPlan(snapshot, value);
  return { action: plan.adjust(plan.max) };
}

export function App({
  bridge,
  phone,
  shortcut,
  resource,
  warehouse,
}: {
  resource?: string;
  warehouse?: boolean;
  bridge: Bridge;
  phone: boolean;
  shortcut?: RecordData;
}) {
  const snapshot = useSyncExternalStore(bridge.subscribe, bridge.snapshot),
    { state, view } = snapshot;
  const restored = useRef(bridge.restore()).current;
  const items = useMemo(() => facilityRows(snapshot), [snapshot]);
  const projectItems = useMemo(() => projectRows(snapshot), [snapshot]);
  const system = view.系统 ?? {};
  const [initial] = useState(() => {
    if (
      shortcut &&
      !view.只读原因 &&
      view.票据 &&
      !migrationNeeded(view) &&
      !view.开局?.可初始化 &&
      (shortcut.实例ID ? items.some(x => x.id === shortcut.实例ID) : projectItems.some(x => x.id === shortcut.工程ID))
    ) {
      return suggestion(snapshot, shortcut);
    }
  });
  const [tab, setTab] = useState(restored?.tab === '全景' ? '设施' : (restored?.tab ?? '设施'));
  const [selected, setSelected] = useState(restored?.selected);
  const [selectedProject, setSelectedProject] = useState(restored?.project);
  const [navigation, setNavigation] = useState<Record<string, Navigation>>(() =>
    Object.fromEntries(Object.keys(基地功能).map(key => [key, restored?.navigation?.[key] ?? emptyNavigation()])),
  );
  const [action, setAction] = useState<RecordData | undefined>((restored?.draft ?? initial)?.action);
  const [parent, setParent] = useState<Draft | undefined>(restored?.parent);
  const [editing, setEditing] = useState(Boolean(restored?.draft ? restored.editing : initial));
  const [replacement, setReplacement] = useState<Draft | undefined>(restored?.draft && initial);
  const [outcome, setOutcome] = useState<Outcome>();
  const [receipt, setReceipt] = useState<{ tab: string; id?: string; query?: string }>();
  const [occupation, setOccupation] = useState<OccupationSession>();
  const [quote, setQuote] = useState<{
    result: RecordData;
    ticket: RecordData;
    revision: string;
    actionKey: string;
    service: Snapshot['service'];
  }>();
  const [loading, setLoading] = useState(false),
    [committing, setCommitting] = useState(false),
    [notice, setNotice] = useState('');
  const [retry, setRetry] = useState(0);
  const request = useRef(0),
    commitLock = useRef(false),
    listContent = useRef<HTMLDivElement>(null);
  const current = items.find(row => row.id === selected),
    project = system.工程?.[selectedProject ?? ''];
  const nav = navigation[tab] ?? emptyNavigation(),
    actionKey = JSON.stringify(action);
  const readonly = view.只读原因 || (!view.票据 ? '当前记录仅供查看。' : '');
  const actionTarget = action?.实例ID ? system.实例?.[action.实例ID] : undefined;
  const actionProject = action?.工程ID ? system.工程?.[action.工程ID] : undefined;
  const actionBlueprint = blueprint(action?.蓝图ID ?? actionTarget?.蓝图ID ?? actionProject?.蓝图ID);
  const currentBlueprint = actionBlueprint;
  const missingTarget = Boolean(action && ((action.实例ID && !actionTarget) || (action.工程ID && !actionProject)));
  const selectedConfig = current && configuration(current.blueprint, current.level);
  const relevantProject = current?.project && system.工程?.[current.project];
  const blocks = migrationNeeded(view) || view.开局?.可初始化;
  const actionExisting = action ? existingAssignments(snapshot, action) : {};
  const migrationInfo = view.迁移 ?? quote?.result.迁移 ?? {};
  const migrationDraft = action?.迁移派工 ?? migrationAssignments(migrationInfo);
  const migrationSnapshot = migrationWorkerSnapshot(snapshot, view.迁移 ?? migrationInfo, migrationDraft);
  const transferSource = action?.转派
    ? mergeAssignments(
        items.filter(row => row.blueprint === action.转派.蓝图ID && row.raw.状态 === '完好').map(row => row.raw),
      )
    : {};
  const detail = editing || Boolean(current || project || occupation || replacement);
  const [ledger, setLedger] = useState(warehouse ? '仓库与待领' : '收支预测');
  const [menu, setMenu] = useState(false);
  const [allJobs, setAllJobs] = useState(false);
  const [special, setSpecial] = useState('');
  const repairing = tab === '专项' && special === 'repair' && !!view.耐久修复;
  const specials = {
    research: '科技研究',
    identify: '遗物鉴定',
    workshop: '遗物铸造',
    repair: '耐久修复',
    signal: '远端联系',
    forecast: '威胁预警',
  };
  const [origin, setOrigin] = useState(false);
  const [focusResource, setFocusResource] = useState(resource);

  const plan =
    (phone || action?.类型 === '派工' || action?.类型 === '施工派工') &&
    editing &&
    action &&
    actionBlueprint &&
    !missingTarget &&
    !action.转派 &&
    ['派工', '施工派工', '建造'].includes(action.类型)
      ? staffingPlan(snapshot, action)
      : undefined;
  const priced =
    quote?.actionKey === actionKey && quote?.revision === snapshot.revision && quote.service === snapshot.service
      ? quote.result
      : undefined;
  const [sourcesOpen, setSourcesOpen] = useState(!phone);
  // Scroll position is UI-only memory. Do not re-render/filter thousands of records on every scroll event.
  const scrollPositions = useRef<Record<string, number>>({});
  const updateNavigation = (value: Partial<Navigation>) => {
    if (value.scroll !== undefined) scrollPositions.current[tab] = value.scroll;
    setNavigation(old => ({ ...old, [tab]: { ...(old[tab] ?? emptyNavigation()), ...value } }));
  };
  const remember = () =>
    bridge.remember({
      tab,
      selected,
      project: selectedProject,
      navigation: Object.fromEntries(
        Object.entries(navigation).map(([key, value]) => [
          key,
          { ...value, scroll: scrollPositions.current[key] ?? value.scroll },
        ]),
      ),
      draft: action ? { action, selected, project: selectedProject } : undefined,
      parent,
      editing,
    });
  useLayoutEffect(remember, [tab, selected, selectedProject, navigation, action, parent, editing]);
  useLayoutEffect(() => {
    listContent
      .current!.closest('.base-app')!
      .querySelector<HTMLElement>('.book-head button')!
      .focus({ preventScroll: true });
  }, [detail, tab, editing, occupation]);
  useLayoutEffect(() => {
    if (!listContent.current) return;
    listContent.current.scrollTop = repairing ? 0 : scrollPositions.current[tab] ?? nav.scroll;
    if (!detail && nav.focus) {
      const row = [...listContent.current.querySelectorAll<HTMLElement>('[data-row-id]')].find(
        row => row.dataset.rowId === nav.focus,
      );
      const target = row?.matches('button') ? row : row?.querySelector('button');
      target?.focus({ preventScroll: true });
    }
  }, [tab, detail, repairing, nav.page, nav.query, nav.pool, nav.type, nav.status]);
  useLayoutEffect(() => {
    const root = listContent.current!.closest('.workspace')!;
    if (tab === '专项' && current && !editing && !occupation && !replacement) {
      const panel = root.querySelector<HTMLElement>('.detail-panel .panel-content')!;
      panel.scrollTop = root.querySelector<HTMLElement>('[data-special]')!.offsetTop - panel.offsetTop;
    }
    if (tab === '账目' && focusResource && !detail) {
      const target = Array.from(root.querySelectorAll<HTMLElement>('[data-balance]')).find(
        x => x.dataset.balance === focusResource,
      );
      if (target)
        listContent.current!.scrollTop =
          target.getBoundingClientRect().top - listContent.current!.getBoundingClientRect().top;
    }
  }, [selected, tab, editing, focusResource, detail]);
  useEffect(() => {
    const id = ++request.current;
    setQuote(undefined);
    setLoading(false);
    if (
      !action ||
      !editing ||
      occupation ||
      readonly ||
      missingTarget ||
      (migrationNeeded(view) && action.类型 !== '迁移') ||
      validateAction(action)
    )
      return;
    setLoading(true);
    const timer = setTimeout(() => {
      bridge
        .preview(action)
        .then(result => {
          if (id === request.current)
            setQuote({ result, ticket: view.票据, revision: snapshot.revision, actionKey, service: snapshot.service });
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
  }, [actionKey, editing, occupation, snapshot.revision, snapshot.service, readonly, missingTarget, retry]);
  const openTab = (value: string) => {
    if (committing) return;
    setNotice('');
    setReceipt(undefined);
    setOutcome(undefined);
    setMenu(false);
    setFocusResource(undefined);
    setOrigin(false);
    setSpecial('');
    setTab(value);
    setEditing(false);
    setSelected(undefined);
    setSelectedProject(undefined);
    setOccupation(undefined);
    setReplacement(undefined);
  };
  const select = (id: string) => {
    if (tab === '设施') updateNavigation({ focus: id });
    setSelected(id);
    setSelectedProject(undefined);
    setEditing(false);
  };
  const selectProject = (id: string) => {
    if (tab === '工程') updateNavigation({ focus: id });
    setSelectedProject(id);
    setSelected(undefined);
    setEditing(false);
  };
  const start = (draft: Draft) => {
    setSourcesOpen(!phone);
    setOutcome(undefined);
    setReceipt(undefined);
    setAction(draft.action);
    setSelected(draft.selected);
    setSelectedProject(draft.project);
    setEditing(true);
    setQuote(undefined);
    setNotice('');
    setReplacement(undefined);
  };
  const prepared = (value: RecordData) =>
    workerActions.includes(value.类型)
      ? withAssignments(
          value,
          value.职业派工 ??
            (['派工', '施工派工', '批量派工', '批量施工派工'].includes(value.类型)
              ? existingAssignments(snapshot, value)
              : {}),
        )
      : value;
  const begin = (value: RecordData) => {
    const draft = { action: prepared(value), selected, project: selectedProject };
    if (action) setReplacement(draft);
    else start(draft);
  };
  const field = (key: string, value: any) => setAction(old => (old ? { ...old, [key]: value } : old));
  const beginBuild = (id: string) => begin({ 类型: '建造', 蓝图ID: id, 数量: 1, 优先级: 0 });
  const back = (previous = false) => {
    if (previous && replacement) {
      setReplacement(undefined);
      return;
    }
    if (previous && occupation) {
      setOccupation(undefined);
      return;
    }
    if (previous && editing && (selected || selectedProject) && action?.类型 !== '拆除') {
      setEditing(false);
      return;
    }
    if (action?.类型 === '拆除') {
      setAction(undefined);
      setQuote(undefined);
    }
    setEditing(false);
    setSelected(undefined);
    setSelectedProject(undefined);
    setOccupation(undefined);
    setReplacement(undefined);
  };
  function openOccupation() {
    try {
      setOccupation(bridge.openOccupation());
    } catch (error: any) {
      setNotice(error.message);
    }
  }
  const prerequisite = (id: string, level: number) => {
    const owned = items.filter(row => row.blueprint === id).sort((a, b) => b.level - a.level)[0];
    const existingProject = projectItems.find(row => row.blueprint === id);
    if (action && !parent) setParent({ action, selected, project: selectedProject });
    if (existingProject) {
      setEditing(false);
      setSelected(undefined);
      setSelectedProject(existingProject.id);
      setNotice('已有相关工程，须竣工并到生效日后才满足前置。');
      return;
    }
    if (owned && owned.level >= level) {
      setEditing(false);
      setSelectedProject(undefined);
      setSelected(owned.id);
      setNotice('已有对应等级设施，请核对损坏、运营和生效日期；不会自动放行。');
      return;
    }
    if (!action) return;
    const draft = {
      action: prepared(owned ? { 类型: '升级', 实例ID: owned.id } : { 类型: '建造', 蓝图ID: id, 数量: 1, 优先级: 0 }),
      selected: owned?.id,
    };
    if (parent) setReplacement(draft);
    else start(draft);
  };
  async function commit() {
    if (
      commitLock.current ||
      !quote?.result.可执行 ||
      quote.actionKey !== actionKey ||
      quote.revision !== snapshot.revision ||
      quote.service !== snapshot.service ||
      loading ||
      readonly ||
      missingTarget ||
      !editing ||
      occupation
    )
      return;
    commitLock.current = true;
    setCommitting(true);
    setNotice('');
    try {
      const result = await bridge.commit(quote.ticket, action!, quote.revision);
      const targetID = action!.实例ID ?? action!.工程ID;
      const resolved =
        nav.status !== '全部' &&
        targetID &&
        !(tab === '工程' ? projectRows(bridge.snapshot()) : facilityRows(bridge.snapshot())).some(
          row =>
            row.id === targetID &&
            (nav.status === '待处理'
              ? row.reasons.length
              : row.status === nav.status || row.reasons.includes(nav.status)),
        );
      const showOutcome = ['派工', '施工派工'].includes(action!.类型);
      if (showOutcome) {
        const next = bridge.snapshot();
        const before = Object.fromEntries(
          (snapshot.view.收支?.资源 ?? []).map((row: RecordData) => [row.资源ID, row.库存 + row.净额]),
        );
        setOutcome({ action: action!, revision: next.revision, quote: quote.result, before });
        scrollPositions.current[tab] = 0;
      } else
        setReceipt(
          action!.类型 === '取消' || action!.类型 === '领取产出' || action!.类型 === '拆除'
            ? { tab: '账目' }
            : ['建造', '升级', '修缮', '批量升级', '施工派工', '批量施工派工', '暂停', '复工', '调序'].includes(
                  action!.类型,
                )
              ? { tab: '工程', id: action!.工程ID, query: actionBlueprint?.名称 }
              : { tab: '设施', id: action!.实例ID, query: actionBlueprint?.名称 },
        );
      setAction(undefined);
      if (parent?.action === action) setParent(undefined);
      setQuote(undefined);
      back();
      if (action!.类型 === '拆除') {
        setSelected(undefined);
        setSelectedProject(undefined);
      }
      const facts = (Array.isArray(result.事实) ? result.事实.join('；') : result.事实) || '操作已完成。';
      if (!showOutcome) setNotice(resolved ? `${facts} 已移出当前「${nav.status}」列表。` : facts);
    } catch (error: any) {
      setNotice(error.message || '操作未完成，请重新核对。');
      setQuote(undefined);
    } finally {
      commitLock.current = false;
      setCommitting(false);
    }
  }
  const banners = (
    <>
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      {receipt && (
        <button
          onClick={() => {
            openTab(receipt.tab);
            setNavigation(old => ({
              ...old,
              [receipt.tab]: { ...emptyNavigation(), query: receipt.id ?? receipt.query ?? '' },
            }));
            scrollPositions.current[receipt.tab] = 0;
            if (receipt.id) {
              if (receipt.tab === '工程') setSelectedProject(receipt.id);
              else setSelected(receipt.id);
            }
            setReceipt(undefined);
          }}
        >
          查看{receipt.tab === '账目' ? '操作账目' : `受影响${receipt.tab}`}
        </button>
      )}
      {parent && (
        <div className="draft-banner">
          <span>前置子任务 · 原任务仍保留</span>
          <button
            disabled={committing}
            onClick={() => {
              if (action) setReplacement(parent);
              else {
                start(parent);
                setParent(undefined);
              }
            }}
          >
            返回原任务
          </button>
        </div>
      )}
      {action && !editing && !occupation && (
        <div className="draft-banner">
          <span>未提交：{action.类型} · 输入已保留</span>
          <button
            onClick={() => {
              if (parent?.action === action) setParent(undefined);
              setEditing(true);
              setSelected(undefined);
              setSelectedProject(undefined);
              setQuote(undefined);
            }}
          >
            继续刚才的操作
          </button>
        </div>
      )}
    </>
  );
  return (
    <main className={`base-app ${editing || occupation ? 'editing' : ''} ${phone ? 'phone-base' : ''} `}>
      <div className="book-head">
        <button
          disabled={committing}
          aria-label={menu ? '关闭功能菜单' : detail || repairing ? '返回列表' : '返回原页面'}
          onClick={() => {
            if (menu) setMenu(false);
            else if (repairing) setSpecial('');
            else if (detail) back(true);
            else if (origin) openTab('专项');
            else bridge.close();
          }}
        >
          ‹ 返回
        </button>
        <b>{repairing ? '耐久修复' : 基地功能[tab as keyof typeof 基地功能]}</b>
        <button disabled={committing} aria-expanded={menu} onClick={() => setMenu(!menu)}>
          切换功能 ▾
        </button>
      </div>
      {menu && (
        <nav className="base-nav" aria-label="基地功能">
          {Object.entries(基地功能).map(([key, name]) => (
            <button
              key={key}
              aria-label={key}
              aria-current={tab === key ? 'page' : undefined}
              onClick={() => openTab(key)}
            >
              {name}
            </button>
          ))}
        </nav>
      )}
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
      <div className={`workspace${detail ? ' has-detail' : ''}`}>
        <section className="base-list panel" aria-label="基地主列表">
          <div
            className={`panel-content ${tab === '账目' ? 'ledger' : ''}`}
            ref={listContent}
            onScroll={event => {
              scrollPositions.current[tab] = event.currentTarget.scrollTop;
              remember();
            }}
          >
            {!detail && banners}
            {!detail && outcome?.revision === snapshot.revision && (
              <StaffingReceipt outcome={outcome} snapshot={snapshot} adjust={() => begin(outcome.action)} />
            )}
            {tab === '账目' && ledger !== '历史账目' && <StorageWarning view={view} />}

            {blocks ? (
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
            ) : tab === '人口' ? (
              <>
                <h3>职业与岗位</h3>
                <LaborSummary value={view.劳动力} all={allJobs} />
                <button onClick={() => setAllJobs(!allJobs)}>{allJobs ? '收起空岗位' : '显示全部职业'}</button>
                <button className="primary" disabled={!!readonly} onClick={openOccupation}>
                  配置职业人口
                </button>
              </>
            ) : repairing ? (
              <Repair key={snapshot.identity} bridge={bridge} snapshot={snapshot} readonly={readonly} />
            ) : tab === '专项' ? (
              <>
                {Object.entries(specials).map(([id, name]) => {
                  const facility = id === 'repair' ? 'workshop' : id;
                  const targets = items.filter(x => x.blueprint === facility);
                  const job = projectItems.find(x => x.blueprint === facility);
                  const ability = view.能力 ?? {};
                  const note = (
                    {
                      research: (ability.研究点 ?? 0) + ' 研究点',
                      identify: (targets[0]?.raw.鉴定队列?.length ?? 0) + ' 件排队',
                      repair: (view.耐久修复?.清单.length ?? 0) + ' 项待修',
                      workshop: (view.遗物 ?? []).filter((x: RecordData) => !x.排队).length + ' 件可选',
                      signal: (ability.绑定?.length ?? 0) + ' / ' + ability.通信上限,
                      forecast: Array.isArray(ability.预警) ? ability.预警.length + ' 项预警' : ability.预警,
                    } as RecordData
                  )[id];
                  return (
                    <section key={id} className="special-entry">
                      <button
                        className="list-row"
                        onClick={() => {
                          if (id === 'repair' && view.耐久修复) setSpecial(id);
                          else if (targets.length === 1) select(targets[0].id);
                          else if (targets.length) setSpecial(id);
                          else if (job) selectProject(job.id);
                          else {
                            openTab('建造');
                            setOrigin(true);
                            beginBuild(facility);
                          }
                        }}
                      >
                        <b>{name}</b>
                        <span>
                          {targets.length
                            ? note
                            : job
                              ? '查看工程'
                              : view.蓝图状态?.[facility]?.原因 || '建造' + blueprint(facility).名称}{' '}
                          ›
                        </span>
                      </button>
                      {!repairing && special === id &&
                        targets.map(x => (
                          <button key={x.id} onClick={() => select(x.id)}>
                            {x.name} · {x.id} · {x.status}
                          </button>
                        ))}
                    </section>
                  );
                })}
              </>
            ) : tab === '账目' ? (
              <>
                <div className="book-jump">
                  {['收支预测', '仓库与待领', '历史账目'].map(name => (
                    <button
                      key={name}
                      aria-pressed={ledger === name}
                      onClick={() => {
                        setLedger(name);
                        setFocusResource(undefined);
                      }}
                    >
                      {name}
                    </button>
                  ))}
                </div>
                {ledger === '收支预测' ? (
                  <>
                    <h3>下一次跨日预测</h3>
                    <DailyBalance snapshot={snapshot} />
                    <details>
                      <summary>资源生产与消耗明细</summary>

                      <MoraleForecast value={view.收支?.民心预测} />
                      <p className="muted">{view.收支?.说明}</p>
                      <table className="archive-grid">
                        <thead>
                          <tr>
                            <th>物资</th>
                            <th>库存</th>
                            <th>入库</th>
                            <th>消耗</th>
                            <th>日净额</th>
                          </tr>
                        </thead>
                        <tbody>
                          {view.收支?.资源?.map((r: RecordData) => (
                            <React.Fragment key={r.资源ID}>
                              <tr>
                                <th scope="row">
                                  {r.名称} <small>({r.单位})</small>
                                </th>
                                <td>{r.库存}</td>
                                <td>{r.入库}</td>
                                <td>{Number((r.运行耗材 + r.居民消耗).toFixed(1))}</td>
                                <td className={r.净额 < 0 ? 'danger-text' : ''}>{signed(r.净额)}</td>
                              </tr>
                              <tr>
                                <td colSpan={5}>
                                  基础产出 {r.基础产出} → 实产 {r.产出} · 运营 −{r.运行耗材} · 居民 −{r.居民消耗} · 待领{' '}
                                  {r.待领}
                                </td>
                              </tr>
                            </React.Fragment>
                          ))}
                        </tbody>
                      </table>
                    </details>
                    <details data-balance="建材" open={focusResource === '建材'}>
                      <summary>可用建材 · {view.收支?.可用建材?.库存.toFixed(1) ?? '—'} 份</summary>
                      {view.收支?.可用建材?.来源.map((x: RecordData, i: number) => (
                        <p key={i}>
                          {x.名称} × {x.数量} {x.单位}
                        </p>
                      ))}
                      <p>预计可用量每日变化 {view.收支?.可用建材?.净额.toFixed(1) ?? '—'} 份</p>
                      <p>含可抵扣材料，机件入库后也计入可用量。</p>
                    </details>
                  </>
                ) : ledger === '仓库与待领' ? (
                  <>
                    <h3>公共仓</h3>
                    {Object.entries(view.仓储?.容量 ?? {}).map(([unit, capacity]) => (
                      <p key={unit}>
                        {unit}：{view.仓储?.已用?.[unit] ?? 0} / {String(capacity)}
                      </p>
                    ))}
                    {Object.keys(system.待领产出 ?? {}).length > 0 && (
                      <>
                        <h3>待领取产出</h3>
                        <p>{formatMaterials(Object.values(system.待领产出))}</p>
                        <button className="primary" disabled={!!readonly} onClick={() => begin({ 类型: '领取产出' })}>
                          核对领取
                        </button>
                      </>
                    )}
                    <details>
                      <summary>库存明细</summary>
                      {聚落库存(state).map(([key, x]) => (
                        <p key={key}>
                          {x.名称} × {x.数量} {x.单位}
                        </p>
                      ))}
                    </details>
                  </>
                ) : (
                  <>
                    <details open>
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
                            {x.提交路线 === '季伯常' ? `提案对象：${x.提案对象 || '据点拥有者'}` : '签发工程单'} · 第{' '}
                            {x.生效日} 天生效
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
            ) : (
              <Lists
                snapshot={snapshot}
                tab={tab}
                facilities={items}
                projects={projectItems}
                navigation={nav}
                update={updateNavigation}
                select={select}
                selectProject={selectProject}
                begin={begin}
                suggest={value => begin(suggestion(snapshot, value).action)}
                build={beginBuild}
              />
            )}
          </div>
        </section>
        {detail && (
          <section className="detail-panel panel" aria-label="基地操作面板">
            <div className="panel-heading">
              <h2>
                {occupation
                  ? '配置职业人口'
                  : replacement
                    ? '替换未提交草稿？'
                    : editing && action
                      ? `${action.类型} · ${actionBlueprint?.名称 ?? ''}`
                      : (current?.name ?? '工程详情')}
              </h2>
            </div>
            <div
              className="panel-content"
              key={JSON.stringify([
                occupation ? '职业' : replacement ? '替换' : editing ? action?.类型 : '详情',
                selected,
                selectedProject,
                action?.蓝图ID,
                action?.实例ID,
                action?.工程ID,
              ])}
            >
              {banners}
              {replacement ? (
                <div className="notice">
                  <p>输入尚未提交。替换会丢弃当前草稿{parent ? '，原父任务仍保留' : ''}。</p>
                  <button
                    onClick={() => {
                      const next = replacement;
                      if (next === parent) setParent(undefined);
                      start(next);
                    }}
                  >
                    替换草稿并继续
                  </button>
                  <button onClick={() => setReplacement(undefined)}>保留当前草稿</button>
                </div>
              ) : occupation ? (
                <Occupation
                  session={occupation}
                  readonly={
                    readonly ||
                    (occupation.identity !== snapshot.identity || occupation.revision !== snapshot.revision
                      ? '状态已变化，请返回后重新打开职业配置。'
                      : '')
                  }
                  onBack={() => setOccupation(undefined)}
                  onSave={input => {
                    bridge.saveOccupation(occupation, input);
                    setOccupation(undefined);
                    setQuote(undefined);
                    setRetry(old => old + 1);
                  }}
                />
              ) : editing && action ? (
                <>
                  {missingTarget && (
                    <p className="notice danger" role="alert">
                      目标已不存在；输入保留供核对，但不能提交。可返回列表另选目标。
                    </p>
                  )}
                  {!plan && (
                    <div aria-live="polite" aria-busy={loading}>
                      {loading ? (
                        <p className="loading">正在核算花费、工期与收支…</p>
                      ) : (
                        priced && <Quote value={priced} action={action} />
                      )}
                    </div>
                  )}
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
                      <div className={`action-hero ${plan ? 'crew-hero' : ''}`}>
                        <Picture id={actionBlueprint.ID} level={actionTarget?.等级 ?? actionProject?.目标等级 ?? 1} />
                        <div>
                          <b>{actionTarget?.名称 ?? actionBlueprint.名称}</b>
                          <p>
                            {plan
                              ? action.类型 === '派工'
                                ? `在岗 ${assignmentTotal(actionExisting)}/${plan.limit} 人 · 满员日产 ${formatResources(plan.config!.产出)}`
                                : `施工上限 ${plan.limit} 人 · ${actionProject ? `已完成 ${actionProject.已完成人日}/${actionProject.总人日} 人日` : '竣工次日生效'}`
                              : '确认前可自由调整'}
                          </p>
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
                  {plan && (
                    <>
                      <QuickImpact
                        action={action}
                        snapshot={snapshot}
                        quote={priced}
                        loading={loading}
                        error={readonly || validateAction(action) || notice}
                      />
                      <div className="quick-crew">
                        <NumberField
                          label={action.类型 === '派工' ? '运营人数' : '施工人数'}
                          value={action.人数}
                          max={plan.max}
                          onChange={n => {
                            if (n !== '' && Number.isSafeInteger(n) && Number(n) >= 0)
                              setAction(plan.adjust(Number(n)));
                          }}
                        />
                        <div className="source-choice">
                          <span>{plan.max === 0 ? '没有可用的合适人手' : formatAssignments(action.职业派工)}</span>
                          <button aria-expanded={sourcesOpen} onClick={() => setSourcesOpen(!sourcesOpen)}>
                            {sourcesOpen ? '收起来源 −' : '调整来源 ＋'}
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                  {workerActions.includes(action.类型) && (
                    <div className="action-grid" hidden={!!plan && !sourcesOpen && action.类型 !== '建造'}>
                      {action.类型 === '建造' && (
                        <button
                          onClick={() =>
                            setAction(
                              withAssignments(
                                action,
                                suggestedAssignments(snapshot, action.蓝图ID, Number(action.数量)),
                              ),
                            )
                          }
                        >
                          使用建议派工
                        </button>
                      )}
                      <button disabled={!!readonly} onClick={openOccupation}>
                        配置职业人口
                      </button>
                    </div>
                  )}
                  {action.类型 === '建造' && (!plan || sourcesOpen) && (
                    <p className="muted">
                      建议来源：{formatAssignments(suggestedAssignments(snapshot, action.蓝图ID, Number(action.数量)))}
                      。仅点击后应用，不自动转派。
                    </p>
                  )}
                  {workerActions.includes(action.类型) && (!plan || sourcesOpen) && (
                    <FocusedWorkerFields
                      key={JSON.stringify([action.类型, action.蓝图ID, action.实例ID, action.工程ID])}
                      snapshot={snapshot}
                      value={action.职业派工 ?? {}}
                      existing={actionExisting}
                      transfer={action.转派?.职业派工}
                      keys={
                        missingTarget
                          ? Object.keys(action.职业派工)
                          : allowedWorkers(actionBlueprint?.ID, constructionAction(action.类型))
                      }
                      label={constructionAction(action.类型) ? '施工职业来源' : '运营职业来源'}
                      onChange={value => setAction(withAssignments(action, value))}
                    />
                  )}
                  {plan && priced && (
                    <details className="quote-details" open={!phone}>
                      <summary>查看完整报价与说明</summary>
                      <Quote value={priced} action={action} />
                    </details>
                  )}
                  {action.类型 === '迁移' && (
                    <section aria-label="编辑迁移职业来源">
                      <p className="notice">
                        已有建筑系统低于版本 2
                        也需核对。以下是建议派工，可在确认前逐职业修改；不直接修改职业人口。修改后会重新报价并校验总占用。
                      </p>
                      {migrationInfo.职业改名?.map((item: RecordData, index: number) => (
                        <p key={index}>
                          {item.旧名} → {item.新名} · {item.人数} 人
                        </p>
                      ))}
                      {(['实例', '工程'] as const).map(kind =>
                        Object.entries<RecordData>(migrationDraft[kind] ?? {}).map(([id, assignment]) => {
                          const row = (kind === '实例' ? migrationInfo.建筑 : migrationInfo.工程)?.find(
                            (x: RecordData) => (x.ID ?? x.实例ID ?? x.映射?.ID ?? x.键) === id,
                          );
                          const target = system[kind]?.[id],
                            bid = row?.蓝图ID ?? row?.映射?.蓝图ID ?? target?.蓝图ID;
                          if (kind === '实例' && bid && !configuration(bid, row?.等级 ?? target?.等级 ?? 1)?.所需人手)
                            return null;
                          return (
                            <details key={`${kind}:${id}`}>
                              <summary>
                                {kind === '实例' ? '运营' : '施工'} ·{' '}
                                {row?.名称 ?? target?.名称 ?? blueprint(bid)?.名称 ?? id} ·{' '}
                                {formatAssignments(assignment)}
                              </summary>
                              <FocusedWorkerFields
                                snapshot={migrationSnapshot}
                                value={assignment}
                                keys={kind === '工程' ? workerKeys : allowedWorkers(bid)}
                                existing={assignment}
                                label={`${id}迁移职业派工`}
                                onChange={value =>
                                  field('迁移派工', {
                                    ...migrationDraft,
                                    [kind]: { ...migrationDraft[kind], [id]: value },
                                  })
                                }
                              />
                            </details>
                          );
                        }),
                      )}
                    </section>
                  )}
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
                                field(
                                  '转派',
                                  event.target.value
                                    ? { 蓝图ID: event.target.value, 职业派工: {}, 人数: 0 }
                                    : undefined,
                                )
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
                            <FocusedWorkerFields
                              key={action.转派.蓝图ID}
                              snapshot={snapshot}
                              value={action.转派.职业派工}
                              keys={workerKeys.filter(key => Number(transferSource[key]) > 0)}
                              capacity={transferSource}
                              label="逐职业转出运营人数"
                              onChange={value => field('转派', withAssignments(action.转派, value))}
                            />
                          )}
                          <p className="muted">
                            转派人数包含在相同职业的施工人数中，不会改变职业总人口；来源不足时整笔操作不保存，减少的产出会列在确认信息中。
                          </p>
                        </>
                      )}
                    </details>
                  )}
                  {action.类型.includes('批量') && (
                    <p className="muted">
                      影响同型全部符合条件对象，不是当前页或搜索结果。运营/施工按稳定 ID
                      分配合计职业人数，后续对象可能归零；批量升级按等级再 ID 选取。
                    </p>
                  )}
                  {validateAction(action) && (
                    <p role="alert" className="notice danger">
                      {validateAction(action)}
                    </p>
                  )}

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

                  {action.类型 === '建造' && currentBlueprint && (
                    <details>
                      <summary>建设前置与逐级资料</summary>
                      <p>单座施工上限 {configuration(currentBlueprint.ID, 1)?.最大施工人数} 人</p>
                      <p>{currentBlueprint.锁定原因}</p>
                      <p>
                        {currentBlueprint.技术 && `技术：${currentBlueprint.技术}`}
                        {currentBlueprint.环境 && ` · 环境：${currentBlueprint.环境}`}
                        {currentBlueprint.最早天数 && ` · 第 ${currentBlueprint.最早天数} 天起`}
                      </p>
                      {[...currentBlueprint.前置, ...(currentBlueprint.任选前置 ?? [])].map(
                        ([id, level]: [string, number]) => (
                          <button key={id} onClick={() => prerequisite(id, level)}>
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
                </>
              ) : current ? (
                <>
                  <div className="building-heading">
                    <Picture id={current.blueprint} level={current.level} />
                    <div>
                      <span className="badge">
                        {current.level} 级 · {current.status}
                      </span>
                      {Object.keys(selectedConfig?.产出 ?? {}).length > 0 && (
                        <p>基础日产 {formatResources(selectedConfig?.产出)}</p>
                      )}
                      {Object.keys(selectedConfig?.效果 ?? {}).length > 0 && (
                        <p>能力 {formatResources(selectedConfig?.效果)}</p>
                      )}
                      {!!selectedConfig?.所需人手 && (
                        <>
                          <p>
                            运营 {current.raw.投入人手 ?? 0} / {selectedConfig?.所需人手 ?? 0} 人
                          </p>
                          <p className="muted">{formatAssignments(current.raw.职业派工)}</p>
                        </>
                      )}
                    </div>
                  </div>
                  {relevantProject ? (
                    <ProjectDetails project={relevantProject} snapshot={snapshot} begin={begin} />
                  ) : (
                    <div className="action-grid">
                      {!!selectedConfig?.所需人手 && (
                        <button
                          disabled={!!readonly}
                          onClick={() => begin({ 类型: '派工', 实例ID: current.id, 人数: current.raw.投入人手 ?? 0 })}
                        >
                          安排人手
                        </button>
                      )}
                      <button
                        disabled={!!readonly || current.level >= blueprint(current.blueprint).最大等级}
                        onClick={() => begin({ 类型: '升级', 实例ID: current.id })}
                      >
                        {current.level >= blueprint(current.blueprint).最大等级 ? '已满级' : '升级'}
                      </button>
                      <button disabled={!!readonly} onClick={() => begin({ 类型: '修缮', 实例ID: current.id })}>
                        修缮
                      </button>
                    </div>
                  )}

                  <div data-special>
                    {['identify', 'workshop'].includes(current.blueprint) && (
                      <Relics bridge={bridge} snapshot={snapshot} instance={current.raw} readonly={readonly} />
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
                  </div>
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
                  <button
                    className="danger"
                    disabled={!!readonly}
                    onClick={() => begin({ 类型: '拆除', 实例ID: current.id })}
                  >
                    拆除
                  </button>
                </>
              ) : project ? (
                <ProjectDetails project={project} snapshot={snapshot} begin={begin} />
              ) : null}
            </div>
            {editing && action && !occupation && !replacement && (
              <footer className="confirmation">
                {plan && (
                  <small className="crew-note">
                    {priced?.可执行
                      ? action.类型 === '建造'
                        ? `扣除 ${formatMaterials(priced.材料)} · ${action.人数 ? '竣工后另派运营' : '无人不推进'}`
                        : `可派人手 ${view.劳动力.施工可用人数} → ${view.劳动力.施工可用人数 + assignmentTotal(actionExisting) - action.人数} 人 · 不改职业`
                      : loading
                        ? '正在重新核算…'
                        : '请先核对方案'}
                  </small>
                )}
                <button
                  disabled={committing}
                  onClick={() => {
                    setAction(undefined);
                    setNotice('');
                    back();
                  }}
                >
                  {phone ? '取消' : '返回'}
                </button>
                <button
                  className={action?.类型 === '拆除' ? 'primary danger' : 'primary'}
                  data-base-confirm
                  aria-label={plan && action.类型 !== '建造' ? '确认' + action.类型 : undefined}
                  disabled={
                    !!readonly ||
                    missingTarget ||
                    committing ||
                    loading ||
                    !!validateAction(action) ||
                    !quote?.result.可执行 ||
                    quote.revision !== snapshot.revision ||
                    quote.service !== snapshot.service ||
                    quote.actionKey !== actionKey
                  }
                  onClick={commit}
                >
                  {committing
                    ? '正在保存…'
                    : action.类型 === '建造' && Number(action.人数) === 0
                      ? '登记工程，暂不施工'
                      : plan && action.类型 !== '建造'
                        ? `确认派 ${action.人数} 人${action.类型 === '派工' ? '运营' : '施工'}`
                        : `确认${action.类型}`}
                </button>
              </footer>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
