/* eslint-disable import-x/no-nodejs-modules -- Node-only regression tests. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { buildCard } from './打包.mjs';
import { 开局阶位数值, 品级上限 } from '../共用/阶位成长.ts';
import { 规范觉醒系 } from '../共用/觉醒技能.ts';
import { 开局补全明细, 保存开局缺项 } from '../共用/开局补全.ts';

const 源码 = 名 => readFileSync(new URL(`../界面/开局页/${名}`, import.meta.url), 'utf8');
const 纯源码 = 源码('路线预览.js');
const 数据源码 = 源码('时间地点与人物.js');
const { 时间点表, 人物表 } = structuredClone(runInNewContext(`${数据源码}\n({ 时间点表, 人物表 });`));
const { 路线同行名单, 开局按钮状态 } = runInNewContext(`${纯源码}\n({ 路线同行名单, 开局按钮状态 });`);
const 卡 = buildCard();
const html = 卡.data.first_mes;
const 生成源码 = html.slice(html.indexOf('  const 值 = id'), html.indexOf('  const 恢复开局消息 = '));

function 表单环境(时间, 勾选 = {}, 自定义 = [], 填写 = {}) {
  const 节点 = new Map();
  const 选 = 键 => {
    if (!节点.has(键)) {
      const 类 = new Set();
      const node = { value: '', checked: false, hidden: false, textContent: '', options: [], addEventListener() {},
        classList: { toggle: (名, 有) => 有 ? 类.add(名) : 类.delete(名), contains: 名 => 类.has(名) } };
      Object.defineProperty(node, 'innerHTML', { set(v) {
        this.options = [...v.matchAll(/<option(?: value="([^"]*)")?>([^<]*)<\/option>/g)].map(m => ({ value: m[1] ?? m[2] }));
        this.value = this.options[0]?.value ?? '';
      } });
      节点.set(键, node);
    }
    return 节点.get(键);
  };
  for (const p of 人物表) 选(`#${p.名}-同行`).checked = !!勾选[p.名];
  for (const [id, value] of Object.entries(填写)) 选('#' + id).value = value;
  选('#聚落规模').value = '无';
  const 环境 = {
    document: { querySelector: 选, querySelectorAll: () => [], getElementById: id => 选('#' + id) }, 选, 选全: () => [],
    人物表, 当前时间: 时间.键, 时: () => 时间, 读同行者: () => 自定义,
    opt: (列, first) => (first === undefined ? '' : `<option value="">${first}</option>`) + 列.map(v => `<option>${v}</option>`).join(''),
    esc: v => String(v), 女性名单: () => [], 刷新开局按钮() {}, 存草稿() {},
    关系: ['无', '恋人', '夫妻'], 读伴侣: () => [], 地图表: [],
    规范外在: () => ({}), 标准年龄: () => 0, 开局阶位数值, 规范觉醒系, 品级上限,
    生存初值: {}, 默认感染抗性: 40, 校验女性名分伴侣: (_名, 值) => 值 || '无', 开局补全明细, 保存开局缺项,
  };
  const api = runInNewContext(`${纯源码}\n${源码('条件联动.js')}\n${生成源码}\n({ 生成, 刷新, 刷新名字, 刷新路线预览, 读路线同行 });`, 环境);
  return { ...api, 选 };
}

const 自定义 = [
  { 姓名: '林悦', 状态: '同行', 性别: '女', 异能: '' },
  { 姓名: '陈默', 状态: '在聚落', 性别: '男', 异能: '' },
  { 姓名: '', 状态: '同行' },
];

test('六时间 × 双路线 × 陆季勾选矩阵：纯同行名单与实际生成及各自预览一致', () => {
  let 案例 = 0;
  for (const 时间 of 时间点表) for (const 路线 of ['陆知行', '季伯常']) for (const 陆 of [false, true]) for (const 季 of [false, true]) {
    const 勾选 = { 陆知行: 陆, 季伯常: 季, 苏婉: true };
    const 预期 = 人物表.filter(p => p.名 !== 路线 && 勾选[p.名] && !(时间.灾前 && p.名 === '季伯常')).map(p => p.名).concat('林悦');
    const 输入 = { 路线, 灾前: !!时间.灾前, 人物: 人物表, 勾选, 同行者: 自定义 };
    const 原值 = JSON.stringify(输入);
    assert.deepEqual(structuredClone(路线同行名单(输入)), 预期);
    assert.equal(JSON.stringify(输入), 原值, '纯 helper 不改动输入');
    const 页 = 表单环境(时间, 勾选, 自定义);
    页.刷新路线预览();
    const 键 = 路线 === '陆知行' ? '王' : '季伯';
    assert.equal(页.选(`#开局预览-${键}`).textContent, `以${路线}开局 · 同行：${预期.join('、')}`);
    // 不可用的季路线由按钮拦截；生成矩阵只覆盖合法启动路线。
    if (!(时间.灾前 && 路线 === '季伯常')) {
      const { stat } = 页.生成(路线);
      assert.deepEqual(structuredClone(stat.开局.同行), 预期);
      assert.ok(!stat.开局.同行.includes(路线));
    }
    案例++;
  }
  assert.equal(案例, 48);
});

test('未勾陆且季路线可用时显露陆的缺席字段；切换时间或勾选不清空，陆路线状态和叙述均忽略它们', () => {
  const 时间 = { ...时间点表[2] };
  const 页 = 表单环境(时间, {}, [], { '陆知行-下落': '阵亡', '陆知行-失散原因': '缺席专用的秘密原因' });
  页.刷新();
  assert.equal(页.选('#card-陆知行').classList.contains('is-with'), false);
  const 季 = 页.生成('季伯常');
  assert.equal(季.stat.人物.陆知行.状态, '阵亡');
  assert.equal(季.stat.人物.陆知行.失散原因, '缺席专用的秘密原因');
  assert.match(季.消息, /缺席专用的秘密原因/);
  const 陆 = 页.生成('陆知行');
  assert.equal(陆.stat.人物.陆知行.状态, '同行');
  assert.equal(陆.stat.人物.陆知行.失散原因, '');
  assert.doesNotMatch(JSON.stringify(陆), /缺席专用的秘密原因|陆知行（阵亡）/);
  页.选('#陆知行-同行').checked = true; 页.刷新();
  assert.equal(页.选('#card-陆知行').classList.contains('is-with'), true);
  页.选('#陆知行-同行').checked = false;
  Object.assign(时间, 时间点表[0]); 页.刷新();
  assert.equal(页.选('#card-陆知行').classList.contains('is-with'), true);
  Object.assign(时间, 时间点表[2], { 灾前: false }); 页.刷新();
  assert.equal(页.选('#card-陆知行').classList.contains('is-with'), false);
  assert.equal(页.选('#陆知行-下落').value, '阵亡');
  assert.equal(页.选('#陆知行-失散原因').value, '缺席专用的秘密原因');
  assert.match(源码('开局表单.js'), /仅季伯常路线使用；陆知行路线忽略以下两项/);
  assert.match(源码('style.css'), /\.card\.is-with \.only-lost \{ display: none; \}/);
});

test('双方显示改名刷新两按钮、双预览、徽标及契约签名，规范键不变且装饰不被替换', () => {
  const 页 = 表单环境(时间点表[2], { 陆知行: true, 季伯常: true }, [], {
    '改名-陆-姓': '顾', '改名-陆-名': '明', '改名-季-姓': '林', '改名-季-名': '夜', '开局地点': '浦江塔顶',
  });
  页.刷新();
  assert.equal(页.选('#开局-王').textContent, '以 顾明 开局');
  assert.equal(页.选('#开局-季伯 .t2').textContent, '以 林夜 开局');
  assert.equal(页.选('#开局-季伯 .sign .line').textContent, '林夜');
  assert.equal(页.选('#开局预览-王').textContent, '以顾明开局 · 同行：林夜');
  assert.equal(页.选('#开局预览-季伯').textContent, '以林夜开局 · 同行：顾明');
  assert.match(页.选('#陆知行-tag').textContent, /顾明路线：主角.*林夜路线：同行/);
  assert.match(页.选('#季伯常-tag').textContent, /林夜路线：主角.*顾明路线：同行/);
  assert.match(页.选('#开局摘要').textContent, /开局地点：浦江塔顶.*聚落：无/);
  assert.doesNotMatch(页.选('#开局摘要').textContent, /同行/);
  const { stat } = 页.生成('季伯常');
  assert.equal(stat.全局.当前路线, '季伯常');
  assert.deepEqual(structuredClone(stat.开局.同行), ['陆知行']);
  assert.ok(stat.人物.陆知行 && stat.人物.季伯常);
  assert.equal(stat.人物.顾明, undefined);
  assert.equal(页.选('#开局-季伯').textContent, '', '未覆盖整个装饰按钮');
  assert.match(html, /class="pact"[^>]*[\s\S]*?<svg[\s\S]*?class="t1">魅魔契约[\s\S]*?class="seal">契/);
});

test('禁用原因矩阵优先级：忙碌 > 已保存 > 时间限制 > 可用；每个按钮有可见原因节点关联', () => {
  for (const 正忙 of [false, true]) for (const 已保存 of [false, true]) for (const 时间 of 时间点表) for (const 路线 of ['陆知行', '季伯常']) {
    const 状态 = 开局按钮状态({ 正忙, 已保存, 时间, 路线, 显示名: '林夜' });
    const 受限 = 路线 === '季伯常' && 时间.灾前;
    assert.equal(状态.禁用, !!(正忙 || 已保存 || 受限));
    if (正忙) assert.match(状态.原因, /正在保存设定或生成/);
    else if (已保存) { assert.match(状态.原因, /设定已保存.*重试第一幕/); assert.doesNotMatch(状态.原因, /还没到魔都/); }
    else if (受限) assert.match(状态.原因, /不能以林夜开局.*还没到魔都/);
    else assert.equal(状态.原因, '');
  }
  for (const 键 of ['王', '季伯']) {
    assert.match(html, new RegExp(`id="开局-${键}"[^>]*aria-describedby="开局预览-${键} 开局原因-${键}"`));
    assert.match(html, new RegExp(`id="开局原因-${键}" role="status"`));
  }
  assert.doesNotMatch(源码('style.css'), /\.pact:disabled \.t2::after/);
  assert.match(源码('写入开局.js'), /原因.hidden = !状态.禁用/);
});

test('档案切换不选择路线；共享摘要不再伪装为陆路线同行表，作者说明与自动启动一致', () => {
  const 切换 = 源码('index.js').split("选全('.tab').forEach(tab => tab.onclick = () => {")[1].split('  });')[0];
  assert.doesNotMatch(切换, /开局\(|当前路线|读路线同行|生成\(/);
  assert.match(卡.data.creator_notes, /自动保存设定并生成第一幕，无需手动发送/);
  assert.doesNotMatch(卡.data.creator_notes, /点生成，再发送/);
  assert.match(html, /下方两个按钮各自选择主角，与当前查看的档案无关/);
});
