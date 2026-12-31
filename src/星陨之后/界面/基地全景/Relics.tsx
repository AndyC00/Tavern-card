import React, { useEffect, useState } from 'react';
import type { Bridge } from './App';
import type { RecordData, Snapshot } from './model';

export function Relics({
  bridge,
  snapshot,
  instance,
  readonly,
}: {
  bridge: Bridge;
  snapshot: Snapshot;
  instance: RecordData;
  readonly: string;
}) {
  const [selected, select] = useState<string[]>([]);
  const [target, choose] = useState('');
  const [category, setCategory] = useState('武器');
  const [pending, review] = useState<{ action: RecordData; message: string; revision: string }>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const { view, state, revision } = snapshot;
  useEffect(() => {
    select([]);
    choose('');
    review(undefined);
    setNotice('');
  }, [snapshot.identity, instance.ID]);
  const relics: RecordData[] = view.遗物 ?? [];
  const queue: RecordData[] = instance.鉴定队列 ?? [];
  const identify = instance.蓝图ID === 'identify';
  const candidates = relics.filter(item => !item.排队 && (!identify || !item.已鉴定));
  const running = instance.运行日 === state.世界?.天数 && instance.运行状态 === '运行' && instance.状态 === '完好';
  const availableSelected = selected.filter(key => candidates.some(item => item.键 === key));
  const operate = async (action: RecordData) => {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try {
      const preview = await bridge.preview(action);
      if (!preview.可执行) throw Error(preview.原因 || '当前无法操作。');
      review({ action, message: (preview.说明 ?? []).join(' · '), revision });
    } catch (error) {
      setNotice((error as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const confirmAction = async () => {
    if (!pending || busy || readonly || revision !== pending.revision) return;
    const { action } = pending;
    setBusy(true);
    try {
      const result = await bridge.commit(view.票据, action, revision);
      setNotice((result.事实 ?? []).join('\n'));
      select([]);
      choose('');
    } catch (error) {
      setNotice((error as Error).message);
    } finally {
      review(undefined);
      setBusy(false);
    }
  };
  const label = (item: RecordData) =>
    `${item.名称} · ${item.已鉴定 ? `${item.阶位}阶·${item.品质}·${item.特性 || ''}` : '未鉴定'} · ${item.重量}kg · ${item.来源}`;
  return (
    <section aria-label={identify ? '遗物鉴定' : '遗物铸造'}>
      <h3>{identify ? '遗物鉴定 · 每日一件' : '遗物铸造'}</h3>
      {pending ? (
        <div className="notice" role="status">
          <p>{pending.message}</p>
          {pending.revision !== revision && <p>状态已变化，请返回重新预览。</p>}
          <button disabled={busy} onClick={() => review(undefined)}>
            返回修改
          </button>
          <button
            className="primary"
            disabled={busy || !!readonly || pending.revision !== revision}
            onClick={confirmAction}
          >
            确认{pending.action.类型}
          </button>
        </div>
      ) : (
        <>
          {!running && <p>当前未正常运营。满足当日派工及供给后可提交，已排队鉴定在停工日暂停。</p>}
          {identify ? (
            <>
              <p>按点击顺序追加。背包遗物自动入仓，跨日揭示一件，取消后留在仓库。</p>
              {candidates.map(item => (
                <label className="list-row" key={item.键}>
                  <input
                    type="checkbox"
                    checked={availableSelected.includes(item.键)}
                    disabled={!!readonly || busy || !running}
                    onChange={event =>
                      select(
                        event.target.checked
                          ? [...availableSelected, item.键]
                          : availableSelected.filter(key => key !== item.键),
                      )
                    }
                  />
                  <span>
                    {availableSelected.includes(item.键) ? `${availableSelected.indexOf(item.键) + 1}. ` : ''}
                    {label(item)}
                  </span>
                </label>
              ))}
              {!candidates.length && <p>没有可提交的未鉴定遗物。</p>}
              <button
                disabled={!!readonly || busy || !running || !availableSelected.length}
                onClick={() => operate({ 类型: '鉴定入队', 实例ID: instance.ID, 物品: availableSelected })}
              >
                加入鉴定队列 {availableSelected.length}件
              </button>
              <h4>鉴定队列 · {queue.length}件</h4>
              {queue.map((item, index) => (
                <div className="list-row" key={item.物品}>
                  <span>
                    {index + 1}. {state.物资?.库存?.[item.物品]?.名称 || '待核对遗物'} ·{' '}
                    {running ? `预计${index + 1}次跨日后` : '停工等待'}（持续正常运营时）
                  </span>
                  <button
                    disabled={!!readonly || busy}
                    onClick={() => operate({ 类型: '取消鉴定', 实例ID: instance.ID, 目标: item.物品 })}
                  >
                    取消
                  </button>
                </div>
              ))}
            </>
          ) : (
            <>
              <label>
                选择遗物{' '}
                <select value={target} disabled={!!readonly || busy} onChange={event => choose(event.target.value)}>
                  <option value="">请选择</option>
                  {candidates.map(item => (
                    <option key={item.键} value={item.键}>
                      {label(item)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                铸造类型{' '}
                <select value={category} disabled={busy} onChange={event => setCategory(event.target.value)}>
                  {['武器', '防具', '饰品'].map(type => (
                    <option key={type}>{type}</option>
                  ))}
                </select>
              </label>
              <p>消耗一件遗物，无额外材料及工期。未鉴定遗物可盲铸，排队中的遗物须先取消鉴定。成品存入公共仓库。</p>
              <button
                disabled={!!readonly || busy || !running || !candidates.some(item => item.键 === target)}
                onClick={() => operate({ 类型: '遗物铸造', 实例ID: instance.ID, 目标: target, 分类: category })}
              >
                {busy ? '正在铸造…' : '预览铸造'}
              </button>
            </>
          )}
        </>
      )}
      <p role="status">{notice}</p>
    </section>
  );
}
