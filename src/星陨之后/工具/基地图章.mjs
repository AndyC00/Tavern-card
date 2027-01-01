// 图章按功能绑定，轻量首页和延迟加载后的首页使用同一组离线线稿。
const 印面 = {
  设施: 'M2 10 10 3l8 7M4 9v11h6m-2 0v-7h3v3M18 10v2m0 8v2m-6-6h2m8 0h2m-10-4 1 1m6 6 1 1m-8 0 1-1m6-6 1-1M22 16a4 4 0 1 1-8 0 4 4 0 1 1 8 0M18 15.5v1',
  建造: 'M3 6l3-3 15 15-3 3zM7 10l2-2m1 5 2-2m1 5 2-2M3 19l6-6m-4 8 6-6M13 9l3-3m-2 5 4-4m-5-3q4-3 8 2l1 2-3 3-6-7zM3 19l2 2',
  工程: 'M2 21h20M4 21V7m10 14V7M2 8h14M2 14h14M4 8l10 6-10 7M5 4h6M19 21V8m-2 0V3h5v5z',
  人口: 'M15 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0M7 20v-2a5 5 0 0 1 10 0v2zM6 7a3 3 0 0 0 0 6m0 1q-4 0-4 5h2M18 7a3 3 0 0 1 0 6m0 1q4 0 4 5h-2',
  账目: 'M2 8l7-4 7 4-7 4-7-4v9l7 4 3-2M9 12v9M6 6l7 4m1 1h8v10h-8zM16 14h4m-4 3h3',
  专项: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 1v3m0 16v3M1 12h3m16 0h3M12 6l1.8 4 4.2.6-3 3 .7 4.4-3.7-2-3.7 2 .7-4.4-3-3 4.2-.6z',
};
export const 图章样式 = Object.entries(印面)
  .map(([页, 线]) => {
    const 图 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${线}"/></svg>`;
    return `.base-summary .entries [data-base-open="${页}"] i:before{mask:url("data:image/svg+xml,${encodeURIComponent(图)}") center/contain no-repeat}`;
  })
  .join('');
