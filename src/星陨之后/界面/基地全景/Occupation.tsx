import React, { useState } from 'react';
import { 计算人员分工, 校验整数输入, 人口编辑字段, type 编辑表单 } from '../../共用/数值编辑字段';
import { 职业名称列表, 女性限定职业 } from '../../共用/职业';

export type OccupationSession = { form: 编辑表单; identity: string; revision: string };

type OccupationProps = {
  session: OccupationSession;
  readonly: string;
  onSave(input: Record<string, string>): void | Promise<void>;
  onBack(): void;
};

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function Occupation({ session, readonly, onSave, onBack }: OccupationProps) {
  return (
    <OccupationForm
      key={JSON.stringify([session.identity, session.revision])}
      session={session}
      readonly={readonly}
      onSave={onSave}
      onBack={onBack}
    />
  );
}

function OccupationForm({ session: { form }, readonly, onSave, onBack }: OccupationProps) {
  const fields = form.字段.filter(({ 键 }) => (职业名称列表 as readonly string[]).includes(键));
  const [input, setInput] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map(({ 键, 当前 }) => [键, 当前])),
  );
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState('');
  let totals: ReturnType<typeof 计算人员分工> | undefined;
  let invalid = '';
  try {
    const population = 校验整数输入(人口编辑字段.总人口, String(form.分工总人口));
    const counts = Object.fromEntries(fields.map(({ 键, 规则 }) => [键, 校验整数输入(规则, input[键])]));
    totals = 计算人员分工(population, counts, form.分工女性人数, form.分工女性已确认);
  } catch (error) {
    invalid = errorMessage(error);
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (readonly || invalid || saving) return;
    setSaving(true);
    setFailure('');
    try {
      await onSave(input);
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="occupation-editor" aria-label="人员分工" noValidate onSubmit={save}>
      <h2>{form.标题}</h2>
      <p className="muted">
        这里只调整现有人口的职业总量，不增加人口，不会自动转派或清除建筑、工程的派工。
        如需减少已被占用的职业人数，请先返回工作单释放派工。
      </p>
      <p>
        总人口 {form.分工总人口 === undefined ? '未提供' : form.分工总人口} 人 ·{' '}
        {form.分工女性已确认 ? `已确认女性 ${form.分工女性人数} 人` : '男女人数未确认，女性限定职业不可用'}
      </p>
      <p className="muted">女仆、妓女、陪酒女仅限女性，三项合计不得超过已确认女性人数。</p>
      {fields.map(({ 键, 规则 }) => (
        <div className="worker-row" key={键}>
          <label className="number-field">
            <span>{规则.名称}{(女性限定职业 as readonly string[]).includes(键) ? '（女性限定）' : ''}</span>
            <input
              type="text"
              inputMode="numeric"
              aria-label={规则.名称}
              value={input[键]}
              disabled={Boolean(readonly) || saving}
              onChange={event => {
                setInput({ ...input, [键]: event.target.value });
                setFailure('');
              }}
            />
          </label>
          <small>整数 {规则.下限}–{规则.上限} 人</small>
        </div>
      ))}
      <output aria-live="polite">
        {totals ? `已分配 ${totals.已分配} 人 · 空闲 ${totals.空闲} 人（自动）` : '已分配、空闲（自动）：待输入校验通过后计算'}
      </output>
      {readonly && <p className="notice danger" role="alert">{readonly}</p>}
      {invalid && <p className="notice danger" role="alert">{invalid}</p>}
      {failure && <p className="notice danger" role="alert">{failure}</p>}
      <div className="actions">
        <button type="button" disabled={saving} onClick={onBack}>返回工作单</button>
        <button type="submit" disabled={Boolean(readonly) || Boolean(invalid) || saving}>
          {saving ? '保存中…' : '保存分工并返回'}
        </button>
      </div>
    </form>
  );
}
