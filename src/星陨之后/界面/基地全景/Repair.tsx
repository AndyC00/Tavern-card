import React, { useState } from 'react';
import type { Bridge } from './App';
import type { RecordData, Snapshot } from './model';

export function Repair({ bridge, snapshot, readonly }: { bridge: Bridge; snapshot: Snapshot; readonly: string }) {
  const { view, revision } = snapshot;
  const { 清单, 建材, 禁用 } = view.耐久修复;
  const [category, filter] = useState('全部');
  const [target, select] = useState('');
  const [chosen, change] = useState(1);
  const [pending, review] = useState<{ action: RecordData; message: string; revision: string }>();
  const [busy, lock] = useState(false);
  const [notice, report] = useState('');
  const rows = 清单.filter((item: RecordData) => category === '全部' || category === item.分类);
  const units = Math.min(chosen, rows.find((item: RecordData) => item.键 === target)?.上限 ?? 0);
  const quote = pending?.revision === revision ? pending : undefined;
  const reset = () => {
    review(undefined);
    report('');
  };
  async function submit() {
    if (busy || readonly || 禁用) return;
    lock(true);
    reset();
    try {
      if (quote) {
        const result = await bridge.commit(view.票据, quote.action, revision);
        select('');
        report(result.事实.join(' '));
      } else {
        const action = { 类型: '耐久修复', 目标: target, 份数: units };
        const result = await bridge.preview(action);
        if (!result.可执行) throw Error(result.原因);
        review({ action, message: result.说明.join(' '), revision });
      }
    } catch (error) {
      report((error as Error).message);
    } finally {
      lock(false);
    }
  }
  return (
    <section className="repair" aria-label="工匠坊耐久修复">
      <div className="repair-line"><strong>工匠坊</strong><b>可用建材 {建材} 份</b></div>
      <div className="repair-filters">
        {['全部', '武器', '防具', '饰品'].map(name => (
          <button key={name} disabled={busy} aria-pressed={category === name}
            onClick={() => { reset(); select(''); filter(name); }}>{name}</button>
        ))}
      </div>
      <div role="status">{notice || 禁用 || (建材 < 1 && 清单.length ? '可用建材不足 1 份。' : '')}</div>
      {!rows.length && <p>暂无需要修复的{category === '全部' ? '装备' : category}。</p>}
      {rows.map((item: RecordData) => (
        <article key={item.键}>
          <button className="repair-row" disabled={busy} aria-expanded={target === item.键}
            onClick={() => { reset(); select(target === item.键 ? '' : item.键); change(item.上限 || 1); }}>
            <b>{item.名称}{item.数量 > 1 && ' ×' + item.数量}</b>
            <strong>{item.耐久}/100</strong>
            <small>{item.来源} · {item.分类} · {item.阶位}阶{item.品质}</small>
            <small>修满 {item.修满} 份</small>
          </button>
          {target === item.键 && (
            <div className="repair-form">
              <small>每份恢复 {item.每份} 点耐久{item.数量 > 1 && ' · 仅修复其中一件'}</small>
              {item.上限 > 0 && !禁用 && !readonly && <>
                <label className="repair-line">投入建材
                  <select disabled={busy} value={units} onChange={e => { reset(); change(Number(e.target.value)); }}>
                    {Array.from({ length: item.上限 }, (_, i) => <option key={i} value={i + 1}>{i + 1} 份</option>)}
                  </select>
                </label>
                {quote && <div role="status">{quote.message}</div>}
                <div className="repair-line">
                  <button disabled={busy} onClick={() => { reset(); select(''); }}>取消</button>
                  <button className="primary" disabled={busy || !units} onClick={submit}>
                    {busy ? '核算中…' : quote ? '确认修复' : '预览修复'}
                  </button>
                </div>
              </>}
            </div>
          )}
        </article>
      ))}
    </section>
  );
}
