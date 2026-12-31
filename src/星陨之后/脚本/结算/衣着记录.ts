import { 规范外在, 衣着部位 } from '../../共用/衣着.ts'; // @inline
import { 使用衣着记录 } from '../../共用/衣着范围.ts'; // @inline
declare const 解析外貌: typeof import('../../共用/外貌资料.ts').解析外貌;

  const 整理人物衣着 = (stat: Record<string, any> | undefined, 前?: Record<string, any>) => {
    for (const [名, 人] of Object.entries(stat?.人物 ?? {})) {
      if (!plain(人)) continue;
      const 角色 = 人 as Record<string, any>;
      const 启用衣着 = 使用衣着记录(名, 角色.性别);
      const 外在 = 启用衣着 ? 规范外在(角色.外在) : { ...角色.外在 };
      if (!启用衣着) { delete 外在.衣着; delete 外在._衣着旧记录; }
      const 前外在 = 前?.人物?.[名]?.外在;
      if (前外在) {
        const 旧 = 规范外在(前外在);
        const 外貌 = { ...解析外貌(旧.固有外貌), ...解析外貌(外在.固有外貌) };
        if (Object.keys(外貌).length) 外在.固有外貌 = 外貌;
        if (!外在.外貌备注 && 旧.外貌备注) 外在.外貌备注 = 旧.外貌备注;
        if (启用衣着) {
          for (const 部位 of 衣着部位) 外在.衣着[部位] ||= 旧.衣着[部位];
          if (!外在._衣着旧记录 && 旧._衣着旧记录) 外在._衣着旧记录 = 旧._衣着旧记录;
        }
      }
      角色.外在 = 外在;
    }
  };
