import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { baseWorkerSource } from './打包基地全景.mjs';
import { 初始化建筑系统, 预览建筑操作, 预览建筑决策, 提交建筑操作, 结算建筑日, 预览建筑迁移, 预览建筑收支, 收缩建筑职业派工 } from '../共用/建筑引擎.ts';
import { 扣除聚落资源, 读取聚落资源数量 } from '../共用/库存.ts';

function state() {
  return 初始化建筑系统({ 世界:{天数:1}, 聚落:{名称:'测试基地',总人口:20,男性人数:10,女性人数:10,民心:60,分工:{工匠:6}},
    物资:{库存:{建材:{名称:'建材',资源ID:'建材',分类:'材料',数量:100,单位:'份',归属:'聚落'}}} });
}
const action = {类型:'建造',蓝图ID:'rain',数量:1,职业派工:{工匠:3}};

test('真实Worker依赖闭包保留别名，决策及总览与同步路径一致', () => {
  const s = state(), messages = [];
  const self = {postMessage: message => messages.push(message)};
  new vm.Script(baseWorkerSource()).runInNewContext({self, structuredClone});
  self.onmessage({data:{id:1,state:s,action}});
  assert.equal(messages[0].error, undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(messages[0].result)), JSON.parse(JSON.stringify(预览建筑决策(s, action))));
  self.onmessage({data:{id:2,state:s,action:{类型:'__总览预测'}}});
  assert.equal(messages[1].error, undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(messages[1].result.收支)), JSON.parse(JSON.stringify(预览建筑收支(s))));
});

test('口粮按公共归属与食物饮水分类：面包矿泉水预测和实扣一致', () => {
  const s = state();
  s.物资.库存.面包 = {名称:'面包',分类:'食物',数量:50,单位:'份',归属:'测试基地'};
  s.物资.库存.矿泉水 = {名称:'矿泉水',分类:'饮水',数量:50,单位:'份',归属:'测试基地'};
  assert.equal(读取聚落资源数量(s,'食物'),50);
  const v = 预览建筑决策(s,action);
  assert.equal(v.可执行,true);
  assert.deepEqual(v.缺口,{});
  assert.equal(v.预计天数,2);
  assert.equal(扣除聚落资源(s,'食物',20),0);
  assert.equal(s.物资.库存.面包.数量,30);
  assert.equal(预览建筑收支(s).资源.find(x=>x.资源ID==='食物').库存,30);
});

test('版本2缺职业明细不能静默日结或执行操作，保留迁移证据', () => {
  const s = state();
  s.聚落.建筑系统.实例.B1 = {ID:'B1',蓝图ID:'rain',等级:1,状态:'完好',投入人手:3,生效日:1};
  assert.equal(预览建筑迁移(s).需要迁移,true);
  收缩建筑职业派工(s);
  assert.equal(s.聚落.建筑系统.实例.B1.投入人手,3);
  assert.equal(s.聚落.建筑系统.实例.B1.职业派工,undefined);
  assert.equal(预览建筑操作(s,action).可执行,false);
  assert.equal(提交建筑操作(s,action).成功,false);
  const d = 结算建筑日(s,2);
  assert.equal(d.错误,'等待迁移');
  assert.equal(d.新状态.聚落.建筑系统.实例.B1.投入人手,3);
  assert.equal(d.新状态.聚落.建筑系统.实例.B1.职业派工,undefined);
  assert.equal(预览建筑迁移(d.新状态).需要迁移,true);
});

test('运营试扣耗材保留聚落名称和人物上下文', () => {
  const s = state();
  s.聚落.建筑系统.实例.P1 = {ID:'P1',蓝图ID:'power',等级:1,状态:'完好',投入人手:2,职业派工:{工匠:2},生效日:1};
  s.物资.库存.燃油 = {名称:'燃料',资源ID:'燃料',分类:'材料',数量:2,单位:'份',归属:'测试基地',位置:'仓库'};
  const d=结算建筑日(s,2);
  assert.equal(d.错误,undefined);
  assert.equal(d.新状态.聚落.建筑系统.实例.P1.运行状态,'运行');
  assert.equal(d.新状态.物资.库存.燃油.数量,1);
  assert.equal(d.新状态.聚落.建筑系统.实例.P1.当日产出.电力,6);
});

test('粗预览按实际逐座派工计算批建工期，单工单重派使用新人数', () => {
  const s=state();
  assert.equal(预览建筑操作(s,{...action,数量:2,职业派工:{工匠:4}}).预计天数,6);
  assert.equal(预览建筑操作(s,{...action,数量:2}).预计天数,null);
  const built=提交建筑操作(s,{...action,职业派工:{}});
  assert.equal(built.成功,true);
  const 工程ID=Object.keys(built.新状态.聚落.建筑系统.工程)[0];
  assert.equal(预览建筑操作(built.新状态,{类型:'施工派工',工程ID,职业派工:{工匠:3}}).预计天数,2);
});
