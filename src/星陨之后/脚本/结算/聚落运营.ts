import { 读取设施派工, 写入设施派工 } from '../../共用/设施派工.ts'; // @inline
import { 规范职业人口 } from '../../共用/职业.ts'; // @inline
import { 预览职业迁移 } from '../../共用/职业迁移.ts'; // @inline
import { 收缩建筑职业派工 } from '../../共用/建筑引擎.ts'; // @inline

/** 人口变化只收缩既有职业与派工，不生成职业、不推断未知男女。 */
function 同步职业与建筑派工(s: 状态提示记录, 报: string[] = []) {
  if (!plain(s.聚落) || 预览职业迁移(s).需要迁移) return [];
  const 事实 = [...规范职业人口(s).事实, ...收缩建筑职业派工(s).事实];
  if (事实.length) {
    报.push(`【职业派工】${事实.join('；')}`);
    const 记 = ensure(s, ['记录']);
    记.最近事件 = [...(Array.isArray(记.最近事件) ? 记.最近事件 : []), `第${num(s.世界?.天数, 1)}天：${事实.join('；')}`].slice(-30);
  }
  return 事实;
}
