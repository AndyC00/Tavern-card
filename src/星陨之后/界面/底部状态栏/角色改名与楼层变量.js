import { 末楼, 读状态楼层, 读物资状态楼层 } from '../../共用/楼层快照.ts'; // @inline

  // ---------- 主角改名：开局页填的姓/名 → 显示用的替换表（内部变量键始终是 陆知行 / 季伯常） ----------
// @include ../../共用/主角改名.js

// @include ../../共用/显示改名.js

  // ---------- 取数 ----------
  const 本楼 = () => (typeof getCurrentMessageId === 'function' ? getCurrentMessageId() : -1);
  const 读编辑楼层 = () => {
    const 当前楼 = 本楼();
    if (当前楼 < 0) return null;
    const 最新档 = 读状态楼层();
    return 最新档 && 最新档.选项.message_id <= 当前楼 ? 最新档 : null;
  };

