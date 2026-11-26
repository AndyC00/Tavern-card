import { 规范外在, 衣着部位 } from '../../共用/衣着.ts'; // @inline

  const 整理人物衣着 = (stat: Record<string, any> | undefined, 前?: Record<string, any>) => {
    for (const [名, 人] of Object.entries(stat?.人物 ?? {})) {
      if (!plain(人)) continue;
      const 角色 = 人 as Record<string, any>;
      const 外在 = 规范外在(角色.外在);
      const 前外在 = 前?.人物?.[名]?.外在;
      if (前外在) {
        const 旧 = 规范外在(前外在);
        for (const 部位 of 衣着部位) 外在.衣着[部位] ||= 旧.衣着[部位];
        if (!外在._衣着旧记录 && 旧._衣着旧记录) 外在._衣着旧记录 = 旧._衣着旧记录;
      }
      角色.外在 = 外在;
    }
  };
