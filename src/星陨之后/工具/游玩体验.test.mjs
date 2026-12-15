import test from 'node:test';
import assert from 'node:assert/strict';
import { 生存预警 } from '../界面/底部状态栏/生存预警.ts';
import { 基地列表摘要 } from '../共用/基地列表.ts';
import { 创建服务恢复 } from '../共用/服务恢复.ts';
import { 同场同行队友 } from '../共用/地点地图.ts';

test('预警只列同场同行和主角，严重优先，排除待补、缺值与离队人物', () => {
  const s = { 全局: { 当前路线: '陆知行' }, 开局: { 已完成: true }, 人物: {
    陆知行: { 生存: { 水分: 29, 饱食度: 30, 理智: 50 }, 能力池: { 生命: 30, 生命上限: 100 } },
    同伴: { 状态: '同行', 生存: { 理智: 39, 水分: 19, 饱食度: 20 } },
    其他: { 状态: '失散', 生存: { 理智: 1 } },
  } };
  const 检查 = 范围 => 生存预警(s, 范围, 同场同行队友(s));
  assert.equal(检查('关闭').length, 0);
  assert.deepEqual(检查('主角').map(项 => 项.入口), ['药品', '食水']);
  assert.deepEqual(检查('严重').map(项 => 项.文), ['水分 19/100', '理智 39/100']);
  assert.deepEqual(检查('同场').map(项 => 项.严重), [true, true, false, false, false]);
  s.开局.待补全明细 = [{ 路径: ['人物', '陆知行', '能力池', '生命上限'] }];
  s.人物.同伴.状态 = '外出';
  assert.deepEqual(检查('同场').map(项 => 项.文), ['水分 29/100']);
  s.开局.已完成 = false;
  assert.deepEqual(检查('同场'), []);
});

test('基地预测沿用账目，区分短缺、持平、并列以及未完成预测', () => {
  const s = { 聚落: { 名称: '青竹' } };
  const 资源 = ['食物', '水'].map(资源ID => ({ 资源ID, 库存: 1, 入库: 2, 运行耗材: 1, 居民消耗: 4, 净额: -3, 可撑天数: 0 }));
  const 视图 = { 收支: { 资源, 可撑天数: 0 }, 系统: { 版本: 2, 待领产出: { a: { 资源ID: '水', 名称: '净水', 数量: 8, 单位: '份' } } } };
  const html = () => 基地列表摘要(s, 视图);
  assert.match(html(), /食物、水下次日结不足/);
  assert.match(html(), /下次缺 2/);
  assert.match(html(), /未计入库存.*净水8份/);
  assert.match(html(), /data-base-open="账目"/);
  for (const 项 of 资源) Object.assign(项, { 净额: 0, 可撑天数: null });
  视图.收支.可撑天数 = null;
  assert.match(html(), /平衡或有结余/);
  for (const 情况 of [{ 预测中: true }, { 预测错误: 'failed' }, { 迁移: { 需要迁移: true } }]) {
    assert.doesNotMatch(基地列表摘要(s, { ...视图, ...情况 }), /平衡或有结余/);
  }
});

test('服务恢复合并等待，超时不叠加监听，重连只取新接口，销毁丢弃迟到结果', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let 次数 = 0, 允许, 行;
  const 文档 = { createElement: () => ({ append(...子) { this.子 = 子; }, remove() {} }) };
  const 区 = { ownerDocument: 文档, append(el) { 行 = el; }, replaceChildren() {}, hidden: true };
  const 恢复 = 创建服务恢复(区);
  const 清空微任务 = () => new Promise(resolve => setImmediate(resolve));
  globalThis.waitGlobalInitialized = () => {
    次数++;
    if (次数 === 1) throw Error('fixture rejection');
    return new Promise(resolve => { 允许 = resolve; });
  };
  try {
    const 连接 = 恢复.等待('示例服务');
    assert.equal(连接, 恢复.等待('示例服务'));
    await 清空微任务();
    assert.match(行.子[0].textContent, /失败/);
    行.子[1].onclick();
    await 清空微任务();
    t.mock.timers.tick(5000);
    assert.match(行.子[0].textContent, /较慢/);
    globalThis.示例服务 = '新';
    行.子[1].onclick();
    assert.equal(await 连接, '新');
    assert.equal(次数, 2);
    assert.equal(区.hidden, true);
    const 旧允许 = 允许;
    let 回调 = 0;
    void 恢复.等待('示例服务').then(() => 回调++);
    await 清空微任务();
    旧允许('旧');
    await 清空微任务();
    assert.equal(回调, 0);
    恢复.销毁();
    允许('过期');
    await 清空微任务();
    assert.equal(回调, 0);
  } finally {
    delete globalThis.waitGlobalInitialized;
    delete globalThis.示例服务;
  }
});
