import React from 'react';
import { 基地今日要事 } from '../../共用/基地列表';
import { art } from './art';
import {
  assignmentTotal,
  configuration,
  formatMaterials,
  formatResources,
  materialStock,
  needsAttention,
  type FacilityRow,
  type ProjectRow,
  type RecordData,
  type Snapshot,
} from './model';

type Props = {
  snapshot: Snapshot;
  facilities: FacilityRow[];
  projects: ProjectRow[];
  openTab(tab: string): void;
  select(id: string): void;
  selectProject(id: string): void;
  suggest(target: { facility?: string; project?: string }): void;
  close(): void;
  outcome?: React.ReactNode;
};

const paths: Record<string, string> = {
  营地: 'M2 20 12 4l10 16H2ZM8 20l4-7 4 7M10 2l2 2 2-2',
  设施: 'M3 21V9l6-6 6 6v12M1 11l8-8 8 8M7 21v-7h4v7M15 10h4l4 5h-8m6 0v6H2M9 9v1',
  工程: 'M14 4l6 6-3 3-2-2L5 21l-3-3 10-10-2-2-4 1C7 3 10 2 14 4ZM19 9l2-2 2 2-2 2',
  建造: 'M12 2l9 5-9 5-9-5 9-5ZM3 7v10l9 5 9-5V7M12 12v10M17 14v5m-2-1 4-2',
  账目: 'M12 6C8 3 5 3 2 4v15c4-1 7-1 10 2 3-3 6-3 10-2V4c-3-1-6-1-10 2Zm0 0v15M5 9l4 1m-4 3 4 1m6-4 4-1m-4 5 4-1',
  返回: 'M20 12H4m7-7-7 7 7 7',
  通过: 'M21 12a9 9 0 1 1-6-8.5M8 11l4 4L22 4',
  警告: 'M10.4 4a1.8 1.8 0 0 1 3.2 0l8.6 15a1.5 1.5 0 0 1-1.3 2H3.1a1.5 1.5 0 0 1-1.3-2zM12 9v5m0 3v.5',
  水: 'M12 2C9 7 5 11 5 15a7 7 0 1 0 14 0c0-4-4-8-7-13Zm0 16a3 3 0 0 1-3-3',
  食物: 'M3 21 17 7M7 17q-6 0-5-5 5 0 5 5Zm0 0q0 6 6 4-1-5-6-4Zm4-4Q6 13 6 7q5 0 5 6Zm0 0q0 6 6 4-1-5-6-4Zm4-4q-5 0-4-6 5 1 4 6Zm0 0q0 6 6 4 0-5-6-4Zm1-1q0-6 6-6 0 6-6 6Z',
  建材: 'M2 4h16v5H2zM6 9h16v5H6zm-4 5h16v5H2zM10 4v5m4 0v5m-4 0v5',
  人手: 'M11 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM1 20q0-6 6-6t6 6zM15 4a4 4 0 0 1 0 8m1 2q6 0 6 6h-5',
  民心: 'M12 21C8 17 2 13 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 5-6 9-10 13Z',
  晨光: 'M2 16h20M5 20h14M6 16a6 6 0 0 1 12 0M12 3v3M2 8l2 2m16 0 2-2M6 4l1 2m10 0 1-2',
  箭头: 'M3 12h17m-7-7 7 7-7 7',
  更多: 'm9 5 7 7-7 7',
};

export function CampIcon({ name }: { name: string }) {
  return (
    <svg className="camp-icon" aria-hidden="true" viewBox="0 0 24 24">
      <path d={paths[name]} />
    </svg>
  );
}

// One static skyline shared by all camps, independent of the number of buildings.
const skyline = (
  <svg className="camp-skyline" viewBox="0 0 480 200" preserveAspectRatio="none" aria-hidden="true">
    <circle cx="324" cy="74" r="24" fill="#fff6c6" />
    <path fill="#f9dca5" opacity=".6" d="M224 64l32-5 12 2 28-3 44 4Z M335 48l48-3 21-4 31 4Z M215 81l42-4 24 1 23-4 54 6Z M402 61l20-3 58 6Z" />
    <path fill="#fff0bc" d="m240 40 1 6 7 1-7 1-1 7-1-7-6-1 6-1zM188 15l2 2-2 2-2-2ZM276 20h2v2h-2ZM222 39h2v2h-2ZM418 17h2v2h-2Z" />
    <path stroke="#364b46" strokeWidth="1.3" fill="none" d="M274 51q5 0 7 4 2-6 9-5m-33 11q4-1 6 3 1-4 6-5m33-22q3 0 4 2 1-3 6-3" />
    <path fill="#998e72" d="M0 89l123 8 31-6 27 5 20-10 13-4 5 3 14-4 20 11 10-3 15 9 18 4 49-26 75 5 60-29v148H0Z" />
    <path fill="#617268" d="M0 93l130 10 35 7 13-5 9 3 25-11 11 3 6-4 18 6 29 14 21-12 12 3 21-12 8 3 21-8 25 7 40-27 56 19v111H0Z" />
    <path fill="#344f46" d="M0 110l149-15 27 3 3-14 3 16 6-5 2 7 6-20 3 24 6-7 4 13 5-17 2 14 7-4 4 9 4-16 4 12 4-26 4 28 4-13 4 16 5-6 7 5 4-15 4 12 5-22 6 25 7-15 2 19 9-6 8 13 172-31v106H0Z" />
    <path fill="#203f39" d="M0 134h160l7-17 6 12 8-34 9 39 6-17 6 17 9-27-5 3 10-43 10 42-5-4 10 27 12-22 8 22 10-9 20 19 148-19 13-59 9 52 14-91 15 79v96H0Z" />
  </svg>
);

function CampHeader({ snapshot: { state, view }, close }: Pick<Props, 'snapshot' | 'close'>) {
  const { 世界 = {}, 聚落 = {} } = state;
  const { 劳动力 = {} } = view;
  const { 天数 = '—', 时间 } = 世界;
  const { 民心 = '—', 总人口 = '—' } = 聚落;
  const { 总人口: residents = 总人口 } = 劳动力;
  const name = 聚落.名称 && 聚落.名称 !== '无' ? 聚落.名称 : '尚无据点';
  return (
    <header className="camp-hero">
      {skyline}
      <img alt="" className="camp-gate" src={art('wall', 1)} />
      <img alt="" className="camp-hut" src={art('housing', 1)} />
      <div className="camp-identity">
        <p><CampIcon name="晨光" /> 第 {天数} 天 {时间 && <time>{时间}</time>}</p>
        <h1 title={name}>{name}</h1>
        <p>
          <span><CampIcon name="人手" /> 居民 {residents}</span>
          <span><CampIcon name="民心" /> 民心 {民心}</span>
        </p>
      </div>
      <button className="camp-close" aria-label="返回原页面" onClick={close}><CampIcon name="返回" /></button>
    </header>
  );
}

function Resources({ snapshot: { state, view }, openTab }: Pick<Props, 'snapshot' | 'openTab'>) {
  const { 收支 = {}, 劳动力 = {} } = view;
  const { 职业: { 空闲: { 可派 = '—' } = {} } = {}, 施工可用人数 = '—' } = 劳动力;
  const { 资源 = [] } = 收支;
  const stats = ['水', '食物'].map(name => {
    const row = 资源.find((r: RecordData) => r.资源ID === name);
    if (view.预测中 || view.预测错误 || !row) {
      return { name, count: '—', note: view.预测中 ? '预测中' : '待核算', alert: false };
    }
    const gap = -row.库存 - row.净额;
    const note = gap > 0 ? `明日缺 ${gap}` : row.净额 < 0 ? `可撑 ${row.可撑天数} 天` : row.净额 > 0 ? `日增 ${row.净额}` : '收支平衡';
    return { name, count: row.库存, note, alert: gap > 0 };
  });
  stats.push(
    { name: '建材', count: materialStock(state), note: '库存', alert: false },
    { name: '可派', count: 施工可用人数, note: `空闲 ${可派}`, alert: false },
  );
  return (
    <div className="camp-stats" role="group" aria-label="资源与人手，点击查看账目">
      {stats.map(({ name, count, note, alert }) => (
        <button key={name} onClick={() => openTab('账目')}>
          <span><CampIcon name={name === '可派' ? '人手' : name} />{name}</span>
          <b>{count}</b>
          <small className={alert ? 'camp-alert' : ''}>{note}</small>
        </button>
      ))}
    </div>
  );
}

type Task = {
  tag: string;
  title: React.ReactNode;
  detail: string;
  hint?: string;
  image: string;
  label: string;
  action(): void;
  suggestion?: string;
  calm?: boolean;
};

const illustration = (row: FacilityRow | ProjectRow) => art(row.blueprint, row.level);
function staff(row: FacilityRow) {
  const { 投入人手 = assignmentTotal(row.raw.职业派工) } = row.raw;
  return `${投入人手}/${configuration(row.blueprint, row.level)!.所需人手} 人在岗`;
}

function facilityTask({ select, suggest }: Props, row: FacilityRow, recommend: boolean): Task {
  const reason = row.status;
  function explanation() {
    switch (reason) {
      case '损坏': return row.project ? '已有相关工程，查看修缮进度' : '查看修缮条件与所需材料';
      case '暂停': return '运营已暂停，原有岗位仍保留';
      case '缺耗材': return `每日需要 ${formatResources(configuration(row.blueprint, row.level)!.日耗)}`;
      case '次日生效': return `第 ${row.raw.生效日} 天生效`;
      default: return staff(row);
    }
  }
  return {
    tag: '设施运营',
    title: `${row.name}${reason}`,
    detail: explanation(),
    image: illustration(row),
    label: recommend ? '预览运营派工' : '查看设施',
    action: recommend ? () => suggest({ facility: row.id }) : () => select(row.id),
    suggestion: recommend ? row.id : undefined,
  };
}

function projectTask({ snapshot: { view }, selectProject, suggest }: Props, row: ProjectRow, recommend: boolean): Task {
  const { 总人日, 已完成人日, 投入人数, 已付材料 = [] } = row.raw;
  const { 工期 = {} } = view;
  const { 预计完工日 } = 工期[row.id] || {};
  const paused = row.status === '暂停';
  const waiting = row.reasons.includes('无人施工');
  const payment = 已付材料.length === 1 ? `${已付材料[0].数量} ${已付材料[0].名称}` : formatMaterials(已付材料);
  const eta = 预计完工日 ? `预计第 ${预计完工日} 天竣工` : view.预测中 ? '工期核算中' : '工期未定';
  return {
    tag: '工程进度',
    title: `${row.name}${paused ? '已暂停' : waiting ? '无人施工' : '施工中'}`,
    detail: paused || waiting
      ? `${已付材料.length ? `已付 ${payment} · ` : ''}还需 ${总人日 - 已完成人日} 人日`
      : `${投入人数} 人 · ${eta}`,
    hint: paused ? '复工后才能继续推进' : waiting ? '安排人手后才会推进' : '竣工次日生效',
    image: illustration(row),
    label: recommend ? '预览施工派工' : '查看工程',
    action: recommend ? () => suggest({ project: row.id }) : () => selectProject(row.id),
    suggestion: recommend ? row.id : undefined,
    calm: !needsAttention(row),
  };
}

/** The forecast is authoritative; only offer to preview a change, never extrapolate its yield here. */
function dailyTasks(props: Props) {
  const { snapshot: { state, view }, facilities, projects, openTab } = props;
  const { 资源, 缺口, 设施ID, 工程ID } = 基地今日要事(state, view, facilities, projects);
  const tasks: Task[] = [];
  const facility = facilities.find(row => row.id === 设施ID);
  const project = projects.find(row => row.id === 工程ID);
  const { 劳动力 = {} } = view;
  if (缺口) {
    const row = view.收支.资源.find((r: RecordData) => r.资源ID === 资源);
    const preview = facility && view.票据;
    tasks.push({
      tag: 资源 === '水' ? '供水告急' : '口粮告急',
      title: <>明天还缺 <em>{缺口}</em> 份{资源}</>,
      detail: `库存 ${row.库存} 份，每日净耗 ${-row.净额} 份`,
      hint: facility ? `${facility.name} · ${staff(facility)}` : '查看入库、消耗和待领产出',
      image: facility ? illustration(facility) : art('warehouse', 1),
      label: preview ? '预览运营派工' : '查看资源收支',
      action: preview ? () => props.suggest({ facility: facility.id }) : () => openTab('账目'),
      suggestion: preview ? facility.id : undefined,
    });
  } else if (facility) {
    tasks.push(facilityTask(props, facility, Boolean(view.票据)));
  }
  if (project) tasks.push(projectTask(props, project, Boolean(view.票据 && 劳动力.施工可用人数 > 0)));

  // Keep the rendered list bounded even in a city with hundreds of stopped facilities.
  let total = tasks.length;
  for (const row of facilities) {
    if (row === facility || !needsAttention(row)) continue;
    total++;
    if (tasks.length < 3) tasks.push(facilityTask(props, row, false));
  }
  for (const row of projects) {
    if (row === project || !needsAttention(row)) continue;
    total++;
    if (tasks.length < 3) tasks.push(projectTask(props, row, false));
  }
  if (!total && !props.outcome) {
    if (projects.length) tasks.push(projectTask(props, projects[0], false));
    else {
      const waiting = view.预测中 || view.预测错误 || !view.收支;
      const growing = !waiting && !facilities.length && view.票据;
      tasks.push({
        tag: waiting ? '收支预测' : '营地近况',
        title: waiting ? view.预测中 ? '正在核算明日收支' : '等待收支记录' : '明天的粮水够用',
        detail: waiting ? '暂不提供派工建议' : growing ? '挑选第一座设施，开始建设' : '暂无需要处理的设施或工程',
        image: art(growing ? 'housing' : 'warehouse', 1),
        label: growing ? '挑选建筑' : '查看资源收支',
        action: () => openTab(growing ? '建造' : '账目'),
        calm: true,
      });
    }
  }
  return { tasks, total };
}

function TaskCard({ task, main }: { task: Task; main: boolean }) {
  const { title, detail, hint, tag, label, image, calm, suggestion, action } = task;
  if (!main) {
    return (
      <button className="camp-secondary" data-base-suggest={suggestion} onClick={action}>
        <img alt="" src={image} />
        <span><b>{title}</b><small>{detail}</small></span>
        <strong>{suggestion ? '预览' : '查看'}<CampIcon name="更多" /></strong>
      </button>
    );
  }
  return (
    <article className={`camp-task${calm ? ' camp-calm' : ''}`}>
      <div className="camp-message">
        <div>
          <strong><CampIcon name={calm ? '通过' : '警告'} />{tag}</strong>
          <h3>{title}</h3>
          <p>{detail}</p>
          {hint && <p>{hint}</p>}
        </div>
        <img src={image} alt="" />
      </div>
      <button className="camp-main-action" data-base-suggest={suggestion} onClick={action}>
        {label}<CampIcon name="箭头" />
      </button>
    </article>
  );
}

export function Home(props: Props) {
  const { snapshot, facilities, select, openTab, close, outcome } = props;
  const { tasks, total } = dailyTasks(props);
  return (
    <section className="camp-home" aria-label="营地概况">
      <CampHeader snapshot={snapshot} close={close} />
      <Resources snapshot={snapshot} openTab={openTab} />
      <div className="camp-body">
        <div className="camp-heading">
          <h2>今日要事</h2>
          <small>{total ? `${total} 项待处理` : snapshot.view.预测中 ? '预测中' : outcome ? '已安排' : '暂无待办'}</small>
        </div>
        {outcome}
        {tasks.map((task, index) => <TaskCard key={index} task={task} main={!index && !outcome} />)}
        {total > tasks.length && <p className="camp-rest">另有 {total - tasks.length} 项，请前往设施或工程查看。</p>}
        <div className="camp-heading">
          <h2>营地设施</h2>
          <button onClick={() => openTab('设施')}>全部 {facilities.length} 座<CampIcon name="更多" /></button>
        </div>
        {facilities.length > 0 && (
          <div className="camp-strip">
            {facilities.slice(0, 5).map(row => (
              <button key={row.id} onClick={() => select(row.id)} aria-label={`${row.name} · ${row.id} · ${row.status}`}>
                <img src={illustration(row)} alt="" />
                <span>{row.name === '雨水收集棚' ? '集水棚' : row.name === '聚落工事' ? '工事' : row.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
