  const 标准年龄 = 输入 => {
    const 文本 = typeof 输入 === 'string' ? 输入.trim().match(/^(\d+)\s*岁?$/)?.[1] : null;
    const 岁数 = typeof 输入 === 'number' ? 输入 : Number(文本);
    return Number.isSafeInteger(岁数) && 岁数 > 0 ? 岁数 : 0;
  };

  const 年龄变量 = '星陨之后·已确认年龄';
  const 已确认年龄 = () => typeof getVariables === 'function' ? getVariables({ type: 'chat' })[年龄变量] ?? {} : {};
  const 人物年龄 = (名, 人, 登记表 = 已确认年龄()) => {
    const 楼层年龄 = 标准年龄(人?.年龄);
    const 登记岁数 = 标准年龄(登记表?.[名]);
    return { 岁数: 登记岁数 || 楼层年龄, 来自聊天: 登记岁数 > 0 && 登记岁数 !== 楼层年龄 };
  };

  const 登记年龄 = 年龄 => updateVariablesWith(变量 => {
    变量[年龄变量] = { ...年龄, ...变量[年龄变量] };
    return 变量;
  }, { type: 'chat' })[年龄变量];
