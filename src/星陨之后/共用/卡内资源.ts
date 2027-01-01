// @inline-module
// Only immutable program text is shared. Never cache game state, services or tickets here.
const 卡内资源版本 = 'STARFALL_RESOURCE_VERSION';
const 卡内资源身份 = getCurrentCharacterId();
type 卡内资源档案 = { version: string; baseVersion: string; base: string; bottom: string; wallpaper: string; stamps: string };

export function 读取卡内资源(): 卡内资源档案 {
  if (getCurrentCharacterId() !== 卡内资源身份) throw Error('角色已切换，请重新打开当前楼层。');
  const 宿窗 = window.parent as any;
  const 键 = '__StarfallCardResources';
  if (Object.hasOwn(宿窗, 键)) {
    const 缓存 = 宿窗[键];
    if (缓存.character === 卡内资源身份 && 缓存.version === 卡内资源版本) return 缓存.resources;
  }
  // This reads persisted metadata, including disabled scripts; it does not execute the phone.
  const 脚本 = getScriptTrees({ type: 'character' }).flatMap(项 => 项.type === 'folder' ? 项.scripts : [项]);
  const { data } = 脚本.find(项 => 项.id === '39edec81-94c7-4e46-9b2c-e98ccec7c1b4')!;
  const 资源 = data.starfall_resources as 卡内资源档案;
  if (资源.version !== 卡内资源版本) throw Error('卡内资源版本不一致，请重新载入此角色卡。');
  宿窗[键] = { character: 卡内资源身份, version: 卡内资源版本, resources: 资源 };
  return 资源;
}

export function 加载基地全景运行时(目标窗: Window = window.parent) {
  const 资源 = 读取卡内资源(), 目标 = 目标窗 as any;
  if (!目标.__StarfallBasePanorama || 目标.__StarfallBasePanoramaVersion !== 资源.baseVersion) {
    new 目标.Function(资源.base)();
    目标.__StarfallBasePanoramaVersion = 资源.baseVersion;
  }
  return 目标.__StarfallBasePanorama;
}
