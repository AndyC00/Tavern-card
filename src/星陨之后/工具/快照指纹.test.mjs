/* eslint-disable import-x/no-nodejs-modules -- Node-only regression tests. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const source = readFileSync(new URL('../共用/楼层快照.ts', import.meta.url), 'utf8');
const material = readFileSync(new URL('../脚本/结算/物资结算.ts', import.meta.url), 'utf8');
const writer = material.slice(material.indexOf('function 报价正文摘要('), material.indexOf('function 交易对象在场('));
function environment(text) {
  const messages = [{ role: 'assistant', message: text, swipe_id: 0 }, { role: 'user', message: '确认交易', swipe_id: 0 }];
  const data = { stat_data: { 物资: { 贡献点: { 官方: 7 } } }, xingyun_confirmed_operation: {
    来源: 0, 来源页: 0, 指令: '确认交易', 来源正文: 0,
  } };
  const hash = text => { let n = 2166136261; for (const c of text) n = Math.imul(n ^ c.codePointAt(0), 16777619); return n >>> 0; };
  const ctx = { getLastMessageId: () => 1, getChatMessages: id => [messages[id]],
    getVariables: ({ message_id }) => message_id === 1 ? data : {}, 世界动态散列: hash,
    变量块: /<UpdateVariable\b[^>]*>[\s\S]*?<\/UpdateVariable\s*>/gi };
  const api = runInNewContext(stripTypeScriptTypes(source).replace(/^export /gm, '') + '\n' + stripTypeScriptTypes(writer)
    + '\n({ read: () => 读快照变量({ type: "message", message_id: 1 }), hash: 报价正文摘要 });', ctx);
  data.xingyun_confirmed_operation.来源正文 = api.hash(text);
  return { messages, data, api, hash };
}

test('快照读写共用正文指纹，兼容既有数字回执及多种 MVU 标记', () => {
  for (const text of [
    ' 路商报价。𠮷🙂 ',
    '路商报价。𠮷🙂<UpdateVariable><JSONPatch>[]</JSONPatch></UpdateVariable>',
    '<StatusPlaceHolderImpl/>路商<UpdateVariable data-x="1">\n[]\n</UpdateVariable>报价。𠮷🙂<UPDATEVARIABLE>[]</UPDATEVARIABLE><StatusPlaceHolderImpl/>',
  ]) {
    const { api, data, hash } = environment(text);
    assert.equal(data.xingyun_confirmed_operation.来源正文, hash('路商报价。𠮷🙂'));
    assert.equal(api.read().stat_data.物资.贡献点.官方, 7);
  }
});

test('修复正文指纹不放宽来源、备选、可见性或玩家指令校验', () => {
  const changes = [
    env => { env.messages[0].message = '另一份报价。'; },
    env => { env.messages[0].swipe_id = 1; },
    env => { env.messages[0].is_hidden = true; },
    env => { env.messages[1].is_hidden = true; },
    env => { env.messages[1].message = '取消交易'; },
    env => { env.data.xingyun_confirmed_operation.来源 = 1; },
    env => { env.data.xingyun_confirmed_operation.来源 = -1; },
  ];
  for (const change of changes) {
    const env = environment('路商报价。<UpdateVariable>[]</UpdateVariable>');
    change(env);
    assert.equal(env.api.read().stat_data, undefined);
  }
});
