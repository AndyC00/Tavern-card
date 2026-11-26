import { 外貌栏位, 取人物外貌 } from '../../共用/外貌资料.ts'; // @inline

  declare const 数值编辑属性: (可编辑: boolean, 组: string, ...键: string[]) => string;

  const 固有外貌卡 = (名: string, 可编辑: boolean) => `<div class="card" data-appearance-person="${esc(名)}"${数值编辑属性(可编辑, '固有外貌', 名)}><div class="h-title">固有外貌</div>
    <dl class="appearance-list">${外貌栏位.map(栏 => `<div><dt>${栏}</dt><dd data-appearance-field="${栏}">未记录</dd></div>`).join('')}</dl></div>`;

  const 刷新固有外貌 = (状态: Record<string, any> | null) => {
    const 卡 = 选('[data-appearance-person]');
    const 名 = 卡?.dataset.appearancePerson;
    const 人 = 名 && 状态?.人物?.[名];
    if (!人 || 性别(名, 人) !== '女') return;
    const 外貌 = 取人物外貌(名 as string, 人.外在);
    for (const 栏 of 外貌栏位) {
      const 单元 = 卡.querySelector(`[data-appearance-field="${栏}"]`);
      const 值 = 外貌[栏] || '未记录';
      if (单元 && 单元.textContent !== 值) 单元.textContent = 值;
    }
  };
