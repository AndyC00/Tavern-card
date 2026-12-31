import { 建材数量文本 } from '../../共用/物品规则';
import {
  建筑蓝图表 as blueprints,
  建筑等级配置 as configuration,
  获取建筑蓝图 as blueprint,
} from '../../共用/建筑目录';
import { 聚落库存 } from '../../共用/库存';
import { 基地设施列表, 基地工程列表 } from '../../共用/基地列表';

export type RecordData = Record<string, any>;
export type BaseService = {
  查看(state: RecordData, floor: number): RecordData;
  预览(ticket: RecordData, action: RecordData): RecordData | Promise<RecordData>;
  提交(ticket: RecordData, action: RecordData): RecordData | Promise<RecordData>;
};
export type Snapshot = {
  state: RecordData;
  view: RecordData;
  identity: string;
  revision: string;
  service?: BaseService;
};
export type FacilityRow = {
  id: string;
  blueprint: string;
  name: string;
  level: number;
  status: string;
  progress?: number;
  project?: string;
  raw: RecordData;
  reasons: string[];
};
export type ProjectRow = {
  id: string;
  instance: string;
  blueprint: string;
  name: string;
  level: number;
  status: string;
  progress: number;
  raw: RecordData;
  reasons: string[];
};
export { blueprints, configuration, blueprint };
export function materialStock(state: RecordData) {
  return 聚落库存(state).reduce((total, [, raw]) => {
    const item = raw as RecordData;
    return (
      total +
      ((item.资源ID ? item.资源ID === '建材' : item.名称 === '建材') && (item.单位 ?? '份') === '份'
        ? Number(item.数量 ?? 0)
        : 0)
    );
  }, 0);
}
export const formatResources = (value: RecordData = {}) =>
  Object.entries(value)
    .map(([name, amount]) => `${name} ${name === '建材' ? 建材数量文本(Number(amount)) : amount}`)
    .join(' · ') || '无';
export const formatMaterials = (value: RecordData[] = []) =>
  value.map(x => `${x.阶位 ? x.阶位 + '阶' : ''}${x.名称 ?? x.资源ID} ${x.资源ID === '建材' ? 建材数量文本(x.数量) : x.数量} ${x.单位 ?? ''}`).join(' · ') || '无';

export function facilityRows(snapshot: Snapshot): FacilityRow[] {
  return 基地设施列表(snapshot.state, snapshot.view);
}
export function projectRows(snapshot: Snapshot): ProjectRow[] {
  return 基地工程列表(snapshot.state, snapshot.view);
}
export const needsAttention = (row: { reasons: string[] }) => row.reasons.length > 0;
export const occupationKeys = ['女仆', '妓女', '陪酒女', '战斗人员', '食物收集', '工匠', '研究员', '医护'] as const;
export const workerKeys = [...occupationKeys, '空闲'] as const;
export const workerActions = ['建造', '升级', '修缮', '派工', '施工派工', '批量派工', '批量施工派工', '批量升级'];
export const constructionAction = (type: string) => workerActions.includes(type) && !['派工', '批量派工'].includes(type);
export const migrationNeeded = (view: RecordData) =>
  Boolean(view.迁移?.需要迁移 || (view.系统 && Number(view.系统.版本 ?? 0) < 2));
export function allowedWorkers(id: string, construction = false): readonly string[] {
  const allowed = (blueprint(id) as RecordData | undefined)?.允许职业;
  return construction || allowed === '全部' ? workerKeys : [...(allowed ?? [])];
}
export const assignmentTotal = (assignments: RecordData = {}) =>
  Object.values(assignments).reduce<number>((sum, value) => sum + Number(value), 0);
export const withAssignments = (action: RecordData, assignments: RecordData) => ({
  ...action,
  职业派工: assignments,
  人数: assignmentTotal(assignments),
});
export const formatAssignments = (assignments: RecordData = {}) =>
  Object.entries(assignments).filter(([, count]) => Number(count) > 0).map(([key, count]) => `${key} ${count} 人`).join(' · ') || '未派工';
export function mergeAssignments(rows: RecordData[]) {
  const result: RecordData = {};
  for (const row of rows) for (const [key, count] of Object.entries(row.职业派工 ?? {}))
    result[key] = (result[key] ?? 0) + Number(count);
  return result;
}
export function existingAssignments(snapshot: Snapshot, action: RecordData): RecordData {
  const system = snapshot.view.系统 ?? {};
  if (action.类型 === '派工') return { ...system.实例?.[action.实例ID]?.职业派工 };
  if (action.类型 === '施工派工') return { ...system.工程?.[action.工程ID]?.职业派工 };
  if (action.类型 === '批量派工') return mergeAssignments(Object.values<RecordData>(system.实例 ?? {}).filter(x => x.蓝图ID === action.蓝图ID));
  if (action.类型 === '批量施工派工') return mergeAssignments(Object.values<RecordData>(system.工程 ?? {}).filter(x => x.蓝图ID === action.蓝图ID));
  return {};
}
export function availableWorkers(snapshot: Snapshot, existing: RecordData = {}, transfer: RecordData = {}) {
  return Object.fromEntries(workerKeys.map(key => [key,
    Math.max(0, Number(snapshot.view.劳动力?.职业?.[key]?.可派 ?? 0) + Number(existing[key] ?? 0) + Number(transfer[key] ?? 0)),
  ]));
}
export function migrationWorkerSnapshot(snapshot: Snapshot, migration: RecordData, draft: RecordData): Snapshot {
  const totals = migration.职业?.有效分工 ?? migration.职业?.分工;
  if (!totals) return snapshot;
  const operating = mergeAssignments(Object.values<RecordData>(draft.实例 ?? {}).map(职业派工 => ({ 职业派工 })));
  const construction = mergeAssignments(Object.values<RecordData>(draft.工程 ?? {}).map(职业派工 => ({ 职业派工 })));
  const 职业 = Object.fromEntries(workerKeys.map(key => {
    const 总量 = Number(totals[key] ?? 0), 运营占用 = Math.max(0, Number(operating[key]) || 0), 施工占用 = Math.max(0, Number(construction[key]) || 0);
    return [key, { 总量, 运营占用, 施工占用, 可派: 总量 - 运营占用 - 施工占用 }];
  }));
  return { ...snapshot, view: { ...snapshot.view, 劳动力: { ...snapshot.view.劳动力, 职业 } } };
}
const workerOrder = ['空闲', '工匠', ...occupationKeys.filter(key => key !== '工匠')];
// 只填草稿。先保留玩家已选来源，再补合法余量，不从其他设施调人。
function fitWorkers(total: number, keys: readonly string[], free: RecordData, current: RecordData) {
  const result: RecordData = {};
  let remaining = total;
  // 通用岗位与施工沿用原顺序，专岗按蓝图顺序补足，女仆排在原职业之后。
  const order = keys.includes('空闲') ? workerOrder : keys;
  for (const pool of [current, free]) {
    for (const key of order) {
      const used = result[key] ?? 0;
      const extra = Math.min(remaining, Math.min(free[key], Number(pool[key] ?? 0)) - used);
      if (extra > 0) {
        result[key] = used + extra;
        remaining -= extra;
      }
    }
  }
  return result;
}
export function suggestedAssignments(snapshot: Snapshot, blueprintId: string, count = 1) {
  return fitWorkers(suggestedWorkers(snapshot, blueprintId, count), workerKeys, availableWorkers(snapshot), {});
}
export function staffingPlan(snapshot: Snapshot, action: RecordData) {
  const construction = action.类型 !== '派工';
  const system = snapshot.view.系统;
  const target = action.类型 === '建造' ? action : construction ? system.工程[action.工程ID] : system.实例[action.实例ID];
  const config = configuration(target.蓝图ID, target.等级 ?? 1)!;
  const limit = action.类型 === '建造' ? config.最大施工人数 * Number(action.数量)
    : construction ? target.最大施工人数 : config.所需人手;
  const keys = allowedWorkers(target.蓝图ID, construction);
  const existing = existingAssignments(snapshot, action);
  const free = availableWorkers(snapshot, existing);
  const max = Math.min(limit, keys.reduce((sum, key) => sum + free[key], 0));
  return { limit, max, existing, config, adjust: (n: number) =>
    withAssignments(action, fitWorkers(Math.min(n, max), keys, free, action.职业派工 ?? existing)) };
}
export function migrationAssignments(migration: RecordData = {}) {
  const suggestion = migration.建议职业派工 ?? migration.迁移派工;
  const result: RecordData = { 实例: {}, 工程: {} };
  for (const kind of ['实例', '工程'])
    for (const [id, assignments] of Object.entries<RecordData>(suggestion?.[kind] ?? {})) result[kind][id] = { ...assignments };
  for (const [kind, rows] of [['实例', migration.建筑], ['工程', migration.工程]] as const)
    for (const item of rows ?? []) {
      const id = item.ID ?? item.实例ID ?? item.映射?.ID ?? item.键;
      const assignments = item.建议职业派工 ?? item.职业派工 ?? item.映射?.职业派工;
      if (id && assignments && !result[kind][id]) result[kind][id] = { ...assignments };
    }
  return result;
}
export function suggestedWorkers(snapshot: Snapshot, blueprintId: string, count = 1) {
  const free = snapshot.view.劳动力?.施工可用人数 ?? 0;
  return Math.max(0, Math.min(free, (configuration(blueprintId, 1)?.最大施工人数 ?? 0) * count));
}
export function validateAction(action: RecordData): string {
  for (const key of ['人数', '数量', '优先级'])
    if (
      action[key] !== undefined &&
      (action[key] === '' ||
        !Number.isSafeInteger(Number(action[key])) ||
        Number(action[key]) < (key === '数量' ? 1 : 0))
    )
      return key === '数量' ? '建造数量须为至少 1 的整数。' : `${key}须为非负整数。`;
  const validateAssignments = (assignments: unknown): string => {
    if (!assignments || typeof assignments !== 'object' || Array.isArray(assignments)) return '请按职业填写派工明细。';
    for (const [key, value] of Object.entries(assignments)) {
      if (!(workerKeys as readonly string[]).includes(key)) return `未知职业：${key}。`;
      if (value === '' || !Number.isSafeInteger(Number(value)) || Number(value) < 0) return `${key}派工须为非负整数，不能留空。`;
    }
    return '';
  };
  if (workerActions.includes(action.类型)) {
    const error = validateAssignments(action.职业派工);
    if (error) return error;
    if (assignmentTotal(action.职业派工) !== Number(action.人数)) return '派工合计与职业明细不一致，请重新核对。';
  }
  if (
    action.转派 &&
    (!action.转派.蓝图ID ||
      action.转派.人数 === '' ||
      !Number.isSafeInteger(Number(action.转派.人数)) ||
      Number(action.转派.人数) < 0)
  )
    return '请选择转派来源并填写非负整数人数。';
  if (action.转派) {
    const error = validateAssignments(action.转派.职业派工);
    if (error) return error;
    if (assignmentTotal(action.转派.职业派工) !== Number(action.转派.人数)) return '转派合计与职业明细不一致。';
    for (const [key, value] of Object.entries(action.转派.职业派工))
      if (Number(value) > Number(action.职业派工?.[key] ?? 0)) return `${key}转派人数不能超过本次施工派工。`;
  }
  if (action.迁移派工) for (const kind of ['实例', '工程'])
    for (const assignments of Object.values(action.迁移派工[kind] ?? {})) {
      const error = validateAssignments(assignments);
      if (error) return error;
    }
  return '';
}

export function publicContext(ticket: RecordData | undefined, state: RecordData, floor: number) {
  // A changed quote/state signature invalidates a quote, not same-context navigation or a draft.
  const position = { 页: ticket?.页 ?? 0 };
  return JSON.stringify([floor, position, state.全局?.当前路线, state.聚落?.名称]);
}
