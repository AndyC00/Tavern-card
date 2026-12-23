/* eslint-disable import-x/no-nodejs-modules -- Node-only regression tests. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { buildCard } from './打包.mjs';
import { 开局阶位数值, 品级上限 } from '../共用/阶位成长.ts';
import { 读取异能目录, 规范异能 } from '../共用/异能目录.ts';
import { 开局补全明细, 保存开局缺项 } from '../共用/开局补全.ts';

const 源码 = 名 => readFileSync(new URL(`../界面/开局页/${名}`, import.meta.url), 'utf8');
const 纯源码 = 源码('路线预览.js');
const 数据源码 = 源码('时间地点与人物.js');
const { 时间点表, 人物表, 品级 } = structuredClone(runInNewContext(`${数据源码}\n({ 时间点表, 人物表, 品级 });`));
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
  选('#欲系-觉醒者').value = '季伯常';
  for (const [id, value] of Object.entries(填写)) 选('#' + id).value = value;
  选('#聚落规模').value = '无';
  const 环境 = {
    document: { querySelector: 选, querySelectorAll: () => [], getElementById: id => 选('#' + id) }, 选, 选全: () => [],
    人物表, 品级, 已开局: false, 当前时间: 时间.键, 时: () => 时间, 读同行者: () => 自定义,
    opt: (列, first) => (first === undefined ? '' : `<option value="">${first}</option>`) + 列.map(v => `<option>${v}</option>`).join(''),
    esc: v => String(v), 女性名单: () => [], 刷新开局按钮() {}, 存草稿() {},
    关系: ['无', '恋人', '夫妻'], 读伴侣: () => [], 地图表: [],
    规范外在: () => ({}), 标准年龄: () => 0, 开局阶位数值, 规范异能, 品级上限,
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

test('实际开局生成以稳定系别ID落盘：双路线、三欲系名单及所有主副异能均为目录标准元数据', () => {
  for (const 路线 of ['陆知行', '季伯常']) for (const 觉醒 of ['季伯常', '陆知行', '两人']) {
    const 页 = 表单环境(时间点表[2], {}, [{ 姓名: '同行甲', 性别: '男', 异能: 'wind', 品级: 'B', 阶位: '2' }], {
      '欲系-觉醒者': 觉醒, '季伯-系别ID': 'earth', '季伯-品级': 'A', '沈曼青-品级': 'SSS',
    });
    const { stat } = 页.生成(路线), 已保存 = JSON.parse(JSON.stringify(stat));
    assert.equal(已保存.全局.结构版本, 2);
    assert.equal(已保存.人物.陆知行.实力.主异能.系别ID, 'space');
    assert.equal(已保存.人物.陆知行.实力.副异能.全元素.系别ID, 'all');
    assert.equal(已保存.人物.沈曼青.实力.主异能.品级, 'SSS');
    assert.equal(已保存.人物.同行甲.实力.主异能.系别ID, 'wind');
    assert.equal(已保存.人物.同行甲.实力.主异能.品级, 'B');
    assert.equal(已保存.人物.季伯常.实力.主异能.系别ID, 觉醒 === '陆知行' ? 'earth' : 'desire');
    assert.equal(已保存.人物.季伯常.实力.主异能.品级, 觉醒 === '陆知行' ? 'A' : '神阶');
    assert.equal(已保存.人物.陆知行.实力.副异能.欲系?.系别ID, 觉醒 === '季伯常' ? undefined : 'desire');
    for (const [名, 人] of Object.entries(已保存.人物)) for (const 能 of [人.实力.主异能, ...Object.values(人.实力.副异能)]) {
      const 允许欲 = 已保存.全局.欲系觉醒者.includes(名);
      assert.deepEqual(能, 规范异能(能, 允许欲));
      assert.deepEqual(Object.keys(能).sort(), ['名称', '品级', '品级进度', '小系', '系别', '系别ID'].sort());
      assert.equal(能.品级进度, 0);
      assert.equal(人.实力.技能, undefined);
    }
  }
});

test('公开异能伪装只写叙事：欲系与无欲季伯都不从公开文本授系、改品级或增加副异能', () => {
  for (const 觉醒 of ['季伯常', '陆知行']) {
    const 页 = 表单环境(时间点表[2], {}, [], { '欲系-觉醒者': 觉醒, '季伯-系别ID': 'water', '季伯-品级': 'C' });
    const 先 = 页.生成('陆知行').stat.人物.季伯常.实力;
    for (const 伪装 of ['土系、风系，全是 B 级', '精神系 SSS，时间系 神阶', '欲系 神阶，火系 S']) {
      页.选('#季伯-对外').value = 伪装;
      const { stat, 消息 } = 页.生成('陆知行'), 人 = stat.人物.季伯常;
      assert.deepEqual(structuredClone(人.实力), structuredClone(先));
      assert.equal(人.公开异能, 伪装);
      assert.ok(人.开局状态.includes(`对外宣称的异能（仅叙事，不授予能力）：${伪装}`));
      assert.ok(消息.includes(伪装));
    }
  }
  const 空白 = 表单环境(时间点表[2], {}, [], { '欲系-觉醒者': '陆知行', '季伯-对外': '火系 S' }).生成('陆知行').stat;
  assert.equal(空白.人物.季伯常.实力.主异能.系别ID, '');
  assert.equal(空白.人物.季伯常.实力.主异能.品级, 'F');
  assert.ok(空白.开局.待补全明细.some(项 => 项.路径.join('.') === '人物.季伯常.实力.主异能.名称'));
  assert.ok(空白.开局.待补全明细.some(项 => 项.路径.join('.') === '人物.季伯常.实力.主异能.品级'));
});

test('非法自建系ID不猜：名称、自由描述、欲系与非法品级均拒绝；空值保留标准未觉醒与待补项', () => {
  for (const 异能 of ['fire-extra', '火系', '风·元素系', '精神控制混合火系', 'desire']) {
    const 页 = 表单环境(时间点表[2], {}, [{ 姓名: '同行甲', 性别: '男', 异能, 品级: 'B' }]);
    assert.throws(() => 页.生成('陆知行'), 错 => 错.人名 === '同行甲' && 错.字段 === '异能' && /标准目录/.test(错.message));
  }
  for (const 级 of ['神阶', 'S级', 'x']) {
    const 页 = 表单环境(时间点表[2], {}, [{ 姓名: '同行甲', 性别: '男', 异能: 'fire', 品级: 级 }]);
    assert.throws(() => 页.生成('陆知行'), 错 => 错.人名 === '同行甲' && 错.字段 === '品级');
  }
  for (const [系, 级, 字段] of [['desire', 'A', '系别ID'], ['fire-extra', 'B', '系别ID'], ['fire', '神阶', '品级']]) {
    for (const 时间 of [时间点表[0], 时间点表[2]]) {
      const 页 = 表单环境(时间, {}, [], { '欲系-觉醒者': '陆知行', '季伯-系别ID': 系, '季伯-品级': 级 });
      assert.throws(() => 页.生成('陆知行'), 错 => 错.人名 === '季伯常' && 错.字段 === 字段);
    }
  }
  const 非法名单 = 表单环境(时间点表[2], {}, [], { '欲系-觉醒者': '同行甲' });
  assert.throws(() => 非法名单.生成('陆知行'), 错 => 错.字段 === '觉醒者');
  const 空白 = 表单环境(时间点表[2], {}, [{ 姓名: '同行甲', 性别: '男', 异能: '', 品级: '', 开局状态: '火系神阶，能操纵时间' }]).生成('陆知行').stat;
  assert.deepEqual(structuredClone(空白.人物.同行甲.实力.主异能), 规范异能({ 系别ID: '' }));
  for (const 字段 of ['名称', '品级']) assert.ok(空白.开局.待补全明细.some(项 => 项.路径.join('.') === `人物.同行甲.实力.主异能.${字段}`));
});

test('灾前两时间点与三欲系名单均不授系：所有人未觉醒、无副异能，同行者选择仅作叙事计划', () => {
  for (const 时间 of 时间点表.filter(项 => 项.灾前)) for (const 觉醒 of ['季伯常', '陆知行', '两人']) {
    const 页 = 表单环境(时间, {}, [{ 姓名: '同行甲', 性别: '男', 异能: 'fire', 品级: 'S', 阶位: '4' }], {
      '欲系-觉醒者': 觉醒, '季伯-系别ID': 'time', '季伯-品级': 'SSS', '季伯-对外': '时间系，神阶',
    });
    const { stat } = 页.生成('陆知行');
    for (const 人 of Object.values(stat.人物)) {
      assert.equal(人.实力.阶位, 0);
      assert.deepEqual(structuredClone(人.实力.主异能), 规范异能({ 系别ID: '' }));
      assert.deepEqual(structuredClone(人.实力.副异能), {});
    }
    assert.match(stat.人物.同行甲.开局状态, /灾变后异能计划：火（S 级）（仅叙事计划，不授予能力）/);
    if (觉醒 === '陆知行') assert.match(stat.人物.季伯常.开局状态, /灾变后异能计划：时间（SSS 级）（仅叙事计划，不授予能力）/);
    assert.doesNotMatch(JSON.stringify(stat), /冲击后由 AI 照此写入|灾变后将觉醒/);
    assert.equal(stat.开局.灵气冲击已发生, false);
  }
});

test('真实系别原生select只列普通目录ID；欲系名单切换禁用真实选项但保留选择，开局不内嵌完整技能目录', () => {
  const 页 = 表单环境(时间点表[2], {}, [], { '季伯-系别ID': 'earth', '季伯-品级': 'B' });
  runInNewContext(源码('开局表单.js').split('  const 伴侣栏 = ')[0], { 选: 页.选, 时间点表, esc: String, 读取异能目录, opt: () => '', 品级 });
  assert.deepEqual(页.选('#季伯-系别ID').options.map(项 => 项.value), ['', ...读取异能目录().filter(项 => 项.系别ID !== 'desire').map(项 => 项.系别ID)]);
  页.选('#季伯-系别ID').value = 'earth'; 页.选('#季伯-品级').value = 'B';
  页.刷新();
  assert.equal(页.选('#季伯-系别ID').disabled, true);
  assert.equal(页.选('#季伯-品级').disabled, true);
  页.选('#欲系-觉醒者').value = '陆知行'; 页.刷新();
  assert.equal(页.选('#季伯-系别ID').disabled, false);
  assert.equal(页.选('#季伯-品级').disabled, false);
  assert.equal(页.选('#季伯-系别ID').value, 'earth');
  assert.equal(页.选('#季伯-品级').value, 'B');
  页.选('#欲系-觉醒者').value = '两人'; 页.刷新();
  assert.equal(页.选('#季伯-系别ID').disabled, true);
  assert.match(源码('开局表单.js'), /<select class="a-异能">\$\{异能选项\(\)\}<\/select>/);
  assert.match(html, /<select id="季伯-系别ID"><\/select>/);
  assert.doesNotMatch(源码('生成开局状态.js'), /觉醒技能\.ts|规范觉醒系/);
  assert.doesNotMatch(html, /fire\.(ball|spark)/);
});
