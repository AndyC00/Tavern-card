import React from 'react';
import { CampIcon } from './Home';
import { art } from './art';
import { blueprint, configuration, formatMaterials, formatResources, type RecordData, type Snapshot } from './model';

// 日结展示只读同一笔报价。入库已扣仓容，待领不能算进明日可用量。
const balance = (row: RecordData) => row.库存 + row.净额;
function remainderValue(amount: number, unit: string) {
  return `${amount < 0 ? '缺' : '余'} ${Math.abs(amount)} ${unit}`;
}
function remainder(row: RecordData) {
  return remainderValue(balance(row), row.单位);
}
function equation(row: RecordData) {
  return `库存 ${row.库存} ＋ 入库 ${row.入库} − 消耗 ${row.居民消耗 + row.运行耗材}`;
}

export function DailyBalance({ snapshot: { state, view } }: { snapshot: Snapshot }) {
  const value = view.收支;
  if (!value) return <p className="notice">{view.预测错误 || '正在核算食水，请稍候…'}</p>;
  return <section className="daily-balance">
    <p className="muted">按 {value.口粮人数} 人估算 · {value.可撑天数 === null ? '食水平衡或有结余' : `食水约可撑 ${value.可撑天数} 天`}</p>
    {value.资源.filter((row: RecordData) => ['水', '食物'].includes(row.资源ID)).map((row: RecordData) => (
      <div data-balance={row.资源ID} key={row.资源ID} className={balance(row) < 0 ? 'shortage' : ''}>
        <b><CampIcon name={row.资源ID} />{row.资源ID}
          <span>{balance(row) < 0 ? `明日${remainder(row)}` : row.净额 < 0 ? `可撑 ${row.可撑天数} 天` : row.净额 ? '每日有余' : '收支平衡'}</span>
        </b>
        <meter aria-label={`${row.资源ID}需求覆盖`} min={0} max={Math.max(1, row.居民消耗 + row.运行耗材)} value={row.库存 + row.入库} />
        <p>{equation(row)} ＝ {remainder(row)}</p>
      </div>
    ))}
    {value.民心预测 && <b>预计民心<span>{state.聚落.民心} → {value.民心预测.预计民心}</span></b>}
  </section>;
}

type Decision = { action: RecordData; quote: RecordData; before?: Record<string, number> };
export type Outcome = Decision & { revision: string };

function impact({ action, quote, before }: Decision, snapshot: Snapshot) {
  if (action.类型 === '派工') {
    const facility = snapshot.view.系统.实例[action.实例ID];
    const production = configuration(facility.蓝图ID, facility.等级)!.产出;
    // 派工不会新建工程，决策预览中的演算状态就是本次改派后的状态。
    const row = quote.完工后收支?.find((r: RecordData) => production[r.资源ID] > 0);
    if (row) {
      const previous = snapshot.view.收支?.资源.find((r: RecordData) => r.资源ID === row.资源ID);
      const original = before?.[row.资源ID] ?? (previous ? balance(previous) : undefined);
      return { warning: balance(row) < 0,
        label: `明日${row.资源ID} · ${original !== undefined ? `原${remainderValue(original, row.单位)}` : '按当前配置预测'}`,
        title: balance(row) < 0 ? `仍${remainder(row)}` : `够用，预计${remainder(row)}`,
        note: equation(row) };
    }
    return { warning: quote.生产损失?.length > 0, label: '运营派工 · 不改变职业', title: `调整为 ${action.人数} 人`,
      note: quote.即时收支变化?.map((r: RecordData) => `${r.资源ID} ${r.操作前} → ${r.操作后}`).join(' · ') || '预计资源日净额不变' };
  }
  const warning = !quote.预计完工日 || Object.keys(quote.缺口 ?? {}).length > 0;
  return { warning, label: action.类型 === '建造' ? `花费 ${formatMaterials(quote.材料)}` : '调整施工 · 不重复扣料',
    title: !action.人数 ? '暂不施工，工程不会推进' : quote.预计完工日 ? `预计第 ${quote.预计完工日} 天竣工` : '竣工日期未定',
    note: Object.keys(quote.缺口 ?? {}).length ? `竣工前预计缺口：${formatResources(quote.缺口)}`
      : `首日预计实到 ${quote.预计实到人数} 人 · 竣工次日生效` };
}

export function QuickImpact({ action, snapshot, quote, loading, error }: {
  action: RecordData; snapshot: Snapshot; quote?: RecordData; loading: boolean; error: string;
}) {
  const result = quote?.可执行 && impact({action, quote}, snapshot);
  return <section aria-live="polite" aria-busy={loading} className={`quick-impact ${result?.warning || (!loading && !result) ? 'shortage' : ''}`}>
    {result ? <>
      <span>{result.label}</span>
      <b><CampIcon name={result.warning ? '警告' : '通过'} />{result.title}</b>
      <span>{result.note}</span>
    </> : loading ? <p className="loading">正在核算花费、工期与收支…</p> : <p>{quote?.原因 || error || '等待核算'}</p>}
  </section>;
}

export function StaffingReceipt({ outcome, snapshot, adjust }: { outcome: Outcome; snapshot: Snapshot; adjust(): void }) {
  const { action, quote } = outcome;
  const construction = action.类型 === '施工派工';
  const system = snapshot.view.系统;
  const target = construction ? system.工程[action.工程ID] : system.实例[action.实例ID];
  const result = impact(outcome, snapshot);
  return <section className="staffing-receipt" role="status">
    <img alt="" src={art(target.蓝图ID, target.目标等级 ?? target.等级)} />
    <b><CampIcon name="通过" />{construction ? '施工' : '运营'}派工已保存</b>
    <small className="receipt-original">{result.label}</small>
    <h3 className={result.warning ? 'danger-text' : ''}>{result.title}</h3>
    <p>{target.名称 ?? blueprint(quote.蓝图.ID)?.名称} · 已派 {action.人数} 人</p>
    <p>{result.note}</p>
    <button onClick={adjust}>调整{construction ? '施工' : '运营'}人手 <CampIcon name="箭头" /></button>
  </section>;
}
