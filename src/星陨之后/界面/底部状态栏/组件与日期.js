  // ---------- 小部件 ----------
  const 条 = (名, 值, 上限, 色, 后缀 = '', 编辑属性 = '') => {
    const v = num(值), m = Math.max(1, num(上限, 100));
    return `<div class="meter"${编辑属性}><span>${名}</span><span class="track"><span class="fill" style="width:${Math.min(100, v / m * 100)}%;background:${色}"></span></span><span class="num">${v}${上限 !== null ? ' / ' + num(上限, 100) : ''}${后缀}</span></div>`;
  };
// @include ../../共用/末日日历.js
  const 日期 = 天 => {
    if (天 <= 0) return '5月31日（灾变前一天）';
    const { 年, 月, 日 } = 末日日期(天);
    return `灾变第 ${年} 年 · ${月}月${日}日`;
  };
  const 季 = 天 => 天 <= 0 ? '春末' : 末日日期(天).季节;

