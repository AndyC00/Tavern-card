import {
  建筑蓝图表 as blueprints,
  建筑等级配置 as configuration,
  获取建筑蓝图 as blueprint,
} from '../../共用/建筑目录';
import { 聚落库存 } from '../../共用/库存';
import { 基地建筑位置 as slot } from '../../共用/基地布局';
export { slot };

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
export type SceneItem = {
  id: string;
  blueprint: string;
  name: string;
  level: number;
  x: number;
  y: number;
  status: string;
  progress?: number;
  project?: string;
  raw: RecordData;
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
    .map(([name, amount]) => `${name} ${amount}`)
    .join(' · ') || '无';
export const formatMaterials = (value: RecordData[] = []) =>
  value.map(x => `${x.阶位 ? x.阶位 + '阶' : ''}${x.名称 ?? x.资源ID} ${x.数量} ${x.单位 ?? ''}`).join(' · ') || '无';

export function sceneItems(snapshot: Snapshot): SceneItem[] {
  const system = snapshot.view.系统 ?? {},
    projects = Object.values<RecordData>(system.工程 ?? {});
  const projectByInstance = new Map(projects.map(project => [project.实例ID, project]));
  const day = Number(snapshot.state.世界?.天数 ?? 0);
  const items = Object.values<RecordData>(system.实例 ?? {}).map(item => {
    const project = projectByInstance.get(item.ID);
    const prediction = snapshot.view.设施运行预测?.[item.ID];
    const status = project
      ? project.状态
      : item.状态 === '损坏'
        ? '损坏'
        : item.生效日 > day
          ? '次日生效'
          : (prediction?.状态 ??
            (item.运行日 === day ? item.运行状态 : undefined) ??
            (configuration(item.蓝图ID, item.等级)?.所需人手 && !item.投入人手 ? '缺员' : '完好'));
    return {
      id: item.ID,
      blueprint: item.蓝图ID,
      name: item.名称,
      level: item.等级,
      ...slot(item.ID),
      status,
      project: project?.ID,
      progress: project ? project.已完成人日 / Math.max(1, project.总人日) : undefined,
      raw: item,
    };
  });
  const ids = new Set(items.map(x => x.id));
  for (const project of projects)
    if (!ids.has(project.实例ID))
      items.push({
        id: project.实例ID,
        blueprint: project.蓝图ID,
        name: blueprint(project.蓝图ID)?.名称 ?? project.蓝图ID,
        level: project.目标等级,
        ...slot(project.实例ID),
        status: project.状态,
        project: project.ID,
        progress: project.已完成人日 / Math.max(1, project.总人日),
        raw: project,
      });
  return items.sort((a, b) => a.y - b.y || a.x - b.x || a.id.localeCompare(b.id));
}
export const needsAttention = (item: SceneItem) => ['缺员', '缺耗材', '损坏', '暂停'].includes(item.status);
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
  if (
    action.转派 &&
    (!action.转派.蓝图ID ||
      action.转派.人数 === '' ||
      !Number.isSafeInteger(Number(action.转派.人数)) ||
      Number(action.转派.人数) < 0)
  )
    return '请选择转派来源并填写非负整数人数。';
  return '';
}

export function publicContext(ticket: RecordData | undefined, state: RecordData, floor: number) {
  // A changed quote/state signature invalidates a quote, not the camera or selected object.
  const position = { 页: ticket?.页 ?? 0 };
  return JSON.stringify([floor, position, state.全局?.当前路线, state.聚落?.名称]);
}
