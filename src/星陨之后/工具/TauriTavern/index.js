const avatarId = '星陨之后.png';
const label = '[星陨之后·本地同步]';
const storageKey = `xingyun-live:${avatarId}`;

async function readAsset(name, type = 'json') {
  const response = await fetch(new URL(name, import.meta.url), { cache: 'no-store' });
  if (!response.ok) throw new Error(`读取 ${name} 失败 (${response.status})`);
  return type === 'blob' ? response.blob() : response.json();
}

function toHelperRegex(rule) {
  const placement = rule.placement;
  return {
    id: rule.id,
    script_name: rule.scriptName,
    enabled: !rule.disabled,
    find_regex: rule.findRegex,
    trim_strings: rule.trimStrings,
    replace_string: rule.replaceString,
    source: {
      user_input: placement.includes(1),
      ai_output: placement.includes(2),
      slash_command: placement.includes(3),
      world_info: placement.includes(5),
      reasoning: placement.includes(6),
    },
    destination: { display: rule.markdownOnly, prompt: rule.promptOnly },
    run_on_edit: rule.runOnEdit,
    min_depth: rule.minDepth,
    max_depth: rule.maxDepth,
  };
}

function sameChat(context, chatId) {
  return (
    !context.groupId &&
    context.characters[context.characterId]?.avatar === avatarId &&
    context.getCurrentChatId() === chatId
  );
}

async function updateCard(helper, character, previous, revisions) {
  const getContext = SillyTavern.getContext;
  const before = getContext();
  const chatId = before.getCurrentChatId();
  const old = await helper.getCharacter(avatarId);
  const incoming = character.extensions.tavern_helper;
  const current = old.extensions.tavern_helper;
  const oldScripts = new Map((current?.scripts ?? []).map(script => [script.id, script]));
  const scripts = incoming.scripts.map(script => ({
    ...script,
    // Preserve player settings, but never let an old static program archive mask
    // the new revision. Resources are packer-owned, not mutable script settings.
    data: Object.hasOwn(script.data, 'starfall_resources')
      ? { ...script.data, ...oldScripts.get(script.id)?.data, starfall_resources: script.data.starfall_resources }
      : { ...script.data, ...oldScripts.get(script.id)?.data },
  }));
  const { world, fav, talkativeness, regex_scripts, ...extensions } = character.extensions;

  const avatar =
    previous.avatar !== revisions.avatar ? await readAsset(`avatar.png?v=${revisions.avatar}`, 'blob') : undefined;
  await helper.replaceCharacter(
    avatarId,
    {
      avatar,
      version: character.character_version,
      creator: character.creator,
      creator_notes: character.creator_notes,
      description: character.description,
      first_messages: [character.first_mes, ...character.alternate_greetings],
      extensions: {
        ...extensions,
        tavern_helper: { ...incoming, scripts, variables: { ...incoming.variables, ...current?.variables } },
        regex_scripts: regex_scripts.map(toHelperRegex),
      },
    },
    { render: 'none' },
  );

  const after = getContext();
  if (!sameChat(before, chatId) || !sameChat(after, chatId)) return;

  const first = after.chat[0];
  const variables = first && helper.getVariables({ type: 'message', message_id: 0 });
  const greetingIndex = old.first_messages.indexOf(first?.mes);
  const greetings = [character.first_mes, ...character.alternate_greetings];
  if (
    after.chat.length === 1 &&
    !after.chatMetadata?.tainted &&
    first &&
    !first.is_user &&
    !first.is_system &&
    !variables?.stat_data?.开局?.已完成 &&
    greetingIndex >= 0 &&
    greetings[greetingIndex] != null &&
    greetings[greetingIndex] !== first.mes
  ) {
    await helper.setChatMessages([{ message_id: 0, message: greetings[greetingIndex] }], { refresh: 'none' });
  }

  const visibleMessages = [...document.querySelectorAll('#chat .mes[mesid]')];
  for (const element of visibleMessages) {
    if (!sameChat(getContext(), chatId)) break;
    await helper.refreshOneMessage(Number(element.getAttribute('mesid')));
  }
}

let lastError;
async function sync() {
  try {
    const helper = globalThis.TavernHelper;
    if (!helper?.getCharacterIds?.().includes(avatarId)) return;

    const previous = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
    const next = await readAsset('revision.json');
    if (previous.revision === next.revision || document.body.dataset.generating) return;

    const snapshot = await readAsset('snapshot.json');
    if (snapshot.revision !== next.revision || document.body.dataset.generating) return;

    const context = SillyTavern.getContext();
    if (previous.worldbook !== next.worldbook) {
      const linked = helper.getCharWorldbookNames(avatarId).primary;
      if (linked !== snapshot.worldbook.name) {
        throw new Error(`角色当前绑定的世界书与源码不一致：${linked ?? '未绑定'}`);
      }
      await context.saveWorldInfo(linked, context.convertCharacterBook(snapshot.worldbook), true);
      context.reloadWorldInfoEditor(linked);
      previous.worldbook = next.worldbook;
      localStorage.setItem(storageKey, JSON.stringify(previous));
    }

    if (previous.character !== next.character || previous.avatar !== next.avatar) {
      await updateCard(helper, snapshot.character, previous, next);
    }

    localStorage.setItem(storageKey, JSON.stringify(next));
    lastError = undefined;
    console.info(`${label} 已应用 ${next.revision.slice(0, 8)}`);
  } catch (error) {
    if (lastError !== error.message) console.warn(label, error);
    lastError = error.message;
  } finally {
    setTimeout(sync, lastError ? 5000 : 1200);
  }
}

void sync();
