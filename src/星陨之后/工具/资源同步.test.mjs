import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const original = readFileSync(new URL('./TauriTavern/index.js', import.meta.url), 'utf8');
test('live update replaces packer-owned static resources while preserving player script data', async () => {
  const oldResource = { version: 'old', bottom: 'old UI' }, resource = { version: 'new', bottom: 'new UI' };
  const old = { extensions: { tavern_helper: { scripts: [
    { id: 'phone', data: { starfall_resources: oldResource, theme: 'player', custom: 42 } },
    { id: 'other', data: { value: 'saved' } },
  ], variables: { preserved: true } } }, first_messages: [] };
  const character = { character_version: '1.3', first_mes: 'opening', alternate_greetings: [], extensions: {
    tavern_helper: { scripts: [
      { id: 'phone', enabled: false, data: { starfall_resources: resource, theme: 'default' } },
      { id: 'other', data: { value: 'default' } },
    ], variables: {} }, regex_scripts: [] } };
  const context = { groupId: null, characterId: 0, characters: [{ avatar: '星陨之后.png' }],
    getCurrentChatId: () => 'qa-only', chat: [] };
  let replacement;
  const env = { SillyTavern: { getContext: () => context }, document: { querySelectorAll: () => [] } };
  vm.runInNewContext(original.replaceAll('import.meta.url', "'http://isolated-fixture/'")
    .replace('void sync();', 'globalThis.update = updateCard;'), env);
  await env.update({ getCharacter: async () => old,
    replaceCharacter: async (_id, value) => replacement = value }, character, { avatar: 'same' }, { avatar: 'same' });
  const [phone, other] = replacement.extensions.tavern_helper.scripts;
  assert.equal(phone.data.starfall_resources, resource, 'new shell must never see an old resource version');
  assert.equal(phone.data.theme, 'player');
  assert.equal(phone.data.custom, 42);
  assert.equal(phone.enabled, false, 'metadata publication must not enable the phone');
  assert.equal(other.data.value, 'saved');
  assert.equal(old.extensions.tavern_helper.scripts[0].data.starfall_resources, oldResource);
  assert.equal(replacement.extensions.tavern_helper.variables.preserved, true);
});
